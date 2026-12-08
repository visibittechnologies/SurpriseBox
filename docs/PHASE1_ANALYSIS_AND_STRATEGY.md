# Phase 1: Deep Analysis & Strategy — SurpriseBox

## 1. Core State Machine (Queue & Viral Loop)

Every **Box** has a strict lifecycle:
1. **`ACTIVE` (1 to 11 unique participants):**
   - Created by User 1 with their encrypted item.
   - Shareable link generated: `https://yourdomain.com/b/{box_code}`.
   - Each new unique Google-authenticated user (`user_id`) adds 1 encrypted item and increments `participant_count`.
   - Contents remain **locked** (no one can view or decrypt any item).
2. **`UNLOCKED` (12/12 unique participants):**
   - Triggered atomically when the **12th unique user** submits their item.
   - Server assigns a cryptographically random `shuffle_index` (`1..12`) to all 12 items, stripping `sender_id` from the reveal payload.
   - Box Key is released/unwrapped for all 12 participants.
   - **Auto-Spawn:** Server immediately creates a fresh `ACTIVE` Box (`parent_box_id = current_box_id`) and gives the 12th user (and others) a new shareable link to continue the viral chain.
3. **`EXPIRED` (Incomplete after 7–30 days):**
   - If a box does not reach `12/12` within the configured TTL (e.g., 14 days), a background job marks it `EXPIRED` and purges its encrypted blobs from storage.

---

## 2. Edge-Case Analysis & Solutions

| Edge Case | Risk | Solution |
| :--- | :--- | :--- |
| **Same user joins twice** | Breaks 12-unique-user rule | Enforce `UNIQUE(box_id, user_id)` in SQL Server. If already joined, show their current `X/12` status + a button to start/share a new box. |
| **12th user race condition** (2 users submit at `11/12` simultaneously) | 13 users in one box or double-unlock | Wrap join + count check in a SQL Server transaction with `UPDLOCK, HOLDLOCK` on the `Boxes` row. The 12th succeeds; the 13th is automatically routed to the newly spawned box. |
| **Large video/audio uploads** | Slow mobile experience, high storage cost | Client-side compression/validation before encryption: max **15–25 MB** per item. Upload directly to S3/R2 via **Pre-signed URL** (never through the MVC server's memory). |
| **User clears browser / switches device** | Loses E2EE private key | Derive or wrap the user's keypair with a passphrase/PIN or store encrypted key backup tied to their Google account, so they can still decrypt unlocked boxes on any device (Web or Capacitor). |
| **Abuse / Spam** | Malicious links or oversized payloads | Google OAuth required + rate limiting per `user_id` and IP + strict MIME-type & size checks on pre-signed URLs. |

---

## 3. Architecture Strategy (ASP.NET MVC .NET Framework + Capacitor)

Since your project is already in **ASP.NET MVC (.NET Framework)**:
- **Hybrid MVC + WebAPI Pattern:**
  - `Controllers/` serve lightweight **Razor Views** styled with **Tailwind CSS** + **jQuery** for instant browser loading on social media clicks.
  - `ApiControllers/` (or JSON-returning MVC actions) expose clean REST endpoints (`/api/boxes/...`) with **JWT / Cookie Auth** so the **Capacitor** Android/iOS app can consume the exact same backend.
- **SQL Server:**
  - Handles all relational state, `UNIQUE(box_id, user_id)` constraints, and `UPDLOCK` transactions.
- **Object Storage (S3 / Cloudflare R2):**
  - Stores encrypted media blobs (`AES-256-GCM` ciphertext).

---

## 4. Phase 1 Sign-Off Checklist
- [x] P2P-only scope confirmed (no group infra).
- [x] Google OAuth 2.0 login confirmed.
- [x] ASP.NET MVC (.NET Framework) + SQL Server + Tailwind + JS/jQuery confirmed.
- [x] Web-first → Capacitor mobile apps confirmed.
- [x] No participant list / guessing UI on unlock confirmed.
- [x] Edge cases & E2EE strategy documented.
