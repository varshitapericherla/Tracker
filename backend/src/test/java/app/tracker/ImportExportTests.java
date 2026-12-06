package app.tracker;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.util.List;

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

/** CSV import / export and moving entries. Made-up data only. Each test rolls back. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ImportExportTests {

    /** Tappy's format: BOM, quoted text, a comma and a quote inside a note, a refund, one broken row. */
    static final String TAPPY_CSV = "\uFEFFDate,Time,Category,Amount,Currency,Note\r\n"
        + "2026-11-02,09:09,\"Food\",250.00,INR,\"Lunch, with \"\"team\"\"\"\r\n"
        + "2026-11-02,18:30,\"Miscellaneous\",99.00,INR,\"\"\r\n"
        + "2026-11-03,08:00,\"Owe me\",500.00,INR,\"Ravi\"\r\n"
        + "2026-11-04,10:15,\"Food\",-50.00,INR,\"Refund\"\r\n"
        + "2026-11-05,10:15,\"Food\",abc,INR,\"Broken\"\r\n";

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

    private static String json(String s) {
        return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\r", "\\r").replace("\n", "\\n") + "\"";
    }

    private String importBody(String token, String csv) throws Exception {
        return "{\"fileName\":\"old.csv\",\"tz\":\"Asia/Kolkata\",\"csv\":" + json(csv) + ",\"mapping\":["
            + "{\"csvName\":\"Food\",\"categoryId\":\"" + categoryId(token, "Food") + "\"},"
            + "{\"csvName\":\"Miscellaneous\",\"categoryId\":\"" + categoryId(token, "Misc") + "\"},"
            + "{\"csvName\":\"Owe me\",\"create\":{\"name\":\"Owe me\",\"emoji\":\"🤝\",\"color\":\"#7FD9C4\"}}]}";
    }

    @Test
    void previewReadsTappyFormatAndSuggestsCategories() throws Exception {
        String token = signup("p@example.com");
        mvc.perform(auth(post("/api/import/preview"), token)
                .content("{\"tz\":\"Asia/Kolkata\",\"csv\":" + json(TAPPY_CSV) + "}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.rows").value(4))
            .andExpect(jsonPath("$.from").value("2026-11-02"))
            .andExpect(jsonPath("$.to").value("2026-11-04"))
            .andExpect(jsonPath("$.errorCount").value(1))
            .andExpect(jsonPath("$.errors[0]").value("Line 6: amount \"abc\" isn't a number"))
            .andExpect(jsonPath("$.categories", hasSize(3)))
            .andExpect(jsonPath("$.categories[0].name").value("Food"))
            .andExpect(jsonPath("$.categories[0].rows").value(2))
            .andExpect(jsonPath("$.categories[0].total").value(200.0))
            .andExpect(jsonPath("$.categories[0].suggestedCategoryId").value(categoryId(token, "Food")))
            .andExpect(jsonPath("$.categories[1].suggestedCategoryId").value(categoryId(token, "Misc")))
            .andExpect(jsonPath("$.categories[2].suggestedCategoryId").value(nullValue()))
            .andExpect(jsonPath("$.categories[2].suggestedEmoji").value("🤝"));

        mvc.perform(auth(post("/api/import/preview"), token).content("{\"tz\":\"Asia/Kolkata\",\"csv\":\"a,b\\n1,2\"}"))
            .andExpect(status().isBadRequest());
    }

    @Test
    void importTwiceSkipsDuplicatesAndUndoRemovesTheBatch() throws Exception {
        String token = signup("i@example.com");
        String first = mvc.perform(auth(post("/api/import"), token).content(importBody(token, TAPPY_CSV)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.imported").value(4))
            .andExpect(jsonPath("$.skipped").value(0))
            .andExpect(jsonPath("$.categoriesCreated").value(1))
            .andExpect(jsonPath("$.errorRows").value(1))
            .andReturn().getResponse().getContentAsString();
        String batchId = JsonPath.read(first, "$.batchId");

        // Imported entries look like normal ones: note kept, default tag applied, "Owe me" is lending.
        String list = mvc.perform(auth(get("/api/transactions"), token))
            .andExpect(jsonPath("$", hasSize(4)))
            .andExpect(jsonPath("$[0].source").value("IMPORT"))
            .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        List<String> notes = JsonPath.read(list, "$[*].note");
        List<String> tags = JsonPath.read(list, "$[*].tag");
        int lunch = notes.indexOf("Lunch, with \"team\"");
        assertThat(lunch).isNotNegative();
        assertThat(tags.get(lunch)).isEqualTo("WANT");
        String cats = mvc.perform(auth(get("/api/categories"), token)).andReturn().getResponse().getContentAsString();
        List<String> oweMeType = JsonPath.read(cats, "$[?(@.name == 'Owe me')].type");
        assertThat(oweMeType).containsExactly("LENDING");

        // Same file again: nothing new.
        mvc.perform(auth(post("/api/import/preview"), token)
                .content("{\"tz\":\"Asia/Kolkata\",\"csv\":" + json(TAPPY_CSV) + "}"))
            .andExpect(jsonPath("$.likelyDuplicates").value(4));
        mvc.perform(auth(post("/api/import"), token).content(importBody(token, TAPPY_CSV)))
            .andExpect(jsonPath("$.imported").value(0))
            .andExpect(jsonPath("$.skipped").value(4))
            .andExpect(jsonPath("$.categoriesCreated").value(0))
            .andExpect(jsonPath("$.batchId").value(nullValue()));

        mvc.perform(auth(get("/api/import/batches"), token)).andExpect(jsonPath("$", hasSize(1)));
        mvc.perform(auth(delete("/api/import/batches/" + batchId), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.removed").value(4));
        mvc.perform(auth(get("/api/transactions"), token)).andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(auth(get("/api/import/batches"), token)).andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void everyCsvCategoryMustBeMapped() throws Exception {
        String token = signup("m@example.com");
        String body = "{\"fileName\":\"x.csv\",\"tz\":\"Asia/Kolkata\",\"csv\":" + json(TAPPY_CSV)
            + ",\"mapping\":[{\"csvName\":\"Food\",\"categoryId\":\"" + categoryId(token, "Food") + "\"}]}";
        mvc.perform(auth(post("/api/import"), token).content(body)).andExpect(status().isBadRequest());
        mvc.perform(auth(get("/api/transactions"), token)).andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void exportUsesTappyFormatAndReimportsAsDuplicates() throws Exception {
        String token = signup("e@example.com");
        String food = categoryId(token, "Food");
        mvc.perform(auth(post("/api/transactions"), token).content(
            "{\"categoryId\":\"" + food + "\",\"amount\":120.5,\"occurredAt\":\"2026-11-10T04:00:00Z\",\"note\":\"Tea, \\\"masala\\\"\"}"));

        byte[] bytes = mvc.perform(auth(get("/api/export?tz=Asia/Kolkata"), token))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsByteArray();
        String csv = new String(bytes, StandardCharsets.UTF_8);
        assertThat(csv).isEqualTo("\uFEFFDate,Time,Category,Amount,Currency,Note\r\n"
            + "2026-11-10,09:30,\"Food\",120.50,INR,\"Tea, \"\"masala\"\"\"\r\n");

        String body = "{\"fileName\":\"export.csv\",\"tz\":\"Asia/Kolkata\",\"csv\":" + json(csv)
            + ",\"mapping\":[{\"csvName\":\"Food\",\"categoryId\":\"" + food + "\"}]}";
        mvc.perform(auth(post("/api/import"), token).content(body))
            .andExpect(jsonPath("$.imported").value(0))
            .andExpect(jsonPath("$.skipped").value(1));
    }

    @Test
    void moveSelectedEntriesOnlyForOwner() throws Exception {
        String alice = signup("alice2@example.com");
        String bob = signup("bob2@example.com");
        String food = categoryId(alice, "Food");
        String travel = categoryId(alice, "Travel");
        String a = JsonPath.read(mvc.perform(auth(post("/api/transactions"), alice)
            .content("{\"categoryId\":\"" + food + "\",\"amount\":10}")).andReturn().getResponse().getContentAsString(), "$.id");
        String b = JsonPath.read(mvc.perform(auth(post("/api/transactions"), alice)
            .content("{\"categoryId\":\"" + food + "\",\"amount\":20}")).andReturn().getResponse().getContentAsString(), "$.id");
        String ids = "[\"" + a + "\",\"" + b + "\"]";

        mvc.perform(auth(post("/api/transactions/move"), bob)
                .content("{\"ids\":" + ids + ",\"categoryId\":\"" + categoryId(bob, "Travel") + "\"}"))
            .andExpect(status().isNotFound());

        mvc.perform(auth(post("/api/transactions/move"), alice).content("{\"ids\":" + ids + ",\"categoryId\":\"" + travel + "\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.count").value(2));
        mvc.perform(auth(get("/api/transactions?categoryId=" + travel), alice)).andExpect(jsonPath("$", hasSize(2)));

        mvc.perform(auth(post("/api/transactions/delete"), bob).content("{\"ids\":" + ids + "}")).andExpect(status().isNotFound());
        mvc.perform(auth(post("/api/transactions/delete"), alice).content("{\"ids\":" + ids + "}"))
            .andExpect(jsonPath("$.count").value(2));
        mvc.perform(auth(get("/api/transactions"), alice)).andExpect(jsonPath("$", hasSize(0)));
    }
}
