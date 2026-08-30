# Canvas Backend Documentation

This document provides a comprehensive technical overview of the **Canvas Backend** architecture, components, data models, API endpoints, external integrations, and configuration.

---

## 1. System Overview & Tech Stack

The Canvas backend is a production-grade **Spring Boot** application designed to serve as the ingestion, classification, and persistence engine for the Canvas inspiration scrapbook. It receives clippings from the Web UI, Telegram Bot, and Instagram DMs, automatically analyzes and categorizes them with Groq AI, and stores them in MongoDB Atlas.

- **Language / Runtime:** Java 17
- **Framework:** Spring Boot 3.2.5 (`spring-boot-starter-web`)
- **Database:** MongoDB Atlas Cloud Database (`spring-boot-starter-data-mongodb`)
- **Validation:** Spring Boot Starter Validation (`jakarta.validation`)
- **AI Classification:** Groq Cloud API (`llama-3.1-8b-instant`) via native Java `HttpClient`
- **Bot Engine:** Telegram Bots API 6.8.0 (`telegrambots` long-polling)
- **Build Tool:** Apache Maven with Maven Wrapper (`mvnw.cmd` / `./mvnw`)

---

## 2. Directory & Package Structure

```
canvas-backend/
├── pom.xml                                    # Maven dependencies & build configuration
├── src/main/resources/
│   └── application.properties                 # Configurable properties & connection strings
└── src/main/java/com/example/canvas/
    ├── CanvasApplication.java                 # Spring Boot application entry point
    ├── config/
    │   ├── CorsConfig.java                    # Universal CORS configuration
    │   ├── MongoConfig.java                   # MongoDB auditing (@EnableMongoAuditing)
    │   └── TelegramBotConfig.java             # Telegram bot lifecycle registration
    ├── model/
    │   ├── Inspo.java                         # MongoDB entity with timestamps & metadata
    │   └── dto/
    │       └── InspoRequest.java              # Request DTO with validation annotations
    ├── repository/
    │   └── InspoRepository.java               # Spring Data Mongo repository with custom queries
    ├── service/
    │   ├── GroqService.java                   # Dedicated Groq AI classification service
    │   ├── InspoService.java                  # Core business logic for clippings CRUD
    │   └── TelegramBotService.java            # Telegram Bot listener & interactive replies
    ├── controller/
    │   ├── InspoController.java               # REST API for clippings (/api/inspos)
    │   ├── AiController.java                  # REST API for AI categorization (/api/ai)
    │   └── WebhookController.java             # Meta / Instagram Webhook endpoint (/webhook)
    └── exception/
        ├── ResourceNotFoundException.java     # Custom 404 exception
        └── GlobalExceptionHandler.java        # Standardized JSON error response handler
```

---

## 3. Detailed Component Breakdown

### 3.1 `CanvasApplication.java`
- **Purpose:** Main Spring Boot startup application class.
- **Key Functionality:** Boots the Spring application context and initializes all beans and controllers.

### 3.2 `Inspo.java` (Entity Model)
- **Collection Name:** `inspos`
- **Fields:**

| Field | Type | Description |
|---|---|---|
| `id` | `String` | MongoDB unique document identifier (`@Id`) |
| `title` | `String` | Title, headline, or extracted idea caption |
| `link` | `String` | Resource URL (Instagram Reel, GitHub, YouTube, website) |
| `category` | `String` | Standardized category (`coding`, `resin`, `3d`, `bike`, `shopping`, `general`) |
| `notes` | `String` | Detailed notes, code snippets, measurements, or raw captions |
| `thumbnailUrl`| `String` | Persistent photo/thumbnail URL |
| `pinned` | `boolean` | Flag indicating if clipping is pinned to top |
| `createdAt` | `Instant` | Automatic creation timestamp (`@CreatedDate`) |
| `updatedAt` | `Instant` | Automatic update timestamp (`@LastModifiedDate`) |

