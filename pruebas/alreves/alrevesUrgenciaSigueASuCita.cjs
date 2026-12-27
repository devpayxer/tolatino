// Prueba al revés del guardián urgenciaSigueASuCita (0738, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'urgenciaSigueASuCita', L = 'apps/web/lib/', U = L + 'urgencia-otra.ts', RO = L + 'urgencia-ronda.ts', S = L + 'solicitudes.ts';
let bien = 0, total = 0;
const casos = [
  [L + 'citas-negocio.ts', 'await (await import("./urgencia-otra")).cayoEm(c, o.id, "cancelled");', '', 'sin nadie'], // el fallo de origen: cancela el negocio y la solicitud sigue diciendo que va
  [L + 'citas-flujo.ts', 'await (await import("./urgencia-otra")).cayoEm(c, o.id, "cliente");', '', 'sin nadie'],
  [L + 'citas-no-atendida.ts', 'await (await import("./urgencia-otra")).cayoEm(c, opId, "late");', '', 'sin nadie'],
  [L + 'citas-negocio.ts', '\nexport async function ', "\nconst otra = `update operations set status = 'cancelled' where id = $1`;\nexport async function ", 'la lista dice'], // otro camino que cancela
  ['packages/db/migrations/0738_urgencia_vuelve_a_salir.sql', "status not in ('sent', 'taken')", "status <> 'taken'", 'la base deja mandarle'],
  [U, "fell_at = now(), fell_why = $3, ", '', 'no queda marcado'],
  [RO, " and fell_at is null`, [reqId, x.id, x.item, x.salida]", '`, [reqId, x.id, x.item, x.salida]', 'reactiva a quien la dejó'],
  [S, '${SIN_SOLTAR_DE_MAS("b.id")}', 'true', 'los candidatos de Hogar y de Auto'],
  [S, 'select ${SIN_SOLTAR_DE_MAS("$1")} as bien', 'select $1::text is not null as bien', 'sin mirar el límite'],
  [U, 'return "cancelled";\n  }', '}', 'si cancela la persona'],
  [U, 'por !== "cancelled" || s.tiempo', 'true', 'dentro de em_sola_h'],
  [U, '  await candadoEm(c, u.uid);\n', '', 'antes que la fila'],
  [U, "o.number = $1 and o.user_id = $2::uuid for update of o", "o.number = $1 for update of o", 'solo la cita de esa persona'],
  [S, 'if (numero.startsWith("E-")) await candadoEm(c, userId);', '', 'solicitudCliente toma'],
  [L + 've-telefono.ts', "not (${o}.status = 'cancelled' and ${o}.details ? 'emer') and (", '(', 'el teléfono de la persona'],
  [L + 've-telefono.ts', "(not (${o}.status = 'done' and coalesce(${o}.status_detail, '') = 'noshow' and ${o}.details ? 'emer')) and ", '', '«No había nadie» sigue viendo'],
  [S, "set details = details - 'accesoNota' where id", 'set updated_at = now() where id', 'cómo entrar a la casa'],
  [U, "and r.accepted_at > now() - interval '3 days' and o.status = 'cancelled'", "and o.status = 'done'", 'por otro camino'],
  [U, "o.cancel_reason in ('no_llego', 'no_atendio')", "o.cancel_reason = 'no_atendio'", 'como si la persona ya no la quisiera'], // el fallo de la revisión: una de la versión anterior de la app
  [U, "'em_ronda:' || r.number || ':' || r.em_round", "'em_ronda:' || r.number", 'que se cortó'],
  [L + 'barrido.ts', '["urgencias", async () => (await import("./urgencia-otra")).barrerUrgencias()],', '', 'no corre las urgencias'],
];
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ no encontré en ${f}: ${a.slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); }
  catch (e) { const Z = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = Z.find((x) => x.includes(dice)); r = [!!l, l ?? `falló por otra cosa: ${Z[0] ?? String(e.stderr).slice(0, 160)}`]; }
  finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)}: ${a.trim().slice(0, 45)} → ${r[1].trim().slice(0, 200)}`);
}
let limpio = true; try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { limpio = false; console.log(String(e.stderr).slice(0, 900)); }
console.log(`${G} al revés: ${bien}/${total} · limpio después: ${limpio ? 'sí' : 'NO'}`); process.exit(bien === total && limpio ? 0 : 1);
