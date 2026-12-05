package pe.edu.doramayer.meta;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AssistantControllerTest {
    private MockMvc mvc;

    @BeforeEach
    void setup() throws Exception {
        var knowledge = new SchoolKnowledge(new ObjectMapper(), new ClassPathResource("school/facts.json"),
            new StaticListableBeanFactory().getBeanProvider(IntentClassifier.class));
        mvc = MockMvcBuilders.standaloneSetup(new AssistantController(knowledge)).build();
    }

    @Test
    void listsQuickQuestions() throws Exception {
        mvc.perform(get("/api/assistant/topics"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$", hasSize(8)))
            .andExpect(jsonPath("$[0].id").value("location"))
            .andExpect(jsonPath("$[1].pregunta").value("¿Cuál es su horario de atención?"));
    }

    @Test
    void answersEachTopicWithoutCookiesOrPersonalData() throws Exception {
        mvc.perform(get("/api/assistant/answer").param("topic", "schedule"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.texto").value(containsString("lunes a viernes")))
            .andExpect(jsonPath("$.derivar").value(false))
            .andExpect(jsonPath("$.acciones[0].tipo").value("whatsapp"))
            .andExpect(header().doesNotExist("Set-Cookie"));
        mvc.perform(get("/api/assistant/answer").param("topic", "location"))
            .andExpect(jsonPath("$.texto").value(containsString("Ricardo Bentín 749")))
            .andExpect(jsonPath("$.acciones[0].tipo").value("mapa"));
    }

    @Test
    void freeTextIsInferredAndSensitiveQuestionsGoToStaff() throws Exception {
        mvc.perform(get("/api/assistant/answer").param("q", "¿Dónde se encuentran ubicados?"))
            .andExpect(jsonPath("$.texto").value(containsString("Ricardo Bentín 749")));
        mvc.perform(get("/api/assistant/answer").param("q", "a qué hora atienden"))
            .andExpect(jsonPath("$.texto").value(containsString("8:00")));
        mvc.perform(get("/api/assistant/answer").param("q", "¿Cuánto es la pensión?"))
            .andExpect(jsonPath("$.derivar").value(true))
            .andExpect(jsonPath("$.acciones[0].tipo").value("whatsapp"))
            .andExpect(header().string("Cache-Control", containsString("no-store")));
        mvc.perform(get("/api/assistant/answer").param("q", "¿Enseñan japonés?"))
            .andExpect(jsonPath("$.derivar").value(true));
    }

    @Test
    void rejectsUnknownTopicsAndBadQuestions() throws Exception {
        mvc.perform(get("/api/assistant/answer").param("topic", "secretos")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/assistant/answer")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/assistant/answer").param("q", "x".repeat(301))).andExpect(status().isBadRequest());
    }
}
