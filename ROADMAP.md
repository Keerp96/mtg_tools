# MTG Tracker Roadmap

This roadmap captures the next redesign pass for the player tile system and the visual treatment that matches the reference style.

## Goal

Rework the player tiles so that they feel like a single life-tracking surface across all modes:

- dynamic tile expansion to fill the available layout
- life adjustment by tapping the upper and lower halves of the tile
- poison and other counters hidden behind a flip-over counter view
- commander damage hidden behind a flip-over allocation view
- drag-to-reorder players without seat buttons
- projector/TV mode that shows only the current life value

## Implementation sequence

### 1. Build the shared player tile contract

- [x] Define a single tile component contract used by host mode, mobile mode, and TV/projector mode.
- [x] Split the tile into front/back states so the same card can show life or a detail panel without duplicating logic.
- [x] Keep the player data model and interactions in the shared layer so desktop and mobile stay in sync.
- [x] Add support for tile state such as `front`, `poison`, and `commander` so flip actions are predictable and reusable.

### 2. Make the tile grid responsive and fill the available space

- [ ] Replace rigid fixed-size card sizing with a flexible grid/flex layout that stretches tiles to fill available rows and columns.
- [ ] Ensure each tile grows to the available height and width based on player count and screen size.
- [x] Keep the host layout readable for 2-player, 4-player, and larger tables without awkward gaps or empty space.
- [x] Tune spacing so the life number remains visually dominant while the metadata remains secondary.

### 3. Rework life controls to use the tile body itself

- [x] Remove the old standalone + / - buttons for life totals from the tile UI.
- [x] Make the top half of the tile act as the increment region and the bottom half act as the decrement region.
- [x] Support tap/press interactions so the user can change life without a secondary button cluster.
- [x] Ensure the action is still large enough for touch input and easy to use from a distance on the host display.

### 4. Add the poison/counter flip-over view

- [x] Turn the poison counter in the top-right corner into the flip trigger for the counter detail view.
- [x] Add a back face that shows poison, energy, experience, storm, and custom counter values in a compact, readable layout.
- [x] Make each counter increment/decrement via simple controls on the back face.
- [x] Keep the life face clean and free from clutter while preserving quick access to counters.

### 5. Add the commander damage flip-over view

- [x] Move commander damage into a footer summary on the front of the tile rather than a separate card section.
- [x] Make the commander damage footer clickable so it flips the tile to the allocation view.
- [x] Add opponent-specific +/- controls on the commander damage panel.
- [x] Show the total commander damage for each opponent in a compact set of rows or chips.

### 6. Make taken commander damage reduce life total

- [x] Add a shared rule for commander damage taken: when a player gains damage from an opponent, the damage should also reduce that player’s life total in the same update path.
- [x] Ensure the UI reflects the life value consistently after each commander damage change, without requiring a separate manual adjustment.
- [x] Preserve the commander damage ledger while the life total incorporates that damage as a real game effect.
- [x] Confirm the behavior works for both the host board and any mobile control flows that update the same player state.

### 7. Remove seat allocation controls and enable drag reordering

- [x] Remove all seat assignment or player placement buttons from the tiles.
- [x] Add a drag handle at the top of each tile to reorder players on the board.
- [x] Preserve seat ordering and update the game state whenever a tile is moved.
- [ ] Ensure drag reordering works cleanly in both desktop and mobile-friendly layouts without breaking the synced game state.

### 8. Tune the TV/projector display to the reference treatment

- [x] Remove the default life number from TV mode and show only the current life total.
- [x] Keep the TV layout visually minimal and high-contrast, with the life number dominating the center of the tile.
- [x] Preserve turn, round, and status information without adding noise to the main value presentation.
- [x] Keep the counter and commander flip actions available without sacrificing the oversized life display.

### 9. Validate cross-mode behavior and state sync

- [ ] Test the host board, mobile controls, and TV mode using the same shared tile logic.
- [ ] Confirm poison counters, commander damage, and life totals all update consistently when actions originate from any device.
- [ ] Confirm reordering and flipping actions do not accidentally reset or desync player state.
- [ ] Verify that the layout still reads well at different player counts and screen sizes.

### 10. Final polish and acceptance criteria

- [ ] Player tiles feel visually consistent with the reference style across all modes.
- [ ] Life changing is done through the tile body, not through extra action buttons.
- [ ] Poison and commander damage remain discoverable via the tile’s top-right and bottom interactions.
- [ ] Reordering is smooth and does not require seat widget controls.
- [ ] TV mode stays large, readable, and free of distracting default-life clutter.

## Notes

- The player tile redesign should be implemented as a shared interface update rather than separate host/mobile hacks.
- The visual goal is a single high-contrast, tactile life tracker that feels like a board control surface, not a dashboard of buttons.
- The commander damage rule should be treated as a game-state modifier, not just a UI summary, so the life total and tracked damage stay consistent with the rules flow.
