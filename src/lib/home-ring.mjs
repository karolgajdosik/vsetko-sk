// Shared by the build-time SVG and the browser script of the homepage ring.
export const WAGE_COLORS = Object.freeze({ net: 0x2a63ff, social: 0x18c3dc, health: 0x8a6bff, tax: 0xff6f55 });

/** Ring segments for a netWage() result; the net part is centred at the front. */
export function wageRing(w) {
  const C = WAGE_COLORS;
  return {
    parts: [
      { v: w.net, color: C.net, up: .12, glow: .3 }, { v: w.social, color: C.social, glow: .25 },
      { v: w.health, color: C.health, glow: .3 }, { v: Math.max(w.tax, w.gross * .004), color: C.tax, glow: .3 }
    ],
    start: -Math.PI / 2 - Math.PI * w.net / w.gross
  };
}
