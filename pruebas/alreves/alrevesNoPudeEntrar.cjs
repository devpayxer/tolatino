// Prueba al revés del guardián noPudeEntrar (dinero y datos personales, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'noPudeEntrar', L = 'apps/web/lib/', X = L + 'no-pude-entrar.ts', T = L + 'no-pude-entrar-texto.ts', F = L + 'citas-flujo.ts', P = L + 'fotos-privadas.ts', A = L + 'ayuda-cita.ts', N = L + 'foto-nueva.ts', { archivoUltimaFn } = require('../lib/ultima-fn.cjs'), M = archivoUltimaFn('media_foto_puesta');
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
  [F, 'E.avisoNoEntro(aus, dineroEspera(hasta, queda, "ausente"))', "E.avisoNoEntro(aus, { es: '', en: '' })", "que el depósito está detenido"],
  [A, "alEquipo ||= o.aus;", "", "contestar es la Ayuda"],
  [A, "hecho || abierta || falto ? null", "hecho || abierta || (falto && conDep) ? null", "contestar es la Ayuda"],
  [X, " and not o.details ? 'ausencia'`, [opId", "`, [opId", "una sola vez"],
  [M, "o.details #>> '{ausencia,foto}' = old.id::text", "false", "la base no deja poner esa foto"],
  [N, "a.details #>> '{ausencia,foto}' = m.id::text", "false", "no está libre"],
  [X, "  await c.query(`select 1 from media where id = $1::uuid for update`, [foto]);", "", "primero toma la fila"],
  [A, 'if (reason !== "sifui") if (n >= tope', "if (n >= tope", "el tope del día"],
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
