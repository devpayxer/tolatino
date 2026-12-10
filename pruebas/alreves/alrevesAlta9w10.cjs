// Prueba al revés del encargo W1 (10 dic; 9w-10: el alta del independiente, aviso de renovación de antecedentes y la calificación a la vista). Solo textos (sin
// base): cada caso siembra el defecto y su guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los
// guardianes quedan limpios.
//   · antecedentesAvisanAntesDeVencer: el barrido sin el aviso, avisar a quien ya pidió la nueva, lo ya avisado otra vez, el aviso sin su llave de una vez,
//     la marca antes de avisar, la plantilla de «venció» sin su texto, sin el índice.
//   · calificacionConMinimo: el mínimo en 1, el promedio sin mínimo, la nota escrita en la consulta, la calificación en el link de «Compartir».
// Lo que pasa en la base (los avisos por tramo, quien renueva, la pausa, el simulador, el mínimo de verdad) está de punta a punta en pruebas/e2e/alt9w10.cjs, y
// el seguro vencido de verdad en el despacho (A5b) en pruebas/alreves/alrevesDespacho.cjs.
// Uso: node pruebas/alreves/alrevesAlta9w10.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const L = 'apps/web/lib/repartidor-papeles.ts', M = 'packages/db/migrations/0350_antecedentes_aviso_renovacion.sql', E = 'apps/web/lib/reparto-envios.ts';
// [guardián, forma, archivo, texto a cambiar (null = archivo nuevo), defecto, debe caer]
const casos = [
  ['antecedentesAvisanAntesDeVencer', 'el barrido sin el aviso de renovación', L, '  avisos += await avisosRenovacion(B);\n', '', true],
  ['antecedentesAvisanAntesDeVencer', 'avisa a quien ya pidió la nueva', L, '          and not exists (select 1 from driver_background_checks n where n.user_id = c.user_id and n.id > c.id\n                             and not (n.status in (\'expired\', \'cancelled\') and n.completed_at is null))) x', '          ) x', true],
  ['antecedentesAvisanAntesDeVencer', 'cuenta una más nueva que venció sin completarse (deja de avisar)', L, "\n                             and not (n.status in ('expired', 'cancelled') and n.completed_at is null))) x", ') x', true],
  ['antecedentesAvisanAntesDeVencer', 'sin acotar por la fecha (no usa el índice)', L, " and c.renew_due <= (now() at time zone 'America/New_York')::date + 31", '', true],
  ['antecedentesAvisanAntesDeVencer', 'avisa a una cuenta vetada o borrada (renovación)', L, "and u.status not in ('deleted', 'deleted_pending', 'banned', 'merged')\n          and not exists", 'and not exists', true],
  ['antecedentesAvisanAntesDeVencer', 'avisa a una cuenta vetada o borrada (documentos)', L, "and u.status not in ('deleted', 'deleted_pending', 'banned', 'merged')) x\n      where x.aviso_dias is null", ') x\n      where x.aviso_dias is null', true],
  ['antecedentesAvisanAntesDeVencer', 'lo ya avisado, otra vez', L, '      where coalesce(x.aviso_dias, 99) > x.tramo\n      order by x.renew_due', '      order by x.renew_due', true],
  ['antecedentesAvisanAntesDeVencer', 'el aviso sin su llave de una vez', L, '`bgc-renueva:${k.id}:${k.tramo}`', '`bgc-renueva:${Date.now()}`', true],
  ['antecedentesAvisanAntesDeVencer', 'la marca antes de avisar', L, "    if (k.tramo === 0) await avisarA(k.user_id, \"drv_bgc_vencida\"", "    await db().query(`update driver_background_checks set aviso_dias = $2 where id = $1::bigint`, [k.id, k.tramo]);\n    if (k.tramo === 0) await avisarA(k.user_id, \"drv_bgc_vencida\"", true],
  ['antecedentesAvisanAntesDeVencer', 'cuenta a quien ya no repara (cualquier estado)', L, "          and p.indep_status in ('applying', 'review', 'active', 'paused') and u.status not in ('deleted', 'deleted_pending', 'banned', 'merged')\n          and not exists", "          and u.status not in ('deleted', 'deleted_pending', 'banned', 'merged')\n          and not exists", true],
  ['antecedentesAvisanAntesDeVencer', 'la plantilla de «venció» sin su nombre', M, "('drv_bgc_vencida', 'tx'", "('drv_bgc_vencidax', 'tx'", true],
  ['antecedentesAvisanAntesDeVencer', 'sin el índice de la calificación', M, 'create index if not exists mandao_orders_calif', 'create index if not exists mandao_orders_otro', true],
  ['antecedentesAvisanAntesDeVencer', 'control: un comentario de la migración', M, '-- compatible: columna nueva nullable', '-- compatible (revisado): columna nueva nullable', false],
  ['calificacionConMinimo', 'el mínimo en 1', E, 'export const MIN_CALIF_VISIBLE = 5;', 'export const MIN_CALIF_VISIBLE = 1;', true],
  ['calificacionConMinimo', 'el promedio sin mínimo', E, 'select case when count(*) >= ${MIN_CALIF_VISIBLE} then round(avg(m.stars)::numeric, 1)::float8 end from', 'select round(avg(m.stars)::numeric, 1)::float8 from', true],
  ['calificacionConMinimo', 'la nota escrita en la consulta', E, 'where m.rated_driver = d.user_id and m.stars is not null)`;', 'where m.rated_driver = d.user_id and m.note is not null)`;', true],
  ['calificacionConMinimo', 'la calificación en el link de «Compartir»', E, "'nombre', ${CORTO(\"coalesce(dp.display_name, d.display_name)\")}, 'vehiculo', null)", "'nombre', ${CORTO(\"coalesce(dp.display_name, d.display_name)\")}, 'vehiculo', null, 'calif', ${CALIF_SQL})", true],
  ['calificacionConMinimo', 'control: un comentario sobre la consulta', E, '   escrita ni quién la dio. Usa mandao_orders_calif', '   escrita ni quién la dio (revisado). Usa mandao_orders_calif', false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
console.log('\nCada guardián caza su defecto');
for (const [G, forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f);
  if (a === null) {
    if (fs.existsSync(ruta)) { total++; console.log(`  ✗ ${forma}: ${f} ya existe (el caso lo crea y lo borra)`); continue; }
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    fs.writeFileSync(ruta, b);
    let r; try { r = correr(G); } finally { fs.rmSync(ruta); try { fs.rmdirSync(path.dirname(ruta)); } catch { /* la carpeta tenía otros */ } }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, archivo nuevo ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
    continue;
  }
  const orig = fs.readFileSync(ruta, 'utf8');
  const n = orig.split(a).length - 1;
  if (n !== 1) { total++; console.log(`  ✗ ${forma}: el texto a cambiar está ${n} veces en ${f} (tiene que estar una): ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
