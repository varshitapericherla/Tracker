package app.tracker;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import com.jayway.jsonpath.JsonPath;

/** End-to-end API flows against the tracker_test database. Each test rolls back. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ApiFlowTests {

    @Autowired
    MockMvc mvc;

    private String signup(String email) throws Exception {
        String body = mvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Test\",\"email\":\"" + email + "\",\"password\":\"password123\"}"))
            .andExpect(status().isCreated())
            .andReturn().getResponse().getContentAsString();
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

    @Test
    void pingIsPublicAndApiNeedsLogin() throws Exception {
        mvc.perform(get("/api/ping")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("ok"));
        mvc.perform(get("/api/categories")).andExpect(status().isUnauthorized());
    }

    @Test
    void signupCreatesDefaultCategoriesAndLoginWorks() throws Exception {
        String token = signup("a@example.com");
        mvc.perform(auth(get("/api/categories"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$", hasSize(11)))
            .andExpect(jsonPath("$[0].name").value("Food"));

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"A@example.com\",\"password\":\"password123\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.user.email").value("a@example.com"));

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"a@example.com\",\"password\":\"wrong-password\"}"))
            .andExpect(status().isUnauthorized());

        mvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"X\",\"email\":\"a@example.com\",\"password\":\"password123\"}"))
            .andExpect(status().isConflict());

        // Opening the app swaps the token for a fresh one; without a token it's refused.
        mvc.perform(auth(post("/api/auth/refresh"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.token").isNotEmpty())
            .andExpect(jsonPath("$.user.email").value("a@example.com"));
        mvc.perform(post("/api/auth/refresh")).andExpect(status().isUnauthorized());
    }

    @Test
    void sameClientIdNeverCreatesADuplicate() throws Exception {
        String token = signup("b@example.com");
        String food = categoryId(token, "Food");
        String clientId = UUID.randomUUID().toString();
        String json = "{\"clientId\":\"" + clientId + "\",\"categoryId\":\"" + food + "\",\"amount\":250,\"note\":\"Ramen\",\"tag\":\"WANT\"}";

        mvc.perform(auth(post("/api/transactions"), token).content(json)).andExpect(status().isCreated());
        mvc.perform(auth(post("/api/transactions"), token).content(json)).andExpect(status().isOk());
        mvc.perform(auth(get("/api/transactions"), token))
            .andExpect(jsonPath("$", hasSize(1)))
            .andExpect(jsonPath("$[0].note").value("Ramen"));
    }

    @Test
    void insightsCountSpendingLimitsAndTags() throws Exception {
        String token = signup("c@example.com");
        mvc.perform(auth(patch("/api/me"), token).content("{\"monthlyBudget\":10000}")).andExpect(status().isOk());
        String food = categoryId(token, "Food");
        String travel = categoryId(token, "Travel");
        mvc.perform(auth(patch("/api/categories/" + food), token).content("{\"monthlyLimit\":500}")).andExpect(status().isOk());

        mvc.perform(auth(post("/api/transactions"), token)
            .content("{\"categoryId\":\"" + food + "\",\"amount\":600,\"tag\":\"WANT\"}")).andExpect(status().isCreated());
        mvc.perform(auth(post("/api/transactions"), token)
            .content("{\"categoryId\":\"" + travel + "\",\"amount\":2000,\"tag\":\"NEED\"}")).andExpect(status().isCreated());
        // A refund reduces Travel spending.
        mvc.perform(auth(post("/api/transactions"), token)
            .content("{\"categoryId\":\"" + travel + "\",\"amount\":-500}")).andExpect(status().isCreated());

        String today = LocalDate.now(ZoneId.of("Asia/Kolkata")).toString();
        mvc.perform(auth(get("/api/insights?period=MONTH&date=" + today), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.spent").value(2100.0))
            .andExpect(jsonPath("$.budgetLeft").value(7900.0))
            .andExpect(jsonPath("$.byTag.WANT").value(600.0))
            .andExpect(jsonPath("$.byTag.NEED").value(2000.0))
            .andExpect(jsonPath("$.byCategory[0].name").value("Travel"))
            .andExpect(jsonPath("$.byCategory[1].limit").value(500.0));
    }

    @Test
    void oweMeCountsNetInSpending() throws Exception {
        String token = signup("d@example.com");
        String body = mvc.perform(auth(post("/api/categories"), token)
                .content("{\"name\":\"Owe me\",\"emoji\":\"🤝\",\"color\":\"#C4C9D2\"}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.type").value("LENDING"))
            .andReturn().getResponse().getContentAsString();
        String oweMe = JsonPath.read(body, "$.id");

        mvc.perform(auth(post("/api/transactions"), token).content("{\"categoryId\":\"" + oweMe + "\",\"amount\":5000}"));
        mvc.perform(auth(post("/api/transactions"), token).content("{\"categoryId\":\"" + oweMe + "\",\"amount\":-2000}"));

        mvc.perform(auth(get("/api/insights"), token))
            .andExpect(jsonPath("$.spent").value(3000.0))
            .andExpect(jsonPath("$.owedToYou").value(3000.0));
    }

    @Test
    void categoryWithEntriesMustBeMergedNotDeleted() throws Exception {
        String token = signup("e@example.com");
        String misc = categoryId(token, "Misc");
        String shopping = categoryId(token, "Shopping");
        mvc.perform(auth(post("/api/transactions"), token).content("{\"categoryId\":\"" + misc + "\",\"amount\":99}"));

        mvc.perform(auth(delete("/api/categories/" + misc), token)).andExpect(status().isConflict());
        mvc.perform(auth(post("/api/categories/" + misc + "/merge-into/" + shopping), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.movedEntries").value(1));
        mvc.perform(auth(get("/api/transactions?categoryId=" + shopping), token)).andExpect(jsonPath("$", hasSize(1)));
        mvc.perform(auth(get("/api/categories"), token)).andExpect(jsonPath("$", hasSize(10)));
    }

    @Test
    void usersCannotSeeEachOthersData() throws Exception {
        String alice = signup("f@example.com");
        String bob = signup("g@example.com");
        String aliceFood = categoryId(alice, "Food");
        mvc.perform(auth(post("/api/transactions"), bob).content("{\"categoryId\":\"" + aliceFood + "\",\"amount\":10}"))
            .andExpect(status().isNotFound());
    }
}
