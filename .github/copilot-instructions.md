# Copilot Instructions for MTG Tracker

## Project goal

Build a Mythic Tools–style local-network MTG life tracker for desktop and mobile clients. The desktop app is the authoritative host, while mobile devices connect over the same Wi‑Fi network to control shared game state in real time.

## Product expectations

- Desktop host shows a full-screen, high-contrast life tracker optimized for large screens and TVs.
- Mobile clients connect via browser or PWA on the same local network and act as player or spectator controls.
- Shared state includes life totals, poison counters, commander damage, energy, custom counters, turn tracking, and simple game metadata.
- Game rules and card lookups are available through Scryfall-derived card data and local rule text when possible.
- The app should be usable offline after initial data cache and should handle temporary disconnections gracefully.

## Architecture

- Preferred structure:
  - apps/desktop: Tauri host shell + React frontend
  - apps/mobile-pwa: mobile-optimized React frontend
  - packages/shared: types, game logic, protocol definitions, helpers
  - packages/ui: shared React components
  - server: local WebSocket host / sync service
  - data: cached Scryfall and rules data
- Keep the local server and app state logic simple and typed.
- Prefer TypeScript across the frontend and shared packages.
- Use WebSockets for state synchronization and keep messages compact.
- Use a shared library for state transitions and protocol contracts so desktop and mobile stay aligned.

## Coding guidelines

- Prefer clear, modular code over clever abstractions.
- Do not duplicate state logic across apps; centralize it in packages/shared.
- Keep component props and state transitions explicit and typed.
- Follow existing project conventions for naming, file layout, and consistent folder structure.
- Keep UI styles consistent with a modern dark high-contrast design inspired by Mythic Tools.
- Mobile interfaces should be touch-friendly, large, and readable.
- Desktop UI should prioritize readability and large display surfaces.

## Data and offline behavior

- Treat Scryfall as an online source with local cache fallback.
- Cache card metadata, rulings, and rules lookups locally to support offline scenarios after first access.
- Keep card search fuzzy and lightweight; use debounce and local indexed caches when appropriate.
- Build around local-network-only operation with no mandatory cloud dependency.

## Reliability and UX

- Handle reconnects, failed WebSocket connections, and stale state gracefully.
- Avoid fragile assumptions about network conditions or exact client timing.
- Ensure the interface receives clear status feedback when disconnected or reconnecting.
- Prefer accessible controls and readable contrast; improve usability over ornamental complexity.

## Validation

- Run the smallest relevant validation command for the change before finishing.
- For frontend or shared-library changes, prefer targeted builds or a focused validation command over broad suites.
- Keep the project compiling without requiring unrelated refactors.
- Do not add unnecessary dependencies or frameworks unless they are materially required for the feature being implemented.

## Scope discipline

- Implement the working end-to-end proof of concept before expanding to secondary features.
- Stay focused on the core MTG tracker flow: host starts, mobile joins, life totals sync, basic counters work.
- Do not chase speculative architecture or large off-scope features before the base functionality is solid.
- When adding features, keep them modular and compatible with the existing real-time sync model.

## Notes for future work

- Tauri packaging and native desktop integration should be added only after the WebSocket sync and React UI are stable.
- Move toward QR-code join discovery and optional mDNS once the base local-network flow is verified.
- Card search and rules support should build on cached data and remain responsive even without a live network connection.
