package app.tracker.ai;

import java.time.Duration;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import tools.jackson.databind.json.JsonMapper;

@Configuration
class AiConfig {

    /** Gemini when a key is configured, otherwise a client that says "AI is off". */
    @Bean
    AiClient aiClient(JsonMapper json,
                      @Value("${app.ai.gemini.api-key:}") String apiKey,
                      @Value("${app.ai.gemini.model}") String model,
                      @Value("${app.ai.gemini.base-url}") String baseUrl,
                      @Value("${app.ai.gemini.relay-secret:}") String relaySecret) {
        apiKey = clean(apiKey);
        if (apiKey.isBlank()) return new DisabledAiClient();
        SimpleClientHttpRequestFactory timeouts = new SimpleClientHttpRequestFactory();
        timeouts.setConnectTimeout(Duration.ofSeconds(10));
        timeouts.setReadTimeout(Duration.ofSeconds(60));
        RestClient.Builder builder = RestClient.builder().requestFactory(timeouts);
        // Going through the AI relay (see relay/README.md): it only answers callers with its secret.
        String secret = clean(relaySecret);
        if (!secret.isEmpty()) builder.defaultHeader("x-relay-secret", secret);
        return new GeminiClient(builder, clean(baseUrl), apiKey, clean(model), json);
    }

    /** Values pasted into a hosting dashboard often carry spaces, line breaks or quotes. */
    static String clean(String value) {
        return value == null ? "" : value.strip().replaceAll("^[\"']+|[\"']+$", "").strip();
    }
}
