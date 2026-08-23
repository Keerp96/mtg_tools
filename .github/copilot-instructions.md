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

## Language-specific conventions

### TypeScript / React

- Prefer explicit props, plain functions, and typed state transitions.
- Keep shared logic and type definitions in packages/shared.
- Keep UI components small and composable; avoid app-specific logic in reusable components.
- Favor small helper functions and clear naming over deep abstraction.

### Tauri / desktop host

- Treat the desktop host as the source of truth for shared game state.
- Keep the Tauri shell thin; the primary app logic should stay in the web frontend and shared package.
- Do not introduce desktop-only state duplication when the shared package can model it.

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

## Test conventions

- Prefer build-time compilation checks when there is no existing automated test framework.
- Keep validation commands targeted to the workspace affected by the change.
- When adding logic, validate not just the package where it was introduced, but the adjacent host/mobile integration points if they share the same state model.

## Scope discipline

- Implement the working end-to-end proof of concept before expanding to secondary features.
- Stay focused on the core MTG tracker flow: host starts, mobile joins, life totals sync, basic counters work.
- Do not chase speculative architecture or large off-scope features before the base functionality is solid.
- When adding features, keep them modular and compatible with the existing real-time sync model.

## Maintenance matrix

| Change area | If you change this | Also review | Why it matters |
|-------------|-------------------|-------------|----------------|
| Shared state | packages/shared/** | server/**, apps/desktop/**, apps/mobile-pwa/** | Shared types drive the sync contract across clients |
| WebSocket protocol | server/** | packages/shared/**, apps/** | Socket payloads must stay consistent with client state |
| Desktop host UI | apps/desktop/** | packages/shared/**, packages/ui/** | Host state must stay authoritative and readable |
| Mobile controls | apps/mobile-pwa/** | packages/shared/**, packages/ui/** | Mobile flows must remain aligned with host state |
| Shared UI primitives | packages/ui/** | apps/** | Reusable UI updates can affect both clients |
| Local data/cache logic | data/** | packages/shared/**, apps/** | Caches and rules lookups must degrade gracefully offline |
| Build configuration | package.json, tsconfig*.json, tauri config | all workspace packages | Build setup changes can break multiple packages at once |

## Notes for future work

- Tauri packaging and native desktop integration should be added only after the WebSocket sync and React UI are stable.
- Move toward QR-code join discovery and optional mDNS once the base local-network flow is verified.
- Card search and rules support should build on cached data and remain responsive even without a live network connection.

## Documentation status

- README.md and ROADMAP.md are the primary project docs for onboarding and planning.
- Keep command examples and local network instructions in sync with the current dev scripts.
- Prefer the monorepo workspace commands over ad hoc manual scripts when making project changes.

<!-- mermaid-ai-skills:start -->
## Mermaid Diagrams

When the user asks to create, edit, or visualize a diagram, follow the
instructions in `.github/instructions/mermaid.instructions.md`.
<!-- mermaid-ai-skills:end -->
