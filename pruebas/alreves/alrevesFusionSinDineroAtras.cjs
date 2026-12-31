// Prueba al revés de fusionSinDineroAtras (24 dic; guardianes/fragmentos/fusion-sin-dinero-atras.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/fusion-dinero.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'fusionSinDineroAtras', D = 'apps/web/lib/datos/fusion-dinero.ts', F = 'apps/web/lib/datos/fusionar.ts', GU = 'guardianes/fragmentos/fusion-sin-dinero-atras.mjs';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [D, 'from driver_balances b where', 'from users b where', 'DINERO.saldo: ya no mira driver_balances'],
  [D, 'from driver_payouts y where', 'from users y where', 'DINERO.pago: ya no mira driver_payouts'],
  [D, 'from driver_adjust_requests a where', 'from users a where', 'DINERO.ajuste: ya no mira driver_adjust_requests'],
  [D, 'from reservation_guarantees g where', 'from users g where', 'DINERO.mesa: ya no mira reservation_guarantees'],
  [D, "g.status in ('active', 'due',", "g.status in ('due',", 'una garantía viva o sin resolver'],
  [D, "then 'premio' end", "then 'nada' end", 'DINERO.premio: la fusión dejó de mirarlo'],
  [D, 'from mandao_recurrences m where', 'from users m where', 'DINERO.semanal: ya no mira mandao_recurrences'],
  [D, "then 'retencion' end", "then 'otra' end", 'DINERO.retencion: la fusión dejó de mirarlo'],
  [D, 'from leg_charge_refunds r join', 'from refunds r join', 'DINERO.devolucion: ya no mira leg_charge_refunds'],
  [D, '\n       or devolucion_solo_en_alerta(array[u.id])', '', 'solo quedó en una alerta por decidir'],
  [D, 'from support_refunds r where', 'from refunds r where', 'DINERO.devolucion: ya no mira support_refunds'],
  [D, 'from gateway_refunds z where', 'from refunds z where', 'DINERO.devolucion: ya no mira gateway_refunds'],
  [D, 'from subscription_charges y where', 'from users y where', 'DINERO.devolucion: ya no mira subscription_charges'],
  [D, 'from delivery_drivers v join', 'from users v join', 'DINERO.entrega: ya no mira delivery_drivers'],
  [D, 'from offsession_charges f where', 'from users f where', 'DINERO.cobro: ya no mira offsession_charges'],
  [D, 'from card_attempts k where', 'from users k where', 'DINERO.retencion: ya no mira card_attempts'],
  [D, /join disputes d on/g, 'join users d on', 'DINERO.reclamo: ya no mira disputes'],
  [D, 'en: "A driver payout on its way to the bank: wait until it arrives."', 'en: ""', 'DINERO.pago: falta decir qué hacer'],
  [F, '  if (falta.length) return { ok: false', '  if (falta.length > 99) return { ok: false', 'fusionar mira el dinero con las cuentas bloqueadas'],
  ['apps/web/lib/datos/al-unir.ts', '...(await dineroAtras(c, desde))', '...(await dineroAtras(c, hacia))', 'la hoja de la fusión dice lo mismo'],
  ['apps/web/app/admin/ColasFusion.tsx', 'r.frena.map(', '[].map(', 'la hoja enseña cada cosa que falta'],
  [D, "where u.status = 'merged' and", 'where', 'la lista de Colas usa la misma lista'],
  [D, 'if (!s.puede("usr", "ver")) return { L: [], hay: 0 };', '', 'la lista de Colas es para quien ve cuentas'],
  ['apps/web/app/admin/Colas.tsx', '<FusionesConDinero ', '<Nada ', 'Colas enseña las cuentas ya fusionadas'],
  [D, 'from sponsorships s where', 'from users s where', 'DINERO.patrocinio: ya no mira sponsorships'],
  [D, 'from event_sponsorships s where s.payer_user_id = u.id', 'from event_sponsorships s where s.ended_by = u.id', 'event_sponsorships que se renueva con su tarjeta'],
  [D, "'patrocinio_negocio', 'patrocinio_evento'", "'patrocinio_negocio'", 'el cobro de un patrocinio en camino'],
  [D, 'from sponsorship_refunds z join', 'from users z join', 'DINERO.devolucion: ya no mira sponsorship_refunds'],
  [D, 's.puede(f.ve, "ver")', 'true', 'la lista de Colas da el detalle del dinero solo'],
  [D, "(s.status = 'active' or (s.status = 'paused'", "(s.status = 'activo' or (s.status = 'paused'", 'DINERO.plan: un plan activo'],
  [D, ' or s.pause_reason is not null))))', '))))', 'DINERO.plan: un plan activo'],
  [D, "(r.status in ('held', 'out') or", "(r.status in ('out') or", 'DINERO.renta: una renta apartada'],
  [D, ' or (r.gap_cents > 0 and coalesce(r.gap_decided_cents, 1) > 0)', '', 'DINERO.renta: una renta apartada'],
  [D, ' and not tarjeta_ajena(s.payment_method, u.id)', '', 'DINERO.plan: un plan activo'],
  [D, 'from rentals r where r.user_id in', 'from users r where r.id in', 'DINERO.renta: ya no mira rentals'],
  [D, 'Dile: «Entra con la cuenta que vas a dejar, abre tu plan', '«Entra con la cuenta que vas a dejar, abre tu plan', 'DINERO.plan: solo la persona puede cerrarlo'],
  [D, "'patrocinio_evento', 'semana', ", "'patrocinio_evento', ", 'el cobro de una comida por semana en camino'],
  [D, "from semana_clientes w where w.user_id = u.id and w.estado <> 'terminado'", "from semana_clientes w where w.user_id = u.id and w.estado = 'activo'", 'DINERO.comida: una comida por semana sin terminar'],
  [D, 'Dile: «Entra con la cuenta que vas a dejar, abre tu comida', '«Entra con la cuenta que vas a dejar, abre tu comida', 'DINERO.comida: solo la persona puede cerrarlo'],
  [D, "'semana', 'catering', ", "'semana', ", 'el cobro de un evento con comida en camino'],
  [D, "'catering', 'mesa_qr')", "'catering')", 'el cobro de una cuenta de mesa en camino'],
  [D, "e.resto in ('por_cobrar', 'fallo')", "e.resto in ('por_cobrar')", 'DINERO.evento: un evento confirmado con el resto sin pagar'],
  [D, "e.resto in ('por_cobrar', 'fallo')", "e.resto in ('fallo')", 'DINERO.evento: un evento confirmado con el resto sin pagar'],
  [D, "from chef_semanas w where w.user_id = u.id and w.estado <> 'terminado'", "from chef_semanas w where w.user_id = u.id and w.estado = 'activo'", 'DINERO.evento: un chef de cada semana sin terminar'],
  [D, '; if your chef comes every week, end the plan', '', 'también dice qué hacer con el chef de cada semana'],
  [D, 'Dile: «Entra con la cuenta que vas a dejar, abre tu evento', '«Entra con la cuenta que vas a dejar, abre tu evento', 'DINERO.evento: solo la persona puede cerrarlo'],
  ['apps/web/app/admin/ColasFusion.tsx', 'x.es.includes("Dile: «")', 'x.es === ""', 'la hoja dice qué contarle a la persona'],
  ['apps/web/app/admin/ColasFusion.tsx', ' solo si escribe con la cuenta que se va', '', 'solo se le cuenta a quien escribe con ella'],
  ['apps/web/app/admin/ColasFusion.tsx', ' only if they write from the account that goes away', '', 'solo se le cuenta a quien escribe con ella'],
  ['apps/web/lib/planes.ts', 'noEstaGuardada(y.err ?? undefined)', 'y.err === "tarjeta_quitada"', 'la que se quedó en otra cuenta (noEstaGuardada)'],
  [F, 'select id from rentals where user_id', 'select id from users where id', 'fusionar toma rentals antes de mirar'],
  ['apps/web/lib/planes.ts', ' or tarjeta_ajena(s.payment_method, s.user_id)', '', 'pide una tarjeta (tarjeta_ajena)'],
  [GU, 'mandao_orders: MAN, payment_actions:', 'payment_actions:', 'mandao_orders: cobra después con una tarjeta guardada'],
  [GU, 'driver_terms: ANOTA,', '', 'driver_terms: guarda montos de una persona'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1, todas = a instanceof RegExp;
  if (todas ? n < 1 : n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${String(a).slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
