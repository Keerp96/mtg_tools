# AGENTS.md

This repository is a local-network MTG life tracker monorepo for a desktop host and mobile clients. AI agents should keep changes small, typed, and aligned with the project’s existing architecture.

## Mission

Build a Mythic Tools–style tracker that lets a desktop host display shared game state while nearby mobile devices connect over Wi‑Fi and control life totals, poison, commander damage, counters, and other companion data in real time.

## Repository structure

- apps/desktop: Tauri desktop shell and host UI.
- apps/mobile-pwa: mobile-first React PWA used by players and spectators.
- packages/shared: canonical game state types, protocol contracts, and shared helpers.
- packages/ui: shared React components and visual primitives.
- server: WebSocket sync service for local-network state updates.
- data: cached Scryfall and rules data.
- README.md: quick start and app workflow.
- ROADMAP.md: near-term product and architecture notes.

## Tech stack

- TypeScript across the monorepo, especially shared logic and UI code.
- Vite for the desktop and mobile frontends.
- React 18 for hosted and mobile interfaces.
- Tauri for the desktop host package.
- WebSocket-based synchronization through the server package.
- npm workspaces for package coordination.

## Build and run

Use the smallest relevant validation command before finishing:

- npm run build --workspace @mtg-tools/shared
- npm run build --workspace server
- npm run build --workspace apps/mobile-pwa
- npm run build --workspace apps/desktop

For local debugging, prefer these workflows:

- npm run dev:server
- npm run dev:desktop
- npm run dev:desktop-tauri
- npm run dev:mobile

Do not run broad suites or full monorepo rebuilds unless the change specifically requires it.

## Testing

- There is no dedicated automated test suite in the repo yet; prefer build verification for targeted changes.
- If a feature adds new logic, validate the affected package(s) with the smallest build command that exercises the changed code.
- Prefer deterministic, type-safe tests or lightweight checks over broad end-to-end runs during early proof-of-concept work.

## Key patterns and conventions

- Keep game state and protocol logic in packages/shared instead of duplicating it across apps.
- Keep the desktop app authoritative and keep UI state updates consistent with the server.
- Keep WebSocket payloads compact and messages aligned with shared types.
- Prefer clear, typed state transitions over clever abstractions.
- Treat offline behavior as a first-class requirement and let cached card/rule data degrade gracefully.
- Keep the UI dark, high-contrast, and readable on large displays and mobile screens.

## CI/CD

- GitHub Actions is used for CI and setup validation when configured in .github/workflows.
- The repo is local-network-first; the main validation path is build checks rather than cloud-only tests.
- Keep workflow steps close to the actual stack: install dependencies, set up Node, install the Rust toolchain for Tauri, then run the relevant package builds.

## Adding a new feature or module

- Start by checking the existing shared types and protocol contracts in packages/shared before adding new state.
- If the feature touches a shared game concept, update the shared model first and then wire the UI/server integration around it.
- Validate both the host and mobile flows after the shared logic changes so desktop and client behavior stay aligned.
- Prefer one registration or state transition path rather than branching logic across the app codebase.

## Screen size / responsive rules

- Desktop host should prioritize full-screen readability and large, high-contrast counters.
- Mobile controls should use large targets, minimal friction, and clear status feedback.
- Keep actions touch-friendly and avoid hidden controls or small text on mobile.

## Common pitfalls

- Avoid creating parallel state models in the desktop and mobile apps.
- Avoid network assumptions that break on reconnects or temporary Wi‑Fi instability.
- Avoid adding new dependencies without checking whether the shared logic already supports the feature.
- Avoid broad refactors unless the task is specifically about keeping the architecture consistent.

## Documentation status

- Project documentation is intentionally lightweight but present: README.md, ROADMAP.md, and data/README.md.
- Keep documentation in sync with any changes to the architecture, local-network flow, or build steps.
- Use AGENTS.md and .github/copilot-instructions.md as the repo-level source of truth for AI-assisted contributions.

## Notes for AI-assisted work

- Read existing project docs before introducing new abstractions.
- Follow the monorepo structure and naming conventions already in place.
- When implementing features, prefer end-to-end local-network proof of concept work before polishing secondary features.
- Listen for existing state models and protocol names before inventing parallel ones.
