// Protects the free daily Workers AI allowance, which is shared by all our sites.
// Some crawlers (e.g. meta-webindexer) run page scripts and ignore robots.txt. Other /api/ routes stay open to them.
const CRAWLER = /(?<!cu)bot\b|crawler|spider|webindexer|externalagent|externalhit|externalfetcher/i; // CUBOT is a phone brand

export function onRequest({ request, next }) {
  const [, , route] = new URL(request.url).pathname.split('/');
  if (route === 'assistant' && CRAWLER.test(request.headers.get('user-agent') || '')) {
    return new Response(JSON.stringify({ error: 'Táto služba je len pre návštevníkov webu.' }), {
      status: 403, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  return next();
}
