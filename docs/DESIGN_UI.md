# Phase 2: Static Frontend Design Spec (Tailwind CSS + jQuery)

## 1. Design System (Mobile-First & Viral Ready)
- **Theme:** Modern dark/glassmorphism or vibrant gradient cards (fast, lightweight, zero heavy assets).
- **CSS:** Tailwind CSS (via CDN for rapid Phase 2 static design, local build in Phase 3).
- **Interactivity:** jQuery `3.7.0` + Vanilla JS for smooth swipe/scroll (Top/Bottom & Left/Right) and micro-animations.
- **Capacitor Ready:** Safe-area padding, touch-friendly tap targets (`min-h-[44px]`), `100dvh` full-screen mobile layout.

---

## 2. Screen-by-Screen Static Design Map

| Existing View | Purpose in SurpriseBox | Key UI Elements |
| :--- | :--- | :--- |
| `Views/Shared/_Layout.cshtml` | App Shell | Mobile-first viewport, Tailwind CDN, jQuery, bottom/top nav bar |
| `Views/Account/Login.cshtml` | Google Sign-In | Hero branding, "Continue with Google" button, E2EE trust badge |
| `Views/Home/Userdashboards.cshtml` | Home Hub | Active Boxes (`X/12` progress bars), Unlocked Boxes, "Create New Box" CTA |
| `Views/Home/CreateSurpriBox.cshtml` | Create Box | Content type selector (Text, Card, Audio, Video, Gift), E2EE lock indicator, Generate Share Link |
| `Views/Home/IncomingSurprisesBox.cshtml` | Shared Link Landing | Locked state (`X/12` joined), "Add Your Surprise to Unlock" CTA |
| `Views/Home/AddContribution.cshtml` | Reply / Contribute | Add your own encrypted item to the queue & auto-forward share sheet |
| `Views/Home/UnlockAnimation.cshtml` | 12/12 Shuffled Reveal | Box open animation + **Top/Bottom & Left/Right** swipeable anonymous cards + "Start Next Box" CTA |
