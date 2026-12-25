// Al revés del guardián sinRecoger (TIE-0 · S8): se rompe cada regla y el guardián tiene que decirlo. Molde: alrevesTiendaConCita.cjs.
// Uso: node pruebas/alreves/alrevesSinRecoger.cjs
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'sinRecoger';
const S = 'apps/web/lib/sin-recoger.ts', B = 'apps/web/lib/barrido.ts', M = 'packages/db/migrations/0930_tiendas_sin_recoger.sql';
const casos = [ // [archivo, texto, defecto, lo que debe decir]
  [S, '  B.fin();', '  await (await import("./cobros")).soltarRetencion("1", { es: "", en: "" });\n  B.fin();', 'no se mueve dinero'],
  [S, "set details = o.details ||", "set status = 'expired', details = o.details ||", 'solo se escriben sus días'],
  [M, " and p.amount_cents > p.refunded_cents", "", 'solo lo ya pagado'],
  [S, " and o.details->'guarda'->>'para' is distinct from c.para::text", "", 'los días quedan escritos una vez'],
  [S, "coalesce((o.details->'guarda'->>'dias')::int, c.dias)", "c.dias", 'no bajan'],
  [M, " and d.status <> 'won'", " and false", 'en disputa'],
  [S, "case when c.para < c.hoy - 3 then c.hoy else c.para end", "c.para", 'cuenta desde hoy'],
  [S, "${HASTA_SQL} < ${HOY} and extract(hour", "false and extract(hour", 'la cola del equipo'],
  [S, 'cerrarAlertaSola("sin_recoger", x.s,', 'cerrarAlertaSola("entrega_stuck", x.s,', 'se cierra sola'],
  [S, "(o.user_id = $2::uuid or o.business_id = $3) and", "($2::uuid is null or $3::text is null) and", 'solo quien lo pidió'],
  [S, "(cardinality($1::text[]) = 0 or o.city_id = any($1::text[]))", "cardinality($1::text[]) >= 0", 'en las ciudades'],
  [B, '["sinRecoger", async () => (await import("./sin-recoger")).barrerSinRecoger()],', '', 'el barrido central'],
];
let bien = 0, total = 0;
const correr = (dice) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, 'el guardián no dijo nada']; }
  catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); return [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que}) → ${out.trim().slice(0, falla ? 170 : 400)}`); if (falla) bien++; };
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(dice); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
