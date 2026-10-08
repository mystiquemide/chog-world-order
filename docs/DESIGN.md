# Chog World Order: Design System

## 1. Concept

The world map is a wall at night, and every Chog is a tagger. Holding a district means your tag is painted on it. A raid paints over a rival's tag. Neglect makes the paint fade. Every mechanic has a visual, so nobody needs to read rules to understand the game.

## 2. Color

| Token | Hex | Use |
|---|---|---|
| `bg` | #0E0B16 | Map base, page background |
| `panel` | #1A1526 | Bottom sheet, cards |
| `line` | #2B2440 | Borders, unclaimed hex outline |
| `chrome` | #836EF9 | Buttons, focus, links |
| `text` | #F4F1FA | Primary text |
| `muted` | #9A92B0 | Secondary text |
| `loss` | #FF3B3B | Losses and raid alerts only |
| Tag colors | #B6FF3B, #FF3DA5, #FF7A1A, #3BE8FF, #FFE53B, #9DFF8A, #FF8AD8, #7AA8FF | One per Chog, from its Background trait |

Rules: no gradients. Purple is UI chrome only, never a tag color. Red means you lost something and nothing else.

## 3. Type

- Headlines and hex labels: Rubik Mono One, uppercase.
- UI and body: Inter 400, 500 and 600.
- Numbers, token IDs and tx hashes: JetBrains Mono.
- Scale: 12, 14, 16, 20, 28, 40.

## 4. Layout

- The map is full-bleed on every screen. There are no sidebars.
- One bottom sheet holds all actions. It's 40% height on mobile and a 420px floating panel bottom-left on desktop.
- The top bar has the logo on the left, season timer in the center, and wallet on the right.
- 8px spacing grid. Corners are 12px on panels and 999px on pills.

## 5. Components

| Component | Notes |
|---|---|
| Chog picker | Horizontal row of owned Chogs: image, ID, power, tag color ring |
| Hex sheet | Holder's Chog image, strength bar with fade, held time, actions |
| Raid button | Press and hold for 600ms, a paint meter fills, release to commit |
| Result card | Full-width. Win: your tag splatters over the old one. Loss: drip-off in red. Shows A vs D numbers and the tx hash link |
| Strength bar | Paint-texture bar that visibly fades with decay |
| Leaderboard | Top 20 Chogs: rank, image, districts held, points |
| Practice banner | Fixed top strip: "PRACTICE MAP. Test Chogs, not the real game." |
| Toasts | Raid alerts: "Chog #812 took Lagos. Take it back." |

## 6. Motion

- Splatter on a win, 600ms.
- Drip-off on a loss, 500ms.
- Paint fade tied to strength. This is a static opacity, not an animation.
- Loading uses a spray-can shake. No spinners.
- Nothing else animates.

## 7. Screens

### Map, first visit

```
+--------------------------------------------------+
| [CWO]          SEASON 1 . 4d 12h       [Connect] |
|                                                  |
|        (night map, colored hexes, live tags)     |
|                                                  |
| +----------------------------------+             |
| | YOUR CHOG RUNS THIS CITY         |             |
| | 1 Claim a district               |             |
| | 2 Raid rival Chogs               |             |
| | 3 Defend it daily                |             |
| | [Connect wallet] [Try practice]  |             |
| +----------------------------------+             |
+--------------------------------------------------+
```

### Map, connected

```
+--------------------------------------------------+
| [CWO]          SEASON 1 . 4d 12h      [0x46..6F] |
|        (map, owned hexes glow with ring)         |
| +----------------------------------+             |
| | [#1462][#88][#901]   pick Chog   |             |
| | Power 14 . 3 districts . 41 pts  |             |
| | Tap any district to act          |             |
| +----------------------------------+             |
+--------------------------------------------------+
```

### Hex sheet states

| State | Content | Primary action |
|---|---|---|
| Unclaimed | "Nobody owns this district. Tag it." | Claim |
| Faded (strength 0) | Old tag ghosted. "Abandoned. Take it." | Claim |
| Yours | Strength bar, held time, fortify input | Refresh, Fortify, Check in |
| Rival's | Rival Chog image, strength, your odds | Hold to raid |
| Raid pending | "Paint drying..." with block countdown | Resolve (auto) |
| Cooldown | "Your Chog needs 7m to reload" | None |

### Wallet and tx states

| State | UI |
|---|---|
| Not connected | Map browsable, actions show Connect |
| Wrong network | Sheet: "Switch to Monad" button |
| No Chog owned | "You need a Chog to hold turf." Links to OpenSea and practice |
| Tx signing | Spray-can shake, "Confirm in wallet" |
| Tx pending | Shake, "Painting..." |
| Tx failed | Plain reason from the revert, Retry |
| Approval needed ($CHOG) | Two-step label: "1 Approve, 2 Fortify" |

### Mobile

The bottom sheet is draggable. The map fills the screen. The Raid hold works with touch. The check-in button only shows when geolocation permission is granted.

## 8. Copy rules

Short, street, direct. Use "district", not "hex", in UI copy. No crypto jargon in the core loop. Show raw numbers for odds and strength.

## 9. Build rules

- Build one screen at a time and verify it in the browser before moving on.
- Use real chain data everywhere. Empty states describe the real state truthfully.
- Run a production build before calling any screen done.
