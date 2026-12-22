// Original line-icon set (24x24 grid, 1.8 stroke). One visual language for the whole game. No emoji in the UI.
(function (root) {
  'use strict';
  const P = {
    coin: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 9.5v5"/>',
    trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 21h8M10 18h4"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z"/>',
    swords: '<path d="M4 4l9 9M20 4l-9 9M11 13l-5 5M13 13l5 5M5 19l-2 2M19 19l2 2M8 16l-3 3M16 16l3 3"/>',
    heroes: '<path d="M5 12a7 7 0 0 1 14 0v7H5z"/><path d="M5 12h14M12 5v7M9 16h6"/>',
    squad: '<circle cx="12" cy="7" r="3"/><circle cx="5" cy="10" r="2.2"/><circle cx="19" cy="10" r="2.2"/><path d="M6 20v-3a6 6 0 0 1 12 0v3zM1.5 18v-2a3.5 3.5 0 0 1 3.5-3.5M22.5 18v-2a3.5 3.5 0 0 0-3.5-3.5"/>',
    chest: '<rect x="3" y="9" width="18" height="11" rx="1.5"/><path d="M3 9a9 4.5 0 0 1 18 0M12 9v5M10 14h4"/>',
    bag: '<path d="M6 8h12l1.5 12h-15z"/><path d="M9 8V6a3 3 0 0 1 6 0v2M9 12h6"/>',
    arena: '<path d="M4 9l8-5 8 5M3 9h18M5 9v10M9 9v10M15 9v10M19 9v10M2 19h20M2 22h20"/>',
    scroll: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
    orb: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    fist: '<rect x="5" y="9" width="14" height="10" rx="3"/><path d="M9 9V6M12 9V5M15 9V6M5 13h-2"/>',
    dagger: '<path d="M20 4L10 14M10 14l-1 3 3-1M7 17l-4 4M14 8l2 2"/>',
    wings: '<path d="M12 20c-2-5-6-6-9-6 1-5 5-8 9-8M12 20c2-5 6-6 9-6-1-5-5-8-9-8M12 6v14"/>',
    heart: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/>',
    bolt: '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>',
    boot: '<path d="M8 3h6v8l5 3v5H5v-6l3-1zM5 16h14"/>',
    helmet: '<path d="M5 13a7 7 0 0 1 14 0v5H5zM5 13h14M12 6v7"/>',
    armor: '<path d="M4 6l4-2 4 2 4-2 4 2-2 4v10H6V10z"/><path d="M12 6v14"/>',
    sword: '<path d="M14 4l6-1-1 6-9 9-4-4z"/><path d="M6 16l-3 3M9 19l-3 2M5 13l6 6"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
    soundOn: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
    soundOff: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    skull: '<path d="M5 12a7 7 0 0 1 14 0v3l-2 1v3H7v-3l-2-1z"/><circle cx="9.5" cy="12" r="1.2"/><circle cx="14.5" cy="12" r="1.2"/>',
    reset: '<path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4"/>',
    cloud: '<path d="M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9.5a4.2 4.2 0 0 1-.5 8.5z"/><path d="M12 16v-5M9.8 13l2.2-2.2 2.2 2.2"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>'
  };
  // filled silhouettes for the battle scene
  const SCENE = {
    tree: '<path d="M12 1l6 8h-3.5l5 7H15l3 5H6l3-5H4.5l5-7H6z"/><rect x="11" y="21" width="2" height="3"/>',
    castle: '<path d="M2 24V10h3V6h2v4h2V4l3-3 3 3v6h2V6h2v4h3v14z"/><path d="M10.5 24v-5a1.5 1.5 0 0 1 3 0v5" fill="#000" opacity=".5"/>'
  };
  const ROLE_IC = { TANK: 'shield', CASTER: 'orb', BRAWLER: 'fist', RUSHER: 'dagger', ANGEL: 'wings' };
  const ROLE_NAME = { TANK: 'Tank', CASTER: 'Caster', BRAWLER: 'Brawler', RUSHER: 'Assassin', ANGEL: 'Angel' };
  const SLOT_IC = { head: 'helmet', armor: 'armor', boots: 'boot', weapon: 'sword' };
  const ic = (n, cls) => `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${P[n] || ''}</svg>`;
  const scene = (n, cls, style) => `<svg class="scene ${cls || ''}" style="${style || ''}" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${SCENE[n]}</svg>`;
  root.Icons = { ic, scene, ROLE_IC, ROLE_NAME, SLOT_IC };
})(window);
