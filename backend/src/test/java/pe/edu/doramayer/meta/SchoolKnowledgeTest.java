package pe.edu.doramayer.meta;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.core.io.ClassPathResource;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class SchoolKnowledgeTest {
    @Test
    void onlyServesPublishedFactsAndEscalatesSensitiveOrAmbiguousQuestions() throws Exception {
        var mapper = new ObjectMapper();
        var resource = new ClassPathResource("school/facts.json");
        var knowledge = new SchoolKnowledge(mapper, resource,
            new StaticListableBeanFactory().getBeanProvider(IntentClassifier.class));
        var topics = List.of("ubicación", "niveles", "teléfono", "historia");
        var fields = List.of("location", "levels", "contact", "history");
        try (var input = resource.getInputStream()) {
            var approved = mapper.readTree(input).path("answers");
            for (String prefix : List.of("¿Me indican la", "Quisiera saber sobre", "Hola. Necesito", "Cuénteme de", "Consulta sobre")) {
                for (int i = 0; i < topics.size(); i++) {
                    var question = prefix + " " + topics.get(i);
                    var answer = knowledge.answer(question);
                    assertThat(answer.needsStaff()).as(question).isFalse();
                    assertThat(answer.text()).isEqualTo(approved.path(fields.get(i)).asText());
                    for (String sensitive : List.of("y la pensión", "y fechas", "y vacantes", "y el saldo",
                        "y cuánto cuesta", "y becas", "y cupos", "y una queja", "y el precio", "y el descuento")) {
                        assertThat(knowledge.answer(question + " " + sensitive).needsStaff()).as(sensitive).isTrue();
                    }
                }
            }
        }
        assertThat(knowledge.answer("ubicación y contacto").needsStaff()).isTrue();
        assertThat(knowledge.answer("¿Enseñan japonés?").needsStaff()).isTrue();
    }

    @Test
    void answersFrequentParentQuestionsFromApprovedTopics() throws Exception {
        var knowledge = new SchoolKnowledge(new ObjectMapper(), new ClassPathResource("school/facts.json"),
            new StaticListableBeanFactory().getBeanProvider(IntentClassifier.class));
        for (var topic : knowledge.topics()) {
            var reply = knowledge.ask(topic.pregunta());
            assertThat(reply.derivar()).as(topic.pregunta()).isFalse();
            assertThat(reply.texto()).as(topic.pregunta()).isEqualTo(knowledge.topic(topic.id()).texto());
        }
        assertThat(knowledge.ask("¿Cómo hablo con secretaría?").texto()).contains("(01) 4815770");
        assertThat(knowledge.ask("quiero matricular a mi hijo").texto()).contains("formulario de admisión");
        assertThat(knowledge.ask("buenas tardes").derivar()).isFalse();
        assertThat(knowledge.ask("¿cuánto cuesta la matrícula?").derivar()).isTrue();
        assertThat(knowledge.topic("no-existe")).isNull();
    }
}
