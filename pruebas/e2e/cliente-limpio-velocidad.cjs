const ENT = require('../lib/entorno.cjs'); const { chromium } = require('playwright'); const B = ENT.B;
(async () => {
  const br = await chromium.launch(), c = await br.newContext({ viewport: { width: 390, height: 844 } }), p = await c.newPage();
  await p.goto(B + '/', { waitUntil: 'load' });
  const L = await p.evaluate(() => [...document.scripts].map((s) => s.src).filter((u) => u.includes('/_next/static/')));
  const html = await (await c.request.get(B + '/negocios')).text(); const nuevo = [...html.matchAll(/\/_next\/static\/[^"\\]+?\.js/g)].map((m) => B + m[0]).filter((u) => !L.includes(u));
  const R = await p.evaluate(async ([ya, a, b2]) => {
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms)), f = async (u, o) => { const r = await fetch(u, o); await r.arrayBuffer(); return `${r.headers.get('date')?.slice(17, 25)} ${r.headers.get('cache-control')}`; };
    const guion = (u) => new Promise((r) => { const s = document.createElement('script'); s.src = u; s.onload = s.onerror = () => { const e = performance.getEntriesByName(u).pop(); r(`transfer ${e?.transferSize}/${e?.encodedBodySize}`); }; document.head.appendChild(s); });
    const out = {}; out.dosFetch = [await f(a, { priority: 'low' })]; await dormir(2000); out.dosFetch.push(await f(a), await f(a, { cache: 'force-cache' }));
    out.guionTrasFetch = await guion(a); out.guionYaCargado = await (async () => { await dormir(100); performance.clearResourceTimings(); return guion(ya); })();
    const l = document.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = b2; document.head.appendChild(l); await dormir(2000); performance.clearResourceTimings(); out.guionTrasPreload = await guion(b2);
    return out; }, [L[0], nuevo[0], nuevo[1]]);
  const vistos = []; p.on('response', (r) => { if (r.url() === nuevo[2]) vistos.push(`${r.headers().date?.slice(17, 25)}`); });
  await p.evaluate(async (u) => { await (await fetch(u, { priority: 'low' })).arrayBuffer(); }, nuevo[2]); await p.waitForTimeout(2500); await p.goto(B + '/buscar'); await p.evaluate((u) => new Promise((r) => { const s = document.createElement('script'); s.src = u; s.onload = s.onerror = r; document.head.appendChild(s); }), nuevo[2]);
  console.log('SONDA', br.browserType().name(), JSON.stringify(R), 'trasNavegar', vistos.join(' → '), nuevo.length); await br.close();
})().catch((e) => { console.log('SONDA error', e.message); process.exit(1); });
