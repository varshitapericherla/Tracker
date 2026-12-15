package app.tracker;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.ZoneId;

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
class HabitApiTests {

    @Autowired
    MockMvc mvc;

    static final String TODAY = LocalDate.now(ZoneId.of("Asia/Kolkata")).toString();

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

    private String create(String token, String json) throws Exception {
        String body = mvc.perform(auth(post("/api/habits"), token).content(json))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.id");
    }

    @Test
    void tickCountSkipAndMoneyHabitsFromEntries() throws Exception {
        String t = signup("habits-a@example.com");
        String gym = create(t, "{\"name\":\"Gym\",\"emoji\":\"🏋️\",\"color\":\"#C8F560\",\"kind\":\"CHECK\",\"schedule\":\"DAILY\","
            + "\"reminders\":[\"21:30\",\"7:00\",\"07:00\"]}");
        String noSpend = create(t, "{\"name\":\"No-spend day\",\"emoji\":\"🚫\",\"color\":\"#C8F560\",\"kind\":\"MONEY\","
            + "\"schedule\":\"DAILY\",\"moneyRule\":\"NO_SPEND\"}");

        mvc.perform(auth(get("/api/habits"), t))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$", hasSize(2)))
            .andExpect(jsonPath("$[0].reminders", hasSize(2)))
            .andExpect(jsonPath("$[0].reminders[0]").value("07:00"))
            .andExpect(jsonPath("$[0].today.state").value("PENDING"))
            .andExpect(jsonPath("$[1].today.state").value("DONE"));

        mvc.perform(auth(put("/api/habits/" + gym + "/log"), t).content("{\"day\":\"" + TODAY + "\",\"value\":1}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.today.state").value("DONE"))
            .andExpect(jsonPath("$.stats.currentStreak").value(1));
        // Same tick again is harmless; value 0 un-ticks.
        mvc.perform(auth(put("/api/habits/" + gym + "/log"), t).content("{\"day\":\"" + TODAY + "\",\"value\":1}"))
            .andExpect(jsonPath("$.stats.currentStreak").value(1));

        String cats = mvc.perform(auth(get("/api/categories"), t)).andReturn().getResponse().getContentAsString();
        String food = JsonPath.read(cats, "$[0].id");
        mvc.perform(auth(post("/api/transactions"), t).content("{\"categoryId\":\"" + food + "\",\"amount\":120}"))
            .andExpect(status().isCreated());
        mvc.perform(auth(get("/api/habits/" + noSpend + "/history?from=" + TODAY + "&to=" + TODAY), t))
            .andExpect(jsonPath("$.days[0].state").value("MISSED"))
            .andExpect(jsonPath("$.habit.today.spentSoFar").value(120.0));

        // Money habits can't be ticked by hand, only skipped.
        mvc.perform(auth(put("/api/habits/" + noSpend + "/log"), t).content("{\"day\":\"" + TODAY + "\",\"value\":1}"))
            .andExpect(status().isBadRequest());
        mvc.perform(auth(put("/api/habits/" + noSpend + "/log"), t).content("{\"day\":\"" + TODAY + "\",\"skipped\":true}"))
            .andExpect(jsonPath("$.today.state").value("SKIPPED"));

        mvc.perform(auth(delete("/api/habits/" + gym), t)).andExpect(status().isNoContent());
        mvc.perform(auth(get("/api/habits"), t)).andExpect(jsonPath("$", hasSize(1)));
    }

