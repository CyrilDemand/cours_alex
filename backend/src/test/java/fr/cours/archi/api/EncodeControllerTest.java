package fr.cours.archi.api;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(EncodeController.class)
class EncodeControllerTest {

    @Autowired
    private MockMvc mvc;

    @Test
    void encodesAsciiAndMultibyteCharacters() throws Exception {
        mvc.perform(post("/api/encode")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"text\":\"Aé€\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.characters").value(3))
                .andExpect(jsonPath("$.bytes").value(6))
                .andExpect(jsonPath("$.details[0].codePoint").value("U+0041"))
                .andExpect(jsonPath("$.details[0].utf8Binary[0]").value("01000001"))
                .andExpect(jsonPath("$.details[1].utf8Hex[0]").value("c3"))
                .andExpect(jsonPath("$.details[1].utf8Hex[1]").value("a9"))
                .andExpect(jsonPath("$.details[2].codePoint").value("U+20AC"));
    }

    @Test
    void rejectsMissingText() throws Exception {
        mvc.perform(post("/api/encode").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
    }
}
