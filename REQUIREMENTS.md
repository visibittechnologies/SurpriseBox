# SurpriseBox — Product Requirements & Scalable Architecture

## 1. Product Vision
**SurpriseBox** is a lightweight, fast, end-to-end encrypted (E2EE) viral P2P sharing game.  
A user creates a **Box** containing anything (gift, card, text message, audio/song, video, etc.) and shares it with someone. Each recipient adds their own item/reply and forwards the box. The box stays **locked & secret** until **12 unique participants** have joined the queue. Once the 12th unique user participates:
1. The box **unlocks** for all 12 participants.
2. All 12 items are revealed in a **shuffled order** (anonymous indexing) so participants can scroll/swipe (vertical or horizontal) and **guess** who sent what.
3. A **new box/queue** is automatically spawned so the viral chain continues seamlessly across social media.

---

## 2. Core Functional Requirements (Phase 1: P2P Focus)

### 2.1 Authentication
- **Google Sign-In (OAuth 2.0 / OIDC)** only for fast, frictionless onboarding.
- Unique user identity (`google_sub` / `user_id`) prevents duplicate entries in the same 12-person queue.

### 2.2 Queue & Box Mechanics
- **Queue Capacity:** Strictly **12 unique users** per box (`UNIQUE(box_id, user_id)`).
- **No Duplicates:** If a user who already participated in a box tries to join again, they are routed to a new/next box or shown their existing status.
- **Secret Lock:** Before 12/12 participants, no one can view the contents of the box (enforced both by server state and cryptographic key release).
- **Shuffled Indexing:** On unlock (12/12), items are assigned a cryptographically random display order (`shuffle_index` 1–12) without exposing `sender_id` in the payload.
- **Auto-Chain (Viral Loop):** When a box hits 12/12, the system automatically creates a fresh box/queue link for the next wave of sharing.
- **Viewer UX:** Smooth card/story-style viewer with **Top/Bottom** and **Left/Right** swipe/scroll navigation.

### 2.3 Supported Media & Content
- Text messages, greeting cards, gift links, audio/songs, short videos, images.
- Lightweight client-side compression before encryption & upload.

---

## 3. Security & End-to-End Encryption (E2EE) Architecture

To keep the app **lightweight, fast, and truly E2EE**:
1. **Client-Side Encryption (Web Crypto API / libsodium):**
   - Each Box has a symmetric **Box Content Key (AES-256-GCM)**.
   - Media/text is encrypted **on the client device** before uploading to the server/object storage.
   - The server **never** sees plaintext messages or media.
2. **Threshold Key Release (12/12 Unlock):**
   - Each participant's client generates an asymmetric keypair (e.g., X25519 / ECDH).
   - When the 12th unique user joins, the Box Key is wrapped/distributed only to the 12 verified participants' public keys—ensuring nobody can decrypt early.
3. **Transport & API Security:**
   - HTTPS/TLS 1.3 everywhere, JWT/Session tokens with short expiry, strict CORS, rate limiting, and signed upload URLs for media.

---

## 4. Recommended Tech Stack (Aligned with Your Preferences)

| Layer | Technology | Why |
| :--- | :--- | :--- |
| **Backend (MVC + API)** | **ASP.NET Core MVC / Laravel / Express MVC** (or **Node.js MVC**) | Clean separation of Models, Views, Controllers; easy to expose REST/JSON APIs for both Web and Mobile Apps. |
| **Architecture Rule** | **100% Client-Side + Minimal Server** | Server only serves Razor views, verifies Google OAuth tokens, and relays stateless **SignalR / WebSocket** live broadcasts (`BoxProgressUpdated`, `BoxUnlocked`). Zero user PII stored on server. |
| **Client Storage** | **IndexedDB (`SurpriseBoxDB`)** | Stores 12-slot boxes, encrypted media/contributions (audio, video, images, text), and anonymous `anonId` strictly on the client device. |
| **Web Frontend** | **HTML5 + Tailwind CSS + Vanilla JS + jQuery** | Ultra-lightweight, fast load times, zero heavy framework overhead, great for viral social media links. |
| **Media Storage** | **S3-Compatible Object Storage** (AWS S3 / Cloudflare R2) | Stores encrypted media blobs cheaply; served via CDN with signed URLs. |
| **Caching / Queue** | **Redis** | Fast atomic counters (`1/12` → `12/12`), rate limiting, and real-time unlock notifications. |
| **Mobile Apps (Phase 2)** | **Capacitor / PWA** (fastest) or **React Native / Flutter** | Reuses the exact same MVC REST APIs and E2EE logic. |

---

## 5. Web First vs. Apps First?

**Recommendation: Build Web First, then Mobile Apps.**  
Viral links shared on WhatsApp, Instagram, and X/Twitter **must open instantly in a browser** without forcing users to download an app first. Once the web viral loop works, wrap or build native apps using the same MVC backend APIs.

---

## 6. Phase-Wise Working Plan

### Phase 1: Deep Analysis, Q&A, Requirements Gathering & Strategy (Current Phase)
- Deep-dive into every edge case (e.g., what happens if a box never reaches 12, duplicate user handling, media size limits, anonymous shuffle rules).
- Interactive Q&A to finalize product decisions (MVC framework choice, SQL engine, media types, expiry rules).
- Finalize security & E2EE strategy (key generation, 12/12 threshold unlock).
- Lock down the complete **Working Plan** and **SRS (Software Requirements Specification)**.

### Phase 2: Design Only
- **UI/UX Design:** Wireframes & responsive Tailwind CSS mockups for:
  - Google Sign-In screen
  - Create Box & Media Upload screen
  - Locked Queue screen (`X/12` progress + Share link)
  - Unlocked Shuffled Reveal Viewer (Top/Bottom & Left/Right swipe/scroll)
- **Database Design:** Exact SQL ER diagram & table schemas (`users`, `boxes`, `box_participants`, `box_items`).
- **System & API Design:** MVC routes, REST API contracts (for Web + future Mobile Apps), and E2EE sequence diagrams.

### Phase 3: Development
- **Step 3.1 (Web MVP):** MVC Backend + SQL Database + Google OAuth 2.0 + Tailwind/JS/jQuery Frontend + Client-Side E2EE.
- **Step 3.2 (Viral & Media Engine):** 12-unique-user atomic lock, auto-spawn new box, S3/R2 encrypted media upload, and shuffled reveal viewer.
- **Step 3.3 (Scale & Mobile Apps):** Redis caching/counters, performance tuning, and Mobile Apps (PWA/Capacitor or Flutter/React Native) using the same MVC APIs.
