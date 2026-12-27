// 24 dic · S-82 (rentas) · Lo que una renta cobró y el cliente no debía se le devuelve solo: la renta de un apartado que ya no estaba, el depósito que salió cobrado en vez de soltarse, el
//   día de más que llegó cuando ya la había devuelto. Una vez, entero, con la comisión, y cada quien lo sabe. Lo que hay que decidir (sigue fuera, tarde, con daño, disputa) sigue siendo del equipo.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/renta-devuelve.cjs   (servidor real contra la base, simulador de Stripe)
const { negocioSinDueno, sql, telLibre } = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const crudo = (q) => sql(`set session_replication_role = replica; ${q}`); // solo para atrasar relojes que la base no deja tocar
(async () => {
  // La pasarela es la del servidor (simulador), con dos fallas que se le piden: al cobrar la renta y al devolver.
  const GP = cargarApp('apps/web/lib/pagos/pasarela.ts'), G = GP.pasarela, PAS = { 'apps/web/lib/pagos/pasarela.ts': GP };
  const RE = cargarApp('apps/web/lib/rentas.ts', PAS), CF = cargarApp('apps/web/lib/cobro-fuera.ts', PAS), CO = cargarApp('apps/web/lib/cobros.ts', PAS);
  const F = { antesDeCobrar: null, despuesDeCobrar: null, devolver: null, mandadas: 0 }, cobrarFuera = G.cobrarFuera.bind(G), devolver = G.devolver.bind(G);
  G.cobrarFuera = async (x) => { if (F.antesDeCobrar) { const r = await F.antesDeCobrar(x); if (r) return r; } const r = await cobrarFuera(x); if (F.despuesDeCobrar) { const z = await F.despuesDeCobrar(x, r); if (z) return z; } return r; };
  G.devolver = async (...a) => { F.mandadas++; return F.devolver ? F.devolver(...a) : devolver(...a); };
  const libre = () => { F.antesDeCobrar = F.despuesDeCobrar = F.devolver = null; F.mandadas = 0; };

  const per = (nom) => sql(`insert into users (phone, first_name, phone_verified_at) values ('+1${telLibre()}', '${nom}', now()) returning id`).split('\n')[0];
  const B = negocioSinDueno('hermanos-diaz-multiservicios', 'Renta devuelve').id, U = per('Clienta'), D = per('Dueño');
  sql(`update businesses set owner_user_id = '${D}' where id = '${B}'`);
  sql(`insert into business_members (business_id, user_id, kind, status, display_name) values ('${B}', '${D}', 'owner', 'active', 'Dueño')`);
  sql(`insert into stripe_accounts (business_id, stripe_account_id, charges_enabled) values ('${B}', 'acct_sim_${B}', true)`);
  const IT = sql(`insert into items (business_id, module, name, price_cents, deposit_cents, stock_mode, stock_left, sell, status) values ('${B}', 'renta', '{"es":"Taladro","en":"Drill"}', 2500, 5000, 'qty', 50, true, 'live') returning id`).split('\n')[0];
  let k = 0;
  const renta = ({ st = 'held', dep = 5000, extra = '' } = {}) => {
    const num = `T-8${String(Date.now()).slice(-6)}${k++}`, op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, sent_at) values ('${num}', 'rental', 'hzl', '${B}', '${U}', 'confirmed', '{}', 5000, 5000, ${dep}, 'app', gen_random_uuid(), now()) returning id`).split('\n')[0];
    const rid = sql(`insert into rentals (operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, payment_method, status, out_at) values (${op}, '${B}', '${U}', 'hzl', ${IT}, '{"es":"Taladro","en":"Drill"}', 2500, ${dep}, 2, 5000, current_date, current_date + 2, now() + interval '2 days', 'pm_sim_visa_4242', '${st}', ${st === 'held' ? 'null' : 'now()'}) returning id`).split('\n')[0];
    if (extra) sql(`update rentals set ${extra} where id = ${rid}`);
    return { num, op, rid };
  };
  const recoge = (x) => RE.rentaNegocio(B, x.num, { que: 'recogio' }, D), cambia = (x, q) => sql(`update rentals set ${q} where id = ${x.rid}`), CX = "status = 'cancelled', cancelled_at = now(), cancelled_by = 'user'";
  // El barrido entero, como el del servidor: lo de otras pruebas que falle ahí no es de esta (lo suyo se comprueba por su efecto).
  const barreFuera = () => CF.barrerCobrosFuera().catch((e) => console.log('  (de otra prueba)', String(e.message).slice(0, 120)));
  // Dos barridos en el mismo instante: el que llega segundo puede salir fallido por la hora del envío (la base la guarda hacia adelante). Lo que cuenta, abajo: una devolución y un aviso.
  const barreDev = () => CO.barrerDevolucionesPago().catch((e) => console.log('  (el otro ya la mandó, o es de otra prueba)', String(e.message).slice(0, 120)));
  const ia = (x) => sql(`select id || '|' || status || '|' || coalesce(hold_end, '-') || '|' || coalesce(hold_pi, '-') || '|' || idem_key from offsession_charges where kind = 'renta' and ref_id = '${x.rid}' order by id desc limit 1`).split('|');
  const devs = (x) => sql(`select coalesce(string_agg(p.kind || ' ' || r.amount_cents || ' ' || r.status || ' ' || (split_part(r.idem_key, '~', 1) = 'rdv-' || p.id), ', ' order by p.kind, r.id), 'ninguna') from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${x.op}`);
  const stripe = (x) => sql(`select coalesce(string_agg(p.kind || ' ' || s.refunded_cents || '/' || s.captured_cents, ', ' order by p.kind), 'nada') from payments p join sim_intents s on s.id = p.stripe_payment_intent where p.operation_id = ${x.op}`);
  const enStripe = (x) => sql(`select count(*) from sim_refunds s join payments p on p.stripe_payment_intent = s.payment_intent where p.operation_id = ${x.op}`); // las que Stripe hizo (con la misma llave, una)
  const libro = (x) => sql(`select coalesce(string_agg(p.kind || ' ' || p.status || ' ' || p.refunded_cents || '/' || p.amount_cents, ', ' order by p.kind), 'nada') from payments p where p.operation_id = ${x.op}`);
  const aviso = (x, tpl, quien) => sql(`select coalesce(string_agg(body, ' // ' order by id), '') from notifications where ref_id = '${x.num}' and tpl = '${tpl}' and user_id = '${quien}'`);
  const alerta = (kind, suj) => sql(`select coalesce(string_agg(detail->>'es', ' // '), '') from money_alerts where kind = '${kind}' and subject_id = '${suj}'`);
  const veces = (t, q) => t.split(' // ').filter((z) => q.test(z)).length, linea = (x) => sql(`select string_agg(note->>'es', ' // ' order by id) from operation_events where operation_id = ${x.op}`);
  const viejo = (x) => { sql(`update payments set captured_at = captured_at - interval '6 minutes' where operation_id = ${x.op}`); sql(`update refunds set created_at = created_at - interval '3 minutes' where payment_id in (select id from payments where operation_id = ${x.op})`); };
  const vista = (x) => RE.rentaVista(U, x.num);
  // Stripe ya había cobrado el depósito cuando se va a soltar.
  const depositoCobrado = async (x) => { sql(`update sim_intents set status = 'succeeded', captured_cents = amount_cents where id = 'pi_sim_${x.idem}-dep'`); };
  const banco = async () => ({ ok: false, codigo: 'card_declined', mensaje: { es: 'Tu banco la rechazó.', en: 'Your bank declined it.' } });
  const depYRechazo = async (x) => { await depositoCobrado(x); return banco(); };
  const SOLO = /Se le devuelve solo al cliente\. No devuelvas nada a mano/, DECIDE = /Decide si se devuelve/;

  console.log('La renta se cobró cuando el apartado ya no estaba');
  for (const [q, m] of [[CX, 'cancelada'], ["status = 'expired', cancelled_at = now(), cancelled_by = 'system'", 'vencida']]) {
    libre(); const x = renta(); F.despuesDeCobrar = async () => { cambia(x, q); };
    const r = await recoge(x), [, st, fin, , idem] = ia(x);
    ok(!r.ok && /no la entregues/.test(r.msg.es) && /\$50/.test(r.msg.es) && /refunded to the customer/.test(r.msg.en), `${m} en ese momento: el negocio lee «${r.msg.es}»`);
    ok(st === 'done' && fin === 'released' && devs(x) === 'rental 5000 done true' && stripe(x) === 'rental 5000/5000' && libro(x) === 'rental refunded 5000/5000', '… los $50 vuelven enteros por Stripe, una vez, y el depósito se soltó');
    ok(SOLO.test(alerta('offsession_unapplied', idem)) && !DECIDE.test(alerta('offsession_unapplied', idem)) && /se le devuelve solo/.test(linea(x)), '… la alerta del equipo queda como rastro y dice que vuelve solo; la línea de tiempo también');
    ok(/Te devolvimos \$50.* a tu Visa ·· 4242/.test(aviso(x, 'pay_refund', U)) && sql(`select href from notifications where ref_id = '${x.num}' and tpl = 'pay_refund'`) === `/renta/${x.num}`, `… la clienta lee «${aviso(x, 'pay_refund', U)}» y el aviso abre su renta`);
    ok(veces(aviso(x, 'biz_renta', D), /se le devuelve sola: no se te paga/) === 1, `… y el negocio, «${aviso(x, 'biz_renta', D)}»`);
    ok(/^Se cobraron \$50 y ya se te devolvieron\.$/.test((await vista(x)).cobro?.es) && /^\$50 was charged and has already been refunded to you\.$/.test((await vista(x)).cobro?.en) && /ya se le devolvieron al cliente/.test((await RE.rentaPanel(B, x.num)).cobro?.es), `… su renta no dice «No se cobró nada»: «${(await vista(x)).cobro?.es}»; la del negocio, «${(await RE.rentaPanel(B, x.num)).cobro?.es}»`);
    viejo(x); await Promise.all([RE.barrerRentas({ numero: x.num }), RE.barrerRentas({ numero: x.num }), barreFuera(), barreDev()]);
    ok(devs(x) === 'rental 5000 done true' && enStripe(x) === '1' && veces(aviso(x, 'biz_renta', D), /se le devuelve sola/) === 1 && veces(aviso(x, 'pay_refund', U), /./) === 1, '… y los barridos de después no repiten nada');
  }
  {
    const fee = sql(`select fee_cents from offsession_charges where kind = 'renta' and ref_id in (select id::text from rentals where business_id = '${B}') and status = 'done' limit 1`);
    ok(Number(fee) > 0, `la renta lleva comisión (${fee} centavos)`);
    ok(sql(`select count(*) from payments p join sim_intents s on s.id = p.stripe_payment_intent where p.business_id = '${B}' and p.kind = 'rental' and (s.refunded_cents <> s.captured_cents or s.platform_refunded_cents <> 0)`) === '0', '… y la devolución va contra el cobro (con su comisión y lo del negocio), no a cargo de la plataforma');
  }

  console.log('El depósito ya estaba cobrado cuando se fue a soltar');
  {
    libre(); const x = renta(); F.antesDeCobrar = depYRechazo;
    const r = await recoge(x), [, st, fin, hold] = ia(x);
    ok(!r.ok && /Stripe ya lo había cobrado \(\$50\): se le devuelve solo al cliente/.test(r.msg.es) && !/no se cobró nada/.test(r.msg.es), `el banco no deja cobrar la renta: «${r.msg.es}»`);
    ok(st === 'failed' && fin === 'alert' && devs(x) === 'security 5000 done true' && stripe(x) === 'security 5000/5000' && libro(x) === 'security refunded 5000/5000', '… el depósito entra al libro y vuelve entero');
    ok(SOLO.test(alerta('hold_stuck', `suelta:${hold}`)) && !/devuélvelo desde Stripe/.test(alerta('hold_stuck', `suelta:${hold}`)) && /Te devolvimos \$50/.test(aviso(x, 'pay_refund', U)), '… la alerta dice que vuelve solo y la clienta sabe cuánto y a dónde');
    // Cambia la tarjeta y la recoge: ese depósito devuelto no es el suyo.
    ok((await vista(x)).depSt === 'recoger', '… la renta sigue apartada y su depósito, por retener');
    libre(); const r2 = await recoge(x); ok(r2.ok && (await vista(x)).depSt === 'retenido' && libro(x).includes('security held') && sql(`select pay_status from operations where id = ${x.op}`) === 'held', '… la recoge con otro cobro: su depósito es el nuevo');
  }
  {
    libre(); const x = renta(); F.despuesDeCobrar = async (y) => { await depositoCobrado(y); cambia(x, CX); };
    await recoge(x); ok(devs(x) === 'rental 5000 done true, security 5000 done true' && stripe(x) === 'rental 5000/5000, security 5000/5000', 'cancelada en ese momento y el depósito también cobrado: vuelven los dos');
    ok(/el depósito ya estaba cobrado en Stripe y también se devuelve solo/.test(alerta('offsession_unapplied', ia(x)[4])), '… y la alerta lo cuenta');
    ok(/^Se cobraron \$100 y ya se te devolvieron\.$/.test((await vista(x)).cobro?.es) && (await vista(x)).depSt === 'devuelto', '… y su renta suma los dos');
    libre(); const y = renta(); await RE.rentaCliente(U, y.num, 'cancelar'); ok((await vista(y)).cobro === null && (await RE.rentaPanel(B, y.num)).cobro === null, 'la que se canceló sin cobrar nada sigue diciendo «No se cobró nada»');
    libre(); const z = renta(); F.antesDeCobrar = depYRechazo; await recoge(z); await RE.rentaNegocio(B, z.num, { que: 'cancelar' }, D);
    ok(/canceló el apartado\. Se cobraron \$50 y ya se te devolvieron\./.test(aviso(z, 'renta_devuelta', U)), `si el negocio la cancela después de un depósito que salió cobrado: «${aviso(z, 'renta_devuelta', U)}»`);
  }
  {
    libre(); const x = renta(); await recoge(x); sql(`update sim_intents set status = 'succeeded', captured_cents = amount_cents where id = '${ia(x)[3]}'`);
    await RE.rentaNegocio(B, x.num, { que: 'devolvio' }, D);
    ok(devs(x) === 'security 5000 done true' && (await vista(x)).depSt === 'devuelto', 'la devolvió a tiempo y sin daño: el depósito cobrado vuelve, y la pantalla dice que vuelve a su tarjeta');
    ok(sql(`select pay_status from operations where id = ${x.op}`) === 'captured' && libro(x).startsWith('rental captured 0/5000'), '… la renta que sí se llevó sigue cobrada');
  }
  {
    // Stripe no contestaba al soltarlo y la alerta ya estaba abierta; en el reintento aparece cobrado: la misma alerta dice que vuelve solo, una vez.
    libre(); const x = renta(); await recoge(x); const pi = ia(x)[3], pago = sql(`select id from payments where operation_id = ${x.op} and kind = 'security'`), liberar = G.liberar.bind(G);
    const suelta = () => CO.soltarSuelta(pi, { que: { es: 'Depósito', en: 'Deposit' }, monto: 5000, negocio: B, pago, luego: 'sigue', ultimo: true }), notas = () => sql(`select coalesce(string_agg(n.note, ' // '), '') from money_alert_notes n join money_alerts a on a.id = n.alert_id where a.subject_id = 'suelta:${pi}'`);
    cambia(x, "status = 'back', back_at = now()"); G.liberar = async () => ({ ok: false, codigo: 'red' }); await suelta(); G.liberar = liberar;
    ok(/no se pudo soltar/.test(alerta('hold_stuck', `suelta:${pi}`)) && notas() === '', 'no se pudo soltar: la alerta pide buscarlo en Stripe');
    await depositoCobrado({ idem: ia(x)[4] }); const s = await suelta(); await suelta();
    ok(s.sola && devs(x) === 'security 5000 done true' && enStripe(x) === '1' && veces(notas(), SOLO) === 1, '… después aparece cobrado: vuelve solo y la alerta que ya estaba lo dice, una vez');
  }
  {
    // El depósito que espera al banco: la clienta no lo confirmó, y Stripe ya lo tenía cobrado.
    libre(); const x = renta(); cambia(x, "payment_method = 'pm_sim_visa_3184'"); const r = await recoge(x); ok(!r.ok && r.enCamino !== false && sql(`select count(*) from payment_actions where operation_id = ${x.op} and status = 'pendiente'`) === '1', 'el banco pide confirmar el depósito');
    const pi = sql(`select pi from payment_actions where operation_id = ${x.op}`); sql(`update sim_intents set status = 'succeeded', captured_cents = amount_cents where id = '${pi}'`); crudo(`update payment_actions set expires_at = now() - interval '1 minute' where pi = '${pi}'`);
    await RE.trasVerificacionRenta(pi); ok(devs(x) === 'security 5000 done true' && ia(x)[1] === 'failed', '… vence sin confirmar y estaba cobrado: vuelve entero');
    ok(/no confirmó el depósito con su banco · no se cobró la renta; al soltar el depósito Stripe ya lo había cobrado \(\$50\): se le devuelve solo al cliente/.test(aviso(x, 'biz_renta', D)) && !/no se cobró nada/.test(aviso(x, 'biz_renta', D)), `… y el negocio lee «${aviso(x, 'biz_renta', D).split(' // ').pop()}»`);
  }

  for (const [m, corte] of [['antes de que Stripe conteste', () => new Promise(() => {})], ['con la devolución ya hecha en Stripe', async (...a) => { await devolver(...a); return new Promise(() => {}); }]]) {
    // El mismo depósito, y el proceso se corta entre su devolución y el cierre de «La recogió»: el barrido lo cierra y la renta queda libre.
    libre(); const x = renta(); cambia(x, "payment_method = 'pm_sim_visa_3184'"); await recoge(x);
    const pi = sql(`select pi from payment_actions where operation_id = ${x.op}`); sql(`update sim_intents set status = 'succeeded', captured_cents = amount_cents where id = '${pi}'`); crudo(`update payment_actions set expires_at = now() - interval '1 minute' where pi = '${pi}'`);
    let llego = false; F.devolver = (...a) => { const r = corte(...a); void Promise.race([r, new Promise((z) => setTimeout(z, 1500))]).then(() => { llego = true; }); return r; };
    void RE.trasVerificacionRenta(pi).catch(() => null); for (let i = 0; i < 240 && !llego; i++) await new Promise((z) => setTimeout(z, 250));
    ok(devs(x) === 'security 5000 pending true' && ia(x)[1] === 'pending', `se corta ${m}: la devolución está anotada y «La recogió», sin cerrar`);
    libre(); viejo(x); crudo(`update offsession_charges set created_at = created_at - interval '3 minutes' where id = ${ia(x)[0]}`); await barreFuera(); await barreDev();
    ok(ia(x)[1] === 'failed' && devs(x) === 'security 5000 done true' && enStripe(x) === '1', '… el barrido la cierra sin cobro y el depósito vuelve una sola vez');
    ok(!/no se cobró nada/.test(aviso(x, 'biz_renta', D)), '… y al negocio no se le dice que no se cobró nada');
    ok((await RE.rentaCliente(U, x.num, 'cancelar')).ok && sql(`select status from rentals where id = ${x.rid}`) === 'cancelled', '… y la renta no se queda en camino: se puede cancelar');
  }

  console.log('Lo que llegó tarde a su cobro');
  {
    // El cobro salió, la respuesta se perdió y el apartado se canceló: lo termina el barrido.
    libre(); const x = renta(); F.despuesDeCobrar = async () => ({ ok: false, codigo: 'red', mensaje: { es: 'x', en: 'x' } });
    const r = await recoge(x); ok(r.enCamino && ia(x)[1] === 'pending' && libro(x) === 'nada', 'se corta después de cobrar: queda en camino, sin nada en el libro');
    libre(); cambia(x, CX); crudo(`update offsession_charges set created_at = created_at - interval '3 minutes' where id = ${ia(x)[0]}`);
    await Promise.all([barreFuera(), barreFuera(), recoge(x)]);
    ok(ia(x)[1] === 'done' && devs(x) === 'rental 5000 done true' && stripe(x) === 'rental 5000/5000' && enStripe(x) === '1', '… dos barridos y otro toque a la vez: una sola devolución');
    ok(veces(aviso(x, 'biz_renta', D), /se le devuelve sola/) === 1 && ia(x)[2] === 'released', '… el negocio lo sabe una vez y el depósito se suelta');
  }
  {
    // La clienta confirma con su banco cuando el cobro ya se había dado por no hecho; la renta sigue apartada.
    libre(); const x = renta({ dep: 0 }); cambia(x, "payment_method = 'pm_sim_visa_3184'"); await recoge(x);
    const [id] = ia(x), pi = sql(`select pi from payment_actions where operation_id = ${x.op}`); await CF.rechazarSinCobro(id, 'renta_sin_verificar', true);
    sql(`update sim_intents set status = 'succeeded', captured_cents = amount_cents where id = '${pi}'`);
    await RE.trasVerificacionRenta(pi); await RE.trasVerificacionRenta(pi);
    ok(devs(x) === 'rental 5000 done true' && sql(`select status from rentals where id = ${x.rid}`) === 'held' && SOLO.test(alerta('offsession_unapplied', ia(x)[4])), 'confirma tarde con su banco: vuelve entero y la renta sigue apartada');
  }
  const dia = (x) => CF.anotarCobro({ kind: 'renta', ref: x.rid, para: 'dia-2', op: x.op, negocio: B, ciudad: 'hzl', payer: U, monto: 2500, fee: 250, destino: `acct_sim_${B}`, pm: 'pm_sim_visa_4242', idem: (j) => `renta-${x.rid}-dia2-i${j}`, detalle: { meta: { rental: x.num, business_id: B }, que: 'dia', dias: 2, actor: U } });
  const VOLVIO = "status = 'back', back_at = now()";
  {
    libre(); const x = renta({ st: 'out' }), a = await dia(x); F.despuesDeCobrar = async () => { cambia(x, VOLVIO); };
    const r = await RE.terminarCobroRenta(a); ok(!r.ok && /los \$25 vuelven solos a tu tarjeta/.test(r.msg.es) && devs(x) === 'rental 2500 done true' && sql(`select rent_cents || '|' || days from rentals where id = ${x.rid}`) === '5000|2', `el día de más se cobró cuando ya la había devuelto: «${r.msg.es}»`);
    ok(veces(aviso(x, 'biz_renta', D), /ese día no se te paga/) === 1 && SOLO.test(alerta('offsession_unapplied', a.idem)), '… el negocio y el equipo lo saben');
    libre(); const y = renta({ st: 'out' }), b = await dia(y); F.despuesDeCobrar = async () => ({ ok: false, codigo: 'red', mensaje: { es: 'x', en: 'x' } }); await RE.terminarCobroRenta(b);
    libre(); cambia(y, VOLVIO); await RE.terminarCobroRenta(await CF.intencion(b.id), true); ok(devs(y) === 'rental 2500 done true', '… también si lo termina el barrido');
  }

  console.log('El proceso se corta y Stripe falla');
  {
    libre(); const x = renta(); F.despuesDeCobrar = async () => { cambia(x, CX); }; F.devolver = () => { throw new Error('el proceso se cortó'); };
    await recoge(x); ok(devs(x) === 'rental 5000 pending true' && stripe(x) === 'rental 0/5000', 'se corta antes de mandarla: la devolución ya está anotada con el cobro');
    ok(/^Se cobraron \$50 y se te están devolviendo\.$/.test((await vista(x)).cobro?.es), '… y su renta dice que está volviendo');
    libre(); viejo(x); await Promise.all([barreDev(), barreDev()]);
    ok(devs(x) === 'rental 5000 done true' && stripe(x) === 'rental 5000/5000' && veces(aviso(x, 'pay_refund', U), /./) === 1, '… Stripe contesta después: dos barridos a la vez, una devolución y un aviso');
  }
  {
    libre(); const x = renta(); F.despuesDeCobrar = async () => { cambia(x, CX); }; F.devolver = () => ({ ok: false, codigo: 'charge_disputed' });
    await recoge(x); const rf = sql(`select id from refunds where payment_id in (select id from payments where operation_id = ${x.op})`);
    ok(devs(x) === 'rental 5000 failed true' && alerta('refund_stuck', rf) !== '' && !aviso(x, 'pay_refund', U), 'Stripe dice que no: su propia alerta, y a la clienta no se le dice que ya volvió');
    libre(); viejo(x); await RE.barrerRentas({ numero: x.num }); ok(devs(x) === 'rental 5000 failed true' && F.mandadas === 0, '… y el barrido no la vuelve a pedir: la tiene el equipo');
  }
  {
    // Con el «no» de Stripe, nadie lee que el dinero vuelve solo.
    const NO = () => ({ ok: false, codigo: 'charge_disputed' }), VUELVE = /vuelven? sol|devuelven? sol|vuelve a |no se te paga/;
    libre(); const x = renta(); F.despuesDeCobrar = async () => { cambia(x, CX); }; F.devolver = NO; const r = await recoge(x);
    ok(!r.ok && /no la entregues/.test(r.msg.es) && /la revisa To'Latino/.test(r.msg.es) && /To'Latino is reviewing it/.test(r.msg.en) && !VUELVE.test(r.msg.es), `la renta, y la devolución no sale: el negocio lee «${r.msg.es}»`);
    ok(/la revisa To'Latino/.test(aviso(x, 'biz_renta', D)) && !VUELVE.test(aviso(x, 'biz_renta', D)), `… y en su aviso, «${aviso(x, 'biz_renta', D)}»`);
    ok(/Se cobraron \$50 y todavía no se te devuelven: lo revisa To'Latino/.test((await vista(x)).cobro?.es), `… y la clienta, en su renta, «${(await vista(x)).cobro?.es}»`);
    const pago = sql(`select id from payments where operation_id = ${x.op}`); libre(); ok((await CO.devolverPago({ paymentId: pago, centavos: 5000, por: 'admin', actorId: D, motivo: 'A mano', idem: `a-mano-${x.op}` })).ok && /Se cobraron \$50 y ya se te devolvieron/.test((await vista(x)).cobro?.es), '… cuando el equipo la devuelve, su renta lo dice');
    libre(); const y = renta({ st: 'out' }), b = await dia(y); F.despuesDeCobrar = async () => { cambia(y, VOLVIO); }; F.devolver = NO; const q = await RE.terminarCobroRenta(b);
    ok(!q.ok && /la revisa To'Latino/.test(q.msg.es) && !VUELVE.test(q.msg.es) && !VUELVE.test(aviso(y, 'biz_renta', D)) && /la revisa To'Latino/.test(aviso(y, 'biz_renta', D)), `el día de más: «${q.msg.es}», y al negocio «${aviso(y, 'biz_renta', D)}»`);
    libre(); const z = renta(); await recoge(z); await depositoCobrado({ idem: ia(z)[4] }); F.devolver = NO; await RE.rentaNegocio(B, z.num, { que: 'devolvio' }, D);
    ok(devs(z) === 'security 5000 failed true' && (await vista(z)).depSt === 'revisa' && (await RE.rentaPanel(B, z.num)).depSt === 'revisa', 'el depósito de una que volvió limpia: las dos pantallas dicen que lo revisa To\'Latino');
    libre(); const w = renta(); F.antesDeCobrar = depYRechazo; F.devolver = NO; const v = await recoge(w); ok(/el equipo de To'Latino ya tiene el aviso y lo revisa/.test(v.msg.es) && !VUELVE.test(v.msg.es), `el depósito de una que no se cobró: «${v.msg.es}»`);
    // Quedó en camino, el negocio leyó que volvía solo, y después Stripe dijo que no: se le corrige, una vez.
    libre(); const t = renta(); F.despuesDeCobrar = async () => { cambia(t, CX); }; F.devolver = () => { throw new Error('el proceso se cortó'); }; await recoge(t);
    libre(); viejo(t); F.devolver = NO; await barreDev(); await RE.barrerRentas({ numero: t.num }); await RE.barrerRentas({ numero: t.num });
    ok(devs(t) === 'rental 5000 failed true' && veces(aviso(t, 'biz_renta', D), /se le devuelve sola/) === 1 && veces(aviso(t, 'biz_renta', D), /la revisa To'Latino/) === 1, 'si falla después de decirle que volvía sola, el negocio recibe la corrección, una vez');
  }
  for (const dos of [false, true]) {
    // Quien iba a soltar el depósito lo tomó y se cortó: el barrido lo encuentra cobrado.
    libre(); const x = renta(), a = await CF.anotarCobro({ kind: 'renta', ref: x.rid, para: 'recoger', op: x.op, negocio: B, ciudad: 'hzl', payer: U, monto: 5000, fee: 500, destino: `acct_sim_${B}`, pm: 'pm_sim_visa_4242', idem: (j) => `renta-${x.rid}-renta-i${j}`, detalle: { meta: {}, que: 'recoger', dep: 5000, actor: D } }), pi = `pi_sim_${a.idem}-dep`;
    sql(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ('${pi}', 5000, 'acct_sim_${B}', 'succeeded', 5000, 'pm_sim_visa_4242')`); await CF.anotarRetencion(a.id, pi); await CF.rechazarSinCobro(a.id, 'renta_sin_verificar', true);
    crudo(`update offsession_charges set closed_at = closed_at - interval '12 minutes', hold_claim_at = now() - interval '11 minutes' where id = ${a.id}`);
    await Promise.all([barreFuera(), dos ? barreFuera() : null]);
    ok(devs(x) === 'security 5000 done true' && enStripe(x) === '1' && ia(x)[2] === 'alert', `se corta con el depósito tomado: ${dos ? 'dos barridos a la vez lo devuelven' : 'el barrido lo devuelve'}, una vez`);
    if (!dos) ok(veces(aviso(x, 'biz_renta', D), /salió cobrado al soltarlo y se le devuelve solo al cliente/) === 1, `… y el negocio lee «${aviso(x, 'biz_renta', D)}»`);
  }
  {
    // Una que está en el libro sin su devolución: el barrido la pide.
    libre(); const x = renta({ extra: CX }), pi = `pi_sim_rdv_${x.op}`; sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ('${pi}', 5000, 500, 'acct_sim_${B}', 'succeeded', 5000, 'pm_sim_visa_4242')`);
    sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, captured_at, simulated) values (${x.op}, '${U}', '${B}', 'hzl', 'rental', 'card', '${pi}', 5000, 5000, 500, 'captured', 'visa', '4242', now(), true)`);
    await RE.barrerRentas({ numero: x.num }); ok(devs(x) === 'ninguna', 'recién cobrada: el barrido deja que la termine quien la cobró');
    viejo(x); const pago = sql(`select id from payments where operation_id = ${x.op}`);
    // El botón del equipo y el barrido a la vez.
    await Promise.all([RE.barrerRentas({ numero: x.num }), CO.devolverPago({ paymentId: pago, centavos: 5000, por: 'admin', actorId: D, motivo: 'A mano', idem: `a-mano-${x.op}` }), RE.barrerRentas({ numero: x.num })]);
    ok(sql(`select count(*) || '|' || sum(amount_cents) from refunds where payment_id = ${pago} and status = 'done'`) === '1|5000' && stripe(x) === 'rental 5000/5000', '… después, el botón del equipo y dos barridos a la vez: una sola devolución');
  }

  console.log('Lo que sigue siendo del equipo');
  const unDia = async (q, m) => { libre(); const x = renta({ st: 'out' }), a = await dia(x); F.despuesDeCobrar = async () => { cambia(x, q); }; await RE.terminarCobroRenta(a); viejo(x); await RE.barrerRentas({ numero: x.num });
    ok(devs(x) === 'ninguna' && DECIDE.test(alerta('offsession_unapplied', a.idem)) && /lo revisa To'Latino/.test(linea(x)) && F.mandadas === 0, m); };
  await unDia('days = 3', 'el día de más de una que sigue fuera: el equipo decide');
  await unDia(`${VOLVIO}, late_days = 1, late_cents = 2500`, '… de una que volvió tarde');
  for (const [st, por] of [['asked', 'esperando su respuesta'], ['disputed', 'en desacuerdo'], ['accepted', 'aceptados y por cobrar']]) await unDia(`${VOLVIO}, late_status = '${st}', late_asked_cents = 2500, late_asked_at = now()${st === 'accepted' ? ", late_answer_by = 'user'" : ''}`, `… de una con días tarde ${por} (S-86)`);
  await unDia(`${VOLVIO}, gap_cents = 2500`, '… de una con la diferencia entre las dos versiones por decidir (S-86)');
  await unDia(`${VOLVIO}, damage_status = 'asked', damage_cents = 2000, damage_asked_at = now()`, '… de una que volvió con un daño');
  {
    libre(); const x = renta(); F.despuesDeCobrar = async () => { cambia(x, "status = 'out', out_at = now()"); }; await recoge(x); viejo(x); await RE.barrerRentas({ numero: x.num });
    ok(devs(x) === 'ninguna' && DECIDE.test(alerta('offsession_unapplied', ia(x)[4])), 'la renta cobrada de una que sí salió: el equipo decide');
  }
  {
    libre(); const x = renta(); F.despuesDeCobrar = async (y) => { cambia(x, CX); sql(`insert into disputes (stripe_dispute_id, payment_intent, operation_id, business_id, city_id, amount_cents, status, simulated) values ('dp_rdv_${x.op}', 'pi_sim_${y.idem}', ${x.op}, '${B}', 'hzl', 5000, 'needs_response', true)`); };
    await recoge(x); viejo(x); await RE.barrerRentas({ numero: x.num }); const al = alerta('offsession_unapplied', ia(x)[4]);
    ok(devs(x) === 'ninguna' && F.mandadas === 0 && DECIDE.test(al) && /Tiene una disputa abierta en el banco: no devuelvas nada hasta que se cierre\. Si se gana, no se devuelve solo/.test(al), 'con una disputa abierta en el banco no se devuelve por otro lado, y la alerta lo dice');
    ok(/Se cobraron \$50 y todavía no se te devuelven: lo revisa To'Latino/.test((await vista(x)).cobro?.es), '… la clienta lee que se cobraron y que To\'Latino lo revisa');
    sql(`update disputes set status = 'won', closed_at = now() where stripe_dispute_id = 'dp_rdv_${x.op}'`); await RE.barrerRentas({ numero: x.num }); ok(devs(x) === 'ninguna' && F.mandadas === 0, '… y cuando se gana, decide el equipo: nadie más se adelanta');
  }
  {
    libre(); const x = renta(); F.antesDeCobrar = async (y) => { await depositoCobrado(y); sql(`insert into disputes (stripe_dispute_id, payment_intent, business_id, city_id, amount_cents, status, simulated) values ('dp_rdd_${x.op}', 'pi_sim_${y.idem}-dep', '${B}', 'hzl', 5000, 'needs_response', true)`); return banco(); };
    const r = await recoge(x); ok(devs(x) === 'ninguna' && F.mandadas === 0 && /el equipo de To'Latino ya tiene el aviso/.test(r.msg.es) && /Tiene una disputa abierta en el banco/.test(alerta('hold_stuck', `suelta:${ia(x)[3]}`)), 'el depósito con una disputa abierta: tampoco');
  }
  {
    libre(); const x = renta(); await recoge(x); sql(`update sim_intents set status = 'succeeded', captured_cents = amount_cents where id = '${ia(x)[3]}'`); cambia(x, "due_on = current_date - 1"); await RE.rentaNegocio(B, x.num, { que: 'devolvio' }, D); viejo(x); await RE.barrerRentas({ numero: x.num });
    ok(devs(x) === 'ninguna', 'el depósito cobrado de una que volvió tarde: el equipo decide');
  }
  {
    // Con la herramienta fuera, el depósito viejo aparece cobrado: la alerta le pide al equipo que lo mire. Devuelta limpia después, sigue siendo del equipo.
    libre(); const x = renta(); await recoge(x); const pi = `pi_sim_rdw_${x.op}`; sql(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ('${pi}', 5000, 'acct_sim_${B}', 'succeeded', 5000, 'pm_sim_visa_4242')`);
    const pago = sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, simulated) values (${x.op}, '${U}', '${B}', 'hzl', 'security', 9, 'card', '${pi}', 5000, 5000, 0, 'held', 'visa', '4242', true) returning id`).split('\n')[0];
    await CO.soltarSuelta(pi, { que: { es: 'Depósito viejo', en: 'Old deposit' }, monto: 5000, negocio: B, pago, luego: 'sigue' }); const al = alerta('hold_stuck', `suelta:${pi}`);
    ok(/devuélvelo desde Stripe/.test(al) && !SOLO.test(al), 'con la herramienta fuera, un depósito viejo aparece cobrado: la alerta le pide al equipo que lo mire');
    cambia(x, `${VOLVIO.replace('now()', "now() - interval '6 minutes'")}`); viejo(x); await RE.barrerRentas({ numero: x.num }); viejo(x); await RE.barrerRentas({ numero: x.num });
    ok(devs(x) === 'ninguna' && F.mandadas === 0, '… la devuelve limpia: ese cobro sigue siendo del equipo, el barrido no se le adelanta');
  }
  {
    libre(); const x = renta(); await recoge(x); viejo(x); await RE.rentaNegocio(B, x.num, { que: 'devolvio' }, D); sql(`update rentals set back_at = back_at - interval '6 minutes' where id = ${x.rid}`); await RE.barrerRentas({ numero: x.num });
    ok(devs(x) === 'ninguna' && libro(x) === 'rental captured 0/5000, security released 0/5000', 'una renta normal, de principio a fin: nada se devuelve');
  }
  console.log(`\n${n} comprobaciones: lo que una renta cobró de más vuelve solo`); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
