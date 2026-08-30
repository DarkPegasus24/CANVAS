package com.example.canvas.service;

import com.example.canvas.model.Inspo;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.telegram.telegrambots.bots.TelegramLongPollingBot;
import org.telegram.telegrambots.meta.api.methods.send.SendMessage;
import org.telegram.telegrambots.meta.api.objects.Update;

import java.net.URI;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class TelegramBotService extends TelegramLongPollingBot {

    @Value("${canvas.telegram.bot-username:mycanvas_saver_bot}")
    private String botUsername;

    @Value("${canvas.telegram.bot-token:}")
    private String botToken;

    private final InspoService inspoService;
    private final GroqService groqService;

    public TelegramBotService(InspoService inspoService, GroqService groqService) {
        this.inspoService = inspoService;
        this.groqService = groqService;
    }

    @Override
    public String getBotUsername() {
        return botUsername;
    }

    @Override
    public String getBotToken() {
        return botToken;
    }

    @Override
    public void onUpdateReceived(Update update) {
        if (!update.hasMessage() || !update.getMessage().hasText()) return;

        String text = update.getMessage().getText().trim();
        Long chatId = update.getMessage().getChatId();

        if (text.equalsIgnoreCase("/start")) {
            sendReply(chatId, "👋 Welcome to Canvas!\n\nForward any link, Instagram reel, code snippet, or DIY note here and I'll auto-tag and stash it on your inspiration board.");
            return;
        }

        if (text.equalsIgnoreCase("/stats")) {
            int total = inspoService.getAll(null, null).size();
            sendReply(chatId, "📊 Total Canvas clippings: " + total);
            return;
        }

        // Extract Link if present
        String link = extractUrl(text);
        String captionOrTitle = text;

        if (!link.isEmpty()) {
            String remaining = text.replace(link, "").trim();
            captionOrTitle = !remaining.isEmpty() ? remaining : formatTitleFromUrl(link);
        }

        sendReply(chatId, "⚡ Processing scrap & auto-categorizing with Groq AI...");

        try {
            String category = groqService.classifyCategory(captionOrTitle);

            String cleanTitle = captionOrTitle
                    .replaceAll("#\\S+", "")
                    .replaceAll("https?://\\S+", "")
                    .replaceAll("[^a-zA-Z0-9\\s-_:/.]", " ")
                    .replaceAll("\\s+", " ")
                    .trim();

            if (cleanTitle.isEmpty()) {
                cleanTitle = !link.isEmpty() ? formatTitleFromUrl(link) : "New Clipping";
            }
            if (cleanTitle.length() > 65) {
                cleanTitle = cleanTitle.substring(0, 62) + "...";
            }

            Inspo inspo = Inspo.builder()
                    .title(cleanTitle)
                    .link(link)
                    .category(category)
                    .notes(text)
                    .build();

            inspoService.saveDirect(inspo);

            String catEmoji = getCategoryEmoji(category);
            sendReply(chatId, "✅ Pinned to Canvas!\n\n📌 " + cleanTitle + "\n" + catEmoji + " Category: " + category + (!link.isEmpty() ? "\n🔗 Link: " + link : ""));
        } catch (Exception e) {
            System.err.println("Error saving from Telegram: " + e.getMessage());
            Inspo fallback = Inspo.builder()
                    .title(!link.isEmpty() ? formatTitleFromUrl(link) : "Saved Clipping")
                    .link(link)
                    .category("general")
                    .notes(text)
                    .build();
            inspoService.saveDirect(fallback);
            sendReply(chatId, "✅ Saved to Canvas! (Categorized under #general)");
        }
    }

    private String extractUrl(String text) {
        Pattern pattern = Pattern.compile("https?://\\S+");
        Matcher matcher = pattern.matcher(text);
        if (matcher.find()) {
            return matcher.group();
        }
        return "";
    }

    private String formatTitleFromUrl(String url) {
        if (url.contains("instagram.com/reel/") || url.contains("instagram.com/p/")) return "Instagram Reel";
        if (url.contains("youtube.com") || url.contains("youtu.be")) return "YouTube Video";
        if (url.contains("github.com")) return "GitHub Repository";
        try {
            URI uri = URI.create(url);
            String host = uri.getHost();
            if (host != null) {
                return "Link from " + host.replace("www.", "");
            }
        } catch (Exception ignored) {}
        return "Saved Link";
    }

    private String getCategoryEmoji(String category) {
        switch (category) {
            case "coding": return "💻";
            case "resin": return "✨";
            case "3d": return "🧊";
            case "bike": return "⚡";
            case "shopping": return "🛍️";
            default: return "💡";
        }
    }

    private void sendReply(Long chatId, String text) {
        try {
            SendMessage msg = new SendMessage();
            msg.setChatId(chatId.toString());
            msg.setText(text);
            execute(msg);
        } catch (Exception e) {
            System.err.println("Failed to send Telegram message: " + e.getMessage());
        }
    }
}
