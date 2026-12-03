package fr.cours.archi.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exemple d'endpoint métier : décompose un texte en points de code Unicode
 * et en octets UTF-8 (hexa + binaire), comme le ferait {@code xxd}.
 */
@RestController
@RequestMapping("/api/encode")
public class EncodeController {

    public record EncodeRequest(@NotNull @Size(max = 1000) String text) {}

    public record CharInfo(String character, String codePoint, List<String> utf8Hex, List<String> utf8Binary) {}

    public record EncodeResponse(int characters, int bytes, List<CharInfo> details) {}

    @PostMapping
    public EncodeResponse encode(@Valid @RequestBody EncodeRequest request) {
        List<CharInfo> details = new ArrayList<>();
        int totalBytes = 0;
        for (int cp : request.text().codePoints().toArray()) {
            String ch = new String(Character.toChars(cp));
            byte[] bytes = ch.getBytes(StandardCharsets.UTF_8);
            List<String> hex = new ArrayList<>();
            List<String> bin = new ArrayList<>();
            for (byte b : bytes) {
                int v = b & 0xFF;
                hex.add(String.format("%02x", v));
                bin.add(String.format("%8s", Integer.toBinaryString(v)).replace(' ', '0'));
            }
            totalBytes += bytes.length;
            details.add(new CharInfo(ch, String.format(Locale.ROOT, "U+%04X", cp), hex, bin));
        }
        return new EncodeResponse(details.size(), totalBytes, details);
    }
}
