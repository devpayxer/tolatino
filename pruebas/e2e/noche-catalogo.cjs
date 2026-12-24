// 23 dic (No-3a) · El catálogo de Vida Nocturna: cargado y apagado. Primero en la base (familias, perfiles, sugeridos, nada de abogado encendido y el alta
// sin ofrecer nada); después en pantalla: Super Admin apagada; encendida (solo aquí), categoría, panel y alta (pruebas/lib/catalogo-pantallas.cjs).
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/noche-catalogo.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path');
const { pantallas } = require('../lib/catalogo-pantallas.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const CAT = 'NEG-NOCHE';
const LISTA = JSON.parse(fs.readFileSync(path.join(ENT.RAIZ, 'packages/db/catalogo/noche.json'), 'utf8'));
const escribe = (m) => console.log('  ✓', m), ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); escribe(m); };

async function enLaBase() {
  const dentro = LISTA.subcategorias.flatMap((s) => [...s.servicios.map((t) => ({ s, t })), ...(s.fuera?.apagado_abogado ?? []).map((t) => ({ s, t }))]);
  const L = [...dentro, ...LISTA.apagado_abogado.subcategorias.flatMap((s) => s.servicios.map((t) => ({ s, t })))];
  const enteras = LISTA.apagado_abogado.subcategorias.map((s) => s.id).sort();
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  try {
    await C.query('begin read only');
    const q = async (t, p) => (await C.query(t, p)).rows;
    ok((await q(`select catalog_on as on from categories where id = $1`, [CAT]))[0].on === false, 'Vida Nocturna está apagada');
    ok((await q(`select count(*)::int as n from catalog_families where category_id = $1`, [CAT]))[0].n === 6 && LISTA.familias.length === 6, '6 familias');
    ok((await q(`select count(*)::int as n from subcategory_profiles where subcategory_id like $1 || '-%'`, [CAT]))[0].n === 21 && LISTA.subcategorias.length === 21, '21 perfiles');
    const T = new Map((await q(`select subcategory_id || '/' || key as k, svc_kind, status, control from service_templates where subcategory_id like $1 || '-%'`, [CAT])).map((x) => [x.k, x]));
    const faltan = L.filter(({ s, t }) => { const x = T.get(`${s.id}/${t.key}`); return !x || x.svc_kind !== t.kind || x.control !== (t.control?.grupo ?? 'normal') || x.status !== (t.control ? 'off' : 'on'); });
    const off = [...T.values()].filter((x) => x.status === 'off');
    ok(T.size === 197 && L.length === 197 && !faltan.length && off.length === 47 && off.every((x) => x.control === 'abogado'), `197 sugeridos como la lista, 47 apagados, todos de abogado${faltan.length ? ` (mal: ${faltan.slice(0, 3).map((x) => x.t.key)})` : ''}`);
    const K = await q(`select subcategory_id as s, control as c from subcategory_controls where subcategory_id like $1 || '-%' order by 1`, [CAT]);
    ok(K.length === 4 && K.map((x) => x.s).join() === enteras.join() && K.every((x) => x.c === 'abogado'), `cuatro subcategorías enteras de abogado (${enteras.join(', ')})`);
    const nunca = [...T.entries()].filter(([k, x]) => x.status === 'on' && (enteras.includes(k.split('/')[0]) || /\/(mesa_vip_con_botella|mesa_con_hookah|local_completo_por_fecha|salon_[a-z0-9_]+)$/.test(k)));
    ok(!nunca.length, `nada de abogado está encendido${nunca.length ? ` (${nunca.map(([k]) => k)})` : ''}`);
    const AC = cargarApp('apps/web/lib/onb/alta-catalogo.ts', { 'apps/web/lib/db.ts': { db: () => C, tx: (f) => f(C) } });
    ok((await AC.datosAltaCat(CAT)) === null, 'con la categoría apagada, el alta no ofrece nada');
    await C.query('rollback'); await C.query('begin');
    // Cinco sugeridos encendidos piden 21 años y la edad de Noche todavía no la exige nadie (catalog_age_ready, 0535): la base no la deja encender.
    const no = await C.query(`update categories set catalog_on = true where id = $1`, [CAT]).then(() => 'pasó', (e) => e.constraint || e.message);
    ok(/edad/.test(no), `la base no deja encenderla mientras nadie exija la edad (${no})`);
  } finally { await C.query('rollback').catch(() => {}); await C.end(); }
}

(async () => {
  await enLaBase();
  if (process.env.SOLO_BASE) return;
  // Las pantallas la encienden: SOLO aquí se anota la edad como exigida, y al terminar se quita.
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  const puesta = (await C.query(`insert into catalog_age_ready (category_id) values ($1) on conflict do nothing`, [CAT])).rowCount;
  try { await pantallas({
    escribe, CAT, lista: 'noche', slug: 'noche', corto: 'Vida Nocturna', detalle: [['dentro', 'NEG-NOCHE-05'], ['suelto', 'NEG-NOCHE-25']], enteras: ['NEG-NOCHE-24'], ingles: 'UNDER LEGAL REVIEW', anclaEn: 'UNDER LEGAL REVIEW',
    familia: 'Discotecas y noches de baile', dueno: '5705550366', negocio: 'la-terraza-night', sugerido: 'Mesa para el grupo', alta: ['Discoteca'], enAlta: 'Mesa para el grupo',
  }); } finally { if (puesta) await C.query(`delete from catalog_age_ready where category_id = $1`, [CAT]); await C.end(); }
})().catch((e) => { console.error(e); process.exit(1); });
