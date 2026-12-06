package app.tracker.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import tools.jackson.databind.json.JsonMapper;

/** Checks the exact JSON we send to and read from Gemini's Interactions API, with a fake server. */
class GeminiClientTest {

    static final String URL = "https://gemini.test/v1beta/interactions";

    MockRestServiceServer server;
    GeminiClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new GeminiClient(builder, "https://gemini.test/v1beta", "test-key", "gemini-test", JsonMapper.builder().build());
    }

    @Test
    void jsonSendsSchemaAndReadsModelOutputText() {
        server.expect(requestTo(URL)).andExpect(method(HttpMethod.POST))
            .andExpect(header("x-goog-api-key", "test-key"))
            .andExpect(jsonPath("$.model").value("gemini-test"))
            .andExpect(jsonPath("$.system_instruction").value("sys"))
            .andExpect(jsonPath("$.input").value("hello"))
            .andExpect(jsonPath("$.store").value(false))
            .andExpect(jsonPath("$.response_format.mime_type").value("application/json"))
            .andExpect(jsonPath("$.response_format.schema.type").value("object"))
            .andRespond(withSuccess("""
                {"id":"i1","status":"completed","steps":[
                  {"type":"thought","signature":"abc"},
                  {"type":"model_output","content":[{"type":"text","text":"{\\"a\\":"},{"type":"text","text":"1}"}]}]}
                """, MediaType.APPLICATION_JSON));

        assertThat(client.json("sys", "hello", Map.of("type", "object"))).isEqualTo("{\"a\":1}");
        server.verify();
    }

    @Test
    void chatRunsToolsAndSendsResultsBackOnTheSameInteraction() {
        List<Map<String, Object>> seen = new ArrayList<>();
        AiClient.Tool tool = new AiClient.Tool("get_spending", "totals", Map.of("type", "object"),
            args -> { seen.add(args); return Map.of("spent", 1234); });

        server.expect(requestTo(URL))
            .andExpect(jsonPath("$.tools[0].type").value("function"))
            .andExpect(jsonPath("$.tools[0].name").value("get_spending"))
            .andExpect(jsonPath("$.input").value("how much?"))
            .andRespond(withSuccess("""
                {"id":"int-1","status":"requires_action","steps":[
                  {"type":"function_call","id":"call-9","name":"get_spending",
                   "arguments":{"start_date":"2026-11-01","end_date":"2026-11-30"}}]}
                """, MediaType.APPLICATION_JSON));
        server.expect(requestTo(URL))
            .andExpect(jsonPath("$.previous_interaction_id").value("int-1"))
            .andExpect(jsonPath("$.tools[0].name").value("get_spending"))
            .andExpect(jsonPath("$.input[0].type").value("function_result"))
            .andExpect(jsonPath("$.input[0].call_id").value("call-9"))
            .andExpect(jsonPath("$.input[0].name").value("get_spending"))
            .andExpect(jsonPath("$.input[0].result[0].text").value("{\"spent\":1234}"))
            .andRespond(withSuccess("""
                {"id":"int-2","status":"completed","steps":[
                  {"type":"model_output","content":[{"type":"text","text":"You spent ₹1,234 in November."}]}]}
                """, MediaType.APPLICATION_JSON));

        assertThat(client.chat("sys", "how much?", List.of(tool))).isEqualTo("You spent ₹1,234 in November.");
        assertThat(seen).containsExactly(Map.of("start_date", "2026-11-01", "end_date", "2026-11-30"));
        server.verify();
    }

    @Test
    void toolErrorsGoBackToTheModelInsteadOfFailing() {
        AiClient.Tool tool = new AiClient.Tool("get_spending", "totals", Map.of("type", "object"),
            args -> { throw new IllegalArgumentException("start_date must be YYYY-MM-DD"); });
        server.expect(requestTo(URL)).andRespond(withSuccess("""
            {"id":"a","status":"requires_action","steps":[{"type":"function_call","id":"c","name":"get_spending","arguments":"{}"}]}
            """, MediaType.APPLICATION_JSON));
        server.expect(requestTo(URL))
            .andExpect(content().string(org.hamcrest.Matchers.containsString("start_date must be YYYY-MM-DD")))
            .andRespond(withSuccess("""
                {"id":"b","status":"completed","steps":[{"type":"model_output","content":[{"type":"text","text":"Sorry."}]}]}
                """, MediaType.APPLICATION_JSON));
        assertThat(client.chat("sys", "q", List.of(tool))).isEqualTo("Sorry.");
    }

    @Test
    void quotaErrorBecomesAFriendlyMessage() {
        server.expect(requestTo(URL)).andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));
        assertThatThrownBy(() -> client.json("s", "p", Map.of()))
            .isInstanceOf(AiException.class)
            .hasMessageContaining("free AI quota");
    }

    @Test
    void wrongKeySaysSoInsteadOfTryAgain() {
        server.expect(requestTo(URL)).andRespond(withStatus(HttpStatus.BAD_REQUEST).contentType(MediaType.APPLICATION_JSON)
            .body("[{\"error\":{\"code\":400,\"status\":\"INVALID_ARGUMENT\",\"details\":[{\"reason\":\"API_KEY_INVALID\"}]}}]"));
        assertThatThrownBy(() -> client.json("s", "p", Map.of()))
            .isInstanceOf(AiException.class)
            .hasMessageContaining("key on the server");
    }

    @Test
    void otherErrorsShowGooglesReason() {
        server.expect(requestTo(URL)).andRespond(withStatus(HttpStatus.BAD_REQUEST).contentType(MediaType.APPLICATION_JSON)
            .body("{\"error\": {\"code\": 400, \"status\": \"FAILED_PRECONDITION\", \"message\": \"User location is not supported\"}}"));
        assertThatThrownBy(() -> client.json("s", "p", Map.of()))
            .isInstanceOf(AiException.class)
            .hasMessageContaining("(400 FAILED_PRECONDITION)");
    }

    @Test
    void errorsWithoutAReasonShowTheStartOfGooglesReply() {
        assertThat(GeminiClient.reason(HttpStatus.BAD_REQUEST, "<html><title>Error 400 (Bad Request)!!1</title></html>"))
            .isEqualTo("400: Error 400 (Bad Request)!!1");
    }

    @Test
    void pastedKeysAreCleanedUp() {
        assertThat(AiConfig.clean("  \"AIzaKey123\"\n")).isEqualTo("AIzaKey123");
        assertThat(AiConfig.clean("gemini-3.5-flash-lite ")).isEqualTo("gemini-3.5-flash-lite");
    }
}
