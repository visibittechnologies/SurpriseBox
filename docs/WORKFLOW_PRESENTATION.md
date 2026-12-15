# SurpriseBox — Project Review & Architecture Presentation

## 1. Executive Summary
**SurpriseBox** is a **Zero-Knowledge, Zero-PII, 12-Participant Anonymous Sharing Platform**. Friends create a mystery box, share a secret link, and once **12 unique participants** contribute, the box unlocks and reveals all 12 surprises in a **shuffled, anonymous** order. After each participant views the reveal once, the link and local key **auto-expire** for that user.

```mermaid
flowchart LR
    A["Creator: Google Login"] --> B["Create Box + AES-256-GCM Encrypt"]
    B --> C["Share Link (?box=...#key=...)"]
    C --> D["11 Friends Join & Add Encrypted Secrets"]
    D --> E["SignalR Live X/12 Broadcast"]
    E --> F["12/12 Atomic DB Lock -> UNLOCKED"]
    F --> G["Shuffled Reveal (ORDER BY NEWID)"]
    G --> H["Per-User 1-Time View -> Auto-Expire & Purge"]
```

---

## 2. Dynamic Features Implemented (End-to-End)

| Module | Dynamic Behaviour Implemented | Key Files |
|---|---|---|
| **Authentication & Return-URL Flow** | Google Identity Services (OAuth2) login including Incognito popup support; preserves `?returnUrl=...#key=...` across login redirects so invite links land directly on the target box. | `Controllers/AccountController.cs`, `Views/Account/Index.cshtml`, `Controllers/HomeController.cs` |
| **Box Creation & Secret Link** | 5 content tabs (Text, Image, Video, Audio, Link), 25 MB validation, unique `SB-XXXXXX` code + unique 256-bit AES key per box, Copy Link / WhatsApp / Web Share API. | `Views/Home/CreateSurpriBox.cshtml`, `Scripts/surprisebox-client.js` |
| **Invite Claim & Contribution** | Dynamically loads `X / 12 Filled`, `Vault Slot #N`, `Available` / `Contributed ✓` status; blocks duplicate entries per user (`UNIQUE(box_id, anon_hash)`); submits encrypted contribution to `/Home/JoinBox`. | `Views/Home/IncomingSurprisesBox.cshtml`, `Views/Home/AddContribution.cshtml` |
| **Live 12-Box Dashboard** | Merges server truth (`/Home/GetMyBoxes`) with local IndexedDB `#key=`s; multi-box switcher pills; dynamic 12 Vault Slots (`Anonymous` filled + `Invite` copy buttons); dynamic `Reply to Pending` modal; SignalR + IndexedDB auto-sync. | `Views/Home/Userdashboards.cshtml` |
| **Real-Time SignalR Updates** | Stateless hub groups per `boxCode`; broadcasts `boxProgressUpdated(boxCode, count)` and `boxUnlocked(boxCode)` so all open dashboards update `X / 12` live without refresh. | `Hubs/SurpriseBoxHub.cs`, `Startup.cs` |
| **12/12 Shuffled Swipe Reveal** | Atomic `UPDLOCK, HOLDLOCK` transaction unlocks at 12/12; `ORDER BY NEWID()` shuffles items; browser decrypts with `#key=` and renders swipeable cards with Prev / Next / Keyboard Arrow controls. | `Views/Home/UnlockAnimation.cshtml`, `Doc/Procedure/proc_box_manager.sql` |
| **Per-User 1-Time View & Auto-Expiry** | Tracks `has_viewed` per participant; expires & purges local IndexedDB `aesKey`/`items` immediately after 1st view; expires & purges server ciphertext once all 12 view (plus 14-day `expires_at` TTL); clear **Expired** UI across all views. | `Doc/Table/tbl_box_participants.sql`, `Doc/Procedure/proc_box_manager.sql` |

---

## 3. Privacy & User-Data Protection Architecture (How User Identity & Data Stay Hidden)

> [!IMPORTANT]
> **Zero-PII Guarantee**: The SQL Server database stores **zero Personal Identifiable Information** — no names, no emails, no phone numbers, no profile photos, and no IP addresses.

1. **One-Way Anonymous Identity (`SHA-256` Hash)**
   - On Google Login, `AccountController.GoogleLogin` computes `SHA-256(google_sub)` (`AnonSeed`) and saves only that irreversible 64-character hex hash in `Doc/Table/tbl_user.sql`.
   - Display name, email, and avatar exist **only in ASP.NET `Session`** for the user's own UI header and are never persisted to the database.
   - Client-side deduplication hashes `anonSeed + "_" + boxCode` with `SHA-256` in browser memory.

2. **Client-Side End-to-End Encryption (`Web Crypto API — AES-256-GCM`)**
   - Every box generates its own random **256-bit AES-GCM key** (`generateBoxKey()`) inside the user's browser.
   - All secrets are encrypted **before** leaving the browser (`encryptPayload()`); SQL Server (`tbl_box_participants`) stores only opaque Base64 ciphertext (`encrypted_ref`) and a random 12-byte `iv`.

