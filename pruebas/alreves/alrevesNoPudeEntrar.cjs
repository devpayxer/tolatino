// Prueba al revés del guardián noPudeEntrar (dinero y datos personales, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'noPudeEntrar', L = 'apps/web/lib/', X = L + 'no-pude-entrar.ts', T = L + 'no-pude-entrar-texto.ts', F = L + 'citas-flujo.ts', P = L + 'fotos-privadas.ts', A = L + 'ayuda-cita.ts', N = L + 'foto-nueva.ts', { archivoUltimaFn } = require('../lib/ultima-fn.cjs'), M = archivoUltimaFn('media_foto_puesta'), E = L + 'ayuda-etapa.ts', C = L + 'cita-no-llego.ts', Z = L + 'cita-razones.ts', K = L + 'vendido-hoy.ts';
let bien = 0, total = 0;
const casos = [
  [F, "if (aus && !aus.ok) return aus;", "", "antes de marcarlo"],
  [X, "  if (falta) return { ok: false, msg: falta };\n", "", "hace falta todo"],
  [X, "llamo: await llamoAlCliente(c, opId)", "llamo: true", "hace falta todo"],
  [T, "if (!x.foto) F.push(", "if (!x.foto && !x.nota) F.push(", "falta foto"],
  [X, "'infinity'::timestamptz)))`", "'-infinity'::timestamptz)))`", "después de «Llegué»"],
  [X, "and m.private and", "and", "la foto es privada"],
  [X, "m.uploaded_by = $2::uuid", "$2::uuid is not null", "la foto es privada"],
  [P, "and o.details ? 'ausencia' and o.details #>> '{ausencia,foto}' = m.id::text", "and o.details ? 'ausencia'", "las dos partes de esa cita"],
  [X, "”)` }, dinero });", "”)` } });", "que el depósito está detenido"],
  [F, 'E.avisoNoEntro(aus, dineroEspera(hasta, queda, vuelve ? "vuelve" : "ausente"))', "E.avisoNoEntro(aus, { es: '', en: '' })", "que el depósito está detenido"],
  [A, "alEquipo ||= o.aus;", "", "contestar es la Ayuda"],
  [A, "hecho || abierta || falto ? null", "hecho || abierta || (falto && conDep) ? null", "contestar es la Ayuda"],
  [X, " and not o.details ? 'ausencia'`, [opId", "`, [opId", "una sola vez"],
  [M, "o.details #>> '{ausencia,foto}' = old.id::text", "false", "la base no deja poner esa foto"],
  [N, "a.details #>> '{ausencia,foto}' = m.id::text", "false", "no está libre"],
  [X, "  await c.query(`select 1 from media where id = $1::uuid for update`, [foto]);", "", "primero toma la fila"],
  [A, 'if (reason !== "sifui") if (n >= tope', "if (n >= tope", "el tope del día"],
  // S-134
  [E, "coalesce(o.details->>'rubro', '') = 'hogar' and o.details ? 'ausencia'", "o.details ? 'ausencia'", "solo de Hogar"],
  [E, " and o.details ? 'ausencia' and not o.details ? 'plan')`", " and not o.details ? 'plan')`", "solo de Hogar"],
  [E, " and not o.details ? 'plan')`", ")`", "solo de Hogar"],
  [E, "(o.details->'nl' ? 'vuelve' or ${SIFUI_HASTA} > now())", "true", "con su espera viva"],
  [E, "${DEP_VUELVE_SQL} and not o.details->'nl' ? 'dev' and o.done_at", "${DEP_VUELVE_SQL} and o.done_at", "vuelve una vez"],
  [E, " and o.done_at <= now() - make_interval(mins => ${cfgSql(\"cita_nollego_deshacer_min\")}))`", ")`", "vuelve una vez"],
  [E, "case when ${DEP_VUELVE_SQL} then ${POR_VOLVER} else ", "case when false then false else ", "está detenido"],
  [E, " or exists (select 1 from refund_dues rd where rd.operation_id = o.id and rd.status <> 'done')", "", "está detenido"],
  [E, " and not o.details->'nl' ? 'dev' and not ${RECLAMO", " and not ${RECLAMO", "ya de vuelta no se deshace"],
  [C, ", 'vuelve', case when ${HOGAR_NO_ENTRO} then true end", "", "queda escrita al marcar"],
  [C, "'dev', now())) where o.id = $1::bigint and ${TOCA_VOLVER_SQL}`", "'dev', now())) where o.id = $1::bigint`", "lee otra vez"],
  [C, "      if (!u.rowCount) return false;\n", "", "lee otra vez"],
  [C, "'captured', 'partially_refunded') limit 1`, [x.op])).rowCount) return false;", "'captured', 'partially_refunded') limit 1`, [x.op])).rowCount) console.log(0);", "solo si hay un depósito"],
  [C, "await seDebe(c, { opId: x.op, idem: llave, motivo: MOTIVO.no_entro!", "if (!x) await seDebe(c, { opId: x.op, idem: x.num, motivo: MOTIVO.no_entro!", "solo si hay un depósito"],
  [C, 'llaveCita("no_entro", x.num)', "`${x.num}-${Date.now()}`", "una sola llave"],
  [C, "if (debe) await decir(llave, await saldar(llave), true);", "if (debe) await saldar(llave);", "se dice a las dos partes"],
  [C, "if (debe) await decir(llave, await saldar(llave), true);", "if (debe) await decir(llave, await saldar(llave));", "se dice a las dos partes"],
  [L + 'barrido.ts', '(await import("./cita-no-llego")).barrerNoEntro()', "0", "nadie corre barrerNoEntro"],
  [F, "vuelve = depVuelve(rubro, !!aus?.ok);", "vuelve = false;", "la misma regla"],
  [T, 'rubro === "hogar" && avisado;', "avisado;", "la misma regla"],
  [C, 'queda && donde === "vuelve"\n', 'queda && donde === "local"\n', "que su depósito vuelve"],
  [K, " and not ${DETENIDO_SQL}", "", "no es una venta"],
  [F, "vuelve = depVuelve(rubro, !!aus?.ok);", "vuelve = depVuelve(rubro, !!aus?.ok); const OTRA = `o.details #>> '{nl,vuelve}'`;", "se repite fuera"],
  ["apps/web/lib/visitas.ts", "if (faltaEntrar(f, casa.access)) {", "if (false) {", "sin decir cómo entrar"],
  ["apps/web/lib/visita-garantia.ts", "if (g.casa && faltaEntrar(f)) return", "if (false) return", "sin decir cómo entrar"],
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
