// Wraps the top of every inner page (breadcrumbs, heading, intro) in the shared dark header with a 3D ring.
// Done once in Base.astro so that individual pages keep their plain markup.
const RINGS = { financie: 'financie', byvanie: 'financie', 'cisla-2026': 'financie', 'cisla-2027': 'financie', auto: 'auto', energie: 'auto', urady: 'urady', stahovanie: 'urady', 'co-vybavit': 'moje-centrum', navody: 'navody', vyriesit: 'navody', 'generator-reklamacie': 'navody', kalkulacky: 'kalkulacky', porovnavace: 'kalkulacky', 'moje-centrum': 'moje-centrum' };
const VOID = new Set(['br', 'img', 'input', 'hr', 'wbr', 'source', 'meta', 'link']);

function balanced(html) {
  let depth = 0;
  for (const [, close, tag, self] of html.matchAll(/<(\/?)([a-z][\w-]*)[^>]*?(\/?)>/g)) {
    if (self || VOID.has(tag)) continue;
    depth += close ? -1 : 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

export function withPageHero(html, section) {
  const ring = `<img class="page-ring" src="/images/ring-${RINGS[section] ?? 'ostatne'}.webp" alt="" width="480" height="480" decoding="async" fetchpriority="high"/>`;
  // Topic hubs already have their own header element.
  const own = html.replace(/<header class="(auto-hero|offices-hero)/, m => m.replace('class="', 'class="page-hero '));
  if (own !== html) return own.replace(/<header class="page-hero[^>]*>/, m => m + ring);
  const main = html.match(/<main\b[^>]*>/), end = html.indexOf('</h1>');
  if (!main || end < 0) return html;
  const from = main.index + main[0].length;
  let to = end + 5;
  const intro = html.slice(to).match(/^\s*(?:<!--.*?-->\s*)?<p\b(?![^>]*class="[^"]*(?:status|note|notice))[^>]*>[\s\S]*?<\/p>/);
  if (intro) to += intro[0].length;
  const top = html.slice(from, to);
  // <style>/<script> blocks may sit before the heading; the wrapper is only safe around complete elements.
  if (!balanced(top.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ''))) return html;
  return `${html.slice(0, from)}<header class="page-hero">${ring}${top}</header>${html.slice(to)}`;
}
