package com.example.canvas.config;

import com.example.canvas.service.TelegramBotService;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.event.ContextRefreshedEvent;
import org.springframework.context.event.EventListener;
import org.telegram.telegrambots.meta.TelegramBotsApi;
import org.telegram.telegrambots.meta.exceptions.TelegramApiException;
import org.telegram.telegrambots.updatesreceivers.DefaultBotSession;

@Configuration
public class TelegramBotConfig {

    private final TelegramBotService botService;

    public TelegramBotConfig(TelegramBotService botService) {
        this.botService = botService;
    }

    @EventListener(ContextRefreshedEvent.class)
    public void registerBot() {
        try {
            TelegramBotsApi botsApi = new TelegramBotsApi(DefaultBotSession.class);
            botsApi.registerBot(botService);
            System.out.println(">>> Canvas Telegram Bot (@" + botService.getBotUsername() + ") registered successfully!");
        } catch (TelegramApiException e) {
            System.err.println(">>> Warning: Telegram Bot registration skipped: " + e.getMessage());
            System.err.println(">>> REST API and Webhook services remain fully operational.");
        }
    }
}