3. **Zero-Knowledge Key Sharing (`#key=` URL Fragment)**
   - The AES key is placed in the URL **fragment** (`?box=SB-XXXXXX#key=...`). Per HTTP specification, URL fragments (`#...`) are **never transmitted to the web server** — meaning the server cannot decrypt user secrets even if inspected.

4. **Server-Side Anonymized Shuffling (`ORDER BY NEWID()`)**
   - When unlocked at `12 / 12`, `proc_box_manager (@flag = 3)` returns only `{ item_type, encrypted_ref, iv }` in **random order** (`ORDER BY NEWID()`), stripping `anon_hash` and `slot_order`. Neither the creator nor any participant can tell who sent which surprise.

5. **One-Time View & Zero-Trace Cleanup**
   - Once a user opens `UnlockAnimation`, `MarkBoxViewed` (`@flag = 5`) records `has_viewed = 1` for that user, and `purgeBoxData()` deletes the `aesKey` and `items` from their browser's IndexedDB.
   - Once all 12 participants view (or after 14 days via `expires_at`), the box status becomes `EXPIRED` and `encrypted_ref` / `iv` are wiped from SQL Server.

---

## 4. Services, Frameworks & Technologies Used

| Layer | Service / Technology | Role in SurpriseBox |
|---|---|---|
| **Authentication** | **Google Identity Services (GIS) & `Google.Apis.Auth`** | Verifies Google ID tokens securely without storing passwords or PII. |
| **Client Cryptography** | **Browser Web Crypto API (`crypto.subtle`)** | In-browser `AES-256-GCM` encryption/decryption and `SHA-256` hashing. |
| **Client Storage** | **IndexedDB (`SurpriseBoxDB`)** | Local browser storage for `boxes` (`aesKey`, `count`, `status`), `items`, and `identity`. |
| **Real-Time Messaging** | **Microsoft ASP.NET SignalR (OWIN)** | Stateless `SurpriseBoxHub` for live `X / 12` progress and `12 / 12` unlock broadcasts. |
| **Backend Framework** | **ASP.NET MVC (.NET Framework 4.8.1)** | `AccountController`, `HomeController`, BAL (`Account`, `BoxManager`), DAL (`MySqlHelper`). |
| **Database** | **Microsoft SQL Server (LocalDB)** | Zero-PII relational tables (`tbl_user`, `tbl_boxes`, `tbl_box_participants`) & flag-based stored procedures (`proc_save_anon_user`, `proc_box_manager`) with `UPDLOCK, HOLDLOCK` concurrency control. |
| **Frontend UI** | **Tailwind CSS, jQuery 3.7.0, Material Symbols** | Mobile-first 390px responsive UI with swipeable reveal cards and modal sheets. |

---

## 5. Pending Roadmap (Next Phase)
- **Full Media Blob Storage (Google Drive API)**: Store encrypted large image/audio/video blobs (up to 25 MB) via `driveFileId` instead of filename-only metadata.
- **Production Deployment (`https://mysteryboxes.me`)**: IIS hosting, production SQL connection string, and live OAuth verification.
- **Capacitor Mobile App & Push Notifications**: Android/iOS packaging and unlock notifications.

---

## 6. Developer Guide: How AES-256-GCM E2EE Works in SurpriseBox

### 1. E2EE (End-to-End Encryption) Kya Hota Hai?
- **Normal App:** Photo/text server par plain format me jata hai, jise server/admin dekh sakta hai.
- **SurpriseBox (E2EE):** Photo/text **sender ke browser me hi encrypt (lock)** hota hai aur **receiver ke browser me hi decrypt (unlock)** hota hai. SQL Server aur Google Drive par sirf encrypted `.enc` bytes jate hain — server ya Drive kabhi original content nahi dekh sakte.

### 2. AES-256-GCM Breakdown
1. **AES (Advanced Encryption Standard):** Industry-standard symmetric encryption algorithm.
2. **256 (Key Size):** Har box ke liye **256-bit (32-byte)** ki random `aesKey` banti hai, jise brute-force karna practically impossible hai.
3. **GCM (Galois/Counter Mode):** Confidentiality + Tamper-Proof Integrity dono deta hai. Agar Google Drive ya DB me `.enc` file ka 1 byte bhi modify ho jaye, to decrypt fail ho jata hai.

### 3. `IV` (Initialization Vector)
- Har encryption par browser ek **naya random 12-byte `iv`** generate karta hai, taaki same message bhi har baar alag ciphertext banaye.

