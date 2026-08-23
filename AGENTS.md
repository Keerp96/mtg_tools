# AGENTS.md

This repository is a local-network MTG life tracker monorepo for a desktop host and mobile clients. AI agents should keep changes small, typed, and aligned with the project’s existing architecture.

## Mission

Build a Mythic Tools–style tracker that lets a desktop host display shared game state while nearby mobile devices connect over Wi‑Fi and control life totals, poison, commander damage, counters, and other companion data in real time.

## Repository map

- apps/desktop: Tauri desktop shell and host UI.
- apps/mobile-pwa: mobile-first React PWA used by players and spectators.
- packages/shared: canonical game state types, protocol contracts, and shared helpers.
- packages/ui: shared UI primitives and display components.
- server: WebSocket sync service for local-network state updates.
- data: cached Scryfall / rules data and local lookups.

## Working rules

- Prefer TypeScript across the frontend and shared packages.
- Keep state transitions and protocol logic in packages/shared rather than duplicating them in app code.
- Keep the desktop app authoritative and keep UI state updates consistent with the server.
- Prefer small, modular changes over broadly refactoring unrelated code.
- Avoid introducing new dependencies unless they are required for the feature or fix.
- Treat offline behavior as a first-class requirement: data caches should degrade gracefully when the network is unavailable.
- Keep the UI dark, high-contrast, and readable on large displays and mobile screens.

## Validation

Use the smallest relevant validation command before finishing:

- npm run build --workspace @mtg-tools/shared
- npm run build --workspace server
- npm run build --workspace apps/mobile-pwa
- npm run build --workspace apps/desktop

For local debugging, prefer these workflows:

- npm run dev:server
- npm run dev:desktop
- npm run dev:mobile

Do not run broad suites or full monorepo rebuilds unless the change specifically requires it.

## Project-specific conventions

- The desktop host is the source of truth for shared game state.
- Mobile clients should connect over the local network and sync via WebSocket events.
- Keep WebSocket payloads compact and messages consistent with shared protocol types.
- Centralize card/rule lookups around cached/local data with Scryfall as an online source.
- Preserve accessibility and interaction quality for touch devices and large display surfaces.

## Notes for AI-assisted work

- Read existing project docs before introducing new abstractions.
- Follow the monorepo structure and naming conventions already in place.
- When implementing features, prefer end-to-end local-network proof of concept work before polishing secondary features.
- Listen for existing state models and protocol names before inventing parallel ones.
