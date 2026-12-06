package app.tracker;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class BackupTests {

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

    private String body(MockHttpServletRequestBuilder req) throws Exception {
        return mvc.perform(req).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    @Test
    void backupRestoresIntoANewAccountOnceWithTagsAndCustomCategories() throws Exception {
        String a = signup("backup-a@example.com");
        String cats = body(auth(get("/api/categories"), a));
        String food = JsonPath.read(cats, "$[0].id");
        String created = mvc.perform(auth(post("/api/categories"), a)
                .content("{\"name\":\"Dance\",\"emoji\":\"💃\",\"color\":\"#AABBCC\",\"defaultTag\":\"GROWTH\"}"))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String dance = JsonPath.read(created, "$.id");
        mvc.perform(auth(post("/api/transactions"), a)
            .content("{\"categoryId\":\"" + food + "\",\"amount\":250,\"note\":\"Lunch\",\"tag\":\"WANT\"}")).andExpect(status().isCreated());
        mvc.perform(auth(post("/api/transactions"), a)
            .content("{\"categoryId\":\"" + dance + "\",\"amount\":1200,\"tag\":\"NEED\"}")).andExpect(status().isCreated());
        mvc.perform(auth(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch("/api/me"), a)
            .content("{\"monthlyBudget\":10000}")).andExpect(status().isOk());

        String backup = body(auth(get("/api/backup"), a));
        assertThat((String) JsonPath.read(backup, "$.format")).isEqualTo("tracker-backup");
        assertThat((List<?>) JsonPath.read(backup, "$.entries")).hasSize(2);

        String b = signup("backup-b@example.com");
        mvc.perform(auth(post("/api/backup/restore"), b).content(backup))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.restored").value(2))
            .andExpect(jsonPath("$.skipped").value(0))
            .andExpect(jsonPath("$.categoriesCreated").value(1));
        // Restoring the same file again adds nothing.
        mvc.perform(auth(post("/api/backup/restore"), b).content(backup))
            .andExpect(jsonPath("$.restored").value(0))
            .andExpect(jsonPath("$.skipped").value(2));

        String entries = body(auth(get("/api/transactions"), b));
        assertThat((List<?>) JsonPath.read(entries, "$")).hasSize(2);
        List<String> tags = JsonPath.read(entries, "$[*].tag");
        assertThat(tags).containsExactlyInAnyOrder("WANT", "NEED");
        mvc.perform(auth(get("/api/me"), b)).andExpect(jsonPath("$.monthlyBudget").value(10000));
        mvc.perform(auth(get("/api/categories"), b)).andExpect(jsonPath("$", hasSize(12)));
    }

    @Test
    void otherFilesAreRefused() throws Exception {
        String a = signup("backup-c@example.com");
        mvc.perform(auth(post("/api/backup/restore"), a)
                .content("{\"format\":\"something-else\",\"version\":1,\"categories\":[],\"entries\":[]}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.detail").value("This isn't a Tracker backup file"));
    }
}
