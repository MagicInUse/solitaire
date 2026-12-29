# Solitaire

A polished, mobile-first Klondike Solitaire PWA. Plays in landscape or portrait on any device, by touch, mouse or keyboard. Track your stats and pick up right where you left off.

**▶ [Play now at solitaire.magicapps.dev](https://solitaire.magicapps.dev)**

---

## Features

### Gameplay
- **Klondike rules** — draw-1 or draw-3, with full move validation. In draw-3 the last card turned is the one you can play
- **Drag, tap or keyboard** — all three work at any time, in any combination
- **Tapping** — a tap sends a card to its foundation if it fits; if not, it picks the card up and your next tap places it. Prefer **double-tap** for foundations, or to **choose every move** yourself? Change it under **Menu → Options**
- **Forgiving drops** — a near miss of up to 10 CSS pixels lands on the pile if only one legal pile is that close. Anything else returns the card
- **Undo** — restores the board, the move count and the passes through the stock; unlimited, 3, 1 or off. It still works after a reload
- **Hints** — highlight the card and its destination, and say in words what the move is for: *"Move 7♥ onto 8♠ in column 3. It turns over a hidden card."*
- **AI4ME** — plays the game for you, at three speeds. Any move of your own takes over again
- **Fair play** — hints and AI4ME see only what you can see: face-up cards, and cards that were turned over earlier in the game. Hidden cards never reach the search
- **Stuck games** — a dialog tells you when nothing you can see leads anywhere, and offers undo, restart or a new game. It appears only when that is proven
- **Replay a deal** — **Menu → New game** restarts the current deal, or brings back the last one you played, even after a reload
- **Finish** — once every card is face-up and in reach, one button plays the rest
- **Saved as you play** — the game, its clock and its rules survive reloads and restarts. Damaged saves are repaired or replaced, never fatal

### Scoring Modes
| Mode | Shown | Records |
|------|-----|-------------|
| **Standard** | time and score: starts at 1000, less moves, time and undos; draw-3 pays half as much again | ranked by score |
| **Vegas** | profit: $52 to play, $5 back per card | ranked by time |
| **Casual** | moves only | wins and streaks count, no records |

### Rules & Difficulty
- **Draw mode**, **passes through the stock** (no limit, 3, 2 or 1), **undo limit** and **scoring** — a change applies to your next game, so a game keeps the rules it was dealt with

### Stats
- Games played, won, win rate, streaks, best time and best score, plus the best ten games of the last seven days
- A game counts once: when you win it, or when you give it up after making a move. Games that AI4ME helped to win are not recorded

### Visuals & Options
- **Themes** — Green, Dark, or the secret Cosmic theme with stars and a moon ✨ (tap Dark 5 times in 2 seconds)
- **Easy-to-read cards** — white cards with larger corners and strong red and black, in any theme
- **6 card backs**
- **Animations** — can be turned off, and always follow the system's reduced-motion setting
- **Stock and waste** on the left or right
- **Show where cards can go** — outlines every pile that takes the card you are holding

### Animations
- **FLIP card transitions** — every card move (play, drag-drop, undo) uses Framer Motion `layoutId` FLIP so cards glide smoothly between piles; `layoutRoot` on the scaled canvas corrects FLIP math at any zoom level
- **Draw from stock** — new waste card slides in horizontally from the stock direction (left-to-right or right-to-left depending on deck position setting)
- **Unified entrance** — every drawn card enters with the same horizontal slide from the stock pile, whether the fan was empty or already populated, so the deal always reads consistently
- **Waste fan fold** — when a new draw arrives, the previous fan of cards collapses back toward the stock before the new card enters, giving a satisfying accordion effect
- **Staggered fan reveal** — fanned waste cards enter with a 70 ms stagger (bottom card first) so the spread feels natural rather than all-at-once
- **Recycle animation** — waste cards fly back to the stock pile in a pure CSS arc (no Framer Motion overhead); top card leads, each subsequent card follows with a 60 ms stagger; overlay fades out after the last card lands, then state resets
- **Undo spring** — undone cards snap back with a spring (`stiffness: 380, damping: 28`) for a tactile "rubber-band" feel
- **Foundation pop-in** — a card landing on a foundation springs up from a slightly smaller scale, giving immediate "snap home" feedback the instant it arrives
- **Hint pulse** — a gold ring pulses around the hinted card and its destination, and holds still under reduced motion
- Routine background move analysis stays quiet; assistance buttons show a busy indicator while searching, without shifting the board.
- **Consistent cinematography** — shared duration / easing constants (`constants/animations.ts`) keep every motion on the same timing language, and a single `useAnimations()` hook gates all motion on both the in-app toggle and the OS reduced-motion preference

### Layout
- **Adaptive board** — a fixed logical width per orientation and a height that follows the screen, scaled to fit; cards stop growing at 120 px
- **Phones** — score, messages and 48 px high buttons sit below the board when upright and beside it when sideways, so the board gets all the remaining room
- **Safe areas** — respects the notch, Dynamic Island and home indicator
- **PWA** — installable on iOS and Android and fully playable offline. Updates are offered between games, never in the middle of one

---

## How to Play

1. Tap the **stock** to turn cards onto the waste.
2. Build the columns down in alternating colors. A card moves together with everything on top of it.
3. Only a King can go in an empty column.
4. Build each foundation up from Ace to King. All 52 cards home wins.

The full guide is in the game under **Menu → How to play**.

### Keyboard

| Key | Does |
|---|---|
| Arrow keys, Home, End | Move between piles and through the face-up cards of a column |
| Enter or Space | Pick up a card, place it, or draw |
| Escape | Put the card back |
| F | Send the card to its foundation |
| D / U / H | Draw / undo / hint |
| S | Read out the score and what is left |
| ? | Open the guide |
| Ctrl+Z or ⌘Z | Undo |

### Accessibility

Every action works with a keyboard and a screen reader. The board is one tab
stop with its own cursor; moves, refusals, hints and results are announced and
also shown as text. Dialogs keep the focus and give it back. Text meets WCAG AA
contrast in every theme, pinch zoom works, and buttons on phones are at least
44 CSS pixels.

This was checked with axe and by playing in Chromium with only a keyboard. It
has not been tested with people who rely on assistive technology, so treat it as
a goal and not as a claim of conformance.

---

## Tech Stack

| | |
|---|---|
| Framework | [React 19](https://react.dev) + [TypeScript](https://www.typescriptlang.org) |
| Build | [Vite 8](https://vitejs.dev) |
| Tests | [Vitest 5](https://vitest.dev) — engine unit tests + seeded AI simulation harness |
| State | [Zustand 5](https://zustand-demo.pmnd.rs) with `persist` middleware |
| Drag & Drop | [dnd-kit 6](https://dndkit.com) |
| Animations | [Framer Motion 14](https://www.framer.com/motion/) |
| Styling | [Tailwind CSS 4](https://tailwindcss.com) (CSS-first config) |
| PWA | [vite-plugin-pwa](https://vite-pwa-org.netlify.app) + Workbox |

---

## Development

```bash
# Install dependencies
pnpm install

# Start dev server with HMR
pnpm dev

# Type-check + production build
pnpm build

# Run the engine tests + AI simulation harness
pnpm test

# Watch tests during development
pnpm test:watch

# Preview the production build locally
pnpm preview

# Regenerate PWA icons and splash screens
pnpm generate-pwa-assets
```

---

### How hints and AI4ME think

`src/engine/analysis.ts` turns the board into numeric card codes in which every
unseen card is zero. The worker gets nothing else: no seed, no move history, no
hidden faces.

`src/engine/planSearch.ts` then looks for the best line that ends in progress: a
card turned over, a card on a foundation, or a new card from the stock. It treats
the stock and waste as one row of cards with a position, so drawing through the
stock costs one step instead of dozens of states. Hints show the first step of
the plan; AI4ME follows it.

- **"No moves left" is a proof.** The search either exhausts every reachable
  position or shows that no needed card can ever come loose. When a position is
  too tangled for either (about 1–2% of deals), it says that it does not know.
- **One worker for everything.** `useBoardAnalysis` owns it, so a hint, AI4ME and
  the dialog can never disagree. A change on the board cancels the old search.
- **How well it plays**, over 1,000 deals: it wins 66% at draw-1 and 25% at draw-3
  with unlimited passes, 19% at draw-1 with one extra pass, and 3% at draw-3 with
  two. The slowest move of a game usually takes about 10 ms to find, and at worst
  about 3 s.

`src/engine/solver.ts` and the simulation tests judge it by separate code. A game
can be replayed exactly from its seed **and** its action log.

### Saved data and security

Everything stays in the browser: no accounts, no tracking, no requests to other
sites. A content security policy, added at build time in `vite.config.ts`,
enforces that. Saved data is checked in `src/store/validation.ts` before it is
used, because anything in `localStorage` can be edited or cut short.

Pull requests run lint, tests and a build. The same checks run before a deploy,
and only the final job, which runs no project code, is allowed to publish.

## Project Structure

```
src/
  types/        # Core domain types (Card, Pile, GameState, GameRules, GameStats)
  constants/    # Canvas dimensions, animation timing
  engine/       # Pure rules, transitions, replay, visible-card analysis + worker;
                #   planner.ts is a synchronous adapter, solver.ts a test oracle
  services/     # Cancellable analysis worker client + bounded plan cache
  store/        # Game, options, stats and status-message stores; saved-data checks
  controllers/  # Moves, keyboard cursor, hints, stuck games, stats recording
  hooks/        # Screen fitting, clock, AI4ME, reduced motion
  utils/        # Scoring, column layout, card backs
  components/
    GameBoard   # Layout and wiring
    menu/       # Menu dialog and its panels
    ui/         # Modal, Button, Switch, ChoiceGroup
```

---

## Attribution

The VeriQuery logo is © VeriQuery.com and is used with permission. While this project is MIT-licensed, the VeriQuery logo may only be used to identify this project and VeriQuery.com.

## License

[MIT](LICENSE) © 2026 Jacob Norr (MagicInUse). The VeriQuery logo is not covered; see Attribution above.
