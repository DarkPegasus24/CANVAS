package com.example.canvas;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class CanvasApplication {

    public static void main(String[] args) {
        SpringApplication.run(CanvasApplication.class, args);
        System.out.println("=================================================");
        System.out.println("  Canvas Backend Server is Running on port 8080   ");
        System.out.println("=================================================");
    }
}