### 3.3 `InspoRepository.java`
- **Interface:** Extends `MongoRepository<Inspo, String>`
- **Key Query Methods:**
  - `findAllByOrderByPinnedDescCreatedAtDesc()`
  - `findByCategoryIgnoreCaseOrderByPinnedDescCreatedAtDesc(String category)`
  - `findByTitleContainingIgnoreCaseOrNotesContainingIgnoreCaseOrderByPinnedDescCreatedAtDesc(String title, String notes)`

### 3.4 `InspoController.java` (REST API)
- **Base Route:** `/api/inspos`

| Method | Endpoint | Description | Request Body | Response Status |
|---|---|---|---|---|
| `GET` | `/api/inspos` | Retrieves clippings (supports `?category=` and `?search=`) | None | `200 OK` (`List<Inspo>`) |
| `GET` | `/api/inspos/{id}` | Retrieves single clipping | None | `200 OK` (`Inspo`) |
| `POST` | `/api/inspos` | Creates a new clipping with validation & AI category fallback | JSON `InspoRequest` | `201 Created` (`Inspo`) |
| `PUT` | `/api/inspos/{id}` | Updates existing clipping | JSON `InspoRequest` | `200 OK` (`Inspo`) |
| `PATCH`| `/api/inspos/{id}/pin` | Toggles pinned status | None | `200 OK` (`Inspo`) |
| `DELETE`| `/api/inspos/{id}` | Permanently deletes clipping | None | `204 No Content` |

### 3.5 `AiController.java` (AI API)
- **Base Route:** `/api/ai`
- **Endpoint:** `POST /api/ai/classify`
- **Request Body:** `{"text": "Keycap silicone mold casting guide"}`
- **Response:** `{"category": "resin"}`

### 3.6 `TelegramBotService.java` (Telegram Integration)
- **Bot Handle:** `@mycanvas_saver_bot`
- **Commands:**
  - `/start`: Welcome message and instructions.
  - `/stats`: Returns total clippings stored in Canvas.
- **Workflow:**
  1. Receives message with URL or text.
  2. Extracts and normalizes links (Instagram Reels, YouTube, GitHub, articles).
  3. Sends text/caption to `GroqService` for strict category classification.
  4. Persists clipping to MongoDB Atlas via `InspoService`.
  5. Sends user confirmation with category emoji and link.

### 3.7 `WebhookController.java` (Instagram Messaging Webhook)
- **Base Route:** `/webhook`
- **Endpoints:**
  - **`GET /webhook`:** Validates Meta webhook handshake token (`canvas123`) and returns `hub.challenge`.
  - **`POST /webhook`:** Ingests live Instagram DM events, unescapes JSON slashes (`\/`), extracts Reel links (`/reel/` or `/p/`), classifies with Groq, and stashes into MongoDB.

---

## 4. How to Run & Verify

### 4.1 Running the Server
From `canvas-backend/`:
 
```powershell
cd canvas-backend
.\mvnw.cmd spring-boot:run
```
 
Server listens on **`http://localhost:8080`**.
 
### 4.2 Required Environment Variables
This project no longer stores secrets in source control. Before running locally, set the required variables in your shell session (PowerShell) or use a local `.env` file with your values:

```powershell
$env:CANVAS_MONGODB_URI="mongodb+srv://..."
$env:CANVAS_GROQ_API_KEY="..."
$env:CANVAS_GROQ_MODEL="llama-3.1-8b-instant"
$env:CANVAS_TELEGRAM_BOT_USERNAME="mycanvas_saver_bot"
$env:CANVAS_TELEGRAM_BOT_TOKEN="..."
$env:CANVAS_WEBHOOK_VERIFY_TOKEN="..."
$env:CANVAS_WEBHOOK_APP_SECRET="..."
$env:CANVAS_UNSPLASH_ACCESS_KEY="..."
```

The backend reads these from the environment automatically via the placeholders in `application.properties`.

### 4.3 Frontend Local Config
The frontend also uses an environment variable for its API base URL:

```powershell
$env:VITE_API_BASE_URL="http://localhost:8080"
```

### 4.4 Git Versioning
- Local git repository is initialized on `main` branch.
- Remote linked to `https://github.com/DarkPegasus24/CANVAS.git`.
