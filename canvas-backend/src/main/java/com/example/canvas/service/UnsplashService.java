package com.example.canvas.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Optional;

@Service
public class UnsplashService {

    @Value("${canvas.unsplash.access-key:}")
    private String accessKey;

    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    private final ObjectMapper objectMapper = new ObjectMapper();

    public Optional<String> fetchImageUrl(String title, String category) {
        if (accessKey == null || accessKey.isBlank()) {
            return Optional.empty();
        }

        try {
            String query = buildQuery(title, category);
            String url = "https://api.unsplash.com/search/photos?query="
                    + URLEncoder.encode(query, StandardCharsets.UTF_8)
                    + "&per_page=6&orientation=landscape";

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .header("Authorization", "Client-ID " + accessKey)
                    .header("Accept-Version", "v1")
                    .GET()
                    .build();

            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                return Optional.empty();
            }

            JsonNode root = objectMapper.readTree(response.body());
            JsonNode results = root.path("results");
            if (!results.isArray() || results.isEmpty()) {
                return Optional.empty();
            }

            int index = Math.abs((title == null ? 0 : title.length()) % results.size());
            JsonNode chosen = results.get(index);
            JsonNode urls = chosen.path("urls");
            String imageUrl = urls.path("regular").asText(null);
            return Optional.ofNullable(imageUrl);
        } catch (Exception e) {
            System.err.println("[UnsplashService] Failed to fetch preview image: " + e.getMessage());
            return Optional.empty();
        }
    }

    private String buildQuery(String title, String category) {
        String cleaned = (title == null ? "" : title)
                .replaceAll("#\\S+", "")
                .replaceAll("https?:\\/\\/\\S+", "")
                .replaceAll("[^a-zA-Z0-9\\s]", " ")
                .replaceAll("\\s+", " ")
                .trim();

        if (!cleaned.isEmpty()) {
            String[] words = cleaned.split(" ");
            StringBuilder query = new StringBuilder();
            for (String word : words) {
                if (word.length() > 2) {
                    if (query.length() > 0) {
                        query.append(" ");
                    }
                    query.append(word);
                    if (query.length() > 40) {
                        break;
                    }
                }
            }
            if (!query.isEmpty()) {
                return query.toString();
            }
        }

        String fallback = (category == null || category.isBlank()) ? "inspiration scrapbook" : category;
        return fallback + " aesthetic reference";
    }
}