    @Test
    void schedulesAreCheckedAndHourlyHabitsCountSlots() throws Exception {
        String t = signup("habits-b@example.com");
        mvc.perform(auth(post("/api/habits"), t).content("{\"name\":\"Yoga\",\"emoji\":\"🧘\",\"color\":\"#C8F560\","
                + "\"kind\":\"CHECK\",\"schedule\":\"WEEKDAYS\",\"weekdaysMask\":0}"))
            .andExpect(status().isBadRequest());
        mvc.perform(auth(post("/api/habits"), t).content("{\"name\":\"Rent\",\"emoji\":\"🏠\",\"color\":\"#C8F560\","
                + "\"kind\":\"CHECK\",\"schedule\":\"MONTH_DAYS\",\"monthDaysMask\":1}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.scheduleText").value("Monthly on 1st"));
        mvc.perform(auth(post("/api/habits"), t).content("{\"name\":\"Water\",\"emoji\":\"💧\",\"color\":\"#C8F560\","
                + "\"kind\":\"CHECK\",\"schedule\":\"HOURLY\",\"everyHours\":2,\"windowFrom\":\"08:00\",\"windowUntil\":\"22:00\"}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.kind").value("COUNT"))
            .andExpect(jsonPath("$.target").value(8))
            .andExpect(jsonPath("$.scheduleText").value("Every 2 hours, 08:00–22:00"));
        mvc.perform(auth(post("/api/habits"), t).content("{\"name\":\"Run\",\"emoji\":\"🏃\",\"color\":\"#C8F560\","
                + "\"kind\":\"CHECK\",\"schedule\":\"TIMES_PER_WEEK\",\"timesPerPeriod\":3}"))
            .andExpect(jsonPath("$.stats.streakUnit").value("weeks"))
            .andExpect(jsonPath("$.stats.periodTarget").value(3));
        mvc.perform(auth(post("/api/habits"), t).content("{\"name\":\"No delivery\",\"emoji\":\"🛵\",\"color\":\"#C8F560\","
                + "\"kind\":\"MONEY\",\"schedule\":\"DAILY\",\"moneyRule\":\"NO_CATEGORY\"}"))
            .andExpect(status().isBadRequest());
    }

    @Test
    void habitsComeBackFromABackup() throws Exception {
        String a = signup("habits-c@example.com");
        String cats = mvc.perform(auth(get("/api/categories"), a)).andReturn().getResponse().getContentAsString();
        String food = JsonPath.read(cats, "$[0].id");
        String read = create(a, "{\"name\":\"Read\",\"emoji\":\"📚\",\"color\":\"#C8F560\",\"kind\":\"COUNT\",\"target\":20,"
            + "\"schedule\":\"DAILY\",\"reminders\":[\"22:00\"]}");
        create(a, "{\"name\":\"Cook at home\",\"emoji\":\"🍳\",\"color\":\"#C8F560\",\"kind\":\"MONEY\",\"schedule\":\"DAILY\","
            + "\"moneyRule\":\"UNDER_AMOUNT\",\"categoryId\":\"" + food + "\",\"amount\":200}");
        mvc.perform(auth(put("/api/habits/" + read + "/log"), a).content("{\"day\":\"" + TODAY + "\",\"value\":12}"))
            .andExpect(jsonPath("$.today.value").value(12));

        String backup = mvc.perform(auth(get("/api/backup"), a)).andReturn().getResponse().getContentAsString();
        String b = signup("habits-d@example.com");
        mvc.perform(auth(post("/api/backup/restore"), b).content(backup))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.habitsCreated").value(2))
            .andExpect(jsonPath("$.habitDaysRestored").value(1));
        mvc.perform(auth(post("/api/backup/restore"), b).content(backup))
            .andExpect(jsonPath("$.habitsCreated").value(0))
            .andExpect(jsonPath("$.habitDaysRestored").value(0));

        String list = mvc.perform(auth(get("/api/habits"), b)).andReturn().getResponse().getContentAsString();
        assertThat((Integer) JsonPath.read(list, "$[0].today.value")).isEqualTo(12);
        String bCats = mvc.perform(auth(get("/api/categories"), b)).andReturn().getResponse().getContentAsString();
        assertThat((String) JsonPath.read(list, "$[1].categoryId")).isEqualTo(JsonPath.read(bCats, "$[0].id"));
    }
}
