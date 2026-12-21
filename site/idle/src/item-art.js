// Item artwork lookup for catalog items (presentation only).
function itemArt(it) {
  const o = Equipment.BY_ID[it.cid];
  return { src: 'assets/items/' + it.cid + '.webp', name: o ? o.name : it.cid };
}
