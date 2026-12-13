/* E1 (10 dic) · La verificación con Stripe DE VERDAD en modo prueba (LAUNCH 1960, 2675 f, 875, 966, 1957 y 6294): el código real de la pasarela (compilado
   igual que el contrato, por correr.sh --modo-prueba) contra api.stripe.com con la llave de PRUEBA del sandbox. Lo que stripe-mock no puede decir (no guarda
   estado): que la tarjeta 4000 0027 6000 3184 pide verificar, que un cobro fuera de sesión vuelve con authentication_required, que una devolución de la
   plataforma devuelve su metadata al buscarla, que el costo real de un cobro llega en su balance_transaction (y en la lista del día), que una cuenta Express
   nace con los martes y debit_negative_balances y se puede leer su saldo, y que los dos endpoints del webhook escuchan exactamente lo que el código maneja.
   Mueve solo dinero de PRUEBA: crea cobros de prueba (uno se devuelve en parte, otro se cancela) y UNA cuenta Express de prueba por corrida.
   Se niega con una llave real o con STRIPE_API_BASE (esto no es el simulador). Nunca imprime la llave.
   9al-3 (13 dic) · 6: el cobro con alcohol a nombre del negocio (on_behalf_of): retener, capturar en parte y devolver; necesita STRIPE_CUENTA_PRUEBA.
   E2 (10 dic) · 5: la tarjeta del Mandao queda adjunta a su cliente y cobra después fuera de sesión (LAUNCH 9w «Mandao: la tarjeta guardada en Stripe»).
   Uso (donde esté la llave de prueba y salida a api.stripe.com: el sandbox):  STRIPE_SECRET_KEY=sk_test_… bash scripts/contrato-stripe/correr.sh --modo-prueba
   Opcional: TOLATINO_URL=https://pruebas.tolatino.com para comparar la dirección de los endpoints del webhook. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const key = (process.env.STRIPE_SECRET_KEY || '').trim();
if (!/^(sk|rk)_test_/.test(key)) { console.error('✗ solo con una llave de PRUEBA de Stripe (sk_test_ / rk_test_) en STRIPE_SECRET_KEY'); process.exit(2); }
if (process.env.STRIPE_API_BASE || process.env.STRIPE_FILES_BASE) { console.error('✗ sin STRIPE_API_BASE ni STRIPE_FILES_BASE: esto va contra Stripe de verdad, no contra un simulador'); process.exit(2); }
const { pasarela } = require(process.env.CONTRATO_OUT + '/pagos/pasarela.js');
const { stripe } = require(process.env.CONTRATO_OUT + '/pagos/stripe.js');
const RAIZ = path.resolve(__dirname, '..', '..');
let n = 0, mal = 0;
// El detalle de un fallo nunca lleva un secreto (el client_secret de un cobro, una llave): esas claves salen tapadas.
const TAPAR = /secret|secreto|llave|key|token/i;
const ok = (c, m, det) => { n++; if (c) console.log('  ✓', m); else { mal++; console.log('  ✗', m, det === undefined ? '' : '· ' + JSON.stringify(det, (k, v) => (k && TAPAR.test(k) ? '[tapado]' : v)).slice(0, 300)); } };
const RUN = Date.now().toString(36) + crypto.randomBytes(2).toString('hex');
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const conj = (nm) => { const t = fs.readFileSync(path.join(RAIZ, 'apps/web/lib/stripe-eventos.ts'), 'utf8');
  return [...((new RegExp(`export const ${nm}: ReadonlySet<string> = new Set\\(\\[([^\\]]*)\\]\\)`).exec(t) ?? [])[1] ?? '').matchAll(/"([a-z_.]+)"/g)].map((m) => m[1]).sort(); };
(async () => {
  ok(pasarela.modo() === 'stripe', 'con la llave de prueba: modo Stripe');
  console.log('1 · 3-D Secure (1960)');
  const a = await pasarela.retenerPlataforma({ centavos: 1500, pm: 'pm_card_authenticationRequired', cliente: null, idem: `e1v-3ds-${RUN}`, grupo: `e1v-${RUN}`, meta: { prueba: 'e1-modo-prueba' } });
  ok(a.ok && a.estado === 'accion' && typeof a.secreto === 'string' && a.secreto.startsWith(a.pi + '_secret_'), 'la tarjeta 4000 0027 6000 3184 pide verificar: requires_action con su client_secret (la hoja llama a handleNextAction)', { ok: a.ok, estado: a.estado, codigo: a.codigo });
  if (a.ok) ok((await pasarela.liberar(a.pi)).ok, 'y se puede cancelar sin cobrar');
  const f = await pasarela.cobrarDirecto({ centavos: 1499, pm: 'pm_card_authenticationRequired', cliente: null, idem: `e1v-fuera-${RUN}`, meta: { prueba: 'e1-modo-prueba', kind: 'pro' } });
  ok(!f.ok && /authentication_required|requires_action/.test(String(f.codigo)), 'un cobro fuera de sesión con esa tarjeta vuelve con authentication_required (la renovación trae al dueño a confirmar)', f);
  console.log('2 · Cobro, costo real, devolución con metadata y la lista del día (875, 2675 f, 1960)');
  const r = await pasarela.retenerPlataforma({ centavos: 5000, pm: 'pm_card_visa', cliente: null, idem: `e1v-cobro-${RUN}`, grupo: `e1v-${RUN}`, meta: { prueba: 'e1-modo-prueba' } });
  ok(r.ok && r.estado === 'retenido', 'retener un cobro de la plataforma', r);
  if (!r.ok) throw new Error('sin cobro no sigue');
  ok((await pasarela.capturarPlataforma(r.pi, 5000)).ok, 'capturarlo');
  let costo = null;
  for (let i = 0; i < 10 && costo === null; i++) { const c = await pasarela.costoTarjeta(r.pi); if (c.ok) costo = c.centavos; if (costo === null) await dormir(1500); }
  ok(Number.isInteger(costo) && costo > 0 && costo < 5000, `el costo real llega en su balance_transaction: ${costo} ¢ (la tarifa estándar daría ${Math.round(5000 * 0.029) + 30})`, costo);
  const ref = `sponsorship_refunds:${Date.now()}`;
  const d = await pasarela.devolver(r.pi, 700, `e1v-dev-${RUN}`, { plataforma: true, meta: { tl_intencion: ref } });
  ok(d.ok && /^re_/.test(d.id), 'devolver parte, con su dato buscable (metadata tl_intencion)', d);
  let b = null;
  for (let i = 0; i < 10 && !(b && b.ok && b.hallado); i++) { b = await pasarela.buscarDevolucion(ref, 'refund', r.pi); if (!(b.ok && b.hallado)) await dormir(1500); }
  ok(b && b.ok && b.hallado && b.hallado.id === d.id && b.hallado.centavos === 700, 'GET /v1/refunds?payment_intent= devuelve la metadata de la devolución de la plataforma (buscarDevolucion la encuentra)', b);
  const hoy = await pasarela.delDia(new Date(Date.now() - 3600_000), new Date(Date.now() + 600_000), []);
  const enLista = hoy.intents.find((x) => x.id === r.pi);
  ok(!!enLista && enLista.costo === costo && enLista.devuelto === 700, 'la lista del día (conciliación) trae el cobro con su costo y lo devuelto', enLista);
  ok(hoy.refunds.some((x) => x.id === d.id), 'y la devolución');
  console.log('3 · Una cuenta Express de prueba: el martes, debit_negative_balances y su saldo (1957, 877, 966)');
  const acct = await pasarela.cuentaCrear(`e1v-${RUN}`, `Verificacion E1 ${RUN}`);
  ok(/^acct_/.test(acct), 'crear la cuenta Express (como «Conectar» del panel)');
  const ac = await stripe('GET', `/v1/accounts/${acct}`);
  const pay = ac.settings && ac.settings.payouts;
  ok(pay && pay.schedule && pay.schedule.interval === 'weekly' && pay.schedule.weekly_anchor === 'tuesday', 'nace con los pagos al banco los martes', pay && pay.schedule);
  ok(pay && pay.debit_negative_balances === true, 'y con debit_negative_balances (Stripe recupera un saldo negativo de su banco)', pay);
  ok(pay && pay.schedule && Number.isInteger(pay.schedule.delay_days) && pay.schedule.delay_days <= 7, `delay_days «minimum» queda en el mínimo del país: ${pay && pay.schedule && pay.schedule.delay_days} días (877: solo afecta a lo cobrado, no a lo transferido)`);
  ok(await pasarela.cuentaPagos(acct, true) && (await stripe('GET', `/v1/accounts/${acct}`)).settings.payouts.schedule.interval === 'manual', 'pausar: calendario manual');
  ok(await pasarela.cuentaPagos(acct, false) && (await stripe('GET', `/v1/accounts/${acct}`)).settings.payouts.schedule.weekly_anchor === 'tuesday', 'reanudar: vuelve al martes');
  const s = await pasarela.saldoCuenta(acct);
  ok(s.ok && Number.isInteger(s.disponible) && Number.isInteger(s.pendiente), 'leer su saldo con su Stripe-Account', s);
  // 877 · Lo transferido el lunes queda DISPONIBLE en la cuenta (entra en el pago del martes). Una cuenta Express recién creada no recibe transferencias
  // hasta terminar su alta: hace falta una de prueba ya dada de alta (STRIPE_CUENTA_PRUEBA, acct_… del modo prueba). Sin ella, se dice que se saltó.
  const CP = (process.env.STRIPE_CUENTA_PRUEBA || '').trim();
  if (/^acct_/.test(CP)) {
    // Saldo disponible en la plataforma: un cobro con la tarjeta de prueba que entra disponible al instante (4000 0000 0000 0077).
    const pi0 = await stripe('POST', '/v1/payment_intents', { amount: 500, currency: 'usd', payment_method: 'pm_card_bypassPending', confirm: true, automatic_payment_methods: { enabled: true, allow_redirects: 'never' }, metadata: { prueba: 'e1-877' } }, { idem: `e1v-877-pi-${RUN}` });
    const antes = await pasarela.saldoCuenta(CP);
    const tr = await pasarela.transferir({ centavos: 300, destino: CP, grupo: `e1v-877-${RUN}`, idem: `e1v-877-${RUN}`, meta: { prueba: 'e1-877' } });
    const despues = await pasarela.saldoCuenta(CP);
    ok(pi0 && pi0.status === 'succeeded' && tr.ok && antes.ok && despues.ok && despues.disponible - antes.disponible === 300,
      'una transferencia de la plataforma llega DISPONIBLE a la cuenta (no pendiente): entra en el pago del martes', { pi: pi0 && pi0.status, tr: tr.ok ? 'ok' : tr.codigo, antes: antes.ok && antes.disponible, despues: despues.ok && despues.disponible, pendiente: despues.ok && despues.pendiente - (antes.ok ? antes.pendiente : 0) });
    const tx = tr.ok ? await stripe('GET', `/v1/transfers/${tr.id}`, { expand: ['destination_payment.balance_transaction'] }) : null;
    const btd = tx && tx.destination_payment && tx.destination_payment.balance_transaction;
    ok(!!btd && btd.status === 'available', 'y su movimiento en la cuenta está «available» desde el principio', btd && { status: btd.status, available_on: btd.available_on, created: btd.created });
  } else console.log('  · saltada: la transferencia → saldo disponible (877) necesita STRIPE_CUENTA_PRUEBA (una cuenta de prueba ya dada de alta)');
  const po = await pasarela.delDia(new Date(Date.now() - 86400_000), new Date(Date.now() + 600_000), [acct]);
  ok(Array.isArray(po.payouts), 'la conciliación lista sus payouts con su Stripe-Account');
  console.log('4 · Los dos endpoints del webhook escuchan lo que el código maneja (1957, 2675 e, 6294)');
  const W = (await stripe('GET', '/v1/webhook_endpoints', { limit: 100 })).data || [];
  const url = (process.env.TOLATINO_URL || '').replace(/\/$/, '');
  const DP = conj('DE_PLATAFORMA'), DC = conj('DE_CONNECT');
  const de = (tipo) => W.filter((e) => e.metadata && e.metadata.tolatino === tipo && e.status === 'enabled' && (!url || e.url === `${url}/api/stripe/webhook`));
  const p1 = de('stripe_webhook_secret'), p2 = de('stripe_webhook_secret_connect');
  const igual = (a2, b2) => a2.length === b2.length && [...a2].sort().every((x, i) => x === b2[i]);
  ok(p1.length === 1 && igual(p1[0].enabled_events, DP), `el de la cuenta (${DP.length} eventos: ${DP.join(', ')})`, p1.map((e) => ({ url: e.url, ev: e.enabled_events })));
  ok(p2.length === 1 && igual(p2[0].enabled_events, DC), `el de las cuentas conectadas (${DC.length} eventos: ${DC.join(', ')})`, p2.map((e) => ({ url: e.url, ev: e.enabled_events })));
  // E2 (10 dic, LAUNCH 9w «Mandao: la tarjeta guardada en Stripe») · Lo que stripe-mock no puede decir: que el primer cobro del Mandao, con la persona en
  // la app (guardar: setup_future_usage «off_session», con su cliente), deja la tarjeta ADJUNTA a su cliente, y que los cobros después, sin ella (fuera:
  // off_session, la vuelta y el Mandao de cada semana: mandao-cliente › cobrarYAbrir), pasan con esa misma tarjeta. Y al revés: la que se usó sin guardar
  // no sirve para cobrar fuera de sesión (por eso pedirMandao exige guardar). El cliente se crea como lo crea pasarela.cliente (POST /v1/customers).
  console.log('5 · Mandao: la tarjeta queda guardada en su cliente y cobra después sin la persona (9w-12)');
  const cus = (await stripe('POST', '/v1/customers', { metadata: { prueba: 'e2-mandao' } }, { idem: `e2v-cus-${RUN}` })).id;
  ok(/^cus_/.test(cus), 'crear el cliente de la persona');
  const g1 = await pasarela.retenerPlataforma({ centavos: 1200, pm: 'pm_card_visa', cliente: cus, idem: `e2v-mandao-1-${RUN}`, grupo: `e2v-${RUN}`, meta: { prueba: 'e2-mandao' }, guardar: true });
  ok(g1.ok && g1.estado === 'retenido', 'el primer tramo, con la persona (guardar)', g1);
  const pm1 = g1.ok ? (await stripe('GET', `/v1/payment_intents/${g1.pi}`)).payment_method : null;
  const pmo = pm1 ? await stripe('GET', `/v1/payment_methods/${pm1}`) : null;
  ok(!!pmo && pmo.customer === cus, 'la tarjeta queda adjunta a su cliente (pm attach por setup_future_usage)', pmo && { customer: pmo.customer });
  const g2 = pm1 ? await pasarela.retenerPlataforma({ centavos: 900, pm: pm1, cliente: cus, idem: `e2v-mandao-2-${RUN}`, grupo: `e2v-${RUN}`, meta: { prueba: 'e2-mandao' }, fuera: true }) : { ok: false, codigo: 'sin pm' };
  ok(g2.ok && g2.estado === 'retenido', 'el cobro después, sin la persona (fuera), con esa tarjeta: retenido sin pedir nada', g2);
  const s1 = await pasarela.retenerPlataforma({ centavos: 800, pm: 'pm_card_visa', cliente: cus, idem: `e2v-mandao-3-${RUN}`, grupo: `e2v-${RUN}`, meta: { prueba: 'e2-mandao' } });
  const pm3 = s1.ok ? (await stripe('GET', `/v1/payment_intents/${s1.pi}`)).payment_method : null;
  const s2 = pm3 ? await pasarela.retenerPlataforma({ centavos: 700, pm: pm3, cliente: cus, idem: `e2v-mandao-4-${RUN}`, grupo: `e2v-${RUN}`, meta: { prueba: 'e2-mandao' }, fuera: true }) : { ok: false, codigo: 'sin pm' };
  // Revisión independiente (7) · El «no» que se espera, no cualquiera: Stripe contesta que esa tarjeta se usó sin adjuntarla a un cliente y ya no sirve
  // (payment_method_unexpected_state) o, según la versión de la API, que no es de ese cliente (resource_missing).
  // Un «no» de red, de llave o de tarjeta (card_declined) no cuenta como al revés.
  const NO_ADJUNTA = /^(payment_method_unexpected_state|resource_missing)$/;
  ok(s1.ok && !!pm3 && !s2.ok && NO_ADJUNTA.test(String(s2.codigo)), `al revés: la tarjeta usada sin guardar no cobra fuera de sesión, con el código esperado (${s2.ok ? s2.estado : s2.codigo})`, { s1: s1.ok, s2: s2.ok ? s2.estado : s2.codigo });
  for (const x of [g1, g2, s1, s2]) if (x && x.ok) await pasarela.liberar(x.pi);
  // 9al-3 (BQ, plan alcohol §5) · Lo que stripe-mock no puede decir del cobro con alcohol: que un PaymentIntent con cargo destino Y on_behalf_of = la misma
  // cuenta se retiene, se captura en parte con la comisión y se devuelve con reverse_transfer, y que el cargo queda a nombre del negocio (on_behalf_of en
  // el intento y en su cargo). Hace falta una cuenta conectada de prueba YA dada de alta, con card_payments (STRIPE_CUENTA_PRUEBA): una recién creada no
  // puede ser vendedor de registro. Sin ella, se dice que se saltó. Y la regla que la pasarela da por hecha (vendedor = destino): Stripe rechaza otra.
  console.log('6 · Alcohol: el cobro a nombre del negocio (on_behalf_of = destino): retener, capturar en parte, devolver (9al-3)');
  if (/^acct_/.test(CP)) {
    const al = await pasarela.retener({ centavos: 3000, comision: 300, destino: CP, pm: 'pm_card_visa', cliente: null, idem: `e9al-${RUN}`, meta: { prueba: '9al-3-modo-prueba' }, aNombreDe: CP });
    ok(al.ok && al.estado === 'retenido' && al.aNombreDe === CP, 'retener con on_behalf_of = destino: retenido y la respuesta dice a nombre de quién', al);
    if (al.ok) {
      const pi1 = await stripe('GET', `/v1/payment_intents/${al.pi}`, { expand: ['latest_charge'] });
      ok(pi1.on_behalf_of === CP && pi1.transfer_data && pi1.transfer_data.destination === CP && pi1.application_fee_amount === 300 && pi1.capture_method === 'manual',
        'el intento queda con on_behalf_of y destino = la cuenta del negocio, la comisión y la captura manual', { obo: pi1.on_behalf_of, dest: pi1.transfer_data && pi1.transfer_data.destination, fee: pi1.application_fee_amount });
      ok(pi1.latest_charge && pi1.latest_charge.on_behalf_of === CP, 'y su cargo también (el negocio es el vendedor de registro)', pi1.latest_charge && { obo: pi1.latest_charge.on_behalf_of });
      const cap = await pasarela.cobrar(al.pi, 2400, 240);
      const pi2 = await stripe('GET', `/v1/payment_intents/${al.pi}`);
      ok(cap.ok && pi2.status === 'succeeded' && pi2.amount_received === 2400 && pi2.application_fee_amount === 240, 'capturar en parte (lo que se entregó: el alcohol devuelto no se cobra) con su comisión', { cap, st: pi2.status, rec: pi2.amount_received, fee: pi2.application_fee_amount });
      const dv = await pasarela.devolver(al.pi, 500, `e9al-dev-${RUN}`);
      ok(dv.ok && /^re_/.test(dv.id), 'devolver parte (reverse_transfer y refund_application_fee, como siempre)', dv);
    }
    const otraCuenta = acct; // la cuenta Express recién creada (sección 3): distinta del destino
    let rech = '';
    try { await stripe('POST', '/v1/payment_intents', { amount: 1000, currency: 'usd', capture_method: 'manual', confirm: true, payment_method: 'pm_card_visa', automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
      application_fee_amount: 100, transfer_data: { destination: CP }, on_behalf_of: otraCuenta, metadata: { prueba: '9al-3-otra' } }, { idem: `e9al-otra-${RUN}` }); rech = 'aceptado'; }
    catch (x) { rech = String(x && x.message); }
    ok(rech !== 'aceptado', `la regla de la pasarela (vendedor = destino) es la de Stripe: otra cuenta como on_behalf_of no pasa (${rech.slice(0, 120)})`);
  } else console.log('  · saltada: el cobro con on_behalf_of necesita STRIPE_CUENTA_PRUEBA (una cuenta de prueba ya dada de alta, con card_payments)');
  console.log(`\n${mal ? '✗' : '✓'} modo prueba: ${n - mal}/${n} · cuenta de prueba creada: ${acct}`);
  process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('✗ se cortó:', e && e.message ? e.message : e); process.exit(1); });
