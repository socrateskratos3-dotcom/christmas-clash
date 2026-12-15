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
