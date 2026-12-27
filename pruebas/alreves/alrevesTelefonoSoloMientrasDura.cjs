// Prueba al revés del guardián telefonoSoloMientrasDura (Seguridad · S-74, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'telefonoSoloMientrasDura', V = 'apps/web/lib/ve-telefono.ts', C = 'apps/web/lib/citas-panel.ts', P = 'apps/web/lib/pedidos.ts', J = 'apps/web/lib/jobs.ts', SO = 'apps/web/lib/solicitante.ts';
let bien = 0, total = 0;
const casos = [
  [V, 'cfgSql("tel_negocio_h")', '"48"', 'sale de Configuración'],
  [V, "${o}.status = 'done' and ${o}.done_at > now() - ${H}", "${o}.status = 'done'", 'solo el plazo'],
  [V, "${o}.confirmed_at is not null and ${o}.cancelled_at", "${o}.cancelled_at", 'si llegó a confirmarse'],
  [V, "hr.status = 'answered' and hr.reply_at > now() - ${H}", "hr.status <> 'open'", 'un reclamo abierto'],
  [V, "'needs_response', 'under_review'", "'needs_response', 'under_review', 'lost'", 'una disputa abierta'],
  [V, "in ('sent', 'seen', 'contact', 'interview') and", "in ('sent', 'seen', 'contact', 'interview', 'not_selected') and", 'solicitud viva'],
  [V, "${j}.status = 'filled' and ${j}.filled_at > now() - make_interval(days => ${cfgSql(\"tel_empleo_dias\")})", "${j}.status = 'filled'", 'los días de Configuración'],
  [C, '${soloLectura() ? "false" : VE_TELEFONO("o")}', "o.status in ('confirmed', 'done')", 'la cita da el teléfono'],
  [P, 'const VT = soloVer ? "false" : VE_TELEFONO("o");', 'const VT = "true";', 'el pedido da el teléfono'],
  [SO, 'case when ${VE_TELEFONO_CANDIDATO("a", "j")} then a.phone end as phone', 'a.phone', 'da el teléfono del candidato'],
  [SO, 'if (!equipo && !r.vencida) return r;', 'if (!r.vencida) return r;', 'la vista del equipo'],
  [J, '${SOLICITANTE_SQL}, a.experience', '${SOLICITANTE_SQL}, a.phone, a.experience', 'otra consulta lee el teléfono'],
  [J, "`status = 'filled', filled_at = now()`", "`status = 'filled'`", 'apunta desde cuándo'],
  [J, 'if (paso !== "not_selected" && a.vac !== "live"', 'if (false && a.vac !== "live"', 'no se retoma'],
  [V, 'coalesce(${o}.scheduled_at, ${o}.confirmed_at)', '${o}.scheduled_at', 'mientras está en marcha'],
  ['apps/web/lib/visitas-inm.ts', 'case when ${VE_TELEFONO("o")}', 'case when true', 'visita'],
  ['apps/web/lib/no-pude-entrar.ts', 'case when ${VE_TELEFONO("o")} then u.phone end as tel', 'u.phone as tel', 'da el teléfono sin la regla'],
  ['apps/web/lib/no-pude-entrar.ts', ' || soloLectura()) return no(', ') return no(', 'nunca para la vista del equipo'],
  ['apps/web/lib/fiestas-dia.ts', 'if (!puedeEl(x).llamar) return CAMBIO;', '', 'todavía se le puede llamar'],
  ['apps/web/lib/panel.ts', 'export async function ', 'const otra = `select u.phone from users u`;\nexport async function ', 'un archivo que sirve al negocio'],
  ['apps/web/lib/viajes.ts', 'export async function ', 'const otra2 = `select phone from users where id = $1`;\nexport async function ', 'sin alias'],
  ['apps/web/lib/viajes.ts', 'export async function ', 'const otra = `select u.phone from operations o join users u on u.id = o.user_id`;\nexport async function ', 'lee el teléfono de una persona'],
];
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ no encontré en ${f}: ${a.slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { const Z = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = Z.find((x) => x.includes(dice)); r = [!!l, l ?? `esperaba «${dice}» y salió: ${Z.join(' | ') || String(e.stderr).slice(0, 200)}`]; } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)}: ${a.trim().slice(0, 45)} → ${r[1].trim().slice(0, 200)}`);
}
console.log(`${G} al revés: ${bien}/${total}`); process.exit(bien === total ? 0 : 1);
