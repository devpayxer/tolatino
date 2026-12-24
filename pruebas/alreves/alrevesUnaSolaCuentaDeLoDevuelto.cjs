// Prueba al revés de unaSolaCuentaDeLoDevuelto (24 dic, Seguridad · S-95; guardianes/fragmentos/una-sola-cuenta-de-lo-devuelto.mjs): un defecto por regla; el guardián tiene que fallar con SU
// mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/devolver-lo-justo.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'unaSolaCuentaDeLoDevuelto', L = 'apps/web/lib/', C = L + 'cobros.ts', M = 'packages/db/migrations/0612_lo_que_queda.sql', M2 = 'packages/db/migrations/0617_devolver_con_disputa.sql', S = L + 'devolucion-sola.ts', N = L + 'encargo-no-entregado.ts';
const PEND = "p.amount_cents - p.refunded_cents - coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'pending'), 0)";
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [L + 'encargos.ts', 'cobro_queda(p.id) as falta', PEND + '::int as falta', 'por su cuenta'],
  [L + 'evt-cambios.ts', 'sum(cobro_queda(p.id))', `sum(${PEND})`, 'por su cuenta'],
  [N, 'y.devuelto += q.devuelto;', 'y.devuelto += p.ref + pend;', 'por su cuenta'],
  [M, "coalesce(sum(r.amount_cents) filter (where r.status = 'pending'), 0)", '0', 'lo que va de vuelta'],
  [M2, 'select greatest(0, p.amount_cents - cobro_devuelto(p.id) - cobro_al_banco(p.id))', 'select (p.amount_cents - cobro_devuelto(p.id) - cobro_al_banco(p.id))', 'nunca menos de cero'],
  [M, 'else r.amount_cents <= x.sin_cerrar', 'else r.amount_cents = x.sin_cerrar', 'la duda se dice entera'],
  [M, 'r.sent_at is not null or r.manual_at is not null', 'r.sent_at is not null', 'la duda se dice entera'],
  [M2, 'case when bool_or(cobro_en_duda(p.id) is not null) then null', 'case when false then null', 'en duda la sobra no se fija'],
  [M, `new.details || '{"sobraEspera": true}'::jsonb`, 'new.details', 'queda esperando'],
  [M, "  perform acceso_exigir_sistema('cita_sobra_fijar');\n", '', 'la fija el sistema'],
  [C, '  else if (q0.duda) return { ok: false, msg: msgDuda(q0.duda) };\n', '', 'no anota nada'],
  [C, 'if (q0.duda === "mano" && x.por === "admin")', 'if (q0.duda)', 'no anota nada'],
  [S, 'p.mia || p.duda) continue;', 'p.mia) continue;', 'ni manda ni se da por saldada'],
  [S, 'p.st === "held" || p.espera || p.duda)', 'p.st === "held" || p.espera)', 'ni manda ni se da por saldada'],
  [M, 'when m.ult is not null then true ', '', 'la duda se dice entera'],
  [C, '  if (q.duda) {\n    const k', '  if (false) {\n    const k', 'cancelar no manda nada'],
  [M2, "case when cobro_en_duda(p.id) = 'mano' then", 'case when true then', 'el equipo tiene otro tope'],
  [S, 'P.some((p) => p.espera || p.duda)) return;', 'P.some((p) => p.espera)) return;', 'se cuenta una sola vez'],
  [L + 'mercado.ts', '!r.duda && falta > 0', 'falta > 0', 'Mercados espera'],
  [N, '|| p.duda || p.cobrado - p.devuelto <= 0', '|| p.cobrado - p.devuelto <= 0', 'no se cierra con una cuenta en duda'],
  [N, 'if (p.duda === "camino"', 'if (p.duda === "nunca"', 'no se cierra con una cuenta en duda'],
  [L + 'ayuda-cita.ts', 'if (p?.duda && h.offer)', 'if (false && h.offer)', 'ni responde un monto en duda'],
  [L + 'ayuda-acuerdo.ts', 'cobro_en_duda(p.id) is not null)', 'false)', 'la rebaja no se aplica en duda'],
  [L + 'deposito-sobra.ts', 'select cita_sobra_fijar($1::bigint)', 'select $1::bigint', 'fija la sobra que esperaba'],
  [C, 'if (!f && q.camino) {', 'if (!f && false) {', 'queda como deuda'],
  [L + 'pedido-cancelar.ts', 'if (pg?.espera) await deberResto(', 'if (pg?.espera) await nada(', 'queda como deuda'],
  [L + 'barrido.ts', '["cuentasDeCobro", async () => (await import("./cobro-queda-alertas")).revisarCuentas()],', '', 'avisa al equipo'],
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
