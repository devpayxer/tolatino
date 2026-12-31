// 31 dic · Inicio bajaba 15 MB de fotos: «Hoy en el barrio», «Esta semana» y Eventos pedían las de ejemplo (Pexels) en su tamaño original, de hasta 4 MB cada una. Ninguna foto de esas
// pantallas ni de la página de un evento se pide sin su medida. Vale con la app nueva y con la de siempre: los datos salen del mismo sitio (lib/hoy.ts y lib/evt-publico.ts).
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/fotos-a-su-medida.cjs
const { chromium } = require('playwright'), { B } = require('../lib/entorno.cjs');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
(async () => {
  const br = await chromium.launch();
  try {
    const p = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    // Lo que manda el servidor, no lo que alcanzó a bajar: las direcciones van en el HTML (también en los datos de la página).
    const fotos = async (ruta) => { const r = await p.request.get(B + ruta); ok(r.status() === 200, `${ruta} abre`); return [...(await r.text()).replace(/(\\)+u0026/g, '&').matchAll(/https:\/\/images\.pexels\.com\/[^"'\\)\s<]+/g)].map((x) => x[0].replaceAll('&amp;', '&')); };
    const ENTERA = (u) => !/[?&](h|w)=\d+/.test(u);
    const mira = async (ruta) => { const f = await fotos(ruta), enteras = f.filter(ENTERA); ok(!enteras.length, `${ruta}: ninguna foto se pide en su tamaño original${enteras.length ? ` (${enteras.length}: ${enteras[0]})` : ''}`); return f.length; };
    for (const ruta of ['/', '/comunidad/hoy']) { const k = await mira(ruta); ok(k > 0, `${ruta}: tiene fotos de ejemplo que mirar (${k})`); }
    await mira('/eventos/esta-noche'); // si trae fotos depende de la hora
    // Otras pruebas dejan eventos sin portada que llenan la primera página: se pasa de página, mirándolas todas, hasta una con fotos de ejemplo. Si no hay ninguna, es roja.
    let k = 0, pag = 0, L = []; while (!k && pag < 30) { pag++; const ruta = '/eventos' + (pag > 1 ? `?p=${pag}` : ''); k = await mira(ruta); await p.goto(B + ruta); L = [...new Set((await p.content()).match(/\/eventos\/[a-z0-9-]+\?fecha=\d+/g) ?? [])]; if (!L.length) break; }
    ok(k > 0, `/eventos: tiene fotos de ejemplo que mirar (${k}, página ${pag})`);
    let de = 0; for (const e of L) { de = await mira(e); if (de) break; }
    ok(de > 0, `la página de un evento: tiene fotos de ejemplo que mirar (${de})`);
  } finally { await br.close(); }
  console.log(`\n${n} comprobaciones: las fotos, a su medida`);
})().catch((e) => { console.error(e.message ?? e); process.exit(1); });
