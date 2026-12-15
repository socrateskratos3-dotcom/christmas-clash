# Card Battle rules (phase 0 draft)

Proposals to test in the simulator. Change numbers in `tools/make_cards.py`, run `python3 tools/make_cards.py`, then `node validate.js`.

## Battle
- Each side has 3 fighters. Each fighter carries 4 cards (no duplicates on one fighter, at most 2 copies of a card per team). The team deck is 12 cards.
- A **round**: both teams draw 3 cards and get 3 energy, pick cards in secret, then actions resolve in fighter speed order (fastest first). Hand carries over, up to 6 cards. Unused energy is lost.
- An **action** is one card played. A **round** is one pass of everyone's actions. No other time words are used on cards.
- A card of the fighter's own class gets +10% effect. Attack cards are also scaled by the fighter's Power (about 0.9 to 1.16).
- A fighter is defeated at 0 HP. The team that loses all fighters loses the battle.

## Targets
`E` one chosen enemy, `EA` all enemies, `ER` a random enemy, `S` self, `A` one chosen ally (may be self), `AA` all allies.
An effect with `on: self | allies | enemies` acts on that group instead of the card target.

## Keywords
| Keyword | Rule |
| --- | --- |
| Shield | Absorbs damage before HP. Lasts until the end of the next round. |
| Heal | Restores HP, never above the maximum. |
| Hype | A 0 to 100 meter per fighter. At 100, its next Ultimate costs 1 less energy, then Hype resets to 0. |
| Attack | Always a percentage change to the damage a fighter deals. |
| Draw | Take cards from the team deck; when empty, shuffle the discard pile back in. |
| Energy | 3 per round. "Gain 1 Energy next round" adds 1 to the next round. |
| Jam | The target's next card costs 1 more energy. |
| Silence | The target cannot play Ultimate cards for the stated time. |
| Stun | The target skips its next action. |
| Mark | The next attack on the marked fighter deals 20% more, then the Mark ends. |
| Burnout | The fighter loses 10 HP at the end of each round for the stated time. |
| Evade | The next single-target attack on this fighter misses. |
| Execute | Defeats the target if its HP is below the stated percentage (after any damage). |
| Taunt | Enemy single-target cards must pick this fighter for 1 round. |
| Intercept | The next single-target attack on an ally hits this fighter instead. |
| Reflect | Returns a percentage of the damage this fighter takes this round to the attacker. |
| Push / Delay | The target acts last this round. |
| Critical hit | 10% chance on any damaging card, +50% damage. Corporate Insurance prevents the next one. |
| Summon | Recruitment Drive adds a temporary Intern: 50 HP, no cards, hits for 10 each round. |

## Assumptions made while structuring the cards
These numbers were not on the cards. See the `note` field in `cards.json`.
- Printer Punch: +10 damage against a target with Shield.
- Annual Review Beatdown: +15 damage against a target with any debuff.
- Contract Crusher removes the 20 Shield before its damage lands.
- Angry Email, Broken Elevator and Mandatory Team Meeting debuffs last 2 rounds.
- Micromanagement and Corporate Merger need a second pick (an ally).

## Rule fixes applied to the sheet text
- Hype: three cards used 1 or 2; now 10 and 20.
- Attack: three cards used flat numbers; now percentages (Angry Email 10%, Performance Review 15%, Motivational Speech 15%).
- "Turn" became "round" on every card; 22 cards have different text than the printed art (see `sheetText` in `cards.json`).
- One rarity per card: 30 Common, 40 Rare, 25 Epic, 5 Legendary (the five strongest Ultimates).
- 25 cards per class.

## Engine decisions (phase 1)
- **Durations**: the round an effect is applied counts as round 1. "Next round" effects (Jam, Silence, No-heal, Taunt, Mark, Stun, Force target, Disable, Overtime) also cover the round after, so they still bite a fighter that already acted.
- **Stun** skips the fighter's next action, even if that action is in a later round. **Jam** adds 1 to the fighter's first card of the next round.
- **Accuracy** (Spreadsheet Confusion): that percentage becomes a chance the fighter's damage cards miss.
- **Micromanagement**: the second pick is one of your own fighters; the target's attacks must hit that fighter.
- **Corporate Merger**: moves 20 Shield from the first pick to the second.
- **Team Leader**: the ally plays one cost-1 (or cheaper) card from the hand right away, for free, at a random enemy.
- **Strategic Planning**: the player picks one of 3 on the screen; the CPU takes the first.
- **Intern**: hits a random enemy for 10 at the end of each round. Only attacks that hit all enemies can damage it.
- **Both teams defeated at once** is a draw. After 30 rounds the team with more HP left wins.
- **Hype** only comes from cards (a passive gain per action exists as a setting, off).
- **HP scale** is 1.0: a greedy player vs a greedy player finishes in a median of 7 rounds. Random players take much longer, so phase 2 re-measures with the real CPU.

## Balance pass 1 (phase 2, from `tools/sim.js`, 10,000 battles with the normal CPU)
- Seat order: 50.1% for the first seat. Classes: 48.7% to 50.9%. Archangel: 51.8% after HP 160 to 72.
- Median battle 8 rounds, 90% finish within 17. **Overtime**: from round 14 every fighter loses 6 HP, then 12, 18 and so on, so no battle stalls.
- Ultimates still win 57 to 63% of battles when they are in the deck, which is the expected edge for 3-energy finishers.
- Nerfed: System Shutdown (55 AoE and Silence, then 45 AoE, no Silence), Printer of Doom 32, Payroll Apocalypse 28, World's Best Employee 70, The Boss Is Watching 50, Promotion To Glory 70. Endless Meeting now costs 3. Legal Department reflects 35%. Corporate Restructuring costs 2.
- **Energy ramp** (2,3,3,4 or 3,3,3,4) changed nothing measurable, so energy stays a flat 3.
- Weakest cards (43 to 45%): Internal Investigation, Unpaid Leave, Group Chat, Office Rumor Network, Spreadsheet Confusion. The CPU values utility cards low, so part of this is the CPU. Left alone until human games show more.
- Fighter HP is tuned per fighter in `tools/tune.json` (multipliers on `fighters.base.json`); `node tools/sim.js` then `node tools/tune.js` repeats the pass.

## CPU levels (`cpu.js`)
Easy picks at random. Normal scores every card and plays the best set that fits the energy. Hard tries its 12 best sets against a guess of your hand. Normal beats Easy 82% of the time; Hard beats Normal 54% and Easy 78%, so Hard is only a little stronger than Normal for now.
