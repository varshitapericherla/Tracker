package app.tracker;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import com.jayway.jsonpath.JsonPath;

import app.tracker.ai.AiClient;

/** AI features with a scripted fake AI: no network, no cost. Daily limit is 3 in tests. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AiFeatureTests {

    /** Answers from a queue; for chat it calls get_spending for November 2026 like a real model would. */
    static class FakeAi implements AiClient {
        final Deque<String> jsonAnswers = new ArrayDeque<>();
        int calls;
        String lastPrompt = "";

        @Override
        public boolean enabled() { return true; }

        @Override
        public String json(String system, String prompt, Map<String, Object> schema) {
            calls++;
            lastPrompt = prompt;
            return jsonAnswers.removeFirst();
        }

        @Override
        public String chat(String system, String prompt, List<Tool> tools) {
            calls++;
            lastPrompt = prompt;
            Tool spending = tools.stream().filter(t -> t.name().equals("get_spending")).findFirst().orElseThrow();
            @SuppressWarnings("unchecked")
            Map<String, Object> result = (Map<String, Object>) spending.run()
                .apply(Map.of("start_date", "2026-11-01", "end_date", "2026-11-30"));
            return "spent=" + plain(result.get("spent")) + " lent=" + plain(result.get("lent_to_others_net"));
        }

        private static String plain(Object n) {
            return new java.math.BigDecimal(String.valueOf(n)).stripTrailingZeros().toPlainString();
        }
    }

    @TestConfiguration
    static class FakeAiConfig {
        @Bean
        @Primary
        FakeAi fakeAi() { return new FakeAi(); }
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    FakeAi fake;

    static final ZoneId IST = ZoneId.of("Asia/Kolkata");

    @BeforeEach
    void reset() {
        fake.jsonAnswers.clear();
        fake.calls = 0;
    }

    private String signup(String email) throws Exception {
        String body = mvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Test\",\"email\":\"" + email + "\",\"password\":\"password123\"}"))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.token");
    }

    private MockHttpServletRequestBuilder auth(MockHttpServletRequestBuilder req, String token) {
        return req.header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON);
    }

    private String categoryId(String token, String name) throws Exception {
        String body = mvc.perform(auth(get("/api/categories"), token)).andReturn().getResponse().getContentAsString();
        List<String> ids = JsonPath.read(body, "$[?(@.name == '" + name + "')].id");
        return ids.getFirst();
    }

    private void entry(String token, String categoryId, String amount, String isoInstant) throws Exception {
        mvc.perform(auth(post("/api/transactions"), token).content(
                "{\"categoryId\":\"" + categoryId + "\",\"amount\":" + amount + ",\"occurredAt\":\"" + isoInstant + "\"}"))
            .andExpect(status().isCreated());
    }

    @Test
    void parseFillsInAnEntryUsingCategoryDefaults() throws Exception {
        String token = signup("parse@example.com");
        LocalDate yesterday = LocalDate.now(IST).minusDays(1);
        fake.jsonAnswers.add("{\"amount\":250,\"received\":false,\"category\":\"transport\",\"date\":\"" + yesterday
            + "\",\"note\":\"Uber\",\"tag\":\"NONE\"}");

        mvc.perform(auth(post("/api/ai/parse"), token).content("{\"text\":\"250 uber yesterday\",\"tz\":\"Asia/Kolkata\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.amount").value(250.0))
            .andExpect(jsonPath("$.received").value(false))
            .andExpect(jsonPath("$.categoryId").value(categoryId(token, "Transport")))
            .andExpect(jsonPath("$.date").value(yesterday.toString()))
            .andExpect(jsonPath("$.note").value("Uber"))
            .andExpect(jsonPath("$.tag").value("NEED"));
        assertThat(fake.lastPrompt).contains("<note>250 uber yesterday</note>").contains("Transport (expense)");

        // A future date from the AI is not trusted.
        fake.jsonAnswers.add("{\"amount\":99,\"received\":true,\"category\":\"Food\",\"date\":\"2999-01-01\",\"note\":\"\",\"tag\":\"WANT\"}");
        mvc.perform(auth(post("/api/ai/parse"), token).content("{\"text\":\"got 99 back\",\"tz\":\"Asia/Kolkata\"}"))
            .andExpect(jsonPath("$.date").value(LocalDate.now(IST).toString()))
            .andExpect(jsonPath("$.received").value(true))
            .andExpect(jsonPath("$.note").doesNotExist());

        mvc.perform(auth(get("/api/ai/status"), token))
            .andExpect(jsonPath("$.enabled").value(true))
            .andExpect(jsonPath("$.usedToday").value(2))
            .andExpect(jsonPath("$.dailyLimit").value(3));
    }

    @Test
    void dailyLimitStopsAiCalls() throws Exception {
        String token = signup("limit@example.com");
        String answer = "{\"amount\":10,\"received\":false,\"category\":\"Food\",\"date\":\"x\",\"note\":\"tea\",\"tag\":\"WANT\"}";
        for (int i = 0; i < 3; i++) {
            fake.jsonAnswers.add(answer);
            mvc.perform(auth(post("/api/ai/parse"), token).content("{\"text\":\"10 tea\",\"tz\":\"Asia/Kolkata\"}"))
                .andExpect(status().isOk());
        }
        mvc.perform(auth(post("/api/ai/parse"), token).content("{\"text\":\"10 tea\",\"tz\":\"Asia/Kolkata\"}"))
            .andExpect(status().isTooManyRequests())
            .andExpect(jsonPath("$.detail").value("You've used today's 3 AI requests. They reset tomorrow."));
        assertThat(fake.calls).isEqualTo(3);

        // The limit is per person.
        String other = signup("limit2@example.com");
        fake.jsonAnswers.add(answer);
        mvc.perform(auth(post("/api/ai/parse"), other).content("{\"text\":\"10 tea\",\"tz\":\"Asia/Kolkata\"}"))
            .andExpect(status().isOk());
    }

    @Test
    void reviewIsSavedSoOpeningItAgainIsFree() throws Exception {
        String token = signup("review@example.com");
        entry(token, categoryId(token, "Food"), "250", "2026-11-10T06:00:00Z");
        mvc.perform(auth(get("/api/ai/review?date=2026-11-15&tz=Asia/Kolkata&generate=false"), token))
            .andExpect(status().isNotFound());
        fake.jsonAnswers.add("{\"headline\":\"Calm month\",\"points\":[\"Food was most of it\",\"Under budget\"],\"suggestion\":\"Cook twice a week\"}");

        mvc.perform(auth(get("/api/ai/review?date=2026-11-15&tz=Asia/Kolkata"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.start").value("2026-11-01"))
            .andExpect(jsonPath("$.end").value("2026-12-01"))
            .andExpect(jsonPath("$.headline").value("Calm month"))
            .andExpect(jsonPath("$.points[1]").value("Under budget"))
            .andExpect(jsonPath("$.suggestion").value("Cook twice a week"));
        assertThat(fake.lastPrompt).contains("\"spent\":250").contains("\"name\":\"Food\"");

        mvc.perform(auth(get("/api/ai/review?date=2026-11-02&tz=Asia/Kolkata"), token))
            .andExpect(jsonPath("$.headline").value("Calm month"));
        assertThat(fake.calls).isEqualTo(1);

        fake.jsonAnswers.add("{\"headline\":\"Fresh\",\"points\":[],\"suggestion\":\"x\"}");
        mvc.perform(auth(get("/api/ai/review?date=2026-11-02&tz=Asia/Kolkata&refresh=true"), token))
            .andExpect(jsonPath("$.headline").value("Fresh"));
        assertThat(fake.calls).isEqualTo(2);

        mvc.perform(auth(get("/api/ai/review?date=2026-08-02&tz=Asia/Kolkata"), token))
            .andExpect(status().isUnprocessableContent());
    }

    @Test
    void askReadsOnlyMyNumbersAndLendingIsNotSpending() throws Exception {
        String alice = signup("ask@example.com");
        String bob = signup("ask-bob@example.com");
        String oweMe = JsonPath.read(mvc.perform(auth(post("/api/categories"), alice)
            .content("{\"name\":\"Owe me\",\"emoji\":\"🤝\",\"color\":\"#7FD9C4\"}")).andReturn().getResponse().getContentAsString(), "$.id");
        entry(alice, categoryId(alice, "Food"), "100", "2026-11-05T06:00:00Z");
        entry(alice, categoryId(alice, "Food"), "-20", "2026-11-06T06:00:00Z");
        entry(alice, oweMe, "500", "2026-11-07T06:00:00Z");
        entry(alice, categoryId(alice, "Food"), "999", "2026-12-02T06:00:00Z"); // outside November
        entry(bob, categoryId(bob, "Food"), "7777", "2026-11-05T06:00:00Z");

        mvc.perform(auth(post("/api/ai/ask"), alice).content(
                "{\"question\":\"How much did I spend in November?\",\"tz\":\"Asia/Kolkata\","
                + "\"history\":[{\"role\":\"user\",\"text\":\"hi\"},{\"role\":\"assistant\",\"text\":\"Hello!\"}]}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.answer").value("spent=80 lent=500"));
        assertThat(fake.lastPrompt).contains("They: hi").contains("You: Hello!").endsWith("Question: How much did I spend in November?");
    }
}
