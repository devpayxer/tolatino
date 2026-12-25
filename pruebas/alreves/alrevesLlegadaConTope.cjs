// Prueba al revés del guardián llegadaConTope (Seguridad · S-87, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'llegadaConTope', L = 'apps/web/lib/', S = L + 'citas-salidas.ts', F = L + 'citas-flujo.ts', N = L + 'citas-negocio.ts';
let bien = 0, total = 0;
const casos = [
  [F, 'const espera = llegadaPuede(o, "llegue"); if (espera) return { ok: false, msg: espera };', '', '«llegue» pasa por llegadaPuede'],
  [F, 'const espera = llegadaPuede(o, "camino"); if (espera) return { ok: false, msg: espera };', '', '«camino» pasa por llegadaPuede'],
  [F, 'const espera = llegadaPuede(o, "nadie"); if (espera) return { ok: false, msg: espera };', 'void llegadaPuede(o, "nadie");', '«nadie» pasa por llegadaPuede'],
  [N, 'llegadaPuede(o, "nadie")', 'null', 'la misma cuenta que lo acepta'],
  [N, 'nadie = dom && !quieta ? llegadaPuede(o, "nadie") : null', 'nadie = null', 'la misma cuenta que lo acepta'],
  [N, 'puede: !falta, no: falta,', 'puede: true, no: falta,', 'la misma cuenta que lo acepta'],
  [S, 'if (o.fin < o.lleg_tope) return null;', 'return null;', 'tienen tope después de la franja'],
  [S, 'least(${cfgSql("llegue_tope_min")}, ${cfgSql("cita_nollego_min")})', '${cfgSql("llegue_tope_min")}', 'nunca pasa de la hora'],
  [F, 'if (o.det?.emer) await (await import("./urgencia-otra")).avisarLlego(numero); else await avisarCliente(numero, "cita_llego");', '', 'le avisa siempre'],
  [F, 'if (o.det?.emer) await (await import("./urgencia-otra")).avisarLlego(numero); else await avisarCliente(numero, "cita_llego");', 'await (await import("./urgencia-otra")).avisarLlego(numero); await avisarCliente(numero, "cita_llego");', 'un solo aviso'], // dos avisos por el mismo toque
  [S, 'ceil(extract(epoch from ${PROMETIDA_SQL} - o.scheduled_at) / 60)::int end as prometio', "(o.details#>>'{emer,eta}')::int end as prometio", 'sale de operations.arrive_by'],
  [S, 'if (o.prometio == null && o.fin >= o.nl_min) return', 'if (o.prometio != null && o.fin >= o.nl_min) return', 'pide haber llegado'],
  [S, '  if (o.detail !== "in") return', '  if (o.detail === "est") return', 'pide haber llegado'],
  [S, '  if (o.ayuda_viva) return', '  if (o.ayuda_viva && !o.det) return', 'pide haber llegado'],
  [S, 'Math.max(o.llego_tras, horaPrometida(o)) + o.nadie_min', 'o.llego_tras + o.nadie_min', 'pide haber llegado'],
  [S, '+ o.nadie_min + Math.max', '+ Math.max', 'pide haber llegado'],
  [S, "h.status <> 'resolved') as ayuda_viva", "h.status = 'open') as ayuda_viva", 'se leen de la base'],
  [S, "l.decision = 'ok'))`", "l.decision = 'no'))`", '«aprobado»'],
  [F, "and kind = 'time' and status = 'open'`, [op]);", "and status = 'open'`, [op]);", 'cierra solo el cambio de hora'],
  [F, "and kind = 'time' and side = 'business'", "and side = 'business'", 'solo un cambio de hora'],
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
