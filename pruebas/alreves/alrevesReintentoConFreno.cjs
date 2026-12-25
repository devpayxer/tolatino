// Prueba al revés de reintentoConFreno (24 dic, S-130; guardianes/fragmentos/reintento-con-freno.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final
// todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/reintento-con-freno.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'reintentoConFreno', L = 'apps/web/lib/', E = L + 'estimados.ts', M = L + 'mercado.ts', Y = L + 'layaway.ts', T = L + 'rentas.ts', C = L + 'cobro-freno.ts';
const SIN = 'no se anota o no avisa', FIN = 'reintenta sin fin';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [E, "\n               and not (p.capture_target_cents > 0 and ${YA_NO_SE_COBRA})) or", ') or', FIN], // el fallo real
  [E, 'if (CAPTURA_TERMINAL.has(r.codigo ?? "")) await alertarNoSeCobra(', 'if (false) await alertarNoSeCobra(', SIN],
  [E, 'p.capture_target_cents is not null and not (p.capture_target_cents > 0 and ${YA_NO_SE_COBRA})`', 'p.capture_target_cents is not null`', 'otra retención de la misma cita'],
  [M, "p.status = 'held' and ${YA_NO_SE_COBRA}))", "p.status = 'held' and false))", FIN],
  [M, "not ((o.status = 'done'", "((o.status = 'done'", FIN],
  [M, 'if (!nadie) await alertarNoSeCobra(opId, p.id, monto, r.codigo!);', 'if (!nadie) await Promise.resolve();', SIN],
  [Y, "and not (((p.kind = 'balance'", "and (((p.kind = 'balance'", FIN],
  [Y, "o.status = 'confirmed')) and ${YA_NO_SE_COBRA})", "o.status = 'confirmed')) and false)", FIN],
  [Y, 'if (cob.CAPTURA_TERMINAL.has(r.codigo ?? "")) await cob.alertarNoSeCobra(', 'if (r.codigo === "") await cob.alertarNoSeCobra(', SIN],
  [Y, '    if (cob.CAPTURA_TERMINAL.has(r.codigo ?? "")) await cob.alertarNoSeCobra(', '    if (await cerrarCuotaMuerta(p, enPersona)) return { ok: false, listo: false, cerrada: true };\n    if (cob.CAPTURA_TERMINAL.has(r.codigo ?? "")) await cob.alertarNoSeCobra(', 'antes de avisar al equipo'], // el fallo real
  [Y, "p.status = 'released' and p.failure_code in ${CAPTURA_TERMINAL_SQL}", 'false', 'no repone la alerta'],
  [L + 'dinero-alertas.ts', "z.kind = 'balance' and z.failure_code in", "z.kind = 'nada' and z.failure_code in", 'se cierra sola aunque se siga debiendo'], // el fallo real
  [Y, "limit 1), '') <> 'resuelta_sola')`", "limit 1), '') <> 'resuelta')`", 'vuelve la que el equipo cerró a mano'],
  [L + 'barrido.ts', ', ...(await (await import("./layaway")).negociosConCuotaSinAlerta())', '', 'el barrido no va al negocio'], // el fallo real
  [Y, '  if (hecho?.vivo) await cerrarAlertaCuota(p.id);', '', 'se queda abierta'], [Y, '  if (muerta) await cerrarAlertaCuota(muerta);', '', 'se queda abierta'],
  [T, "p.status = 'held' and ${YA_NO_SE_COBRA}))", "p.status = 'held' and false))", FIN],
  [T, 'and not (coalesce(r.settle_cents, 0) > 0', 'and (coalesce(r.settle_cents, 0) > 0', FIN],
  [T, '${RR.HORAS_RENOVAR}) and not ${YA_NO_SE_COBRA}', '${RR.HORAS_RENOVAR})', 'se vuelve a retener'],
  [T, 'if (CAPTURA_TERMINAL.has(r.codigo ?? "")) await alertarNoSeCobra(', 'if (false) await alertarNoSeCobra(', SIN],
  [T, 'set failure_code = $2, updated_at = now() where id = $1::bigint and status', 'set updated_at = now() where id = $1::bigint and $2::text is not null and status', SIN],
  [L + 'apartados.ts', "coalesce(p.failure_code, '') = any($2::text[])", "coalesce(p.failure_code, '') = any($2::text[]) and false", FIN],
  [C, " and exists (select 1 from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = 'cobrar:' || p.id::text))`", ')`', 'con su alerta anotada'],
  [C, "'canceled', 'requires_payment_method'", "'canceled', 'api_error', 'requires_payment_method'", 'no son los de CAPTURA_TERMINAL'],
  [L + 'viajes.ts', 'import "server-only";', 'import "server-only";\nexport const zz = (pasarela: { cobrar: (a: string) => void }) => pasarela.cobrar("x");', 'fuera de la lista'],
  [E, 'const r = await pasarela.cobrar(p.pi, p.t, fee);', 'const r = await pasarela.cobrar(p.pi, p.t, fee); await pasarela.cobrar(p.pi, p.t, fee);', 'más de un pasarela.cobrar'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${f.slice(L.length)}: ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
