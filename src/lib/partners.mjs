// Affiliate offers are opt-in: src/data/partners.json starts empty and nothing renders until Karol adds partners.
// Entry: {"id":"...","category":"pzp|energie|hypoteky|sporenie","name":"...","title":"...","description":"...","url":"https://...","network":"Dognet|eHUB|priamo"}
export const PARTNER_CATEGORIES = Object.freeze({ pzp: 'Povinné zmluvné poistenie', energie: 'Elektrina a plyn', hypoteky: 'Hypotéky', sporenie: 'Sporenie a investovanie' });
export const GUIDE_PARTNER_CATEGORY = Object.freeze({
  'povinne-zmluvne-poistenie': 'pzp', 'pzp-pri-kupe-auta': 'pzp',
  'zmena-dodavatela-energii': 'energie',
  'porovnanie-hypotek': 'hypoteky', 'hypoteka-prva-ziadost': 'hypoteky', 'refinancovanie-uveru': 'hypoteky',
  'bezpecne-sporenie': 'sporenie'
});
export function validPartner(p) {
  if (!p || typeof p !== 'object') return false;
  if (!Object.hasOwn(PARTNER_CATEGORIES, p.category)) return false;
  for (const key of ['id', 'name', 'title', 'description']) if (typeof p[key] !== 'string' || !p[key].trim() || p[key].length > 300) return false;
  try { const u = new URL(p.url); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; }
}
export const partnersFor = (partners, category) => (Array.isArray(partners) ? partners : []).filter(p => validPartner(p) && p.category === category);
