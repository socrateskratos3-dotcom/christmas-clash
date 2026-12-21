'use strict';
// Shared UI helpers: DOM shortcuts, formatting, toast, modal. Loaded before battle-view.js and app.js.
const { ic, scene, ROLE_IC, ROLE_NAME, SLOT_IC } = Icons;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : String(Math.round(n)));
const REDUCED = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

function toast(msg, icon) {
  const d = document.createElement('div');
  d.className = 'toast'; d.setAttribute('role', 'status');
  d.innerHTML = ic(icon || 'unlock') + '<span>' + esc(msg) + '</span>';
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 2600);
}

// openModal({title, body (trusted html), actions:[{label, cls, fn}]}). fn returning false keeps the modal open.
function openModal({ title, body, actions = [{ label: 'Close' }], onOpen }) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="panel modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="panel-h">${esc(title)}</div><div>${body}</div><div class="acts"></div></div>`;
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
  const acts = bg.querySelector('.acts');
  actions.forEach((a) => {
    const b = document.createElement('button');
    b.className = 'btn ' + (a.cls || 'ghost'); b.textContent = a.label;
    b.onclick = () => { if (!a.fn || a.fn(bg) !== false) close(); };
    acts.appendChild(b);
  });
  bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(bg);
  const first = acts.querySelector('button.go,button.no') || acts.querySelector('button');
  if (first) first.focus();
  if (onOpen) onOpen(bg);
  return close;
}
