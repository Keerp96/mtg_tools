# MTG Tracker Roadmap

This roadmap tracks the implemented baseline and the next planned milestones for the Mythic Tools–style MTG life tracker.

## Status legend

- [x] Implemented
- [ ] Planned
- [~] In progress

## Phase 1 — Foundation and proof of concept

- [x] Scaffold monorepo structure for desktop app, mobile PWA, shared packages, UI package, server, and data directory
- [x] Create shared TypeScript types and state helpers for players, counters, life totals, and game state
- [x] Set up a local WebSocket server that serves a default game state
- [x] Build a desktop host screen with large life tracker cards and counter controls
- [x] Build a mobile PWA interface for joining and updating player state
- [x] Verify end-to-end host → mobile join → life total sync flow

## Phase 2 — Game flow and usability

### Phase 2A — Roster and player management

- [x] Add dynamic roster management: add and remove players from the active match
- [x] Add host-side roster controls for player creation and deletion
- [x] Allow players to rename themselves from the mobile client
- [x] Allow the host to rename players from the desktop client
- [x] Add seat assignment or stable player ordering so the board layout remains consistent
- [x] Allow default life values to be configured per player or per match
- [x] Add a clean player selector for mobile users so they can switch between active seats

### Phase 2B — Match metadata and board controls

- [x] Add a match name field and persist it with the game state
- [x] Add a global reset action that restores players to default life totals and zero counters
- [x] Add a per-player reset button for life, poison, and counters
- [x] Add basic turn tracking with a visible turn counter and active player indicator
- [x] Add round or phase metadata if needed for commander or multiplayer tables
- [x] Add confirmation dialogs for destructive reset actions to avoid accidental wipeouts

### Phase 2C — Commander damage and multi-opponent tracking

- [x] Add commander damage state to the shared game model
- [x] Support per-opponent damage totals for each player
- [x] Add quick increment/decrement controls for +1/-1 commander damage on the host display
- [x] Add a compact mobile commander-damage panel for the selected player
- [x] Add a clean summary view that shows total damage from each opponent per player
- [x] Ensure commander damage survives roster edits and match resets as expected

### Phase 2D — Session persistence and match save/load

- [x] Add a local session snapshot format for match state
- [x] Add save-current-match actions on desktop and mobile
- [x] Add load-last-session support for quick resume
- [x] Persist snapshots in local desktop storage (browser localStorage for the current local-first implementation)
- [x] Add mobile persistence via browser storage or IndexedDB
- [x] Add autosave for active matches to reduce data loss from refreshes or disconnects

### Phase 2E — UX and resilience

- [x] Improve mobile touch targets and spacing for counters and numeric controls
- [x] Improve host layout clarity by separating player cards, match controls, and status panels
- [x] Add explicit connection status banners for connected, reconnecting, and disconnected states
- [x] Add reconnect retry logic with graceful recovery when the WebSocket drops temporarily
- [x] Ensure stale or partially received updates do not leave the UI in a confusing state
- [x] Improve accessibility with stronger contrast, readable sizing, and clear labels for controls

### Phase 2F — Recommended implementation order

- [x] 2.1: Add roster management + rename support
- [x] 2.2: Add reset controls and turn metadata
- [x] 2.3: Add commander damage tracking
- [x] 2.4: Add save/load session persistence
- [x] 2.5: Add reconnect UX and final polish

### Phase 2G — Acceptance criteria for completion

- [x] Host and mobile clients can create, rename, and remove players during an active match
- [x] Match metadata, turn count, and reset actions work reliably from the host
- [x] Life totals, poison, counters, and commander damage stay synchronized across devices
- [x] Saved matches can be restored without losing board state
- [x] A dropped connection is visibly handled and user recovery is straightforward

## Phase 3 — Card search and rules lookup

- [x] Integrate Scryfall search with a local cache and offline fallback
- [x] Show card image, oracle text, and rulings in the desktop and mobile UIs
- [x] Add fuzzy card search with type-ahead behavior
- [x] Add local Comprehensive Rules lookup and relevant rule references for cards or keywords
- [x] Support saved card lists or recent lookup history

## Phase 4 — Host connectivity and discovery

- [x] Add QR code generation for local-network join URLs
- [x] Add mDNS / local network discovery support for mobile clients
- [x] Support secure local host detection and automatic reconnect logic
- [x] Add browser/PWA install guidance for mobile devices

## Phase 5 — Tauri and packaging

- [x] Move the desktop experience into a Tauri 2 shell package
- [x] Add native desktop runtime startup and packaging configuration
- [x] Create high-contrast full-screen host mode suitable for TVs and projectors
- [x] Bundle distribution builds for desktop platforms

## Phase 6 — Persistence and game management

- [x] Add save/load session snapshots
- [x] Persist game state to local browser storage across desktop and mobile clients
- [x] Add IndexedDB persistence for mobile clients
- [x] Support match history or undo stack for key game actions

## Current milestone

The current implementation is the working baseline proof of concept. The next focus area is game management and real-world usability improvements before moving into richer card and rules features.

## Notes

- The project intentionally starts with a simple local WebSocket sync model to keep the proof of concept robust and testable.
- Scope should stay aligned with the starter prompt: local-network-only, no cloud backend, and modular app architecture.
- New features should be added only after the core host/mobile sync flow remains reliable.
