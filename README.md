# Buckshot Roulette (Web Edition)

A single-player web adaptation of **Buckshot Roulette** built with **vanilla HTML5, CSS3, and modern ES6+ JavaScript**—with zero external frameworks, CDNs, images, or audio files. All visuals are rendered using CSS and inline SVGs, and all sound effects are synthesized procedurally via the Web Audio API.

**Live Site (once GitHub Pages is enabled):** https://manyan-chan.github.io/Buckshot-Roulette/

---

## Features

- **Zero External Assets**: Inline SVG shotgun, shells, dealer silhouette, and item icons paired with a retro CRT scanline/vignette industrial aesthetic.
- **Procedural Web Audio Synthesizer (`audio.js`)**: Synthesizes shotgun pump/rack, live blast, blank dry click, shell clink, item pickups/effects, heartbeat, and defibrillator buzz in real time, with a Mute toggle.
- **Bilingual Support (`i18n.js`)**: Instant live switching between **English** and **Traditional Chinese (`繁體中文`)** from the waiver screen or mid-game (`localStorage` persistence).
- **Probabilistic Dealer AI (`ai.js`)**: Tracks remaining Live (`L`) and Blank (`B`) shell counts plus Magnifying Glass memory, evaluates item priority, and paces actions with deliberate delays.
- **Strict Finite State Machine (`game.js`)**: Coordinates `TITLE`, `DEAL_ITEMS`, `LOAD_SHELLS`, `PLAYER_TURN`, `RESOLVE_SHOT`, `DEALER_TURN`, `ROUND_TRANSITION`, and `GAME_OVER` with strict input locking during animations and Dealer turns.

---

## Game Rules

### Round Progression
- **Round 1**: 2 HP each, no items.
- **Round 2**: 4 HP each, 2 random items dealt to each side per reload (max 8 slots per side).
- **Round 3**: 6 HP each, 4 random items dealt per reload, plus **Sudden Death** (dropping to `<= 2` HP cuts that participant's defibrillator wires, permanently disabling healing for the round).

### Chamber & Turns
- Each reload generates **2–8 shells** with at least 1 **Live** and 1 **Blank** shell, briefly displaying the composition on the table tray before shuffling them into the chamber.
- **Shoot Opponent**: Live deals 1 damage (2 if sawed-off); Blank deals 0 damage. Turn passes to the opponent.
- **Shoot Self**: Live deals 1 damage (2 if sawed-off) and ends the turn; **Blank** deals 0 damage and grants an **extra turn**.
- Emptying the chamber immediately triggers a reload and item distribution (Rounds 2–3) without resetting HP.

### Items
| Item | Effect |
| --- | --- |
| **Magnifying Glass** (`放大鏡`) | Reveals the current chambered shell to the active user. |
| **Cigarettes** (`香菸`) | Restores `+1` HP (capped at round max; disabled in Sudden Death). |
| **Beer** (`啤酒`) | Racks the shotgun to eject and reveal the current shell without firing; triggers reload if it was the last shell. |
| **Hand Saw** (`手鋸`) | Doubles the damage of the next shot (`2` damage); resets after firing even on a Blank. Cannot stack. |
| **Handcuffs** (`手銬`) | Forces the opponent to skip their next turn. Cannot stack on an already cuffed opponent. |

---

## Project Structure

- `index.html` – Semantic table layout, CRT/flash overlays, HUD, and modals (Waiver, Round Briefing, Field Manual, Game Over).
- `style.css` – Dark industrial/CRT horror theme, responsive desktop layout, screen-shake, muzzle-flash, and barrel animations.
- `audio.js` – Procedural Web Audio API sound engine (`SoundEngine`).
- `ai.js` – Probabilistic Dealer AI (`DealerAI`).
- `i18n.js` – English and Traditional Chinese localization dictionaries and message formatter.
- `game.js` – Core finite state machine (`BuckshotGame`), item mechanics, turn/reload rules, and DOM rendering.

---

## Running Locally

Because the app uses ES6 modules (`<script type="module">`), serve it over a local HTTP server rather than opening `index.html` via `file://`:

```bash
python -m http.server 8765 --bind 127.0.0.1
```

Then open http://127.0.0.1:8765/ in your browser.
