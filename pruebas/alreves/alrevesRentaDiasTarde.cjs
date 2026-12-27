// Prueba al revés del guardián diasTardeConRespuesta (Seguridad · S-86): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'diasTardeConRespuesta', RE = 'apps/web/lib/rentas.ts', VE = 'apps/web/app/(app)/renta/[num]/RentaEstado.tsx', CO = 'apps/web/lib/admin-colas.ts';
let bien = 0, total = 0;
const casos = [
  [RE, "late_status = case when $4::int > 0 then 'asked' else null end, gap_cents", "late_status = case when $4::int > 0 then 'accepted' else null end, gap_cents", 'no cobra nada'],
  [RE, 'diasEntre(y.due, hasta(y.dicho, d))', 'diasEntre(y.due, d)', 'el cliente dijo que la devolvió'],
  [RE, '(dicho && dicho < hoy ? dicho : hoy);', 'hoy;', 'el cliente dijo que la devolvió'],
  [RE, 'pide = Math.min(tarde * y.p, tope), queda', 'pide = tarde * y.p, queda', 'nunca pasa del tope'],
  [RE, 'Math.min((todos - tarde) * y.p, queda - dano)', '(todos - tarde) * y.p', 'nunca pasa del tope'],
  [RE, 'x.dep || x.rent;', 'x.dep || 1e9;', 'nunca pasa del tope'],
  [RE, 'if (y.st !== "back" || r.abierta) return null;', 'if (y.st !== "back") return null;', 'sin nada abierto'],
  [RE, 'const monto = r.fijo ?? Math.min(P.held, total);', 'const monto = Math.min(P.held, total);', 'el cierre se fija una vez'],
  [RE, '  const x = await fijarCierre(rid);\n  if (!x) return;', '  const x = (await fijarCierre(rid))!;', 'después de fijar el cierre'],
  [RE, 'const HORAS_TARDE = 24,', 'const HORAS_TARDE = 2,', 'pasadas las 24 horas'],
  [RE, 'if (!v.vencio && !v.frena) return null;', '', 'pasadas las 24 horas'],
  [RE, '(r.late_asked_at is null or (r.late_reminded_at', '((r.late_reminded_at', 'el silencio no cobra'],
  [RE, "d.status in ('needs_response', 'under_review'))) as frena", "d.status = 'lost')) as frena", 'el silencio no cobra'],
  [RE, 'equipo ? "disputed" : "accepted"', '"accepted"', 'el silencio no cobra'],
  [RE, 'if (await esSuPersona(db(), adminId, x.uid)) return no(', 'if (false) return no(', 'nunca su propia renta'],
  [RE, 'const mal = hasta$(m.dif); if (mal) return mal;', '', 'de $0 a lo pedido'],
  [RE, 'if (!(await tomarFotoNueva(c, d.foto, userId))) return "foto";', '', '«Ya la devolví»'],
  [RE, 'if (y.dicho) return "ya";', '', '«Ya la devolví»'],
  // La revisión de S-86: siete roturas que pasaban en verde.
  [RE, 'if (salio === true) await db().query(`update rentals set late_asked_at', 'await db().query(`update rentals set late_asked_at', 'cuando el aviso salió'],
  [RE, 'hasta: hastaTarde(pedida, null, x.tz)', 'hasta: hastaTarde(Date.now(), null, x.tz)', 'cuando el aviso salió'],
  [RE, 'if (y.st !== "back" || y.lateSt !== "disputed") return YA;', 'if (y.st !== "back") return YA;', 'solo lo que ya le toca'],
  [RE, 'if (y.dmgSt === "asked") return no(', 'if (false) return no(', 'solo lo que ya le toca'],
  [RE, 'if (y.st !== "back" || !(st === "asked" || (st === "disputed" && calla))) return null;', 'if (y.st !== "back") return null;', 'solo lo que espera respuesta'],
  [RE, /(function rentaVolvi[\s\S]*?)where o\.number = \$1 and r\.user_id = \$2`, \[numero, userId\]/, '$1where o.number = $1`, [numero]', 'solo quien la rentó'],
  [RE, 'and settle_cents is null`, [rid, monto', '`, [rid, monto', 'no se reescribe'],
  [RE, "then 'asked' else null end, gap_cents", "then 'asked' else null end, late_cents = $4, gap_cents", 'no cobra nada'],
  // El recordatorio: hace falta que haya salido, 6 h después, y fuera de las horas de silencio.
  [RE, ' and r.late_reminded_at < now() - make_interval(hours => $3::int), false)', ', false)', 'las 6 de su recordatorio'],
  [RE, 'HORAS_TARDE_TRAS = 6,', 'HORAS_TARDE_TRAS = 0,', 'las 6 de su recordatorio'],
  [RE, 'if (salio === true) await db().query(`update rentals set late_reminded_at', 'await db().query(`update rentals set late_reminded_at', 'el recordatorio cuenta solo si salió'],
  [RE, ' and not (${SILENCIO("ci.timezone")})', '', 'el recordatorio cuenta solo si salió'],
  // REN-1, REN-2 y REN-5 (la revisión en pantalla).
  [VE, '!r.dicho && r.banco?.que !== "dia"', '!r.dicho && !r.revisa && r.banco?.que !== "dia"', 'aunque el negocio lo haya negado'],
  [RE, 'if (y.dicho) return "ya";', 'if (y.dicho) return "ya";\n    if (y.revisa) return "no";', 'aunque el negocio lo haya negado'],
  [RE, 'review_at = coalesce(review_at, now()), not_back_at = now()', 'review_at = coalesce(review_at, now())', 'guarda su hora'],
  [CO, 'as no_volvio_at', 'as otra_cosa', 'guarda su hora'],
  [RE, 'if (y.dicho || y.revisa) return "dicho";', 'if (y.dicho) return "dicho";', 'mientras se revisa si volvió'],
  [RE, 'r.said_at is null and r.review_at is null and r.due_on', 'r.said_at is null and r.due_on', 'mientras se revisa si volvió'],
  [RE, 'if (!y.enCamino && addD(y.due, 1) < y.hoy) return "pasada";', '', 'sigue vencida'],
  [RE, 'sinVerificar || desdeBarrido ? [cliente, negocio] : [negocio]', 'sinVerificar ? [cliente, negocio] : [cliente]', 'lo sabe el negocio'],
  [RE, '{ ...hn, unaVez: `renta_sin_cuenta:${rid}` }', 'hn', 'lo sabe el negocio'],
  // La revisión de la tercera vuelta: el silencio con una revisión sin decidir, el monto visto y el porqué del cobro.
  [RE, 'const equipo = v.frena || y.revisa;', 'const equipo = v.frena;', 'callar nunca acepta'],
  [RE, 'if (!v.vale) return { msg: v.msg }; }', '}', 'el monto que la persona vio'],
  [VE, 'que === "tarde_ok" ? r.lateAsk : undefined', 'undefined', 'el monto que la persona vio'],
  [RE, 'su banco pide que confirme ${cobro.es} (', 'su banco pide que confirme el cobro de los días tarde (', 'nunca dice «días tarde»'],
];
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  const mal = a instanceof RegExp ? orig.replace(a, (_, z) => z + b.slice(2)) : orig.replace(a, () => b);
  if (mal === orig) { console.log(`  ✗ no encontré en ${f}: ${String(a).slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, mal);
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); r = [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)}: ${String(a).trim().slice(0, 45)} → ${r[1].trim().slice(0, 200)}`);
}
console.log(`${G} al revés: ${bien}/${total}`); process.exit(bien === total ? 0 : 1);
