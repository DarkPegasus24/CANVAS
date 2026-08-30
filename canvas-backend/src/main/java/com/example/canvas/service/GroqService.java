package com.example.canvas.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class GroqService {

    @Value("${canvas.groq.api-key:}")
    private String apiKey;

    @Value("${canvas.groq.model:llama-3.1-8b-instant}")
    private String model;

    private static final List<String> VALID_CATEGORIES = Arrays.asList(
            "coding", "resin", "3d", "bike", "shopping", "general"
    );

    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(15))
            .build();

    public String classifyCategory(String text) {
        if (text == null || text.trim().isEmpty()) {
            return "general";
        }

        if (apiKey == null || apiKey.isBlank()) {
            System.err.println("[Groq] Missing CANVAS_GROQ_API_KEY. Falling back to general.");
            return "general";
        }

        try {
            // Sanitize text: remove quotes, control chars, trim to 300 chars max
            String safeText = text
                    .replace("\\", "")
                    .replace("\"", "'")
                    .replace("\r", " ")
                    .replace("\n", " ")
                    .replace("\t", " ")
                    .replaceAll("\\s+", " ")
                    .trim();

            if (safeText.length() > 300) {
                safeText = safeText.substring(0, 300);
            }

            // Build prompt as a clean single-line string safe for embedding in JSON
            String promptContent =
                    "You are a categorization assistant for a personal inspiration scrapbook. " +
                    "Pick exactly ONE category from this list: coding, resin, 3d, bike, shopping, general. " +
                    "Categories: " +
                    "coding=programming/software/Arduino/web/keyboards. " +
                    "resin=resin art/epoxy/molds/casting/pigments/crafts. " +
                    "3d=3D printing/CAD/Fusion360/filament/slicer/STL. " +
                    "bike=motorcycles/Royal Enfield/enduro/trail/moto. " +
                    "shopping=wishlists/reviews/gear to buy. " +
                    "general=everything else. " +
                    "Text to classify: " + safeText + " " +
                    "Reply with ONLY ONE word.";

            // Manually build JSON body (safe because safeText has all quotes removed)
            String jsonBody = "{"
                    + "\"model\":\"" + model + "\","
                    + "\"max_tokens\":5,"
                    + "\"temperature\":0.1,"
                    + "\"messages\":[{"
                    + "\"role\":\"user\","
                    + "\"content\":\"" + promptContent + "\""
                    + "}]"
                    + "}";

            System.out.println("[Groq] Sending classify request for: " + safeText.substring(0, Math.min(60, safeText.length())));

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.groq.com/openai/v1/chat/completions"))
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + apiKey)
                    .timeout(Duration.ofSeconds(12))
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
                    .build();

            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
            String raw = res.body();

            System.out.println("[Groq] Response status: " + res.statusCode());
            System.out.println("[Groq] Response body: " + raw.substring(0, Math.min(200, raw.length())));

            // Extract the content field from the response JSON
            Pattern pattern = Pattern.compile("\"content\"\\s*:\\s*\"([^\"]+)\"");
            Matcher matcher = pattern.matcher(raw);
            if (matcher.find()) {
                String candidate = matcher.group(1).trim().toLowerCase().replaceAll("[^a-z0-9]", "");
                System.out.println("[Groq] Extracted candidate: " + candidate);
                for (String cat : VALID_CATEGORIES) {
                    if (candidate.contains(cat)) {
                        System.out.println("[Groq] Matched category: " + cat);
                        return cat;
                    }
                }
            }

            // Try to find any matching category keyword anywhere in the raw response
            String rawLower = raw.toLowerCase();
            for (String cat : VALID_CATEGORIES) {
                if (rawLower.contains("\"" + cat + "\"") || rawLower.contains(" " + cat + " ")) {
                    System.out.println("[Groq] Fallback match category: " + cat);
                    return cat;
                }
            }

        } catch (Exception e) {
            System.err.println("[Groq] Classification error (falling back to general): " + e.getMessage());
        }

        return "general";
    }
}
