// Layer numbers of the facade texture array, shared by the painter and the tile worker.
export const L = Object.fromEntries([
  'stucco', 'altPediment', 'altLintel', 'altArch', 'altDoor', 'altGround', 'altEntry', 'mod60', 'shopGlass', 'curtain',
  'brick', 'brickGothic', 'tiles', 'bitumen',
  'plaster', 'inWindow', 'inShutter', 'inBalcony', 'inGround', 'inShop', 'inRoll', 'inStrip', 'inTerrace', 'inArch',
  'frieze', 'wood', 'corrugated', 'stone', 'hedge', 'slats', 'deck',
].map((k, i) => [k, i]));

// Ground texture array
export const G = Object.fromEntries(['asphalt', 'slab', 'paver', 'grass', 'sand', 'dirt', 'cobble', 'ballast'].map((k, i) => [k, i]));

export const T = 256;
export const hash = n => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
export function rng(seed) { let s = seed | 0; return () => hash(s = (s + 0x9e3779b9) | 0); }
