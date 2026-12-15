# Card Battle (work in progress)

Axie-style 3v3 card battles for Christmas Clash using the Office Mayhem cards.

- `cards.json`: the 100 cards as data (cost, category, class, rarity, targets and effects).
- `RULES.md`: battle rules, keyword rules and the assumptions made.
- `validate.js`: `node validate.js` checks the data.
- `tools/make_cards.py`: generates `cards.json`. Edit numbers there.
- `tools/extracted_text.json`: the text read from the original card SVGs.

- `engine.js`: the battle engine (no screen, seeded, same result on every device). Node and browser.
- `test.js`: `node test.js` runs a test per mechanic plus 1500 fuzz battles (replay check, bounds, every card played).
- `fighters.json`: the 49 fighters' class, HP, speed and power from the game.
- `tools/length.js`: measures battle length for different HP scales.

- `cpu.js`: the CPU opponent (easy, normal, hard).
- `tools/sim.js`, `tools/tune.js`, `tools/cpu-strength.js`: the balance simulator, the fighter HP tuner and the CPU strength check.

- `ui.js`: the battle screen (DOM overlay using the game's own 49 fighter sprites). Opens from the CARD BATTLE button on the fighter select screen.
- `tools/art.py`: renders the 100 card artworks to `site/cards/*.webp`. `tools/build.py`: bundles cards, engine, CPU and screen into `christmas-clash.html`, then regenerates `site/play.html` and the Android copy. **Run `python3 cardbattle/tools/build.py` after any change here.**

Next: collections and card packs (phase 4), then online ranked.

## Ranked online (phase 5)
- `net.js`: matchmaking (`cb_find` in Supabase, rating-based window that widens while waiting) then a direct PeerJS link. Both players run the same engine from a shared seed and swap only their picks each round; a state hash is compared after every round and a mismatch cancels the match.
- Never call `CB.autoPick`/`CB.legal`-style helpers with the default RNG on one client only: `autoPick` uses the battle RNG unless you pass `Math.random`, which desyncs the two games.
- Results: each player reports (with the team they played); the server checks card ownership, applies Elo (K=32) and coins once both reports agree, or after 3 minutes for a loss/forfeit report. SQL is in `site/supabase/cards.sql`.

## Adventure and daily gauntlet (phase 6)
- `pve.js`: 10 Office Tower stages (fixed seeded enemy teams, bosses at 5 and 10 with extra HP and Legendary cards) and the daily gauntlet (5 battles, seeded by the UTC date, same enemies for everyone).
- First clear of each stage pays coins (40/40/50/60/150/70/80/90/100/300). Gauntlet pays 20/50/90/140/220 for 1-5 wins, one run per UTC day (resets 08:00 Manila time); a loss or quitting ends the run.
- Progress is saved on the server (`cb_adv_clear`, `cb_daily_*` in `site/supabase/cards.sql`, with 20 s guards and unlock-order checks) or on the device when signed out.

## Polish (phase 7)
- Phone layout: tabs scroll on their own row, fighters scale with the arena (container query units, with a vh fallback), hand wraps to 3 cards per row in portrait, deck editor shrinks on short screens.
- First-time "How to play" (re-open with the ? button), battle sound effects (synth, follow the game's sound toggle).
- Battle/end overlays now sit above fighter sprites (z-index 1000).

## Mastery skin Ultimates (phase 8)
- `skincards.json`: 8 extra Ultimates (ids 101-108, rarity `Mastery`), one per legendary skin (fighters 47, 3, 27, 2, 0, 32, 4, 8). Each card has `only: <fighter id>`: only that fighter may carry it (`validateTeam` enforces it), and it is unlocked when you master that fighter in the main game (300 mastery XP, the same rule as the skin). They never appear in packs, the CPU's hands or the simulator.
- Art: `python3 cardbattle/tools/skinart.py` builds `site/cards/101..108.webp` from the skin portraits.
- Mastered skins also show up on your fighters in card battles (and your ranked opponent sees them). Server checks (`cb_card_count` in `cards.sql`) read the `mastery` table.
