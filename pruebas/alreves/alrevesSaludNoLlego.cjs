// Prueba al revés de saludNoLlego (24 dic, Doctores · DO-3; guardianes/fragmentos/salud-no-llego.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura
// y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/doc-no-llego.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'saludNoLlego', FA = 'apps/web/lib/salud-faltas.ts', CI = 'apps/web/lib/citas-salud.ts', PU = 'apps/web/lib/salud-publico.ts', ES = 'apps/web/app/(app)/cita/[num]/Estado.tsx', AC = 'apps/web/app/panel/acciones-citas.ts', FL = 'apps/web/lib/citas-flujo.ts', M = 'packages/db/migrations/1080_doctores_no_llego.sql';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [FA, "and o.business_id = $2 and o.kind = 'appointment'", "and o.kind = 'appointment'", 'nunca en toda la app'],
  [FA, 'o.done_at > now() - make_interval(months => ${cfgSql("sp_nollego_meses")})', 'true', 'una falta vieja no cuenta'],
  [FA, "h.reason in ('noatendio', 'sifui')", "h.reason = 'noatendio'", 'la persona discutió'],
  [FA, " or ${ACEPTADO_SQL}", '', 'no hace paciente'],
  [FL, "done_at = null, details = details - 'nl'", 'done_at = null', 'la marca se quita con su espera'],
  [FL, 'if (o.det?.rubro === "salud") await ev(c, o.id, "reopened"', 'if (false) await ev(c, o.id, "reopened"', 'deshacer un «No llegó» de Doctores no lo deja escrito en la línea'],
  [AC, 'paso === "deshacer") return auditar', 'paso === "otra") return auditar', 'escrito en la auditoría'],
  ['apps/web/lib/cita-no-llego.ts', " and o.details->>'rubro' is distinct from 'salud'", '', '«Sí fui» en Doctores'],
  [FA, 'select h.call_after_noshow from', 'select true from', 'encendió «Que llame»'],
  [FA, "bool_or(o.status = 'done' and (coalesce(o.status_detail, '') <> 'noshow' or ${ACEPTADO_SQL}))", "bool_or(o.status = 'done')", 'no hace paciente'],
  [CI, 'if (hist.debeLlamar) {', 'if (false) {', 'dentro de su transacción'],
  [CI, 'await historiaSalud(c, userId, negocio)', 'await historiaSalud(db(), userId, negocio)', 'dentro de su transacción'],
  [CI, 'if (!H.nuevos && !hist.paciente) {', 'if (false) {', 'dentro de su transacción'],
  [PU, ' && !hist.debeLlamar;', ';', 'la misma regla que el servidor'],
  [PU, '(h.nuevos || !userId || hist.paciente)', 'h.nuevos', 'la misma regla que el servidor'],
  [ES, 'if (c.noshow) H.done = ["warning"', 'if (false) H.done = ["warning"', 'no lee «Cita terminada'],
  [ES, '{done && !c.noshow && (\n', '{done && (\n', 'no se le piden estrellas'],
  [ES, '&& done && !c.noshow, verSegOpc', '&& done, verSegOpc', 'tampoco en la pantalla nueva'],
  ['apps/web/app/(app)/cita/[num]/limpio/Vista.tsx', '{p.verCalificar && <div data-screen-label="Cita · calificar"', '{<div data-screen-label="Cita · calificar"', 'sin mirar verCalificar'],
  [FL, 'await olvidarNoLlego().catch(', 'await Promise.resolve().catch(', 'el barrido de citas borra'],
  [M, "('sp_nollego_meses', 1, 6, 6,", "('sp_nollego_meses', 1, 24, 6,", '6 meses como mucho'],
  ['apps/web/app/panel/acciones-citas.ts', '(paso === "nollego" || paso === "terminada")) return', '(paso === "terminada")) return', 'la auditoría, que no se borra'],
  [FL, 'if (rubro === "salud") await ev(c, o.id, "done"', 'if (rubro === "") await ev(c, o.id, "done"', 'la línea de tiempo, que no se borra'],
  [FL, "status_detail = 'sinmarcar', done_at = null, details = details - 'nl'\n", "status_detail = 'sinmarcar', updated_at = now(), details = details - 'nl'\n", 'no vuelve a parecer reciente'],
  [FL, "o.kind = 'appointment' and o.details->>'rubro' = 'salud' and o.status = 'done' and o.status_detail = 'noshow'", "o.kind = 'appointment' and o.status = 'done' and o.status_detail = 'noshow'", 'solo en Doctores'],
  // S-121 · El aviso se va con la marca.
  [FL, 'await qAcceso({ sistema: "barrido-citas" }, `select salud_avisos_nollego_fuera()`);', '', 'su aviso se queda'],
  ['packages/db/migrations/1358_aviso_no_llego_se_va.sql', '  delete from push_outbox where notification_id = any (v);\n', '', 'sale entero, con su push'],
  [FL, '"cita_nadie" : "cita_noshow", v); }; // un aviso por cada vez', '"cita_nadie" : "cita_noshow", v, { unaVez: `cita_noshow:${o.id}` }); }; // un aviso por cada vez', 'un registro que no se borra'],
  ['apps/web/lib/sms/index.ts', '/^(biz_)?sal_(cita_noshow|sifui)/.test(x.tpl ?? "") ? "sal_cita_pasada" : x.tpl ?? null', 'x.tpl ?? null', 'un registro que no se borra'],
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
