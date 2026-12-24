// Prueba al revés del guardián diasTardeConRespuesta (Seguridad · S-86): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'diasTardeConRespuesta', RE = 'apps/web/lib/rentas.ts';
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
  [RE, '(r.late_asked_at is null or negocio_se_fue(r.business_id)', '(negocio_se_fue(r.business_id)', 'el silencio no cobra'],
  [RE, "d.status in ('needs_response', 'under_review'))) as frena", "d.status = 'lost')) as frena", 'el silencio no cobra'],
  [RE, 'v.frena ? "disputed" : "accepted"', '"accepted"', 'el silencio no cobra'],
  [RE, 'if (await esSuPersona(db(), adminId, x.uid)) return no(', 'if (false) return no(', 'nunca su propia renta'],
  [RE, 'const mal = hasta$(m.dif); if (mal) return mal;', '', 'de $0 a lo pedido'],
  [RE, 'if (!(await tomarFotoNueva(c, d.foto, userId))) return "foto";', '', '«Ya la devolví»'],
  [RE, 'if (y.dicho) return "ya";', '', '«Ya la devolví»'],
];
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ no encontré en ${f}: ${a.slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); r = [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)}: ${a.trim().slice(0, 45)} → ${r[1].trim().slice(0, 200)}`);
}
console.log(`${G} al revés: ${bien}/${total}`); process.exit(bien === total ? 0 : 1);
