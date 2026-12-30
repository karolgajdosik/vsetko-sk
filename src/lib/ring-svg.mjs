// Flat version of the homepage ring. Rendered at build time, so something meaningful shows before (or without) WebGL.
const hex = c => '#' + c.toString(16).padStart(6, '0');
const pt = (r, a) => `${(200 + r * Math.cos(a)).toFixed(1)} ${(200 - r * Math.sin(a)).toFixed(1)}`;

/** parts: [{ v, color, up?, text?, dim? }]; angles run counter-clockwise from `start` like in the 3D scene. */
export function ringSvg(parts, start = 0) {
  const sum = parts.reduce((a, p) => a + p.v, 0) || 1;
  let a = start;
  return parts.map(p => {
    const w = p.v / sum * Math.PI * 2, a0 = a + .015, a1 = Math.max(a0 + .01, a + w - .015), mid = a + w / 2;
    a += w;
    const large = a1 - a0 > Math.PI ? 1 : 0, out = (p.up || 0) * 22, dx = (out * Math.cos(mid)).toFixed(1), dy = (-out * Math.sin(mid)).toFixed(1);
    const path = `<path fill="${hex(p.color)}" d="M${pt(164, a0)}A164 164 0 ${large} 0 ${pt(164, a1)}L${pt(108, a1)}A108 108 0 ${large} 1 ${pt(108, a0)}Z"/>`;
    const label = p.text ? `<text x="${(200 + 136 * Math.cos(mid)).toFixed(1)}" y="${(206 - 136 * Math.sin(mid)).toFixed(1)}">${p.text}</text>` : '';
    return `<g transform="translate(${dx} ${dy})">${path}${label}</g>`;
  }).join('');
}

/** Same interface as ring3d.mjs, drawing into an existing <g>. `clockwiseFlat` makes months and questions run like a clock. */
export function flatRing(group) {
  let parts = [], start = 0, reverse = false;
  const draw = () => { group.innerHTML = ringSvg(reverse ? [...parts].reverse() : parts, start); };
  return {
    set(next, o = {}) { parts = next.map(p => ({ ...p })); start = o.start || 0; reverse = !!o.clockwiseFlat; draw(); },
    lift(i, up) { parts[i].up = up; draw(); },
    color(i, c) { parts[i].color = c; draw(); },
    front() {}
  };
}
