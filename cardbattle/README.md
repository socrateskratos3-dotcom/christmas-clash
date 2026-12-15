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

Not in the game yet. Next: the battle screen (phase 3).
