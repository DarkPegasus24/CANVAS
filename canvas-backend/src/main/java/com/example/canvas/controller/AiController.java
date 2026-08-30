package com.example.canvas.controller;

import com.example.canvas.service.GroqService;
import com.example.canvas.service.UnsplashService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/ai")
@RequiredArgsConstructor
public class AiController {

    private final GroqService groqService;
    private final UnsplashService unsplashService;

    @PostMapping("/classify")
    public ResponseEntity<Map<String, String>> classify(@RequestBody Map<String, String> payload) {
        String text = payload.getOrDefault("text", "");
        String category = groqService.classifyCategory(text);
        return ResponseEntity.ok(Map.of("category", category));
    }

    @GetMapping("/image")
    public ResponseEntity<Map<String, String>> image(
            @RequestParam(value = "title", required = false) String title,
            @RequestParam(value = "category", required = false) String category) {
        String imageUrl = unsplashService.fetchImageUrl(title, category).orElse("");
        return ResponseEntity.ok(Map.of("imageUrl", imageUrl));
    }
}
