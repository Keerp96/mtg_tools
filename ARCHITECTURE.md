# MTG Tracker Architecture

## Part 1 — Whole-repo technical deep-dive

### What the repository is

This repository is a local-network MTG life tracker monorepo built around a desktop host, mobile client controls, and a shared game-state model. The project is explicitly designed as a Mythic Tools–style proof of concept: a host display updates a shared board while nearby devices connect on the same Wi‑Fi network and issue life, poison, and counter changes in real time. The repository's quick-start workflow and local-network defaults are described in [README.md](README.md#L1-L65), and the app structure is reinforced by [AGENTS.md](AGENTS.md#L1-L99).

### Tech-stack detection table

| Layer | Technology | Evidence |
|---|---|---|
| Monorepo / workspace orchestration | npm workspaces | [package.json](package.json#L1-L18) |
| Frontend (desktop host) | React 18 + Vite + Tauri | [apps/desktop/package.json](apps/desktop/package.json#L1-L33), [apps/desktop/src/App.tsx](apps/desktop/src/App.tsx#L1-L203) |
| Frontend (mobile client) | React 18 + Vite PWA shell | [apps/mobile-pwa/package.json](apps/mobile-pwa/package.json#L1-L27), [apps/mobile-pwa/src/App.tsx](apps/mobile-pwa/src/App.tsx#L1-L197) |
| Shared logic | TypeScript library | [packages/shared/package.json](packages/shared/package.json#L1-L13), [packages/shared/src/index.ts](packages/shared/src/index.ts#L1-L415) |
| UI primitives | small shared React components | [packages/ui/package.json](packages/ui/package.json#L1-L15), [packages/ui/src/index.tsx](packages/ui/src/index.tsx#L1-L30) |
| Synchronization | WebSocket host using `ws` | [server/package.json](server/package.json#L1-L21), [server/src/index.ts](server/src/index.ts#L1-L138) |
| Persistence | IndexedDB with localStorage fallback | [packages/shared/src/persistence.ts](packages/shared/src/persistence.ts#L1-L167) |
| Card lookup | Scryfall API with local cache | [packages/shared/src/card-search.ts](packages/shared/src/card-search.ts#L1-L243) |
| Styling | Tailwind + PostCSS | [tailwind.config.js](tailwind.config.js), [postcss.config.js](postcss.config.js) |
| Runtime pinning | Node 22 in CI, Tauri + Rust toolchain | [.github/workflows/ci.yml](.github/workflows/ci.yml#L19-L49) |

### Entry points

- Root workspace entry: `npm run dev:server`, `npm run dev:desktop`, `npm run dev:mobile`, and `npm run dev:desktop-tauri` are defined in [package.json](package.json#L11-L17) and documented in [README.md](README.md#L12-L23).
- Desktop host UI entry: the Vite app starts from [apps/desktop/src/main.tsx](apps/desktop/src/main.tsx), with the main logic and host UX in [apps/desktop/src/App.tsx](apps/desktop/src/App.tsx#L1-L203).
- Mobile client entry: [apps/mobile-pwa/src/main.tsx](apps/mobile-pwa/src/main.tsx) boots the React app and [apps/mobile-pwa/src/App.tsx](apps/mobile-pwa/src/App.tsx#L1-L197) handles local-network discovery, WebSocket reconnection, and session persistence.
- Server entry: the shared game-state reducer and message protocol live in [packages/shared/src/index.ts](packages/shared/src/index.ts#L1-L415), while the runtime host is a single `WebSocketServer` defined in [server/src/index.ts](server/src/index.ts#L23-L138).
- Shared rules and cache entry: card search, Scryfall rules, and local rule references all live in [packages/shared/src/card-search.ts](packages/shared/src/card-search.ts#L1-L243).

### Commands & Verification Inventory

| Command | Purpose | Evidence |
|---|---|---|
| `npm install` | install workspace dependencies | [README.md](README.md#L14-L16), [package.json](package.json#L1-L18) |
| `npm run dev:server` | start the local WebSocket host | [README.md](README.md#L14-L19), [package.json](package.json#L11-L17), [server/package.json](server/package.json#L1-L21) |
| `npm run dev:desktop` | start the host web UI | [README.md](README.md#L14-L20), [package.json](package.json#L11-L17), [apps/desktop/package.json](apps/desktop/package.json#L1-L33) |
| `npm run dev:desktop-tauri` | start the desktop Tauri shell | [README.md](README.md#L42-L49), [apps/desktop/package.json](apps/desktop/package.json#L1-L33) |
| `npm run dev:mobile` | start the mobile controller | [README.md](README.md#L14-L21), [package.json](package.json#L11-L17), [apps/mobile-pwa/package.json](apps/mobile-pwa/package.json#L1-L27) |
| `npm run build --workspace @mtg-tools/shared` | type-check shared game-state and helper library | [AGENTS.md](AGENTS.md#L29-L46) |
| `npm run build --workspace server` | compile the WebSocket server | [AGENTS.md](AGENTS.md#L29-L46), [server/package.json](server/package.json#L1-L21) |
| `npm run build --workspace apps/mobile-pwa` | build the mobile PWA | [AGENTS.md](AGENTS.md#L29-L46), [apps/mobile-pwa/package.json](apps/mobile-pwa/package.json#L1-L27) |
| `npm run build --workspace apps/desktop` | build the desktop app (Tauri build target) | [AGENTS.md](AGENTS.md#L29-L46), [apps/desktop/package.json](apps/desktop/package.json#L1-L33) |
| `npm run build` | root workspace build wrapper | [package.json](package.json#L11-L17) |
| CI workflow on push / pull_request to `main` | automated validation gate for the repo | [.github/workflows/ci.yml](.github/workflows/ci.yml#L1-L49) |

Notes:

- There is no dedicated automated test suite in the repository today; validation is oriented around TypeScript compilation/build checks, as stated in [AGENTS.md](AGENTS.md#L47-L51).
- CI is configured to run on `main` for pushes and PRs, but whether the workflow is an enforced required status check is [UNVERIFIED] from the local checkout alone. The workflow file exists in [.github/workflows/ci.yml](.github/workflows/ci.yml#L1-L49), but branch protection settings are not visible here.

### Directory layout

| Area | Purpose |
|---|---|
| [apps/desktop](apps/desktop) | Tauri-hosted desktop board and host control surface. |
| [apps/mobile-pwa](apps/mobile-pwa) | React mobile interface for joining and controlling a shared session. |
| [packages/shared](packages/shared) | Canonical game-state types, reducer logic, persistence, and card metadata helpers. |
| [packages/ui](packages/ui) | Reusable UI primitives shared between app surfaces. |
| [server](server) | WebSocket runtime that owns the authoritative state and broadcasts it to clients. |
| [data](data) | Local cache directory for card/rules metadata and session snapshots as described in [data/README.md](data/README.md#L1-L3). |
| [.github](.github) | CI/workflow and Copilot instructions; includes [.github/copilot-instructions.md](.github/copilot-instructions.md) and workflow files. |
| [README.md](README.md) | Onboarding and quick-start documentation. |
| [ROADMAP.md](ROADMAP.md) | Product and UX roadmap, including the player-tile redesign work. |

### Deployment & Runtime Surface

| Runtime / surface | Pin / behavior | Evidence |
|---|---|---|
| Node runtime in CI | Node 22 | [.github/workflows/ci.yml](.github/workflows/ci.yml#L26-L30) |
| Rust toolchain | `dtolnay/rust-toolchain@stable` for Tauri desktop build | [.github/workflows/ci.yml](.github/workflows/ci.yml#L31-L34) |
| Desktop host URL | `http://localhost:5173` | [README.md](README.md#L57-L61) |
| Mobile client URL | `http://localhost:5174` | [README.md](README.md#L57-L61) |
| WebSocket host URL | `ws://localhost:3001` and `0.0.0.0` binding | [README.md](README.md#L57-L61), [server/src/index.ts](server/src/index.ts#L23-L24), [server/src/index.ts](server/src/index.ts#L116-L137) |
| Browser-based host discovery | candidate probing across common private network ranges | [apps/desktop/src/App.tsx](apps/desktop/src/App.tsx#L20-L53), [apps/mobile-pwa/src/App.tsx](apps/mobile-pwa/src/App.tsx#L20-L61) |
| Persistent local state | IndexedDB with localStorage fallback | [packages/shared/src/persistence.ts](packages/shared/src/persistence.ts#L8-L167) |
| Scryfall remote dependency | search and card details call the public API, with local cache fallback | [packages/shared/src/card-search.ts](packages/shared/src/card-search.ts#L92-L128), [packages/shared/src/card-search.ts](packages/shared/src/card-search.ts#L211-L243) |
| Local cache directory | reserved for cached cards, rules, and snapshots | [data/README.md](data/README.md#L1-L3) |

The runtime surface is intentionally local-first: the server keeps a single in-memory `GameState` object and broadcasts it to connected clients, while browser clients persist local state to IndexedDB/localStorage for offline continuity. This is a pragmatic proof-of-concept deployment model rather than a cloud-backed service architecture.

### EOL / dead-dependency scan

- No obvious runtime or framework EOL issues are visible in the checked-in config: the repo is currently pinned to React 18, Vite 5, Tauri 2, and Node 22 in CI, all of which are active in the current major line at the time of this snapshot. This is a [High confidence / current-state] observation from the manifests and workflow files.
- The most meaningful risk is not a legacy framework, but the fact that the app is intentionally a prototype: there is no durable database, no persisted server-side session store, and no formal test harness. These design tradeoffs are [INFERRED] from the repository structure and the code in [server/src/index.ts](server/src/index.ts#L23-L25) and [packages/shared/src/persistence.ts](packages/shared/src/persistence.ts#L8-L167).
- Scryfall is treated as a live remote dependency with a local fallback cache, which is a sensible resilience choice but means the card layer remains network-dependent when the cache is empty. This is a known behavior in [packages/shared/src/card-search.ts](packages/shared/src/card-search.ts#L92-L128).

### Data/storage layers, APIs, plugins/extensions, background jobs, CI/CD, testing

- Data model: the canonical game-state model is `GameState` in [packages/shared/src/index.ts](packages/shared/src/index.ts#L14-L24), with `Player`, `MatchPhase`, and reducer helpers that update life totals, poison, commander damage, counters, turn, round, and phase.
- Persistence: browser-side persistence is intentionally simple and local-first, using IndexedDB and localStorage in [packages/shared/src/persistence.ts](packages/shared/src/persistence.ts#L8-L167).
- External API: card search and rule references integrate with Scryfall via fetch calls in [packages/shared/src/card-search.ts](packages/shared/src/card-search.ts#L92-L128) and [packages/shared/src/card-search.ts](packages/shared/src/card-search.ts#L211-L243).
- Messaging protocol: the client/server protocol is defined by `ClientMessage` and `ServerMessage` in [packages/shared/src/index.ts](packages/shared/src/index.ts#L26-L139). The server validates and applies payloads in a switch statement in [server/src/index.ts](server/src/index.ts#L42-L114).
- Background jobs: there are no persisted background jobs or async workers in the checked-in repo.
- CI/CD: the project uses GitHub Actions with Node + Rust setup, then validates shared/server/mobile/desktop build targets in [.github/workflows/ci.yml](.github/workflows/ci.yml#L19-L49).
- Testing: the repo has no explicit automated test runner or test suite, per [AGENTS.md](AGENTS.md#L47-L51). TypeScript compilation is the main validation path.

## Part 2 — Context & ecosystem

### Local checkout identity table

| Field | Value | Evidence |
|---|---|---|
| Remote | `https://github.com/Keerp96/mtg_tools.git` | git remote output in repo session |
| Branch | `agents/create-project-documentation` | git branch output in repo session |
| HEAD | `75c9241 Merge pull request #1 from Keerp96/feat/ai-ready-config` | git log output in repo session |
| Version | `0.1.0` | [package.json](package.json#L1-L18) |
| License | [Not present in checkout] | no LICENSE file found in root listing |

### Repo-specific docs present and what they encode

| Document | What it tells the team |
|---|---|
| [README.md](README.md#L1-L65) | Quick start, default URLs, local network flow, and the Tauri/host story. |
| [AGENTS.md](AGENTS.md#L1-L99) | Mission, repo structure, validation commands, and conventions for AI-assisted work. |
| [ROADMAP.md](ROADMAP.md#L1-L93) | Near-term redesign priorities for player tiles, host view, and state sync polish. |
| [.github/copilot-instructions.md](.github/copilot-instructions.md#L1-L117) | Repository architecture rules for Copilot and agents. |
| [data/README.md](data/README.md#L1-L3) | Working assumption that cached card data and rules live under the data directory. |
| [.github/workflows/ci.yml](.github/workflows/ci.yml#L1-L49) | Build validation path and Node/Rust setup for CI. |

### Developer gotchas

- The default local setup is intentionally multi-process: the server, the host UI, and the mobile UI run independently, as shown in [README.md](README.md#L12-L23). This can confuse a new engineer if they assume the app is a single process.
- There is no dedicated test suite, so build-time TypeScript checks are the project’s current signal. This is captured in [AGENTS.md](AGENTS.md#L47-L51).
- There are multiple default ports in play: the server listens on 3001 and the Vite apps serve on 5173/5174; they are documented in [README.md](README.md#L57-L61).
- Host discovery is a best-effort private-network scan rather than a formal mDNS/QR code mechanism; the code is in [apps/desktop/src/App.tsx](apps/desktop/src/App.tsx#L20-L53) and [apps/mobile-pwa/src/App.tsx](apps/mobile-pwa/src/App.tsx#L20-L61).

### How this project relates to its broader ecosystem

As visible from disk, the repo sits in a small, intentionally self-contained local-network app ecosystem:

- It is a monorepo with a desktop shell, a mobile client, a local server, and a shared library. This is visible in the workspace structure and packages in [package.json](package.json#L1-L18).
- It depends on Scryfall for card metadata and rules lookups, but treats that dependency as fallback-only after a local cache fill. This is visible in [packages/shared/src/card-search.ts](packages/shared/src/card-search.ts#L92-L128).
- There is no external auth, database, or service mesh in the repo; the system is currently modeled as a single local game-state authority plus local browser persistence windows. This is implied by [server/src/index.ts](server/src/index.ts#L23-L138) and [packages/shared/src/persistence.ts](packages/shared/src/persistence.ts#L8-L167).

## Part 3 — Architectural blueprint

### Tech-stack summary

The repo is a TypeScript monorepo that keeps game logic in a shared package and uses a small WebSocket server to broadcast a mutable `GameState` across desktop and mobile clients. The desktop host is the display surface and the source of truth in the intended workflow, while the mobile app is a controller client that sends state-mutation commands to the host over local network sockets. This architecture is visible across [packages/shared/src/index.ts](packages/shared/src/index.ts#L14-L139), [server/src/index.ts](server/src/index.ts#L23-L138), and [apps/mobile-pwa/src/App.tsx](apps/mobile-pwa/src/App.tsx#L101-L210).

```mermaid
flowchart LR
  Host[Desktop host UI] -->|broadcast sync| Server[WS server]
  Mobile[Mobile PWA] -->|JSON game actions| Server
  Server -->|GameState snapshot| Host
  Server -->|GameState snapshot| Mobile
  Mobile -->|local cache| Cache[IndexedDB / localStorage]
  Host -->|snapshot history| Cache
  Mobile -->|card lookups| Scryfall[Scryfall API]
  Scryfall -->|card data + rulings| Mobile
```

### Level 1 system context

```mermaid
flowchart LR
  User[Player / host operator] --> Host[MTG Tracker Desktop]
  User --> Mobile[MTG Tracker Mobile]
  Host --> Server[Local WebSocket sync server]
  Mobile --> Server
  Server --> State[Shared GameState]
  Mobile --> Card[Card search / rules cache]
  Card --> Cache[Local card cache]
```

### Level 2 containers

```mermaid
flowchart TB
  subgraph Browser[Client browsers]
    Desktop[Desktop React app]
    Mobile[Mobile React app]
  end

  Shared[packages/shared: types, reducers, persistence, card cache]
  Server[server: WebSocket host]
  Browser --> Shared
  Desktop --> Server
  Mobile --> Server
  Shared --> Server
  Shared --> Desktop
  Shared --> Mobile
  Mobile --> Local[IndexedDB/localStorage]
  Mobile --> Scryfall[Scryfall API]
```

### Level 3 representative request lifecycle

```mermaid
sequenceDiagram
  participant Mobile as Mobile client
  participant Server as WebSocket server
  participant Shared as Shared reducers
  participant Host as Desktop host UI

  Mobile->>Server: send { type: 'counter', payload: ... }
  Server->>Shared: updateCounter(gameState, playerId, counterKey, delta)
  Shared-->>Server: next GameState
  Server-->>Host: broadcast sync message
  Server-->>Mobile: broadcast sync message
  Host->>Host: re-render life/counters
  Mobile->>Mobile: update local session state
```

### Layering and dependency rules

- The authoritative data model lives in the shared package, specifically [packages/shared/src/index.ts](packages/shared/src/index.ts#L14-L139) and [packages/shared/src/index.ts](packages/shared/src/index.ts#L185-L411).
- The WebSocket server is not a second source of truth: it mutates a single in-memory `GameState` by calling shared reducer functions such as `updateCounter`, `addCommanderDamage`, and `resetMatch` in [server/src/index.ts](server/src/index.ts#L42-L114).
- The UI apps render from the latest sync payload they receive, rather than maintaining a separate authoritative state model. This pattern is visible in [apps/desktop/src/App.tsx](apps/desktop/src/App.tsx#L158-L200) and [apps/mobile-pwa/src/App.tsx](apps/mobile-pwa/src/App.tsx#L101-L175).
- UI-independent logic stays in the shared package; browser-specific persistence is isolated to `persistence.ts` and card cache helpers in `card-search.ts` rather than duplicated in the host/server code.

### Cross-cutting concerns table

| Concern | Location | Observed pattern |
|---|---|---|
| Auth | none in current repo | Local-network app with no identity model or authentication. |
| Config | [package.json](package.json#L1-L18), [apps/mobile-pwa/src/App.tsx](apps/mobile-pwa/src/App.tsx#L20-L61), [apps/desktop/src/App.tsx](apps/desktop/src/App.tsx#L20-L53) | Host URL / local discovery config is browser-driven, not environment-managed. |
| Logging | [server/src/index.ts](server/src/index.ts#L123-L137), [packages/shared/src/card-search.ts](packages/shared/src/card-search.ts#L108-L127) | Error paths log to `console.error` or silently fail to local cache fallback. |
| Metrics / tracing | none in repo | No telemetry stack is present in the checked-in code. |
| Secrets | none in repo | No external secret storage or env secret handling is present. |
| Error handling | [server/src/index.ts](server/src/index.ts#L123-L137), [packages/shared/src/card-search.ts](packages/shared/src/card-search.ts#L92-L127), [packages/shared/src/persistence.ts](packages/shared/src/persistence.ts#L40-L155) | Fail-closed in message parsing, degrade gracefully in card fetch and persistence. |
| Feature flags | none in repo | The implementation currently treats the product as a small, single-surface local app without a feature-toggle system. |

### Inferred Architectural Decision Records (ADRs)

#### ADR: Shared reducer model is the source of truth
- Context: The app has two frontends and a local sync server, creating a strong risk of duplicated client-side state logic.
- Decision: The canonical `GameState` type and reducer functions live in [packages/shared/src/index.ts](packages/shared/src/index.ts#L14-L415) and are invoked by the WebSocket server as the single mutation authority.
- Alternatives considered: Keep duplicated state logic in the desktop and mobile apps. Rejected because it would diverge quickly and undermine real-time sync.
- Consequences: Shared logic is central and easier to reason about, but the team must avoid app-specific state drift by keeping all state mutations inside the shared contract.

#### ADR: Local network WebSocket sync is the distribution mechanism
- Context: The product goal is a game board shared across devices on the same Wi‑Fi network without cloud infrastructure.
- Decision: Use a single `ws` server that listens on a fixed port and broadcasts `sync` messages after every relevant change. This is implemented in [server/src/index.ts](server/src/index.ts#L23-L138).
- Alternatives considered: Polling-based REST state transfers, peer-to-peer direct connections, and cloud-hosted sync. Rejected because they add unnecessary complexity or violate the local-network-first design.
- Consequences: The architecture stays simple and responsive, but it assumes a working local network and does not yet include robust multi-host or auth negotiation.

#### ADR: Local-first card cache with Scryfall fallback
- Context: MTG rules and card data should remain usable even without a live internet connection after first fetch.
- Decision: Card search caches locally in browser `localStorage` and fetches from Scryfall, with a fallback path to cached results and local rule references. This is implemented in [packages/shared/src/card-search.ts](packages/shared/src/card-search.ts#L29-L243).
- Alternatives considered: always depend on Scryfall or embed a full card database in the repo. Rejected because the repo is intended to stay lightweight and offline-resilient.
- Consequences: Faster repeated lookups and degraded behavior offline, but the cache is browser-local, not central or cross-device shared.

### Governance & enforcement mechanisms

- The project has CI workflow budgeted but still minimal: [.github/workflows/ci.yml](.github/workflows/ci.yml#L1-L49) runs TypeScript build validation on the shared package, server, mobile app, and desktop app.
- The repo-level instruction files in [AGENTS.md](AGENTS.md#L1-L99) and [.github/copilot-instructions.md](.github/copilot-instructions.md#L1-L117) strongly encourage centralized state logic, targeted validation, and local-network-first implementation.
- The branch-protection / required-status-check enforcement is [UNVERIFIED] from the local checkout; it cannot be confirmed without GitHub repository settings access.

### How to add a feature

1. Start in the shared state layer: add or refine the canonical type in [packages/shared/src/index.ts](packages/shared/src/index.ts#L14-L139) and any corresponding reducer logic there.
2. Extend the WebSocket protocol in the same shared package, then apply the server-side switch logic in [server/src/index.ts](server/src/index.ts#L42-L114).
3. Update the relevant UI surface in the desktop or mobile app and keep the mutation path aligned with the shared reducer. This is the pattern used by the `addPlayer`, `setTurn`, and `resetMatch` flows in [packages/shared/src/index.ts](packages/shared/src/index.ts#L185-L411).
4. Validate with the smallest build command that covers the changed package(s), following the guidance in [AGENTS.md](AGENTS.md#L29-L51).

Common pitfalls:

- Duplicating reducer logic in desktop or mobile code rather than centralizing it.
- Changing the protocol contract without updating both client code and the server message switch.
- Treating the browser cache as a durable source of truth instead of a convenience layer.

### Subsystem deep-dives

#### 1) Shared game-state model and reducer pipeline

The shared library defines the canonical game state and the reducer functions that mutate it, including life totals, poison, commander damage, custom counters, turn, round, and phase. The key contract is located in [packages/shared/src/index.ts](packages/shared/src/index.ts#L14-L139) and the actual mutation functions are in [packages/shared/src/index.ts](packages/shared/src/index.ts#L185-L411).

```mermaid
flowchart LR
  Message[ClientMessage] --> Reducer[Shared reducer]
  Reducer --> State[GameState]
  State --> Server[WebSocket server]
  Server --> Broadcast[Broadcast sync]
  Broadcast --> Desktop[Desktop UI]
  Broadcast --> Mobile[Mobile UI]
```

The design is intentionally simple: every state change is expressed as a pure function that returns a new `GameState` and updates `updatedAt`. This makes the state transitions deterministic and testable without a separate server database layer.

#### 2) Real-time sync server and local-network host

The sync service is a single `WebSocketServer` that stores one in-memory `gameState`, tracks connected sockets, and broadcasts a `sync` payload to every connected client after each message. The full logic is in [server/src/index.ts](server/src/index.ts#L23-L138). It accepts message types such as `update`, `counter`, `rename`, `set-match-name`, and `commander-damage` and translates them into reducer calls from the shared package.

```mermaid
sequenceDiagram
  participant Client as Mobile or desktop
  participant Host as WebSocket server
  participant Shared as Shared reducers
  Client->>Host: WebSocket message
  Host->>Shared: route by message.type
  Shared-->>Host: next GameState
  Host-->>Client: sync payload
```

This is a clean host-first architecture, but it is intentionally constrained to a single in-memory process. It does not persist game state across restarts beyond browser local snapshots.

#### 3) Local-first card search, cache, and rules lookups

Card data and rules are retrieved through a browser-side helper layer that first checks local cache, then queries Scryfall, and then falls back to local rule references when card data is unavailable. The implementation is in [packages/shared/src/card-search.ts](packages/shared/src/card-search.ts#L29-L243).

```mermaid
flowchart TD
  Query[User card lookup] --> LocalCache[Read local cache]
  LocalCache --> Match{Match found?}
  Match -->|Yes| Return[Return cached results]
  Match -->|No| Scryfall[Scryfall search API]
  Scryfall --> Save[Write back to cache]
  Save --> Return
  Scryfall -->|Fetch fails| RuleFallback[Keyword rule references]
  RuleFallback --> Return
```

This design gives the app a graceful offline mode after initial data-caching and keeps the rules layer lightweight without embedding a full MTG dataset into the repo.

## Confidence assessment

| Claim area | Confidence | Notes |
|---|---|---|
| Local monorepo layout and app roles | High | Confirmed by root package manifests and app package manifests. |
| Shared state model and reducer design | High | Confirmed by [packages/shared/src/index.ts](packages/shared/src/index.ts#L14-L415). |
| WebSocket sync server behavior | High | Confirmed by [server/src/index.ts](server/src/index.ts#L23-L138). |
| Local network/host discovery flow | High | Confirmed by app code in [apps/desktop/src/App.tsx](apps/desktop/src/App.tsx#L20-L53) and [apps/mobile-pwa/src/App.tsx](apps/mobile-pwa/src/App.tsx#L20-L61). |
| Browser persistence and offline fallback | High | Confirmed by [packages/shared/src/persistence.ts](packages/shared/src/persistence.ts#L8-L167). |
| Card search and Scryfall fallback behavior | High | Confirmed by [packages/shared/src/card-search.ts](packages/shared/src/card-search.ts#L92-L243). |
| CI enforcement / required status checks | Unverified | Not visible from the local checkout; the workflow exists but branch protection cannot be confirmed. |
| Production deployment topology | Inferred | The app is designed for local-network use, but it is not deployed as a formal service in the repo checkout. |

## Footnotes — local file citations

- [README.md](README.md#L1-L65): product goal, quick-start flow, and default host/mobile URLs.
- [AGENTS.md](AGENTS.md#L1-L99): repo structure, validation strategy, and conventions for AI-assisted work.
- [package.json](package.json#L1-L18): root workspace orchestration and dev commands.
- [server/package.json](server/package.json#L1-L21): WebSocket server dependencies and scripts.
- [server/src/index.ts](server/src/index.ts#L23-L138): authoritative game-state synchronization service.
- [packages/shared/src/index.ts](packages/shared/src/index.ts#L14-L415): canonical game-state contract and reducer logic.
- [packages/shared/src/persistence.ts](packages/shared/src/persistence.ts#L8-L167): browser persistence and snapshot strategy.
- [packages/shared/src/card-search.ts](packages/shared/src/card-search.ts#L29-L243): local cache and Scryfall rule/card lookup strategy.
- [apps/desktop/src/App.tsx](apps/desktop/src/App.tsx#L20-L203): desktop host UX, local discovery, reconnect logic, and player controls.
- [apps/mobile-pwa/src/App.tsx](apps/mobile-pwa/src/App.tsx#L20-L197): mobile frontend and local discovery flow.
- [.github/workflows/ci.yml](.github/workflows/ci.yml#L1-L49): CI validation pipeline for the monorepo.
- [ROADMAP.md](ROADMAP.md#L1-L93): current product roadmap and UX goals for the tracker.
