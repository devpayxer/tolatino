// Prueba al revés de saludMensajesPlazo (24 dic, Doctores · DO-3; guardianes/fragmentos/salud-mensajes-plazo.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se
// restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/doc-mensajes-plazo.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'saludMensajesPlazo', L = 'apps/web/lib/salud-mensajes.ts', AB = 'con algo abierto no se borra', TODO = 'se va todo';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [L, "b.id = t.business_id and b.category_id = 'NEG-SALUD')`", 'b.id = t.business_id)`', 'solo se borran los de un negocio de Salud'],
  [L, "<= now() and ${SALUD} and ${NADA_ABIERTO}`", '<= now() and ${SALUD}`', 'solo se borran los de un negocio de Salud'],
  [L, "greatest(t.last_at + interval '365 days', t.purge_notice_at + interval '30 days')", "t.last_at + interval '365 days'", 'se borra a los 12 meses del último mensaje y con el aviso'],
  [L, "case when t.purge_notice_at > t.last_at then", 'case when true then', 'se borra a los 12 meses del último mensaje y con el aviso'],
  [L, "r.target_id = t.id::text and r.status = 'open'", "r.target_id = t.id::text and false", AB],
  [L, "o.status in ('pending', 'change_proposed', 'confirmed')", "o.status in ('pending')", AB],
  [L, "h.status <> 'resolved'", 'false', AB],
  [L, "d.status in ('needs_response', 'under_review')", 'false', AB],
  [L, '=== false) continue;', '=== undefined) continue;', 'primero el aviso y después la marca'],
  [L, 'and last_at = $2::timestamptz`', 'and $2 is not null`', 'primero el aviso y después la marca'],
  [L, 'if (!(await c.query(`select 1 from chat_threads t', 'if (false && !(await c.query(`select 1 from chat_threads t', 'se mira otra vez'],
  [L, 'fallidas.push(id);', 'break;', 'la que falla no tapa a las demás'],
  [L, 'await borrarConVariantes(f.url, f.w, f.var_widths);', '', TODO],
  [L, "delete from ugc_translations where target_kind = 'chat_message'", "delete from ugc_translations where target_kind = 'otro'", TODO],
  [L, 'update notifications n set title', 'update notifications n set read_at', TODO],
  [L, 'select compa_purgar_conversaciones(', 'select cardinality(', TODO],
  ['packages/db/migrations/1085_doctores_mensajes_plazo.sql', 'Lleva casi un año sin mensajes.', 'Es con tu consultorio.', 'el aviso no dice con quién'],
  ['apps/web/lib/barrido.ts', '(await import("./salud-mensajes")).barrerMensajesSalud()', 'undefined', 'el plazo corre en el barrido'],
  ['apps/web/app/panel/MensajesPanel.tsx', 'if (x.borra) out.push(', 'if (x.borra && false) out.push(', 'las dos pantallas dicen'],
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
