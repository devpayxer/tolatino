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
    const evento = async () => { await p.goto(`${B}/eventos`); return (/\/eventos\/[a-z0-9-]+\?fecha=\d+/.exec(await p.content()) ?? [])[0]; };
    const e = await evento(); ok(e, 'hay un evento que abrir');
    for (const ruta of ['/', '/comunidad/hoy', '/eventos', '/eventos/esta-noche', e]) {
      const f = await fotos(ruta), enteras = f.filter((u) => !/[?&](h|w)=\d+/.test(u));
      if (ruta !== '/eventos/esta-noche') ok(f.length > 0, `${ruta}: tiene fotos de ejemplo que mirar (${f.length})`); // esa depende de la hora
      ok(!enteras.length, `${ruta}: ninguna foto se pide en su tamaño original${enteras.length ? ` (${enteras.length}: ${enteras[0]})` : ''}`);
    }
  } finally { await br.close(); }
  console.log(`\n${n} comprobaciones: las fotos, a su medida`);
})().catch((e) => { console.error(e.message ?? e); process.exit(1); });
