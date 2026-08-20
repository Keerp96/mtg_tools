**Starter Prompt for Copilot / Coding Agent**

```
You are an expert full-stack engineer building a Mythic Tools–style Magic: The Gathering (MTG) life tracker desktop application with local-network mobile clients.

### Goal
Create a desktop host app that displays a large, shared life tracker on a PC screen. Players on the same local Wi-Fi network can connect from their mobile devices (via browser or PWA) to adjust life totals, commander damage, counters, etc. Both the desktop app and mobile clients must support card name search and relevant rules lookup.

### Core Requirements
- Desktop app runs as the authoritative host and shows a full-screen, high-contrast life tracker.
- Mobile clients connect over the local network and sync in real time.
- Card search + oracle text + official rulings + relevant Comprehensive Rules sections available on both desktop and mobile.
- Offline-friendly after initial data caching (Scryfall).
- Discovery via QR code + optional mDNS.
- Clean, modern UI inspired by Mythic Tools (large touch-friendly controls on mobile, big readable numbers on desktop).

### Recommended Tech Stack (follow closely unless a strong reason to deviate)
- Desktop shell: Tauri 2 (Rust + web frontend)
- Frontend (shared): React + TypeScript + Tailwind CSS + shadcn/ui
- Local server (inside desktop app): Axum (Rust) preferred, or Fastify if staying pure JS
- Real-time: WebSockets
- State: Zustand (or Redux Toolkit + Immer)
- Card data: Scryfall API + local SQLite/JSON cache
- Rules: Scryfall rulings + searchable local Comprehensive Rules text
- Mobile: Progressive Web App (same React codebase, responsive). Capacitor later if native packaging is needed.
- Storage: SQLite on desktop, IndexedDB on mobile
- Packaging: Tauri bundler

### Project Structure to Use
```
mtg-tracker/
├── apps/
│   ├── desktop/          # Tauri + React (host + big display)
│   └── mobile-pwa/       # Shared React codebase, mobile-optimized
├── packages/
│   ├── shared/           # Types, game state logic, Scryfall helpers, WebSocket protocol
│   └── ui/               # Shared UI components
├── server/               # Axum (or Node) server logic (can be embedded in desktop)
└── data/                 # Cached Scryfall data + Comprehensive Rules
```

### Key Features to Implement (in priority order)
1. Desktop host boots, starts local WebSocket + HTTP server, displays large life tracker UI.
2. Generate and show a QR code / local URL so mobiles can join.
3. Real-time multiplayer life tracking (life, commander damage, poison, energy, custom counters, player names, etc.).
4. Mobile PWA clients that connect, join as a player or spectator, and control the shared state.
5. Card search (fuzzy, type-ahead) using Scryfall with offline cache. Show oracle text, images, and rulings.
6. Rules lookup: surface relevant Comprehensive Rules sections for a given card or keyword.
7. Basic game management: add/remove players, reset game, save/load sessions.
8. Responsive, accessible, high-contrast UI.

### Technical Guidelines
- Prefer TypeScript everywhere on the frontend.
- Keep WebSocket messages small (state deltas only).
- Cache Scryfall data aggressively.
- Handle reconnection and temporary network drops gracefully.
- No cloud backend required — pure local network.
- Make the desktop view full-screen capable and optimized for large monitors / TVs.
- Code should be modular, well-typed, and easy to extend.

### First Tasks
1. Scaffold the monorepo with the structure above (Tauri desktop app + shared React packages).
2. Implement a minimal local WebSocket server that broadcasts a simple game state.
3. Build a basic desktop life tracker UI and a mobile join screen.
4. Add Scryfall card search (start with online, then add caching).

Start by creating the project scaffold and a working end-to-end “host starts → mobile joins → life total changes sync” proof of concept. Ask clarifying questions only when a decision would significantly affect architecture. Prefer working, clean code over premature optimization.

Begin now.
```