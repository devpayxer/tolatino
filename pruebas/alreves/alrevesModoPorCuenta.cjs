// Prueba al revés del encargo «modo por cuenta» (9 dic): con las llaves de PRUEBA de Stripe en el llavero del sandbox, modoPago() dice «stripe» y los
// negocios de ejemplo (acct_sim_) perdían la tarjeta. Ahora, fuera de producción, cada operación de la pasarela va al modo de SU id (lo simulado al
// simulador aunque haya clave; lo real a Stripe) y en producción el simulador no existe. El guardián modoPorCuenta EJECUTA la pasarela real en los cuatro
// entornos con ids de los dos lados (y mezclados). Solo textos (sin base): cada caso siembra un defecto de la clase y el guardián lo caza ([guardián] en la
// salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios. De punta a punta: pruebas/e2e/din9mc.cjs.
// Uso: node pruebas/alreves/alrevesModoPorCuenta.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const PA = 'apps/web/lib/pagos/pasarela.ts', CO = 'apps/web/lib/cobros.ts', CI = 'apps/web/lib/citas.ts', PL = 'apps/web/lib/planes.ts';
const PG = 'apps/web/app/(app)/n/[id]/pagar/page.tsx', RT = 'apps/web/app/(app)/renta/[num]/page.tsx';
const BO = 'apps/web/lib/boletos.ts', EL = 'apps/web/lib/evt-liquidacion.ts', RD = 'apps/web/lib/repartidor-dinero.ts', ES = 'apps/web/lib/estimados.ts';
const G = 'modoPorCuenta';
const MS = require('../lib/ultima-fn.cjs').archivoUltimaFn('event_settlements_antes'); // la última que la define (hoy la 1332)
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // (1) La regla misma.
  [G, 'modoDe manda lo simulado al simulador también en producción', PA, '  if (esIdSim(id)) return haySimulador() ? "simulador" : "apagado";', '  if (esIdSim(id)) return "simulador";', true],
  [G, 'modoDe manda lo real a Stripe sin mirar la clave', PA, '  return llaveYa("STRIPE_SECRET_KEY") ? "stripe" : "apagado";\n}', '  return "stripe";\n}', true],
  [G, 'el simulador «existe» en producción', PA, 'export const haySimulador = (): boolean => ENTORNO !== "produccion";', 'export const haySimulador = (): boolean => true;', true],
  // (2) Los métodos vuelven a decidir con modoPago() (el modo de lo nuevo) en vez del de su id.
  [G, 'retener decide por modoPago() (un negocio acct_sim_ con clave va a Stripe)', PA, '    // 9 dic (modo por cuenta) · El modo es el de la cuenta del negocio (destino): acct_sim_ al simulador aunque haya clave; una real, a Stripe.\n    const modo = modoDe(x.destino);', '    const modo = modoPago();', true],
  [G, 'retener manda una tarjeta simulada a Stripe (cuenta real, tarjeta pm_sim_)', PA, '    if (modoPm(x.pm) !== "stripe") return { ok: false, codigo: "modo", mensaje: MEZCLA }; // nunca una tarjeta simulada hacia Stripe\n    try {\n      const eco: { repetida?: boolean } = {};\n      const pi = await stripe<{ id: string; status: string; amount?: number; client_secret: string; payment_method?: { card?: { brand?: string; last4?: string; fingerprint?: string } } }>("POST", "/v1/payment_intents", {\n        amount: x.centavos, currency: "usd", capture_method: "manual", confirm: true, payment_method: x.pm, customer: x.cliente ?? undefined, off_session: x.fuera ? true : undefined,', '    try {\n      const eco: { repetida?: boolean } = {};\n      const pi = await stripe<{ id: string; status: string; amount?: number; client_secret: string; payment_method?: { card?: { brand?: string; last4?: string; fingerprint?: string } } }>("POST", "/v1/payment_intents", {\n        amount: x.centavos, currency: "usd", capture_method: "manual", confirm: true, payment_method: x.pm, customer: x.cliente ?? undefined, off_session: x.fuera ? true : undefined,', true],
  [G, 'retenerPlataforma decide por modoPago() (una tarjeta pm_sim_ con clave va a Stripe)', PA, '    const modo = modoPm(x.pm);\n    if (modo === "simulador") {\n      const m = SIM_PM.exec(x.pm);\n      if (!m) return { ok: false, codigo: "card_declined", mensaje: { es: "Esa tarjeta no es de prueba.', '    const modo = modoPago();\n    if (modo === "simulador") {\n      const m = SIM_PM.exec(x.pm);\n      if (!m) return { ok: false, codigo: "card_declined", mensaje: { es: "Esa tarjeta no es de prueba.', true],
  [G, 'transferir decide por modoPago() (a una cuenta acct_sim_ con clave, Stripe)', PA, '    const modo = modoDe(x.destino);\n    if (modo === "apagado") return { ok: false, codigo: sinLado(x.destino) };', '    const modo = modoPago();\n    if (modo === "apagado") return { ok: false, codigo: sinLado(x.destino) };', true],
  [G, 'pagarCuentaRepartidor decide por modoPago()', PA, '    const modo = modoDe(x.cuenta);\n    if (modo === "apagado") return { ok: false, codigo: sinLado(x.cuenta) };', '    const modo = modoPago();\n    if (modo === "apagado") return { ok: false, codigo: sinLado(x.cuenta) };', true],
  [G, 'buscarDevolucion decide por modoPago()', PA, '    const modo = modoDe(objeto);', '    const modo = modoPago();', true],
  [G, 'cobrar sin el candado: un pi_sim_ en producción toca el simulador', PA, '  async cobrar(pi: string, centavos: number, comision: number): Promise<Captura> {\n    if (modoDe(pi) === "apagado") return { ok: false, codigo: sinLado(pi) };\n', '  async cobrar(pi: string, centavos: number, comision: number): Promise<Captura> {\n', true],
  [G, 'devolver sin el candado', PA, '  async devolver(pi: string, centavos: number, idem: string, o: { plataforma?: boolean; sinComision?: boolean; meta?: Record<string, string> } = {}): Promise<{ ok: boolean; id?: string; codigo?: string }> {\n    if (modoDe(pi) === "apagado") return { ok: false, codigo: sinLado(pi) };\n', '  async devolver(pi: string, centavos: number, idem: string, o: { plataforma?: boolean; sinComision?: boolean; meta?: Record<string, string> } = {}): Promise<{ ok: boolean; id?: string; codigo?: string }> {\n', true],
  [G, 'el cliente de Stripe se crea para un cobro simulado (llama a Stripe)', PA, '    if ((para ? modoDe(para) : modoPago()) !== "stripe") return null;', '    if (modoPago() !== "stripe") return null;', true],
  [G, 'la conciliación con clave deja fuera al simulador', PA, '    const sim = haySimulador() ? await simDelDia(desde, hasta) : null;', '    const sim = haySimulador() && !llaveYa("STRIPE_SECRET_KEY") ? await simDelDia(desde, hasta) : null;', true],
  [G, 'el pago al banco del sandbox mete cuentas reales al simulador', PA, '    const cuentas = cuentas0.filter((x) => esIdSim(x)); // 9 dic (modo por cuenta) · solo las simuladas: una real nunca entra al simulador', '    const cuentas = cuentas0;', true],
  [G, 'un método nuevo sin su caso', PA, '  /* ── 9k · 3-D Secure ── */', '  async zzNuevo(pi: string): Promise<string> { return pi; },\n  /* ── 9k · 3-D Secure ── */', true],
  // (3) Lo de alrededor: la tarjeta del negocio, las cuentas de los flujos y las pantallas de pago.
  [G, 'tarjetaDe vuelve a apagar las cuentas acct_sim_ con clave', CO, '  if (!r || !pasarela.cuentaUsable(r.acct)) return { on: false, cuenta: null, modo: "apagado" };', '  if (!r || pasarela.modo() === "apagado" || r.acct.startsWith("acct_sim_") !== (pasarela.modo() === "simulador")) return { on: false, cuenta: null, modo: "apagado" };', true],
  [G, 'las citas comparan el prefijo de la cuenta con modoPago()', CI, '  const cuenta = pasarela.cuentaUsable(b.acct);', '  const modo = pasarela.modo(), cuenta = b.acct && modo !== "apagado" && b.acct.startsWith("acct_sim_") === (modo === "simulador") ? b.acct : null;', true],
  [G, 'los planes en espera de cuenta comparan con el modo de lo nuevo', PL, "and case when left(a.cuenta, 9) = 'acct_sim_' then $2::text in ('simulador', 'ambos') else $2::text in ('stripe', 'ambos') end)\n                  union select id from plan_subscriptions where notice_owed", "and (left(a.cuenta, 9) = 'acct_sim_') = ($2::text = 'simulador'))\n                  union select id from plan_subscriptions where notice_owed", true],
  [G, 'la pantalla del pedido toma el modo de lo nuevo', PG, 'modo = T.modo;', 'modo = pasarela.modo();', true],
  [G, 'la pantalla de la renta toma el modo de lo nuevo', RT, 'const modo = await modoDeOperacion(num);', 'const modo = pasarela.modo();', true],
  // (4) 9 dic (revisión) · La pareja cobro de la plataforma → transferencia, del mismo lado; la tarjeta simulada de otra persona no pasa con clave.
  [G, 'mismoLado no mira la cuenta (una tarjeta simulada «sirve» para una cuenta real)', PA, '  return m !== "apagado" && m === modoDe(cuenta);', '  return m !== "apagado";', true],
  [G, 'retener decide por la tarjeta (una cuenta simulada lleva la tarjeta real a Stripe)', PA, '    // 9 dic (modo por cuenta) · El modo es el de la cuenta del negocio (destino): acct_sim_ al simulador aunque haya clave; una real, a Stripe.\n    const modo = modoDe(x.destino);', '    const modo = modoPm(x.pm);', true],
  [G, 'boletos cobran sin mirar el lado de la cuenta del organizador', BO, '    if (pasarela.modoDe(pm) !== "apagado" && !pasarela.mismoLado(pm, v.cuenta)) throw no(`${pasarela.mezcla.es} No se cobró nada.`, `${pasarela.mezcla.en} Nothing was charged.`, { tarjeta: true, codigo: "modo" });\n', '', true],
  // (5) 9 dic (revisión 3) · Con su comportamiento probado en din9mc; aquí cada texto que lo sostiene.
  [G, 'boletos: sin clave, una tarjeta real hacia una cuenta simulada da «mezcla» y no el rechazo de siempre', BO, 'if (pasarela.modoDe(pm) !== "apagado" && !pasarela.mismoLado(pm, v.cuenta))', 'if (!pasarela.mismoLado(pm, v.cuenta))', true],
  [G, 'liquidar no mira el lado de los cobros', EL, 'exists (select 1 from evt_tramo_cuenta(s.event_date_id, s.tramo) a where evt_tramo_otro_lado(s.event_date_id, a.stripe_account_id, s.tramo)) as modo,', 'false as modo,', true],
  [G, 'liquidar no retiene por «modo»', EL, 's.fall > 0 ? "devolucion" : s.modo ? "modo" : !s.acc', 's.fall > 0 ? "devolucion" : !s.acc', true],
  [G, 'la carrera con la base (evt_liq_modo) no se retiene', EL, '    if (modo) { await retenerAuto(s.id, "modo"); retenidas++; return; }\n', '', true],
  [G, 'el paso a «en camino» no vuelve a mirar el lado en su transacción', EL, '          modo = true;\n          return false;\n', '', true],
  [G, '«modo» le avisa al organizador (no lo puede arreglar)', EL, '  if (hold === "modo") return;\n', '', true],
  [G, 'soltar a mano una retenida por «modo» contesta solo en español', EL, 'if (x.hk === "modo") return E2("Esta retención sale sola cuando los cobros de la fecha y la cuenta del organizador sean del mismo lado (simulador o Stripe).", "This hold releases on its own when the date’s charges and the organizer’s account are on the same side (simulator or Stripe).");', 'if (x.hk === "modo") return "Esta retención sale sola cuando los cobros de la fecha y la cuenta del organizador sean del mismo lado (simulador o Stripe).";', true],
  [G, 'pagarUna transfiere una nunca mandada con cobros del otro lado', EL, 'if (s.nueva && s.net > 0) {', 'if (false) {', true],
  [G, 'pagarUna la vuelve a retenida sin auditoría', EL, 'await auditar(c, { actor: null, action: "evento.liquidacion.retener", id, city: s.city, after: { motivo: MOTIVO_HOLD.modo!.es, monto: dinero(s.net), destino: s.dest, origen: "antes de transferir" } });', '', true],
  [G, 'pagarUna: el «no» de la pasarela por «modo» sin auditoría', EL, 'if (u.rowCount && codigo === "modo") await auditar(', 'if (false) await auditar(', true],
  [G, 'la alerta transfer_stuck dice «sin respuesta» para «modo»', EL, 'de lados distintos (simulador y Stripe de prueba). Solo pasa en el sandbox; no salió dinero.', 'sin respuesta de Stripe.', true],
  [G, 'la base deja pasar a «en camino» con cobros del otro lado', MS, "  if evt_tramo_otro_lado(new.event_date_id, a.stripe_account_id, new.tramo) then raise exception 'evt_liq_modo: los cobros de esta fecha son del otro lado que la cuenta de cobro'; end if;\n", '', true],
  [G, 'la base deja volver a retenida una ya mandada', MS, "new.hold_kind = 'modo' then\n    if old.sent_at is not null or old.transfer_id is not null then raise exception 'evt_liq_estado: una liquidación ya mandada no vuelve a retenida'; end if;\n", "new.hold_kind = 'modo' then\n", true],
  [G, 'el pago al repartidor sale aunque su saldo sea de cobros del otro lado', RD, '  if (!p.vieja && !p.tr && (await saldoDelOtroLado(id, p.u, p.acct))) return frenarPorModo(id, p);\n', '', true],
  [G, 'el freno va después de anotar que se manda (sent_at)', RD, '  if (!p.vieja && !p.tr && (await saldoDelOtroLado(id, p.u, p.acct))) return frenarPorModo(id, p);\n  const marca = p.vieja ? { rowCount: 0 } : await db().query(\n    `update driver_payouts set sent_at = coalesce(sent_at, now()), gateway_ref = coalesce(gateway_ref, \'driver_payouts:\' || id)\n      where id = $1::bigint and status = \'created\' and (sent_at is null or coalesce(key_from, sent_at) > now() - make_interval(hours => $2::int))`, [id, HORAS_LLAVE_STRIPE]);\n', '  const marca = p.vieja ? { rowCount: 0 } : await db().query(\n    `update driver_payouts set sent_at = coalesce(sent_at, now()), gateway_ref = coalesce(gateway_ref, \'driver_payouts:\' || id)\n      where id = $1::bigint and status = \'created\' and (sent_at is null or coalesce(key_from, sent_at) > now() - make_interval(hours => $2::int))`, [id, HORAS_LLAVE_STRIPE]);\n  if (!p.tr && (await saldoDelOtroLado(id, p.u, p.acct))) return frenarPorModo(id, p);\n', true],
  [G, 'el saldo cuenta los cobros devueltos enteros', 'packages/db/migrations/0318_liquidacion_modo_por_cuenta.sql', "and c.status <> 'refunded' and c.simulated = sim", 'and c.simulated = sim', true],
  [G, 'un pago frenado («creado» sin enviar) cubre cobros que nunca salieron', 'packages/db/migrations/0318_liquidacion_modo_por_cuenta.sql', " and not (x.status = 'created' and x.sent_at is null)", '', true],
  [G, 'el freno corre también en producción', RD, '  if (!acct || !pasarela.haySimulador()) return false;', '  if (!acct) return false;', true],
  [G, 'lo sacado por los pagos de un lado lo descuenta cualquier pago (por partes, se mezcla)', 'packages/db/migrations/0318_liquidacion_modo_por_cuenta.sql', "                      and (left(x.stripe_account_id, 9) = 'acct_sim_') = sim), 0)", "                      ), 0)", true],
  [G, 'el freno pregunta por el lado de su propia cuenta', RD, '[id, u, !acct.startsWith("acct_sim_")]', '[id, u, acct.startsWith("acct_sim_")]', true],
  [G, 'el freno anota que se manda (sent_at)', RD, "set attempts = least(attempts + 1, 50), failure_code = 'modo' where id = $1::bigint and status = 'created' returning sent_at is not null as enviado", "set attempts = least(attempts + 1, 50), failure_code = 'modo', sent_at = coalesce(sent_at, now()) where id = $1::bigint and status = 'created' returning sent_at is not null as enviado", true],
  [G, 'uno ya mandado una vez se frena sin rastro', RD, "where id = $1::bigint and status = 'created' returning sent_at is not null as enviado", "where id = $1::bigint and status = 'created' and sent_at is null returning sent_at is not null as enviado", true],
  [G, 'el «no» de la pasarela por «modo» del repartidor sin auditoría', RD, '    if (u.rowCount) await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values (\'system\', null, \'repartidor.pago_frenado\'', '    if (false) await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values (\'system\', null, \'repartidor.pago_frenado\'', true],
  [G, 'la alerta del repartidor dice el código y no «modo» en palabras', RD, 'detalle: c === "modo" ? {', 'detalle: false ? {', true],
  [G, '«esa tarjeta es tuya» se salta para cualquier pm_sim_ con clave', ES, '  if (!own && pasarela.modo() !== "simulador") return no("Esa tarjeta no es tuya.",', '  if (!own && pasarela.modoDe(pm) !== "simulador") return no("Esa tarjeta no es tuya.",', true],
  // Controles: no deben caer.
  [G, 'control: otro texto para la tarjeta del otro lado', PA, 'const MEZCLA = { es: "Esa tarjeta no sirve para este negocio. Elige otra.",', 'const MEZCLA = { es: "Esa tarjeta no sirve para este negocio. Prueba con otra.",', false],
  [G, 'control: otro comentario en la regla', PA, '/* Una tarjeta (pm): la simulada va al simulador; la real, a Stripe si hay clave.', '/* Una tarjeta (pm): la simulada va al simulador; la real, a Stripe (si hay clave).', false],
];
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada defecto de la clase lo caza modoPorCuenta');
  for (const [g, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${g} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
