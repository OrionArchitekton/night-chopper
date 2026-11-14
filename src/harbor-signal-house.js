// Harbor's second rescue roof overlooks the cargo gantry. The watch room and
// deck plating sit outside the pad lamps. All lighting is static vertex color.
export function buildHarborSignalHouse(art, { x, y, z }) {
  const teal = '#326e71', iron = '#344752', chalk = '#b8bcaa';
  const oxide = '#a65c3e', putty = '#938c74', glass = '#416b70';
  const point = (u, h, v) => [x + u, y + h, z + v];
  const box = (color, u, h, v, w, height, depth, style, tier) =>
    art.box(color, ...point(u, h, v), w, height, depth, style, tier);
  const front = (color, left, bottom, right, top, v, style, tier) =>
    art.quad(color, point(left, bottom, v), point(right, bottom, v),
      point(right, top, v), point(left, top, v), style, tier);

  // A rust-painted lower storey, projecting window sill and pale roof coping
  // separate the three broad horizontal masses at gameplay camera distance.
  box(teal, 0, -4.53, 0, 13.19, 8.84, 13.19);
  box(iron, 0, -8.51, 0, 13.28, .76, 13.28);
  box(putty, 0, -3.51, 0, 13.52, .34, 13.52);
  box(iron, 0, -.76, 0, 13.50, .96, 13.50);
  box(chalk, 0, -.19, 0, 13.64, .26, 13.64);
  front(oxide, -6.59, -8.12, 6.59, -3.69, 6.67);
  front('#2b444b', -6.34, -3.30, 6.34, -1.25, 6.66, 'wet');

  // Broad panes with a few lit offices. Keep the panes dimmer than the beacon.
  const panes = ['#527e83', '#9b805a', '#d5aa70', '#bc9568', '#597d80'];
  panes.forEach((color, i) => {
    const left = -6.05 + i * 2.47;
    front(color, left, -3.08, left + 2.19, -1.48, 6.69, 'glow');
  });
  front(iron, -5.73, -8.12, -.29, -4.18, 6.71);
  front('#768985', -5.39, -8.12, -.62, -4.53, 6.73);
  for (let h = -7.59; h < -4.6; h += .66) {
    front('#516769', -5.37, h, -.64, h + .13, 6.75, 'solid', 'high');
  }
  front('#e3b577', -5.20, -4.02, -.80, -3.82, 6.72, 'glow');

  // Two painted loading-bay numerals. These belong to the wall; the game
  // continues to draw the actual Rescue 02 label and pickup ring above it.
  const digit = (left, segments) => {
    const bars = [[0, 2.46, 1.48, 2.84], [1.10, 1.36, 1.48, 2.66],
      [1.10, .18, 1.48, 1.47], [0, 0, 1.48, .38], [0, .18, .38, 1.47],
      [0, 1.36, .38, 2.66], [0, 1.25, 1.48, 1.61]];
    for (const index of segments) {
      const [l, b, r, t] = bars[index];
      front('#e7d8b9', left + l, -7.65 + b, left + r, -7.65 + t, 6.73, 'glow');
    }
  };
  digit(1.58, [0, 1, 2, 3, 4, 5]);
  digit(3.58, [0, 1, 6, 4, 3]);
  for (const side of [-1, 1]) {
    box(chalk, side * 6.18, -4.65, 6.73, .48, 7.62, .15);
    for (const v of [-4.8, 0, 4.8]) {
      box(glass, side * 6.62, -2.30, v, .10, 1.65, 3.70, 'wet');
      box(putty, side * 6.64, -5.78, v - 1.72, .14, 4.34, .40);
    }
    // Slip-resistant corner plates leave the original deck exposed inside.
    for (const end of [-1, 1]) {
      const plate = [[2.06, 6.23], [6.23, 6.23], [6.23, 2.06]];
      const corners = plate.map(([u, v]) => point(side * u, .055, end * v));
      if (side * end < 0) corners.reverse();
      art.tri('#5c817d', ...corners);
    }
  }

  // The glazed watch room looks south and east toward the gantry. A bevel
  // skirts the pad lamps; a single sloping cap breaks the roofline.
  const plan = [[6.19, 6.19], [2.04, 6.19], [2.04, 5.81],
    [4.07, 4.55], [5.15, 3.56], [6.19, 3.56]];
  const sill = .72, lid = u => 1.46 + (u - 2.04) * .19;
  for (let i = 0; i < plan.length; i++) {
    const [u, v] = plan[i], [nextU, nextV] = plan[(i + 1) % plan.length];
    const a = h => point(u, h, v), b = h => point(nextU, h, nextV);
    art.quad(teal, a(.06), a(sill), b(sill), b(.06));
    art.quad(i === 0 ? '#d4ab78' : glass, a(sill), a(lid(u)), b(lid(nextU)), b(sill), 'glow');
    art.quad(chalk, a(lid(u)), a(lid(u) + .20), b(lid(nextU) + .20), b(lid(nextU)));
    art.tri('#809d93', point(4.90, lid(4.90) + .20, 5.27), b(lid(nextU) + .20), a(lid(u) + .20));
  }
  for (const u of [3.05, 4.52, 5.98]) {
    front(iron, u - .07, sill, u + .07, lid(u), 6.20);
  }
  // Re-clad the existing southwest utility cabinet, retaining its red lamp.
  box(teal, -4.80, .65, 4.80, 1.56, 1.22, 1.56);
  box(putty, -4.80, 1.34, 4.80, 1.68, .14, 1.68);
}
