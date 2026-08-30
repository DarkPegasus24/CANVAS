package com.example.canvas.controller;

import com.example.canvas.model.Inspo;
import com.example.canvas.service.GroqService;
import com.example.canvas.service.InspoService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/webhook")
@RequiredArgsConstructor
public class WebhookController {

    @Value("${canvas.webhook.verify-token:}")
    private String verifyToken;

    @Value("${canvas.webhook.app-secret:}")
    private String appSecret;

    private final InspoService inspoService;
    private final GroqService groqService;

    @GetMapping
    public ResponseEntity<String> verify(
            @RequestParam(value = "hub.mode", required = false) String mode,
            @RequestParam(value = "hub.verify_token", required = false) String token,
            @RequestParam(value = "hub.challenge", required = false) String challenge) {

        System.out.println("Meta Webhook Verification: mode=" + mode + ", token=" + token);
        if ("subscribe".equals(mode) && verifyToken != null && verifyToken.equals(token)) {
            System.out.println("Meta Webhook Handshake verified successfully!");
            return ResponseEntity.ok(challenge != null ? challenge : "");
        }
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body("Forbidden");
    }

    @PostMapping
    public ResponseEntity<String> receive(
            @RequestBody String rawPayload,
            @RequestHeader(value = "X-Hub-Signature-256", required = false) String signatureHeader) {

        if (appSecret == null || appSecret.isBlank()) {
            System.err.println("Meta webhook app secret not configured; refusing request.");
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body("Forbidden");
        }

        if (!isValidSignature(rawPayload, signatureHeader)) {
            System.err.println("Meta webhook signature validation failed.");
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body("Forbidden");
        }

        System.out.println("Meta Instagram webhook event received:\n" + rawPayload);

        try {
            String payload = rawPayload.replace("\\/", "/");

            Pattern pattern = Pattern.compile("https?://(www\\.)?instagram\\.com/(reel|p)/[a-zA-Z0-9_-]+");
            Matcher matcher = pattern.matcher(payload);

            String link = "";
            if (matcher.find()) {
                link = matcher.group();
            } else if (payload.contains("instagram.com/")) {
                int idx = payload.indexOf("instagram.com/");
                int start = payload.lastIndexOf("http", idx);
                if (start == -1) start = payload.lastIndexOf("\"", idx) + 1;
                int end = payload.indexOf("\"", idx);
                if (end == -1) end = payload.indexOf(" ", idx);
                if (end != -1 && start != -1 && end > start) {
                    link = payload.substring(start, end);
                }
            }

            if (!link.isEmpty()) {
                if (!link.startsWith("http")) link = "https://" + link;

                String title = link.contains("/p/") ? "Instagram Post" : "Instagram Reel";

                String messageText = extractMessageText(payload);
                if (!messageText.isEmpty()) {
                    title = messageText.length() > 55 ? messageText.substring(0, 52) + "..." : messageText;
                }

                String category = groqService.classifyCategory(messageText.isEmpty() ? title : messageText);

                Inspo inspo = Inspo.builder()
                        .title(title)
                        .link(link)
                        .category(category)
                        .notes("Saved via Instagram DM")
                        .build();

                inspoService.saveDirect(inspo);
                System.out.println(">>> Stashed Instagram Reel from DM: " + title + " [" + category + "]");
            }
        } catch (Exception e) {
            System.err.println("Error processing Instagram webhook: " + e.getMessage());
        }

        return ResponseEntity.ok("EVENT_RECEIVED");
    }

    private boolean isValidSignature(String payload, String providedSignature) {
        if (providedSignature == null || providedSignature.isBlank() || !providedSignature.startsWith("sha256=")) {
            return false;
        }

        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            SecretKeySpec secretKeySpec = new SecretKeySpec(appSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
            mac.init(secretKeySpec);
            byte[] digest = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            String expected = "sha256=" + HexFormat.of().formatHex(digest);
            return MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), providedSignature.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            System.err.println("Webhook signature validation error: " + e.getMessage());
            return false;
        }
    }

    private String extractMessageText(String payload) {
        Pattern textPattern = Pattern.compile("\"text\"\\s*:\\s*\"([^\"]+)\"");
        Matcher m = textPattern.matcher(payload);
        if (m.find()) {
            String text = m.group(1).trim();
            if (!text.startsWith("http")) return text;
        }
        return "";
    }
}
