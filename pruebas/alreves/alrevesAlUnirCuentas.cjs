// Prueba al revés de alUnirCuentas (24 dic, S-113; guardianes/fragmentos/al-unir-cuentas.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/fusion-impide.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'alUnirCuentas', U = 'apps/web/lib/datos/al-unir.ts', F = 'apps/web/lib/datos/fusionar.ts', M = 'packages/db/migrations/0714_al_unir_cuentas.sql';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [U, 'from unnest(sus_cuentas(u.id)) y (id) where', 'from unnest(array[u.id]) y (id) where', 'IMPIDE.sancionReparto: ya no mira'],
  [U, 'sancionReparto: { en: "las dos"', 'sancionReparto: { en: "la que se va"', 'IMPIDE.sancionReparto: se mira en las dos'],
  [U, 'cobro: { en: "las dos"', 'cobro: { en: "la que se va"', 'IMPIDE.cobro: se mira en las dos'],
  [U, 's.status in (\'active\', \'paused\')', 's.status = \'active\'', 'IMPIDE.equipo: ya no mira'],
  [U, 'puerta: { en: "la que se va", ve: "evt"', 'puerta: { en: "la que se va", ve: "usr"', 'IMPIDE.puerta: el detalle lo lee'],
  [U, 'hacer: { es: "Espera a que la termine."', 'hacer: { es: ""', 'IMPIDE.entrega: falta qué hay o qué hacer'],
  [U, '  beta: { en:', '  betas: { en:', 'IMPIDE.beta: la unión dejó de mirarlo'],
  [U, '  beta: { en:', '  otra: { en: "las dos", ve: "usr", que: { es: "tiene otra cosa", en: "has something" }, hacer: { es: "Resuélvelo antes de unir.", en: "Resolve it before merging." } },\n  beta: { en:', 'IMPIDE.otra: una condición nueva'],
  [U, "b.removed_at is null)), true)", "b.removed_at is null)), false)", 'ante la duda no se unen'],
  [U, '(lado === "desde" ? "la que queda" : "la que se va")', '(lado === "desde" ? "la que queda" : "las dos")', 'cada condición se mira en las cuentas que dice'],
  [U, 'es: "No se pueden unir ahora; escríbenos."', 'es: "Tiene una sanción."', 'a la persona no se le dice el motivo'],
  [F, '  for (const u of [o.desde, o.hacia].sort()) await c.query(', '  for (const u of [o.desde]) await c.query(', 'fusionar: candado de las dos personas'],
  [F, '  if (motivos.length) return { ok: false', '  if (motivos.length > 99) return { ok: false', 'fusionar: candado de las dos personas'],
  [F, 'order by u.id for update of u', 'for update of u', 'siempre en el mismo orden'],
  ['apps/web/app/admin/acciones-usuarios.ts', '    if (mot.length) {', '    if (mot.length > 99) {', 'al pedir la unión se mira'],
  ['apps/web/app/admin/acciones-colas.ts', 'if (!falta.length) return E2(f.msg', 'if (falta.length) return E2(f.msg', 'la respuesta al equipo da el detalle'],
  ['apps/web/lib/admin-colas.ts', ', sc.hacia_id!)), frena }', ', sc.hacia_id!)), frena: [] }', 'quien abre el caso lee qué impide unirlas'],
  ['apps/web/app/admin/ColasFusion.tsx', 'Dile solo: «No se pueden unir ahora; escríbenos»', 'Dile solo: «Tiene una sanción»', 'la hoja le dice al equipo qué contestar'],
  ['apps/web/app/admin/ColasFusion.tsx', 'motivo; solo: «No se pueden unir ahora; escríbenos»', 'motivo; solo: «Tiene una sanción»', 'la hoja le dice al equipo qué contestar'],
  [U, 'b.user_id::text = any (sus_cuentas(u.id)) and b.lifted_at', 'b.user_id = u.id and b.lifted_at', 'IMPIDE.sancionOtra: ya no mira'],
  [U, "m.status in ('active', 'requested') and b.status <> 'merged')\n", "m.status = 'active' and b.status <> 'merged')\n", 'IMPIDE.negocio: ya no mira'],
  [U, '    if (ajena[lado]) return', '    if (ajena[lado] && false) return', 'decirMotivos: de una cuenta de otra ciudad nada'],
  [U, 'hacia: ajena("hacia") });', 'hacia: false });', 'porQueNo mira todo lo que mira fusionar'],
  [U, '.mandaoVivo(c, desde)', '.mandaoVivo(c, hacia)', 'porQueNo mira todo lo que mira fusionar'],
  ['apps/web/app/admin/acciones-usuarios.ts', 'order by id for update`, [otra', 'for update`, [otra', 'se bloquean las dos cuentas por id'],
  ['apps/web/app/admin/acciones-usuarios.ts', 'if (r) { await opc.negada?.(s, m); return no(r); }', 'if (r) return no(r);', 'toda negativa al pedir la unión queda en la auditoría'],
  [M, ' for key share) = ', ') = ', 'cuenta_unida_no_recibe espera'],
  [M, '[\'driver_sanctions\', \'user_id\', \'\'], ', '', 'driver_sanctions: una cuenta unida no recibe'],
  [M, '[\'door_staff\', \'user_id\'', '[\'door_sessions\', \'user_id\'', 'door_staff: una cuenta unida no recibe'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
