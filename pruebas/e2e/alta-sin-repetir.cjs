// BEL-22 · El mismo servicio sugerido en dos especialidades («Alisado dominicano» en dos de Belleza) es uno: el alta lo enseña y lo crea una vez, y el panel no
// lo vuelve a sugerir. La regla es una (lib/onb/alta-auto-comun.ts › claveSug) para la pantalla y el servidor. Contra la base, sin navegador; no escribe nada.
// Uso: node pruebas/e2e/alta-sin-repetir.cjs
const ENT = require('../lib/entorno.cjs'), { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
(async () => {
  const db = cargar('apps/web/lib/db.ts').db(), C = cargarApp('apps/web/lib/onb/alta-auto-comun.ts', {}), S = cargarApp('apps/web/lib/onb/alta-catalogo.ts', { 'apps/web/lib/db.ts': { db: () => db } });
  try {
    const subs = (await db.query(`select id, name->>'es' as es from subcategorias_vivas where id in ('NEG-BELL-05', 'NEG-BELL-08') order by id`)).rows;
    const T = await S.plantillasCat('NEG-BELL', subs.map((s) => s.id), db), cual = T.filter((t) => t.name.es === 'Alisado dominicano');
    ok(cual.length === 2, 'la base lo sugiere en las dos especialidades');
    const auto = { cat: 'NEG-BELL', subs: subs.map((s) => ({ ...s, en: s.es, familia: '', biz: [], ubic: null })), tpl: T.map((t) => ({ id: t.id, sub: t.sub, n: [t.name.es, t.name.en], k: t.k, dur: t.dur, mod: t.mod, ...(t.permiso ? { permiso: ['x', 'x'] } : {}) })) };
    const nom = subs.map((s) => s.es), L = C.sugeridosDe(auto, nom), veces = (l) => l.filter((t) => t.n[0] === 'Alisado dominicano');
    ok(veces(L).length === 1 && veces(L)[0].sub === subs[0].id, 'la pantalla lo enseña una vez, en la primera que eligió');
    ok(veces(C.sugeridosDe(auto, [...nom].reverse()))[0].sub === subs[1].id, 'si las elige al revés, en la otra');
    ok(C.sugeridosDe(auto, [nom[1]]).length === T.filter((t) => t.sub === subs[1].id).length, 'con una sola especialidad no falta ninguno');
    const deLa2 = cual.find((t) => t.sub === subs[1].id).id, deLa1 = cual.find((t) => t.sub === subs[0].id).id;
    ok(JSON.stringify(C.marcadas(auto, nom, [deLa2])) === JSON.stringify([deLa1]), 'un borrador de antes con el repetido marcado no lo pierde');
    ok(S.pedidasDe(T, subs.map((s) => s.id), [deLa1, deLa2]).length === 1, 'el servidor crea uno aunque lleguen los dos');
    const def = S.pedidasDe(T, subs.map((s) => s.id), undefined), nombres = def.map((i) => T.find((t) => t.id === i).name.es);
    ok(new Set(nombres).size === nombres.length && JSON.stringify([...def].sort()) === JSON.stringify([...C.marcadas(auto, nom, undefined)].sort()), `sin tocar la lista, pantalla y servidor marcan lo mismo, sin repetir (${def.length})`);
    ok(C.claveSug('Láser', 'svc', 'fijo', true) !== C.claveSug('Láser', 'svc', 'fijo', false), 'el que pide permiso no se confunde con el que no');
    const M = await S.plantillasCat('NEG-TIENDA', ['NEG-TIENDA-12', 'NEG-TIENDA-13', 'NEG-TIENDA-17'], db), dos = M.filter((t) => t.name.es === 'Cobija');
    ok(dos.length === 2 && S.pedidasDe(M, [], dos.map((t) => t.id)).length === 2, 'dos productos con el mismo nombre que se venden distinto («Cobija») siguen siendo dos');
    console.log(`\n${n} comprobaciones en verde`);
  } finally { await db.end(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