### 4. Step-by-Step Flow in SurpriseBox
1. **Create:** Browser `crypto.subtle.generateKey` se random `aesKey` banata hai.
2. **Encrypt:** `crypto.subtle.encrypt({ name: "AES-GCM", iv }, aesKey, data)` se text/media lock hota hai.
3. **Upload:** Encrypted `.enc` blob **Google Drive** (`SurpriseBox-Media/`) me aur `iv` **SQL Server** (`tbl_media_blobs`) me save hota hai. `aesKey` sirf URL fragment (`#key=...`) me rehta hai (server par kabhi nahi jata).
4. **Decrypt (12/12 Unlock):** Receiver ka browser Drive se `.enc` file fetch karke `#key=` aur `iv` ke saath `crypto.subtle.decrypt(...)` chalata hai aur original media/text render karta hai.

---

## 7. Completed Updates & Architecture Q&A (Dec 10, 2026)

### ✅ Completed Improvements
- **"Claim this box" (1-User-Per-Link):** Renamed `"Add My Secret & Claim Box"` → `"Claim this box"` (`proc_box_manager @flag = 8`, `HomeController.ClaimBox`); blocks a 2nd user with `"Already Claimed"`.
- **Optional Reply + Skip:** After claiming, Receiver gets `"Add My Secret"` (updates `'claimed'` row in `@flag = 2`) and `"Skip & Go to Dashboard"`.
- **Image/Video Caption + Validation:** Added resizable `<textarea>` (`resize-y`) for captions (`200` chars) and secret messages (`280` chars) with client + server (`encryptedRef.Length <= 2048`) validation.
- **P2P UI & Live SignalR:** Updated `Userdashboards` (`Inbox Boxes` / `Outbox Boxes`) and `IncomingSurprisesBox` copy; added `boxClaimed` SignalR broadcast and live `renderActiveTab()` on `boxProgressUpdated`.

### 💡 Key Architecture Q&A
- **Q: Link ke saath kya-kya info jati hai? Kya message/media URL me travel karta hai?**  
  **A:** Nahi, message/media kabhi URL me travel nahi karta. Link me sirf `?box=SB-XXXXXX` (server lookup) aur `#key=...` (256-bit AES key, jo server par kabhi nahi jati) hota hai.
- **Q: Agar kisi ko `#key=` mil jaye to kya wo `LOCKED` box decrypt kar sakta hai?**  
  **A:** Nahi. Jab tak `status = 'UNLOCKED'` nahi hota, server (`@flag = 3`) `encrypted_ref` aur `iv` return hi nahi karta.
- **Q: Kisi box ko decrypt karne ke liye kya-kya chahiye?**  
  **A:** 3 cheezein: `aesKey` (`#key=`), `encrypted_ref` (ciphertext), aur `iv` (12-byte IV). `boxCode` server se `encrypted_ref` aur `iv` lane ke liye zaroori hai.
- **Q: `participant_count` aur 12-Box Inbox count kaise kaam karte hain?**  
  **A:** `participant_count` box create par `1` hota hai, Claim (`@flag = 8`) par `1` hi rehta hai, aur `"Add My Secret"` (`@flag = 2`) par `2` + `has_replied = 1` hota hai. Inbox count (`X / 12`) user ke claimed boxes + replied outbox boxes se calculate hota hai.
- **Q: Kya Receiver ke IndexedDB me bhi box save hota hai?**  
  **A:** Haan, link open karte hi `boxCode` aur `aesKey` Receiver ke local `SurpriseBoxDB` me save ho jate hain, aur 1-time view ke baad purge ho jate hain.


---

## 8. Latest Updates & Workflows (Dec 14–15, 2026)

### ✅ Recent Commits & Enhancements
- **Inbox Queue Logic (`ca773d9`):** Har inbox queue me maximum **12 unique boxes** hote hain; **Shuffle & Open All** par sirf current active 12 boxes open hote hain (`inbox_state = 'ACTIVE'`, `has_viewed = 0`).
- **12-Box Opening Fix (`c6bf91a`):** `UnlockAnimation` par sabhi 12 unlocked boxes sahi se load aur render hote hain; `QUEUED` boxes premature view/expire nahi hote.
- **Media, Audio & Link Fixes (`2fdbeaa`):** Create aur Reply dono flows me **Image**, **Video**, **Audio**, aur **Link** encryption, Google Drive upload, aur decryption/playback end-to-end fixed.
- **Descriptive Flags & Single-Line Comments (`87e02e9`):** Stored procedures, `.cs` controllers, `.js`, aur `.cshtml` files me descriptive flag names aur single-line comments add kiye gaye.
- **Closed-Browser Push Trigger (`246c93b`):** In-app notifications, SignalR, aur server-side FCM/push trigger implemented.
- **Common Global Loader (`9cabaa1`):** `Views/Shared/_Layout.cshtml` me `Content/loader/Loader.css` ke saath `window.showLoader(message)` aur `window.hideLoader()` add karke **Create Box**, **Media Upload**, **Reply**, **Claim**, aur **Shuffle & Open All** par wire kiya gaya.
