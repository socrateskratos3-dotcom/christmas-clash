# Card Battle (work in progress)

Axie-style 3v3 card battles for Christmas Clash using the Office Mayhem cards.

- `cards.json`: the 100 cards as data (cost, category, class, rarity, targets and effects).
- `RULES.md`: battle rules, keyword rules and the assumptions made.
- `validate.js`: `node validate.js` checks the data.
- `tools/make_cards.py`: generates `cards.json`. Edit numbers there.
- `tools/extracted_text.json`: the text read from the original card SVGs.

Not in the game yet. Next: the battle engine, then the simulator and CPU opponent.
