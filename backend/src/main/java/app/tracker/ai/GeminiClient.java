package app.tracker.ai;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import tools.jackson.databind.json.JsonMapper;

/**
 * Google Gemini through its Interactions API (POST /v1beta/interactions), called with
 * plain HTTP so every request is visible here.
 *
 * <p>Tool calling: the model answers with {@code function_call} steps; we run each tool
 * and send {@code function_result} steps back with {@code previous_interaction_id}, so
 * Google keeps the conversation (including its thought signatures) between rounds.
 */
class GeminiClient implements AiClient {

    private static final Logger log = LoggerFactory.getLogger(GeminiClient.class);
    private static final int MAX_TOOL_ROUNDS = 6;
    private static final int MAX_OUTPUT_TOKENS = 2048;

    private final RestClient http;
    private final String model;
    private final JsonMapper json;

    GeminiClient(RestClient.Builder builder, String baseUrl, String apiKey, String model, JsonMapper json) {
        this.http = builder.baseUrl(baseUrl).defaultHeader("x-goog-api-key", apiKey).build();
        this.model = model;
        this.json = json;
    }

    @Override
    public boolean enabled() { return true; }

    @Override
    public String json(String system, String prompt, Map<String, Object> schema) {
        Map<String, Object> body = base(system);
        body.put("input", prompt);
        body.put("store", false);
        body.put("response_format", Map.of("type", "text", "mime_type", "application/json", "schema", schema));
        String text = text(post(body));
        if (text.isBlank()) throw AiException.failed("no text");
        return text;
    }

    @Override
    public String chat(String system, String prompt, List<Tool> tools) {
        List<Map<String, Object>> toolDecls = tools.stream()
            .map(t -> Map.<String, Object>of("type", "function", "name", t.name(),
                "description", t.description(), "parameters", t.parameters()))
            .toList();

        Map<String, Object> body = base(system);
        body.put("input", prompt);
        body.put("tools", toolDecls);
        Map<String, Object> response = post(body);

        for (int round = 0; round < MAX_TOOL_ROUNDS; round++) {
            List<Map<String, Object>> calls = steps(response).stream()
                .filter(s -> "function_call".equals(s.get("type")))
                .toList();
            if (calls.isEmpty()) {
                String text = text(response);
                if (text.isBlank()) throw AiException.failed("no text");
                return text.strip();
            }
            List<Map<String, Object>> results = new ArrayList<>();
            for (Map<String, Object> call : calls) {
                results.add(Map.of(
                    "type", "function_result",
                    "name", String.valueOf(call.get("name")),
                    "call_id", String.valueOf(call.get("id")),
                    "result", List.of(Map.of("type", "text", "text", runTool(tools, call)))));
            }
            Map<String, Object> next = base(system);
            next.put("previous_interaction_id", response.get("id"));
            next.put("tools", toolDecls); // tool declarations are not stored with the interaction
            next.put("input", results);
            response = post(next);
        }
        throw new AiException(HttpStatus.BAD_GATEWAY, "That question needed too many steps. Try asking something simpler.");
    }

    private String runTool(List<Tool> tools, Map<String, Object> call) {
        Optional<Tool> tool = tools.stream().filter(t -> t.name().equals(call.get("name"))).findFirst();
        if (tool.isEmpty()) return "{\"error\":\"unknown tool\"}";
        try {
            return json.writeValueAsString(tool.get().run().apply(arguments(call.get("arguments"))));
        } catch (RuntimeException e) {
            // Tell the model what went wrong so it can fix its arguments, instead of failing the whole answer.
            return "{\"error\":" + json.writeValueAsString(String.valueOf(e.getMessage())) + "}";
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> arguments(Object raw) {
        if (raw instanceof Map<?, ?> m) return (Map<String, Object>) m;
        if (raw instanceof String s && !s.isBlank()) return json.readValue(s, Map.class);
        return Map.of();
    }

    private Map<String, Object> base(String system) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("system_instruction", system);
        body.put("generation_config", Map.of("max_output_tokens", MAX_OUTPUT_TOKENS));
        return body;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> post(Map<String, Object> body) {
        try {
            Map<String, Object> res = http.post().uri("/interactions").body(body).retrieve().body(Map.class);
            if (res == null) throw AiException.failed("empty reply");
            Object status = res.get("status");
            if (status != null && !"completed".equals(status) && !"requires_action".equals(status)) {
                log.warn("Gemini interaction ended with status {}", status);
                throw AiException.failed("status " + status);
            }
            return res;
        } catch (RestClientResponseException e) {
            log.warn("Gemini HTTP {}: {}", e.getStatusCode().value(), e.getResponseBodyAsString());
            throw translate(e.getStatusCode(), e.getResponseBodyAsString());
        } catch (RestClientException e) {
            log.warn("Gemini unreachable: {}", e.getMessage());
            throw new AiException(HttpStatus.BAD_GATEWAY, "Couldn't reach the AI service. Try again in a moment.");
        }
    }

    static AiException translate(HttpStatusCode code, String body) {
        if (code.value() == 429) {
            return new AiException(HttpStatus.TOO_MANY_REQUESTS,
                "The free AI quota is used up for now. Try again in a minute.");
        }
        // Google answers a wrong or revoked key with 400 API_KEY_INVALID, not 401.
        if (code.value() == 401 || code.value() == 403 || (body != null && body.contains("API_KEY_INVALID"))) {
            return new AiException(HttpStatus.SERVICE_UNAVAILABLE, "The AI key on the server isn't valid. The app owner needs to update GEMINI_API_KEY.");
        }
        return AiException.failed(reason(code, body));
    }

    private static final java.util.regex.Pattern REASON = java.util.regex.Pattern.compile("\"(?:reason|status)\"\\s*:\\s*\"([A-Z_]{3,60})\"");

    /** Google's machine-readable reason (never the key or request), e.g. "400 FAILED_PRECONDITION". */
    static String reason(HttpStatusCode code, String body) {
        java.util.regex.Matcher m = REASON.matcher(body == null ? "" : body);
        String found = null;
        while (m.find()) found = m.group(1); // the most specific one comes last (details.reason)
        if (found != null) return code.value() + " " + found;
        // No reason code: show the start of Google's message (it never contains the key).
        String text = (body == null ? "" : body).replaceAll("<[^>]*>", " ").replaceAll("[^\\p{Print}]", " ")
            .replaceAll("\\s+", " ").strip();
        return code.value() + (text.isEmpty() ? "" : ": " + (text.length() > 90 ? text.substring(0, 90) + "…" : text));
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> steps(Map<String, Object> response) {
        Object steps = response.get("steps");
        return steps instanceof List<?> l ? (List<Map<String, Object>>) l : List.of();
    }

    /** All text the model wrote in this response (model_output steps). */
    @SuppressWarnings("unchecked")
    private static String text(Map<String, Object> response) {
        StringBuilder out = new StringBuilder();
        for (Map<String, Object> step : steps(response)) {
            if (!"model_output".equals(step.get("type"))) continue;
            if (step.get("content") instanceof List<?> content) {
                for (Object item : content) {
                    if (item instanceof Map<?, ?> m && "text".equals(m.get("type")) && m.get("text") != null) {
                        out.append(m.get("text"));
                    }
                }
            }
        }
        return out.toString();
    }
}
