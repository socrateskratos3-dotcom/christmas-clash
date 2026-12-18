// Card Battle Wiki: a data-driven encyclopedia built from the same card data the engine uses, so it can never go out of date.
// Cards (search, filters, full entry pages), Keywords, Classes, Rules, Rarity. window.CBWIKI = { init, render, openCard, openKeyword }
(function () {
  'use strict';
  let H = null, built = false;
  const RAR = { Common: '#9aa4c4', Rare: '#4a9bff', Epic: '#c05bff', Legendary: '#ffd24a', Mastery: '#ff7ad9' };
  const CLS = { Rusher: '#ff9f1a', Brawler: '#ff5a64', Tank: '#4af2ff', Caster: '#b57bff', Angel: '#ffe27a' };
  const CATS = ['Attack', 'Defense', 'Debuff & Control', 'Support', 'Ultimate'];
  const CATICON = { Attack: '⚔️', Defense: '🛡️', 'Debuff & Control': '🌀', Support: '💚', Ultimate: '🌟' };
  const CATDESC = {
    Attack: 'Deals damage. Cheap and reliable, the backbone of every hand.',
    Defense: 'Shields, dodges and damage reduction. Buys time for your fighters.',
    'Debuff & Control': 'Weakens, slows, locks or disrupts the enemy team.',
    Support: 'Healing, drawing cards, Energy and Hype for a faster game.',
    Ultimate: 'A powerful finisher costing 3 Energy. Silence stops it, and a full Hype bar makes it 1 cheaper.' };
  const WHO = { E: 'the chosen enemy', S: 'the fighter playing it', EA: 'every enemy', A: 'the chosen ally', AA: 'every ally', ER: 'a random enemy' };
  const TGTL = { E: 'One enemy (you choose)', S: 'Self (the fighter playing it)', EA: 'All enemies', A: 'One ally (you choose)', AA: 'All allies', ER: 'A random enemy' };
  const SNAME = { jam: 'Jam', silence: 'Silence', stun: 'Stun', mark: 'Mark', burnout: 'Burnout', noheal: 'No Heal' };
  const hasSt = (c, n) => c.fx.some(o => o.k === 'status' && o.name === n);
  const hasK = (...ks) => c => c.fx.some(o => ks.includes(o.k));

  // ---- the keyword glossary (descriptions follow the engine's rules) -----------------------------------------------------
  const KW = [
    { id: 'shield', n: 'Shield', i: '🛡️', col: '#7ad7ff', g: 'Defense', has: hasK('shield'), d: 'Shield soaks damage before HP is touched. Shield you gain lasts through the next round, then fades.', t: 'Stack Shield on a fighter before a big enemy turn. Remember Shield comes off before HP, so it also protects against multi-hit cards.' },
    { id: 'hype', n: 'Hype', i: '✨', col: '#ffd24a', g: 'Resource', has: hasK('hype'), d: 'Each fighter has a Hype bar (0 to 100). At 100, that fighter\'s first Ultimate each round costs 1 less Energy. Playing an Ultimate resets Hype to 0.', t: 'Cards that add Hype turn an expensive Ultimate into a 2-Energy play.' },
    { id: 'mark', n: 'Mark', i: '🎯', col: '#ff7ad9', g: 'Debuff', has: c => hasSt(c, 'mark'), d: 'A Marked enemy takes 20% more damage from the next hit it receives. The Mark is used up by that hit.', t: 'Play a Mark card early in the round, then follow up with your strongest attack on the same target.' },
    { id: 'stun', n: 'Stun', i: '💫', col: '#ffd24a', g: 'Debuff', has: c => hasSt(c, 'stun'), d: 'A stunned fighter\'s next card does nothing (the Energy is still spent).', t: 'Best on fast enemies that would act before your fighters.' },
    { id: 'silence', n: 'Silence', i: '🤐', col: '#b57bff', g: 'Debuff', has: c => hasSt(c, 'silence'), d: 'A silenced fighter cannot play Ultimate cards.', t: 'Use it on an enemy with a full Hype bar to shut down their big move.' },
    { id: 'jam', n: 'Jam', i: '🧷', col: '#ff9f1a', g: 'Debuff', has: c => hasSt(c, 'jam'), d: 'A jammed fighter\'s next card costs 1 more Energy. Jam is removed when that fighter plays a card.', t: 'Good against teams that rely on spending all 3 Energy every round.' },
    { id: 'burnout', n: 'Burnout', i: '🔥', col: '#ff5a64', g: 'Debuff', has: c => hasSt(c, 'burnout'), d: 'A burned-out fighter loses 10 HP at the end of each round while it lasts.', t: 'Damage that ignores Shield, so it is strong against heavily shielded teams.' },
    { id: 'noheal', n: 'No Heal', i: '🚫', col: '#ff8a92', g: 'Debuff', has: c => hasSt(c, 'noheal'), d: 'A fighter with No Heal cannot be healed.', t: 'Counter to healing-based teams.' },
    { id: 'lock', n: 'Lock', i: '🔒', col: '#8aa4ff', g: 'Debuff', has: hasK('disablenext'), d: 'The target\'s next card that costs at least the stated Energy is cancelled.', t: 'Aim it at the enemy\'s strongest fighter to cancel their expensive play.' },
    { id: 'forced', n: 'Forced Target', i: '🧲', col: '#ff9f1a', g: 'Control', has: hasK('forcetarget'), d: 'The enemy\'s attacks must hit the ally you pick, instead of their own choice.', t: 'Pick a Tank with Shield as the forced target.' },
    { id: 'taunt', n: 'Taunt', i: '📢', col: '#4af2ff', g: 'Defense', has: hasK('taunt'), d: 'Single-target enemy attacks must hit this fighter.', t: 'Taunt on your Shielded Tank protects your fragile fighters.' },
    { id: 'intercept', n: 'Intercept', i: '🤝', col: '#4af2ff', g: 'Defense', has: hasK('intercept'), d: 'This fighter takes the hit that was meant for an ally.', t: 'Pairs well with Shield and damage reduction on the interceptor.' },
    { id: 'evade', n: 'Evade', i: '💨', col: '#9dffb0', g: 'Defense', has: hasK('evade'), d: 'The fighter dodges the next attack aimed at it.', t: 'Strongest against big single hits and Ultimates.' },
    { id: 'reflect', n: 'Reflect', i: '🪞', col: '#c8f4ff', g: 'Defense', has: hasK('reflect'), d: 'Sends a percentage of the damage taken back at the attacker.', t: 'Great against all-in attackers.' },
    { id: 'retaliate', n: 'Retaliate', i: '»', col: '#c8f4ff', g: 'Defense', has: hasK('retaliate'), d: 'For the round it lasts, every hit this fighter takes goes back at its attacker for the stated percentage of the damage (Shield-absorbed damage counts). Unlike Reflect, it works on every single hit.', t: 'Play it on a sturdy fighter and the enemy has to choose between hitting it and hurting itself. Multi-hit cards suffer most.' },
    { id: 'anger', n: 'Anger', i: '!', col: '#ff9a3a', g: 'Modifier', has: hasK('anger'), d: 'While Anger lasts, each hit this fighter takes adds one stack. Its next damaging card deals +10% per stack (up to 10 stacks), then the stacks reset.', t: 'Pair with Shield or Retaliate so being attacked feeds your next big hit.' },
    { id: 'critimmune', n: 'Crit Immunity', i: '💎', col: '#c8f4ff', g: 'Defense', has: hasK('critimmune'), d: 'Blocks the next critical hit (crits deal 50% more damage).', t: 'Worth it when the enemy plays high-damage cards.' },
    { id: 'reduce', n: 'Damage Reduction', i: '🧱', col: '#7ad7ff', g: 'Defense', has: hasK('incomingreduce', 'nexthitreduce'), d: 'Cuts damage taken by a percentage or a flat amount for a short time.', t: 'Works on top of Shield for very sturdy fighters.' },
    { id: 'atk', n: 'Attack Up / Down', i: '⚔️', col: '#ff5a64', g: 'Modifier', has: hasK('atkmod'), d: 'Changes how much damage a fighter deals, as a percentage, for a number of rounds.', t: 'Lowering enemy Attack is like a delayed Shield for your whole team.' },
    { id: 'weaken', n: 'Weaken', i: '📉', col: '#ff8a92', g: 'Modifier', has: hasK('dmgoutmod'), d: 'Reduces the damage the target deals for a short time.', t: 'Cast it before the enemy acts.' },
    { id: 'spd', n: 'Speed Up / Down', i: '🐌', col: '#ffd24a', g: 'Modifier', has: hasK('spdmod'), d: 'Cards resolve fastest fighter first. Changing Speed changes who acts first in the round.', t: 'Slow the enemy so your Shield lands before their attack.' },
    { id: 'acc', n: 'Accuracy Down', i: '🌫️', col: '#b9a8ee', g: 'Modifier', has: hasK('accmod'), d: 'The target\'s attack cards have a chance to miss completely.', t: 'Strong against a single big attacker.' },
    { id: 'nab', n: 'Next Attack Bonus', i: '➕', col: '#ffd24a', g: 'Modifier', has: hasK('nextattackbonus'), d: 'The next attack the target plays deals extra damage.', t: 'Chain it with a high-cost attack from the same fighter.' },
    { id: 'draw', n: 'Draw / Look', i: '🃏', col: '#4af2ff', g: 'Resource', has: hasK('draw', 'preview'), d: 'Take more cards into your hand (maximum hand size is 6). Strategic Planning lets you look at three cards and keep one.', t: 'Do not draw when your hand is already full.' },
    { id: 'energy', n: 'Energy', i: '⚡', col: '#4af2ff', g: 'Resource', has: hasK('energynext', 'energylose'), d: 'Everyone gets 3 Energy each round. Some cards give extra Energy next round, or take Energy from the enemy team.', t: 'Extra Energy lets you play four or five cards in one round.' },
    { id: 'heal', n: 'Heal', i: '💚', col: '#6bff7a', g: 'Support', has: hasK('heal'), d: 'Restores HP, up to a fighter\'s maximum. A fighter with No Heal cannot be healed.', t: 'Healing a Shielded fighter wastes nothing, because Shield absorbs first.' },
    { id: 'cleanse', n: 'Cleanse', i: '🧼', col: '#9dffb0', g: 'Support', has: hasK('cleanse'), d: 'Removes debuffs from a fighter.', t: 'Save it for Stun, Silence or Jam on your key fighter.' },
    { id: 'dispel', n: 'Dispel', i: '🧹', col: '#ff7ad9', g: 'Control', has: hasK('removebuffs'), d: 'Strips every buff from the target. Audit Apocalypse deals extra damage for each buff removed.', t: 'Dispel first, then hit.' },
    { id: 'shieldbreak', n: 'Shield Breaking', i: '🔨', col: '#ff9f1a', g: 'Control', has: hasK('removeshield', 'stealshield', 'transfershield'), d: 'Removes, steals or moves Shield.', t: 'Counter to Shield stacking.' },
    { id: 'execute', n: 'Execute', i: '☠️', col: '#ff5a64', g: 'Finisher', has: hasK('execute'), d: 'Instantly defeats a target below a set percentage of its HP.', t: 'Bring a target low first, then execute.' },
    { id: 'push', n: 'Push / Delay', i: '⏩', col: '#ffd24a', g: 'Control', has: hasK('push', 'delay'), d: 'The target\'s remaining actions this round move to the end of the order.', t: 'Delay a fast enemy so your slower fighters act before it.' },
    { id: 'bonus', n: 'Bonus Action', i: '🎁', col: '#6bff7a', g: 'Support', has: hasK('bonusaction'), d: 'Instantly plays a cheap card from the same fighter\'s hand, for free.', t: 'Keep cheap cards on the fighter that has this.' },
    { id: 'summon', n: 'Intern', i: '🧑‍💼', col: '#9dffb0', g: 'Support', has: hasK('summon'), d: 'Summons an Intern that hits a random enemy at the end of every round. Area attacks hit it too.', t: 'Slow burn damage that grows over a long fight.' },
    { id: 'selfhp', n: 'Self Damage', i: '💔', col: '#ff5a64', g: 'Cost', has: hasK('selfhp'), d: 'The fighter loses HP to play the card, in exchange for more power.', t: 'Shield or heal the fighter afterwards.' },
    { id: 'multi', n: 'Multi-Hit', i: '💥', col: '#ff9f1a', g: 'Attack', has: c => c.fx.some(o => o.k === 'dmg' && o.hits > 1), d: 'Hits several times. Each hit is reduced by Shield separately and can trigger effects like Mark.', t: 'Excellent for chewing through Shield.' },
    { id: 'aoe', n: 'Area Attack', i: '🌊', col: '#b57bff', g: 'Attack', has: c => c.tgt === 'EA' && c.fx.some(o => o.k === 'dmg'), d: 'Hits all three enemies at once (and the Intern, if they have one).', t: 'Best when the enemy team is spread evenly.' },
    { id: 'cond', n: 'Bonus Damage', i: '➕', col: '#ff7ad9', g: 'Attack', has: c => c.fx.some(o => o.k === 'dmg' && (o.bonusIf || o.perBuffRemoved)), d: 'Deals extra damage when a condition is met, such as the target having Shield or a debuff.', t: 'Read the condition, then set it up.' },
    { id: 'ult', n: 'Ultimate', i: '🌟', col: '#ffd24a', g: 'Type', has: c => c.cat === 'Ultimate', d: 'The strongest cards. They cost 3 Energy, cannot be played while Silenced, and become 1 cheaper with a full Hype bar.', t: 'Build Hype, then land your Ultimate.' } ];

  const CLASSINFO = {
    Rusher: ['Fast attackers', 'Quick strikes that act early, with cards that draw and build Hype.'],
    Brawler: ['Heavy hitters', 'High damage, often with a cost: self damage or a big single strike.'],
    Tank: ['Protectors', 'Shield, Taunt, Intercept and damage reduction. They keep the team alive.'],
    Caster: ['Controllers', 'Debuffs, area damage and tricks that weaken the enemy team.'],
    Angel: ['Free spirit', 'Has no class cards, so every card is off-class. Fill the hand with your favourites.'] };

  // ---- helpers --------------------------------------------------------------------------------------------------------------
  const esc = s => String(s).replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));
  const pad = id => String(id).padStart(3, '0');
  const rnd = n => (n === 1 ? '1 round' : n + ' rounds');
  function fxText(o, c) {
    const who = o.on === 'self' ? 'the fighter playing it' : WHO[c.tgt] || 'the target';
    switch (o.k) {
      case 'dmg': { let s = 'Deals ' + o.v + ' damage' + (o.hits > 1 ? ', ' + o.hits + ' times (' + o.v * o.hits + ' total)' : '') + ' to ' + who; if (o.bonusIf === 'shield') s += ', +' + o.bonus + ' if the target has Shield'; if (o.bonusIf === 'debuffed') s += ', +' + o.bonus + ' if the target has a debuff'; if (o.perBuffRemoved) s += ', +' + o.perBuffRemoved + ' for each enemy buff removed'; return s; }
      case 'shield': return 'Gives ' + o.v + ' Shield to ' + who;
      case 'heal': return 'Heals ' + o.v + ' HP to ' + who;
      case 'hype': return 'Adds ' + o.v + ' Hype to ' + who;
      case 'selfhp': return o.v < 0 ? 'Costs the fighter ' + -o.v + ' HP' : 'Restores ' + o.v + ' HP to the fighter';
      case 'draw': return 'Draw ' + o.n + ' card' + (o.n > 1 ? 's' : '');
      case 'preview': return 'Look at the top ' + o.n + ' cards of your deck and take ' + o.pick;
      case 'status': return (o.chance !== undefined ? Math.round(o.chance * 100) + '% chance to apply ' : 'Applies ') + SNAME[o.name] + ' to ' + who + (o.dur ? ' for ' + rnd(o.dur) : '') + (o.ifHpBelow !== undefined ? ' (only below ' + Math.round(o.ifHpBelow * 100) + '% HP)' : '');
      case 'atkmod': return (o.pct > 0 ? 'Raises ' : 'Lowers ') + who + '\'s Attack by ' + Math.abs(o.pct) + '% for ' + rnd(o.dur);
      case 'spdmod': return (o.pct > 0 ? 'Raises ' : 'Lowers ') + who + '\'s Speed by ' + Math.abs(o.pct) + '% for ' + rnd(o.dur);
      case 'accmod': return 'Lowers ' + who + '\'s Accuracy by ' + Math.abs(o.pct) + '% for ' + rnd(o.dur);
      case 'dmgoutmod': return 'Reduces damage dealt by ' + who + ' by ' + Math.abs(o.pct) + '% for ' + rnd(o.dur);
      case 'incomingreduce': return 'Reduces damage taken by ' + who + ' by ' + o.pct + '% for ' + rnd(o.dur);
      case 'nexthitreduce': return 'The next hit on ' + who + ' is reduced by ' + o.v;
      case 'retaliate': return 'Returns ' + o.pct + '% of every hit taken by ' + who + ' to its attacker for ' + rnd(o.dur);
      case 'anger': return (o.stacks ? 'Starts with ' + o.stacks + ' Anger stack' + (o.stacks > 1 ? 's' : '') + ' (+10% each)' : 'Anger') + ' on ' + who + ' for ' + rnd(o.dur) + ': each hit taken adds +10% to its next damage';
      case 'reflect': return 'Reflects ' + o.pct + '% of damage back at attackers for ' + rnd(o.dur);
      case 'evade': return who.charAt(0).toUpperCase() + who.slice(1) + ' dodges the next attack';
      case 'critimmune': return 'Blocks the next critical hit on ' + who;
      case 'taunt': return 'Enemy single-target attacks must hit ' + who + ' for ' + rnd(o.dur);
      case 'forcetarget': return who.charAt(0).toUpperCase() + who.slice(1) + '\'s attacks must hit the ally you pick for ' + rnd(o.dur);
      case 'disablenext': return 'Cancels the next card costing ' + o.minCost + '+ Energy that ' + who + ' plays';
      case 'intercept': return o.scope === 'ally' ? 'Takes the hits meant for the chosen ally' : 'Takes the hits meant for any ally';
      case 'cleanse': return 'Removes ' + (o.n ? o.n + ' debuff' + (o.n > 1 ? 's' : '') : 'all debuffs') + ' from ' + who;
      case 'removebuffs': return 'Removes every buff from ' + who;
      case 'removeshield': return o.v === 'all' ? 'Removes all Shield from ' + who : 'Removes up to ' + o.v + ' Shield from ' + who;
      case 'stealshield': return 'Steals up to ' + o.v + ' Shield from ' + who;
      case 'transfershield': return 'Moves up to ' + o.v + ' Shield from the target to a second ally you pick';
      case 'energylose': return 'The enemy team gets ' + o.n + ' less Energy next round';
      case 'energynext': return 'Your team gets +' + o.n + ' Energy next round';
      case 'execute': return 'Instantly defeats ' + who + ' if it is below ' + Math.round(o.pct * 100) + '% HP';
      case 'push': case 'delay': return who.charAt(0).toUpperCase() + who.slice(1) + ' acts last this round';
      case 'bonusaction': return 'Plays one of the fighter\'s cards costing ' + o.maxCost + ' or less for free';
      case 'summon': return 'Summons an Intern (' + o.hp + ' HP) that hits a random enemy for ' + o.dmg + ' each round';
      case 'nextattackbonus': return 'The next attack gains +' + o.v + ' damage';
      default: return o.k;
    }
  }
  const sum = (c, k, f) => c.fx.filter(o => o.k === k).reduce((a, o) => a + f(o), 0);
  const stats = c => ({ dmg: sum(c, 'dmg', o => o.v * (o.hits || 1)), shield: sum(c, 'shield', o => o.v), heal: sum(c, 'heal', o => o.v) });
  let MAX = null;
  function maxes(cards) { if (MAX) return MAX; MAX = { dmg: 1, shield: 1, heal: 1 }; cards.forEach(c => { const s = stats(c); ['dmg', 'shield', 'heal'].forEach(k => { MAX[k] = Math.max(MAX[k], s[k]); }); }); return MAX; }
  const kwOf = c => KW.filter(k => k.has(c));
  const allCards = () => H.ALLC();
  function how(c) {
    if (c.only !== undefined) return 'Mastery card. It is not in packs: master <b>' + esc(c.skin) + '</b> in the main game (300 mastery XP) to unlock it. Only that fighter can carry it.';
    if (c.rarity === 'Common') return 'You start with 2 copies of every Common card. Also in packs (60% per card).';
    return 'Found in card packs (' + { Rare: '28%', Epic: '10%', Legendary: '2%' }[c.rarity] + ' chance per card). Win battles to earn coins for packs.';
  }

  // ---- CSS (injected once) ----------------------------------------------------------------------------------------------------
  const CSS = `
.wk-sub{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
#cbx .wk-sub button{padding:8px 16px;border-radius:18px;font:900 12px system-ui;letter-spacing:1px;text-transform:uppercase;border:1.5px solid #7a5cff66;background:#ffffff0c}
#cbx .wk-sub button.on{border-color:#ffd24a;color:#241400;background:linear-gradient(#ffe27a,#ff9f1a);box-shadow:0 0 14px #ffd24a66}
.wk-search{width:min(100%,520px);padding:11px 16px 11px 40px;border-radius:24px;border:2px solid #7a5cff88;background:#0b0620 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%234af2ff' stroke-width='2.4' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='m20 20-3.5-3.5'/%3E%3C/svg%3E") 14px center/18px no-repeat;color:#fff;font:700 14px system-ui;outline:none}
.wk-search:focus{border-color:#4af2ff;box-shadow:0 0 16px #4af2ff55}
.wk-count{font:800 11px system-ui;letter-spacing:2px;color:#b9a8ee;text-transform:uppercase}
.wk-tile{position:relative}.wk-tile .own{}
.wk-tile .ok{position:absolute;right:4px;bottom:4px;width:18px;height:18px;border-radius:50%;background:#6bff7a;color:#031;font:900 11px/18px system-ui;text-align:center;box-shadow:0 0 8px #6bff7a;z-index:2}
.wk-kws{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px;width:min(100%,1000px)}
.wk-kw{display:flex;gap:10px;align-items:center;border:2px solid color-mix(in srgb,var(--c) 60%,#0000);border-radius:12px;padding:10px 12px;background:linear-gradient(160deg,#261253cc,#0f0826e6);cursor:pointer;text-align:left;transition:transform .12s,box-shadow .12s}
.wk-kw:hover{transform:translateY(-3px);box-shadow:0 0 16px -2px var(--c)}
.wk-kw .ic{flex:0 0 40px;height:40px;border-radius:10px;background:#0008;display:flex;align-items:center;justify-content:center;font-size:22px;border:1.5px solid var(--c)}
.wk-kw b{display:block;font:900 14px system-ui}.wk-kw small{font:700 10px system-ui;letter-spacing:1px;color:#b9a8ee;text-transform:uppercase}
.wk-chip{display:inline-flex;align-items:center;gap:5px;padding:4px 11px;border-radius:14px;border:1.5px solid var(--c);background:#0008;font:800 12px system-ui;cursor:pointer;margin:0 6px 6px 0}
.wk-chip.st{cursor:default}
.wk-cls{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;width:min(100%,1000px)}
.wk-cl{border:2px solid var(--c);border-radius:14px;padding:14px;background:radial-gradient(300px 120px at 50% 0,color-mix(in srgb,var(--c) 30%,#0000),transparent 70%),linear-gradient(#241250,#0c0620);box-shadow:0 0 18px -4px var(--c)}
.wk-cl h4{margin:0;font:900 22px system-ui;font-style:italic;color:var(--c);letter-spacing:2px;text-transform:uppercase}.wk-cl .role{font:800 11px system-ui;letter-spacing:2px;color:#d8ccf5;text-transform:uppercase;margin:2px 0 8px}
.wk-cl p{font-size:12.5px;line-height:1.45;color:#d8ccf5;margin:0 0 10px}.wk-cl .bars{display:flex;flex-direction:column;gap:5px}
.wk-bar{display:flex;align-items:center;gap:8px;font:800 11px system-ui}.wk-bar span{flex:0 0 108px;color:#d8ccf5}.wk-bar .t{flex:1;height:8px;border-radius:5px;background:#0009;overflow:hidden}.wk-bar .t i{display:block;height:100%;background:var(--c,#4af2ff);box-shadow:0 0 8px var(--c,#4af2ff)}.wk-bar em{flex:0 0 36px;text-align:right;font-style:normal;color:#fff}
.wk-rules{display:flex;flex-direction:column;gap:10px;width:min(100%,820px)}
.wk-rule{display:flex;gap:12px;border:1.5px solid #7a5cff55;border-radius:12px;padding:12px 14px;background:linear-gradient(160deg,#261253cc,#0f0826e6)}.wk-rule .n{flex:0 0 34px;height:34px;border-radius:50%;background:linear-gradient(#ffe27a,#ff9f1a);color:#241400;font:900 16px/34px system-ui;text-align:center}
.wk-rule b{display:block;font:900 14px system-ui;color:#ffd24a;margin-bottom:3px}.wk-rule p{margin:0;font-size:13px;line-height:1.5;color:#e4dcf8}
.wk-rar{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;width:min(100%,1000px)}
.wk-ra{border:2px solid var(--c);border-radius:12px;padding:12px;text-align:center;background:#0009;box-shadow:0 0 14px -4px var(--c)}.wk-ra b{display:block;font:900 15px system-ui;letter-spacing:2px;color:var(--c);text-transform:uppercase}.wk-ra .big{font:900 30px system-ui;margin:4px 0}.wk-ra small{display:block;font-size:11px;color:#d8ccf5;line-height:1.4}
.wk-page{text-align:left;position:absolute;inset:0;z-index:1000;overflow:auto;background:radial-gradient(900px 500px at 50% -10%,#3a1a7a,#0d0720 70%);animation:wkin .22s ease-out}
@keyframes wkin{from{opacity:0;transform:translateY(24px)}}
.wk-head{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:8px;padding:8px 12px;background:#0d0720f2;border-bottom:2px solid #7a5cff66}
.wk-head h2{flex:1;margin:0;text-align:center;font:900 16px system-ui;letter-spacing:2px;text-transform:uppercase;color:#ffd24a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cbx .wk-head button{padding:7px 14px;font:900 15px system-ui;border-radius:10px}
.wk-body{display:flex;gap:22px;padding:18px;max-width:1000px;margin:0 auto;align-items:flex-start}
.wk-left{flex:0 0 clamp(210px,30%,300px);display:flex;flex-direction:column;align-items:center;gap:10px;position:sticky;top:70px}
.wk-left .cb-card.big{width:100%;cursor:default;animation:wkfloat 3.4s ease-in-out infinite}.wk-left .cb-card:hover{transform:none}
@keyframes wkfloat{50%{transform:translateY(-6px)}}
.wk-left .cb-card.big .cn{font-size:clamp(15px,2.2vw,20px);padding-top:8px}.wk-left .cb-card.big .ct{font-size:clamp(12px,1.6vw,15px);padding:4px 10px}.wk-left .cb-card.big .ck{font-size:11px}.wk-left .fi{height:90px;filter:drop-shadow(0 4px 6px #000a)}
.wk-right{flex:1;min-width:0;display:flex;flex-direction:column;gap:14px}
.wk-badges{display:flex;gap:6px;flex-wrap:wrap}.wk-badge{padding:4px 12px;border-radius:14px;font:900 11px system-ui;letter-spacing:1.5px;text-transform:uppercase;border:1.5px solid var(--c);color:var(--c);background:#0008}
.wk-dr{position:fixed;inset:0;z-index:100002;background:#0009;display:flex;justify-content:flex-end;animation:wkfade .2s}
.wk-dp{width:min(440px,94vw);height:100%;background:#12102a;border-left:1px solid #ffffff26;display:flex;flex-direction:column;animation:wkslide .25s ease;box-shadow:-20px 0 60px #000a;font-family:Inter,system-ui,sans-serif}
.wk-dr.still,.wk-dr.still .wk-dp{animation:none}
.wk-dh{display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid #ffffff1a;flex:0 0 auto}.wk-dh b{flex:1;font:800 19px Inter,system-ui,sans-serif;color:#fff;min-width:0}
.wk-dh button{width:38px;height:38px;border-radius:11px;border:1px solid #ffffff2a;background:#ffffff12;color:#fff;font:700 18px system-ui;cursor:pointer;padding:0}
.wk-db{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:14px;scrollbar-width:thin}
.wk-dl,.wk-dx{display:flex;flex-direction:column;gap:12px}.wk-dl{align-items:center}.wk-dl .cb-card.big{width:min(230px,62%)!important}
.wk-dx .wk-box{font-size:13.5px}.wk-dx h5{font-size:12px}.wk-kd{font-size:13px;line-height:1.45;margin-top:6px}
@keyframes wkslide{from{transform:translateX(50px);opacity:0}}@keyframes wkfade{from{opacity:0}}
@media (max-width:700px) and (orientation:portrait){.wk-dr{align-items:flex-end}.wk-dp{width:100%;height:84%;border-left:0;border-top:1px solid #ffffff26;border-radius:22px 22px 0 0;animation:wkup .25s ease}@keyframes wkup{from{transform:translateY(60px);opacity:0}}}
.wk-box{border:1.5px solid #7a5cff55;border-radius:12px;padding:12px 14px;background:linear-gradient(160deg,#261253cc,#0f0826e6)}
.wk-box h5{margin:0 0 7px;font:900 11px system-ui;letter-spacing:3px;color:#4af2ff;text-transform:uppercase}
.wk-box p,.wk-box li{font-size:13px;line-height:1.5;color:#e4dcf8;margin:0}.wk-box ul{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px}
.wk-quote{font:700 17px/1.35 system-ui;color:#fff}
.wk-tip{border-color:#ffd24a66;background:linear-gradient(160deg,#3a2a05cc,#150a2ae6)}.wk-tip h5{color:#ffd24a}
.wk-rel{display:flex;gap:8px;overflow-x:auto;padding-bottom:6px}.wk-rel .cb-card{width:96px;flex:0 0 auto}
@media (max-width:700px){.wk-body{flex-direction:column;align-items:stretch;padding:12px}.wk-left{position:static;flex:none}.wk-left .cb-card.big{width:min(62vw,250px)}.wk-kws{grid-template-columns:1fr 1fr}.wk-kw{padding:8px}.wk-kw .ic{flex-basis:34px;height:34px;font-size:18px}.wk-kw b{font-size:12.5px}.wk-bar span{flex-basis:84px}}
`;

  // ---- entry pages (cards and keywords) -----------------------------------------------------------------------------------
  let page = null, stack = [];
  const rootEl = () => document.getElementById('cbx');
  function openPage(kind, arg, list, push) {
    const r = rootEl(); if (!r) return;
    if (!page) { page = H.el('div', 'wk-page'); r.appendChild(page); stack = []; }
    else if (push && page.dataset.kind) stack.push({ kind: page.dataset.kind, arg: page.dataset.arg, list: page._list });
    page.dataset.kind = kind; page.dataset.arg = arg; page._list = list || null; page.scrollTop = 0;
    page.innerHTML = ''; (kind === 'card' ? cardPage : kwPage)(page, arg, list);
  }
  function closePage() { if (page) { page.remove(); page = null; stack = []; } H.sfx('back'); }
  function backPage() { const s = stack.pop(); if (!s) return closePage(); H.sfx('back'); page.dataset.kind = s.kind; page.dataset.arg = s.arg; page._list = s.list; page.innerHTML = ''; page.scrollTop = 0; (s.kind === 'card' ? cardPage : kwPage)(page, s.arg, s.list); }
  function head(p, title, prev, next) {
    const h = H.el('div', 'wk-head'), b = H.el('button', 'x', stack.length ? '‹ Back' : '✕'); b.onclick = backPage; h.appendChild(b);
    if (prev) { const x = H.el('button', '', '‹'); x.onclick = prev; h.appendChild(x); }
    h.appendChild(H.el('h2', '', esc(title)));
    if (next) { const x = H.el('button', '', '›'); x.onclick = next; h.appendChild(x); }
    if (stack.length) { const c = H.el('button', 'x', '✕'); c.onclick = closePage; h.appendChild(c); }
    p.appendChild(h);
  }
  function boxes(left, right, c, dm) {
    const owned = H.CBS.own(c.id); left.appendChild(H.el('div', 'wk-count', owned ? 'You own ×' + owned : 'Not collected yet'));
    const bd = H.el('div', 'wk-badges'); [[c.cls, CLS[c.cls]], [(dm ? '' : CATICON[c.cat] + ' ') + c.cat, '#4af2ff'], [c.rarity, RAR[c.rarity]], [(dm ? '' : '⚡ ') + c.cost + ' Energy', '#4af2ff']].forEach(([t, col]) => { const b = H.el('span', 'wk-badge', t); b.style.setProperty('--c', col); bd.appendChild(b); }); right.appendChild(bd);
    right.appendChild(H.el('div', 'wk-box', '<h5>Card text</h5><div class="wk-quote">' + esc(c.text) + '</div>'));
    right.appendChild(H.el('div', 'wk-box', '<h5>What it does</h5><ul>' + c.fx.map(o => '<li>' + esc(fxText(o, c)) + '</li>').join('') + '</ul>'));
    right.appendChild(H.el('div', 'wk-box', '<h5>Targets</h5><p>' + (TGTL[c.tgt] || c.tgt) + '</p>'));
    const s = stats(c), mx = maxes(allCards().filter(x => x.only === undefined)), rows = [];
    [['dmg', 'Damage', '#ff5a64'], ['shield', 'Shield', '#7ad7ff'], ['heal', 'Heal', '#6bff7a']].forEach(([k, n, col]) => { if (s[k]) rows.push(`<div class="wk-bar" style="--c:${col}"><span>${n} <small style="opacity:.7">(${(s[k] / Math.max(1, c.cost)).toFixed(0)}/energy)</small></span><div class="t"><i style="width:${Math.min(100, 100 * s[k] / mx[k])}%"></i></div><em>${s[k]}</em></div>`); });
    rows.push(`<div class="wk-bar" style="--c:#4af2ff"><span>Energy cost</span><div class="t"><i style="width:${c.cost / 3 * 100}%"></i></div><em>${c.cost}</em></div>`);
    right.appendChild(H.el('div', 'wk-box', '<h5>Numbers</h5><div class="bars" style="display:flex;flex-direction:column;gap:6px">' + rows.join('') + '</div><p style="margin-top:8px;font-size:11.5px;opacity:.75">Bars compare with the biggest card in the game. A fighter of the card\'s own class (' + c.cls + ') gets +10% on these numbers.</p>'));
    const ks = kwOf(c); if (ks.length) { const b = H.el('div', 'wk-box', '<h5>Keywords</h5>'); ks.forEach(k => { if (dm) { b.appendChild(H.el('div', 'wk-kd', '<b style="color:' + k.col + '">' + esc(k.n) + '</b> ' + esc(k.d))); return; } const ch = H.el('span', 'wk-chip', k.i + ' ' + esc(k.n)); ch.style.setProperty('--c', k.col); ch.onclick = () => { H.sfx('ok'); openPage('kw', k.id, null, true); }; b.appendChild(ch); }); right.appendChild(b); }
    right.appendChild(H.el('div', 'wk-box', '<h5>How to get it</h5><p>' + how(c) + '</p>'));
    const tip = ks.length ? ks[0].t : { Attack: 'Pair attacks with Mark or Weaken for bigger turns.', Defense: 'Defense is strongest when you play it before the enemy acts.', 'Debuff & Control': 'Control cards are best on the enemy\'s most dangerous fighter.', Support: 'Support cards pay off over a long game.', Ultimate: 'Build Hype first, then land your Ultimate.' }[c.cat];
    right.appendChild(H.el('div', 'wk-box wk-tip', '<h5>Pro tip</h5><p>' + esc(tip) + '</p>'));
    return ks;
  }
  function drawer(id, list) {
    inject(); const c = allCards().find(x => x.id === +id), rt = document.getElementById('cbx'); if (!c || !rt) return;
    const old = rt.querySelector('.wk-dr'); if (old) old.remove();
    const d = H.el('div', 'wk-dr' + (old ? ' still' : '')), p = H.el('div', 'wk-dp'), hd = H.el('div', 'wk-dh', '<b>' + esc(c.name) + '</b>');
    const idx = list ? list.findIndex(x => x.id === c.id) : -1, nav = idx >= 0 && list.length > 1;
    const go = k => { H.sfx('ok'); const n = list[(idx + k + list.length) % list.length]; drawer(n.id, list); };
    const shut = () => { d.remove(); window.removeEventListener('keydown', esc2, true); }, esc2 = e => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } };
    if (nav) { const a = H.el('button', '', '\u2039'), b = H.el('button', '', '\u203A'); a.onclick = () => go(-1); b.onclick = () => go(1); hd.append(a, b); }
    const x = H.el('button', '', '\u2715'); x.onclick = () => { H.sfx('back'); shut(); }; hd.appendChild(x);
    const body = H.el('div', 'wk-db'), left = H.el('div', 'wk-dl'), right = H.el('div', 'wk-dx'); left.appendChild(H.cardEl(c, undefined, 'big')); const ks = boxes(left, right, c, true);
    const rel = allCards().filter(y => y.id !== c.id && ((y.cls === c.cls && y.cat === c.cat) || (ks[0] && ks[0].has(y)))).sort((a, b) => Math.abs(a.cost - c.cost) - Math.abs(b.cost - c.cost)).slice(0, 8);
    if (rel.length) { const b = H.el('div', 'wk-box', '<h5>Related cards</h5>'), row = H.el('div', 'wk-rel'); rel.forEach(y => { const e = H.cardEl(y, undefined, ''); e.style.width = ''; e.onclick = () => { H.sfx('ok'); drawer(y.id, rel.concat([c])); }; row.appendChild(e); }); b.appendChild(row); right.appendChild(b); }
    body.append(left, right); p.append(hd, body); d.appendChild(p); d.onclick = e => { if (e.target === d) shut(); }; rt.appendChild(d); window.addEventListener('keydown', esc2, true); H.sfx('ok');
  }
  function cardPage(p, id, list) {
    const c = allCards().find(x => x.id === +id); if (!c) return closePage();
    const idx = list ? list.findIndex(x => x.id === c.id) : -1;
    const go = d => { H.sfx('ok'); const n = list[(idx + d + list.length) % list.length]; openPage('card', n.id, list, false); };
    head(p, c.name, idx >= 0 && list.length > 1 ? () => go(-1) : null, idx >= 0 && list.length > 1 ? () => go(1) : null);
    const body = H.el('div', 'wk-body'), left = H.el('div', 'wk-left'), right = H.el('div', 'wk-right');
    left.appendChild(H.cardEl(c, undefined, 'big'));
    if (c.only !== undefined) left.appendChild(H.el('img', 'fi', '')), left.lastChild.src = H.sprite(c.only);
    const ks = boxes(left, right, c, false);
    const rel = allCards().filter(x => x.id !== c.id && ((x.cls === c.cls && x.cat === c.cat) || (ks[0] && ks[0].has(x)))).sort((a, b) => Math.abs(a.cost - c.cost) - Math.abs(b.cost - c.cost)).slice(0, 8);
    if (rel.length) { const b = H.el('div', 'wk-box', '<h5>Related cards</h5>'), row = H.el('div', 'wk-rel'); rel.forEach(x => { const e = H.cardEl(x, undefined, ''); e.style.width = ''; e.onclick = () => { H.sfx('ok'); openPage('card', x.id, rel.concat([c]), true); }; row.appendChild(e); }); b.appendChild(row); right.appendChild(b); }
    body.append(left, right); p.appendChild(body);
  }
  function kwPage(p, id) {
    const k = KW.find(x => x.id === id); if (!k) return closePage();
    head(p, k.n);
    const body = H.el('div', 'wk-body'), right = H.el('div', 'wk-right'), cs = allCards().filter(k.has);
    const top = H.el('div', 'wk-box', '<div style="display:flex;gap:14px;align-items:center"><div class="wk-kw" style="--c:' + k.col + ';cursor:default;padding:0;border:0;background:none"><div class="ic" style="width:64px;height:64px;font-size:34px;flex-basis:64px">' + k.i + '</div></div><div><h5 style="margin:0">' + k.g + '</h5><div class="wk-quote">' + esc(k.n) + '</div></div></div><p style="margin-top:10px">' + esc(k.d) + '</p>');
    right.appendChild(top); right.appendChild(H.el('div', 'wk-box wk-tip', '<h5>Pro tip</h5><p>' + esc(k.t) + '</p>'));
    const b = H.el('div', 'wk-box', '<h5>' + cs.length + (cs.length === 1 ? ' card uses this' : ' cards use this') + '</h5>'), g = H.el('div', 'cb-cards'); g.style.cssText = 'gap:8px;justify-content:flex-start;width:100%';
    cs.forEach(x => { const e = H.cardEl(x, undefined, ''); e.style.width = 'clamp(84px,22vw,112px)'; e.onclick = () => { H.sfx('ok'); openPage('card', x.id, cs, true); }; g.appendChild(e); }); b.appendChild(g); right.appendChild(b);
    body.appendChild(right); body.style.display = 'block'; p.appendChild(body);
  }

  // ---- the wiki tab ---------------------------------------------------------------------------------------------------------
  let sec = 'cards', F = { q: '', cls: 'All', cat: 'All', rar: 'All', cost: 'All', sort: 'Number' };
  function seg(label, key, vals, redraw) {
    const w = H.el('div', 'cb-seg'); w.appendChild(H.el('span', 'fl', label));
    ['All'].concat(vals).forEach(v => { const b = H.el('button', (F[key] === v ? 'on' : ''), v === 'Debuff & Control' ? 'Debuff' : String(v)); b.onclick = () => { F[key] = v; redraw(); }; w.appendChild(b); }); return w;
  }
  function cardsView(box) {
    const search = H.el('input', 'wk-search'); search.placeholder = 'Search cards, effects or keywords…'; search.value = F.q; search.type = 'search';
    const pg = H.pager({ w: innerWidth < 520 ? 76 : 92, r: 1 / 0.7, gap: 8, items: [], count: 'cards' });
    const SORTS = { Number: (a, b) => a.id - b.id, Cost: (a, b) => a.cost - b.cost || a.id - b.id, Name: (a, b) => a.name.localeCompare(b.name), Rarity: (a, b) => ['Common', 'Rare', 'Epic', 'Legendary', 'Mastery'].indexOf(b.rarity) - ['Common', 'Rare', 'Epic', 'Legendary', 'Mastery'].indexOf(a.rarity) || a.id - b.id };
    let timer = 0;
    function draw() {
      const q = F.q.trim().toLowerCase();
      const list = allCards().filter(c => (F.cls === 'All' || c.cls === F.cls) && (F.cat === 'All' || c.cat === F.cat) && (F.rar === 'All' || c.rarity === F.rar) && (F.cost === 'All' || c.cost === F.cost) && (!q || (c.name + ' ' + c.text + ' ' + c.cls + ' ' + c.cat + ' ' + c.rarity + ' ' + kwOf(c).map(k => k.n).join(' ')).toLowerCase().includes(q))).sort(SORTS[F.sort]);
      pg.set(list.map(c => { const t = H.el('div', 'wk-tile'), e = H.cardEl(c, undefined, ''); t.appendChild(e); if (H.CBS.own(c.id)) t.appendChild(H.el('div', 'ok', '✓')); t.onclick = () => drawer(c.id, list); return t; }));
    }
    const filt = H.selBar([['Class', 'cls', ['Rusher', 'Brawler', 'Tank', 'Caster']], ['Type', 'cat', CATS], ['Rarity', 'rar', ['Common', 'Rare', 'Epic', 'Legendary', 'Mastery']], ['Cost', 'cost', [0, 1, 2, 3]], ['Sort', 'sort', Object.keys(SORTS), true]], F, draw);
    filt.insertBefore(search, filt.firstChild);
    search.oninput = () => { F.q = search.value; clearTimeout(timer); timer = setTimeout(draw, 120); };
    box.append(filt, pg.el); draw();
  }
  function kwView(box) {
    const items = [];
    KW.forEach(k => { const n = allCards().filter(k.has).length, t = H.el('div', 'wk-kw', '<div class="ic">' + k.i + '</div><div><b>' + esc(k.n) + '</b><small>' + k.g + ' · ' + n + (n === 1 ? ' card' : ' cards') + '</small></div>'); t.style.setProperty('--c', k.col); t.onclick = () => { H.sfx('ok'); openPage('kw', k.id, null, false); }; items.push(t); });
    box.appendChild(H.pager({ flow: true, cls: 'wk-kws', items, gap: 8 }).el);
  }
  function classView(box) {
    const items = [], all = allCards().filter(c => c.only === undefined);
    ['Rusher', 'Brawler', 'Tank', 'Caster', 'Angel'].forEach(k => {
      const cs = all.filter(c => c.cls === k), d = H.el('div', 'wk-cl'); d.style.setProperty('--c', CLS[k]);
      let h = '<h4>' + k + '</h4><div class="role">' + CLASSINFO[k][0] + '</div><p>' + CLASSINFO[k][1] + '</p>';
      if (cs.length) { h += '<div class="bars">' + CATS.map(ct => { const n = cs.filter(c => c.cat === ct).length; return `<div class="wk-bar"><span>${ct === 'Debuff & Control' ? 'Debuff' : ct}</span><div class="t"><i style="width:${n / 8 * 100}%"></i></div><em>${n}</em></div>`; }).join('') + '</div>'; }
      d.innerHTML = h; if (cs.length) { const b = H.el('button', 'cb-ghost', 'See ' + cs.length + ' ' + k + ' cards'); b.style.marginTop = '10px'; b.onclick = () => { F = { q: '', cls: k, cat: 'All', rar: 'All', cost: 'All', sort: 'Number' }; sec = 'cards'; H.sfx('ok'); H.redraw(); }; d.appendChild(b); }
      items.push(d);
    });
    box.appendChild(H.pager({ flow: true, cls: 'wk-cls', items }).el);
  }
  function rulesView(box) {
    const R = [
      ['Build a squad', 'A team is 3 fighters. Each fighter carries a hand of 4 cards (12 cards in total, at most 2 copies of the same card). Any fighter can carry any card.'],
      ['Draw and Energy', 'Each round you draw 3 cards from your team deck (hand limit 6) and get 3 Energy. Unspent Energy is lost. When the deck runs out, the discard pile is shuffled back in.'],
      ['Pick cards', 'Tap cards from your hand to queue them. Each card costs Energy. Pick targets for cards that need one, then press FIGHT.'],
      ['Both sides act together', 'Both players choose at the same time. Then all cards resolve in order of fighter Speed, fastest first. Speed changes and Delay cards change that order.'],
      ['Defeating fighters', 'A fighter at 0 HP is out, and its cards leave your hand and deck. Defeat all three enemy fighters to win.'],
      ['Class bonus', 'A card played by a fighter of the same class gets +10% damage, Shield and healing.'],
      ['Crits and Mark', 'Attack cards have a 10% chance to crit for 50% more damage. A Marked target takes 20% extra from the next hit.'],
      ['Hype and Ultimates', 'Hype builds from cards. At 100 Hype, a fighter\'s first Ultimate each round costs 1 less Energy. Ultimates cannot be played while Silenced.'],
      ['Overtime', 'From round 14, everyone loses HP at the end of each round, and the loss grows every round, so no fight can stall. At round 30 the team with more total HP wins.'],
      ['Targeting order', 'Forced Target first, then Taunt, then Evade, then Intercept decides who actually takes an attack.'],
      ['Coins and packs', 'Win battles to earn coins, then open packs for new cards. Mastered legendary skins unlock their own Ultimate card.'] ];
    box.appendChild(H.pager({ flow: true, cls: 'wk-rules', items: R.map(([t, d], i) => H.el('div', 'wk-rule', '<div class="n">' + (i + 1) + '</div><div><b>' + t + '</b><p>' + d + '</p></div>')) }).el);
  }
  function rarityView(box) {
    const all = allCards(), items = [], odds = { Common: '60%', Rare: '28%', Epic: '10%', Legendary: '2%', Mastery: '—' };
    ['Common', 'Rare', 'Epic', 'Legendary', 'Mastery'].forEach(r => { const cs = all.filter(c => c.rarity === r), own = cs.filter(c => H.CBS.own(c.id) > 0).length, t = H.el('div', 'wk-ra', '<b>' + r + '</b><div class="big">' + own + '/' + cs.length + '</div><small>' + (r === 'Mastery' ? 'Not in packs. Unlocked by mastering a legendary skin (300 XP).' : 'Pack chance per card: ' + odds[r] + (r === 'Common' ? '. You start with 2 of each.' : '')) + '</small>'); t.style.setProperty('--c', RAR[r]); t.style.cursor = 'pointer'; t.onclick = () => { F = { q: '', cls: 'All', cat: 'All', rar: r, cost: 'All', sort: 'Number' }; sec = 'cards'; H.sfx('ok'); H.redraw(); }; items.push(t); });
    CATS.forEach(ct => { const cs = all.filter(c => c.cat === ct && c.only === undefined); const costs = cs.map(c => c.cost); items.push(H.el('div', 'wk-rule', '<div class="n" style="background:none;font-size:18px;font-weight:900">' + ct.charAt(0) + '</div><div><b>' + ct + ' · ' + cs.length + ' cards · cost ' + Math.min(...costs) + '-' + Math.max(...costs) + '</b><p>' + CATDESC[ct] + '</p></div>')); });
    box.appendChild(H.pager({ flow: true, cls: 'wk-mix', items }).el);
  }

  function inject() { if (!built) { const s = document.createElement('style'); s.id = 'cbw'; s.textContent = CSS; document.head.appendChild(s); built = true; } }
  function render(box) {
    inject();
    H.redraw = () => { box.innerHTML = ''; render(box); };
    const sub = H.el('div', 'wk-sub');
    [['cards', 'Cards'], ['kw', 'Keywords'], ['cls', 'Classes'], ['rules', 'Rules'], ['rar', 'Rarity']].forEach(([k, n]) => { const b = H.el('button', k === sec ? 'on' : '', n); b.onclick = () => { if (sec === k) return; sec = k; H.sfx('ok'); H.redraw(); }; sub.appendChild(b); });
    const pane = H.el('div', 'cb-subc'); box.append(sub, pane);
    ({ cards: cardsView, kw: kwView, cls: classView, rules: rulesView, rar: rarityView })[sec](pane);
  }
  function init(h) { H = Object.assign(H || {}, h); }
  function openCard(id) { if (H) { H.sfx('ok'); openPage('card', id, null, false); } }
  function openKeyword(id) { if (H) openPage('kw', id, null, false); }
  window.CBWIKI = { init, render, openCard, openKeyword, drawer, KW };
})();
