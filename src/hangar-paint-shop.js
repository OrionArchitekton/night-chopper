// Hangar Paint Shop registry (zero Three.js imports; keeps eagerThree=false).
const RAW = [
  ['stock', 'Signature', '#f29b38', null, null, null, 0],
  ['crimson', 'Firehawk', '#e8453c', '#e03c28', '#ffd166', '#ff7a59', 0],
  ['cobalt', 'Nightwing', '#2b8cff', '#2688f2', '#7ef7ff', '#5ce6ff', 0],
  ['emerald', 'Alpine', '#2fc97e', '#24ba6e', '#d9ff78', '#63f5b2', 0],
  ['violet', 'Aurora', '#9b6bff', '#8c52ff', '#ff96ea', '#c88cff', 0],
  ['northstar', 'North Star', '#d93848', '#d42638', '#fff0c2', '#ffe294', 0],
  ['ace', 'Ace Gold', '#ffd466', '#f5c242', '#ffd466', '#ffe58f', 1],
];

export const PAINT_SHOP_LIVERIES = Object.freeze(
  RAW.map(([id, label, swatch, tintHex, stripeHex, rotorGlowHex, req]) =>
    Object.freeze({ id, label, swatch, tintHex, stripeHex, rotorGlowHex, requiresAce: Boolean(req) })
  )
);

const BY_ID = new Map(PAINT_SHOP_LIVERIES.map(s => [s.id, s]));

export function getLiverySpec(id) {
  return BY_ID.get(id) || BY_ID.get('stock');
}

export function normalizeLivery(value, aceUnlocked = false) {
  const s = BY_ID.get(typeof value === 'string' ? value.trim() : 'stock');
  return !s || (s.requiresAce && !aceUnlocked) ? 'stock' : s.id;
}

export function signaturePaintHexForPilot(pilot = 'niko') {
  return pilot === 'kyrie' ? '#36c2e8' : '#f09235';
}
