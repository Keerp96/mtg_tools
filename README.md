# MTG Tracker

This repository contains a lightweight monorepo scaffold for a Mythic Tools–style local-network MTG life tracker. It includes:

- a desktop host React app that can act as the authoritative display
- a mobile PWA React app for joining and controlling life totals
- a WebSocket server that keeps both clients in sync on the local network
- shared game-state types and helpers for the tracker

## Quick start

1. Install dependencies:
   npm install
2. Start the WebSocket server:
   npm run dev:server
3. Start the desktop host app:
   npm run dev:desktop
4. Start the mobile client app:
   npm run dev:mobile

Then open the host app and the mobile app in two browser tabs or separate devices on the same local network.

## AI and agent guidance

This repo is intentionally structured to be easy for coding agents and Copilot-powered editors to navigate.

- Root instructions live in [.github/copilot-instructions.md](.github/copilot-instructions.md)
- Agent-facing repo guidance lives in [AGENTS.md](AGENTS.md)
- Keep state and protocol logic centralized in [packages/shared](packages/shared) instead of duplicating logic in app code
- Prefer the smallest validation command that checks the changed behavior

## Native desktop host (Tauri)

To run the desktop host in its packaged native shell:

1. Start the server:
   npm run dev:server
2. Launch the Tauri desktop host:
   npm run dev:desktop-tauri

To create a release bundle:

- npm run build

This bundles the app as a desktop installer in the Tauri release output directory.

## Default connection

- Host WebSocket: ws://localhost:3001
- Desktop UI: http://localhost:5173
- Mobile UI: http://localhost:5174

## Notes

This is intentionally a working proof of concept. The desktop shell is now packaged via Tauri while the app architecture remains local-network-first and easy to extend with richer card rules data, offline caches, and a more polished UI.
