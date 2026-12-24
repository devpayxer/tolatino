// 23 dic (Hogar H-1b, regla 13 de docs/diseno/plan/plazo-del-negocio.md) · Cuántas citas puede tener una persona, con el servidor real (las acciones de la app):
//   1. Una familia con cuatro citas pasa, la quinta espera, y mover una propia no se frena.   2. Confirmada al instante también cuenta.   3. Con depósito.   4. Lo cancelado cuenta en las 24 horas.
//   5. La parte del cupo de un negocio Free.   6. Dos envíos a la vez, al mismo negocio y a dos distintos.   7. Configuración.   8. Plan, urgencia y garantía no cuentan.   9. «Voy tarde».
//   10. «Avísame si se libera una hora».   En cada una, el mensaje en ES y EN, y la siguiente persona sí puede pedir.
// Uso: node pruebas/e2e/tope-persona.cjs (base y app arriba). Los negocios y las personas son de esta prueba.
const { chromium } = require('playwright'); const { randomUUID } = require('crypto');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, ok, bien, msg, accion, idDe, cita, op, avisos, eventos, B } = X;
const pone = (num, q) => sql(`update operations set ${q} where number = '${num}'`);

(async () => {
  const br = await chromium.launch(), errores = [], volver = [];
  try {
    const gente = {}; for (const k of ['Ana', 'Eva', 'Leo', 'Mia', 'Noe', 'Bea', 'Dora']) { gente[k] = await X.persona(br, k); gente[k].p.on('pageerror', (e) => errores.push(e.message)); }
    const { Ana, Eva, Leo, Mia, Noe, Bea, Dora } = gente;
    for (const g of [Ana, Eva, Leo, Mia, Noe, Bea]) sql(`insert into user_vehicles (user_id, year, make, model, size, is_default) values ('${g.id}', 2019, 'toyota', 'Corolla', 's', true)`);
    const N = { bell: X.negocio('NEG-BELL', 'tbell', Dora), auto: X.negocio('NEG-AUTO', 'tauto', Dora), dos: X.negocio('NEG-AUTO', 'tdos', Dora), salud: X.negocio('NEG-SALUD', 'tsalud', Dora), pro: X.negocio('NEG-PRO', 'tpro', Dora) };
    for (const k of ['bell', 'auto', 'dos', 'salud']) sql(`insert into business_stats_cache (business_id, plan) values ('${N[k].id}', 'pro') on conflict (business_id) do update set plan = 'pro'`); // N.pro queda en Free
    const S = { bell: X.servicio(N.bell.id, null, 3000), auto: X.servicio(N.auto.id, 'fijo', 8900), dos: X.servicio(N.dos.id, 'fijo', 8900), salud: X.servicio(N.salud.id, 'cons', 5000), pro: X.servicio(N.pro.id, 'cons', 5000) };
    X.hace(S.bell, N.bell.dueno);
    const politica = (n, auto, dep = 0) => sql(`insert into booking_policies (business_id, auto_approve, deposit_cents) values ('${n.id}', ${auto}, ${dep}) on conflict (business_id) do update set auto_approve = ${auto}, deposit_cents = ${dep}`);
    const visita = [idDe('pedirVisita', 'visita/acciones'), { opts: {}, adds: [], z: null, w: 'deja', n: 1 }];
    const VIA = { bell: [idDe('pedirCita', 'acciones-cita'), { con: 'any', opts: {}, adds: [], para: 'me' }], auto: visita, dos: visita, salud: [idDe('pedirConsulta', 'consulta/acciones'), { con: 'any', seg: 'none', para: 'yo' }], pro: [idDe('pedirTramite', 'tramite/acciones'), { con: 'any', modo: 'oficina', sit: 'primera' }] };
    for (const g of Object.values(gente)) await g.p.goto(B + '/');
    const pide = (k, g, i, h, x = {}) => accion(g.p, VIA[k][0], [N[k].id, { svc: S[k], ...VIA[k][1], i, m: h * 60, nota: '', sms: true, clave: randomUUID(), ...x }]);
    const pedida = async (k, g, i, h, x) => { const r = await pide(k, g, i, h, x); bien(r, `pedir en ${k}`); return r.numero; };
    const niega = (r, es, en, m) => ok(r?.ok === false && es.test(r.msg?.es ?? '') && en.test(r.msg?.en ?? ''), `${m} («${msg(r)}» · «${r?.msg?.en}»)`);
    const QUE = idDe('citaAccion', 'cita/[num]/acciones'), que = (g, num, q, x) => accion(g.p, QUE, [num, q, ...(q === 'cancelar' ? [null, 0] : x == null ? [] : [x])]); // al cancelar se manda el costo que la persona vio (S-62): aquí, nada
    const cuantas = (g, w = 'true') => Number(sql(`select count(*) from operations where user_id = '${g.id}' and ${w}`)), viejas = (g) => sql(`update operations set sent_at = sent_at - interval '25 hours' where user_id = '${g.id}'`);
    let r;

    console.log('1 · Esperando respuesta');
    const deAna = []; for (const h of [9, 10, 11, 12]) deAna.push(await pedida('bell', Ana, 3, h, { para: h === 9 ? 'me' : 'kid', nombre: h === 9 ? '' : 'Nena', edad: h === 9 ? null : '4–7', ...(h === 9 ? {} : { tutor: true, tutorV: '1' }) }));
    ok(cuantas(Ana, "status = 'pending'") === 4, 'una madre con cuatro citas en el mismo negocio: pasan las cuatro');
    niega(await pide('bell', Ana, 3, 14), /^Puedes tener hasta 4 citas esperando respuesta de Negocio tbell CN a la vez\. .*llama al negocio\.$/, /^You can have up to 4 bookings waiting for a reply from Negocio tbell CN at once\. .*call the business\.$/, 'la quinta no');
    bien(await pide('bell', Eva, 3, 14), 'la siguiente persona'); ok(true, 'la siguiente persona sí puede pedir esa hora');
    bien(await pide('bell', Ana, 4, 9, { cambiar: deAna[0] }), 'mover'); ok(cuantas(Ana) === 4, 'mover una cita propia no se frena');
    bien(await que(Ana, deAna[1], 'cancelar'), 'cancelar'); await pedida('bell', Ana, 3, 15); ok(true, 'al cancelar una, puede pedir otra');
    await pedida('auto', Ana, 3, 9); await pedida('salud', Ana, 3, 10); niega(await pide('dos', Ana, 3, 9), /^Puedes tener hasta 6 citas esperando respuesta a la vez\./, /^You can have up to 6 bookings waiting for a reply at once\./, 'seis en total, entre tres categorías');

    console.log('2 · Confirmada al instante');
    politica(N.auto, true); politica(N.dos, true); politica(N.salud, true);
    for (let k = 0; k < 8; k++) await pedida('auto', Mia, 5 + (k >> 2), 9 + (k % 4)); ok(cuantas(Mia, "status = 'confirmed'") === 8, 'ocho confirmadas al instante en el mismo negocio');
    viejas(Mia); niega(await pide('auto', Mia, 8, 9), /^Puedes tener hasta 8 citas por delante en Negocio tauto CN\. .*llama al negocio/, /^You can have up to 8 bookings coming up with Negocio tauto CN\. .*call the business/, 'la novena no, aunque nada espere respuesta');
    for (const h of [9, 10]) { await pedida('dos', Mia, 5, h); await pedida('salud', Mia, 5, h + 3); } viejas(Mia);
    niega(await pide('salud', Mia, 6, 9), /^Puedes tener hasta 12 citas por delante\./, /^You can have up to 12 bookings coming up\./, 'doce en total'); bien(await pide('auto', Eva, 8, 9), 'la siguiente persona');

    console.log('3 · Con depósito');
    politica(N.bell, true, 1000); const pm = 'pm_sim_visa_4242', ret = () => Number(sql(`select count(*) from sim_intents where destination = 'acct_sim_${N.bell.id}'`)), r0 = ret();
    for (let k = 0; k < 8; k++) await pedida('bell', Mia, 6 + (k >> 2), 9 + (k % 4), { pm }); ok(cuantas(Mia, `deposit_cents = 1000 and status = 'confirmed'`) === 8 && ret() === r0 + 8, 'con doce por delante, las que llevan depósito entran');
    niega(await pide('bell', Mia, 8, 9, { pm }), /^Puedes enviar hasta 8 solicitudes de cita a Negocio tbell CN en 24 horas\./, /^You can send up to 8 booking requests to Negocio tbell CN in 24 hours\./, 'pero cuentan en las enviadas de 24 horas'); ok(ret() === r0 + 8, 'y a la que no entra no se le retiene nada en la tarjeta');
    politica(N.bell, false);

    console.log('4 · Enviadas en 24 horas');
    for (let k = 0; k < 8; k++) { const c = await pedida('dos', Leo, 7, 9); bien(await que(Leo, c, 'cancelar'), 'cancelar'); } ok(cuantas(Leo, "status = 'cancelled'") === 8, 'ocho pedidas y canceladas');
    niega(await pide('dos', Leo, 7, 9), /^Puedes enviar hasta 8 solicitudes de cita a Negocio tdos CN en 24 horas\. .*llama al negocio/, /^You can send up to 8 booking requests/, 'la novena no: las canceladas cuentan'); bien(await pide('dos', Eva, 7, 9), 'la siguiente persona');
    for (let k = 0; k < 7; k++) { const c = await pedida('salud', Leo, 7, 9); bien(await que(Leo, c, 'cancelar'), 'cancelar'); } niega(await pide('auto', Leo, 9, 9), /^Puedes enviar hasta 15 solicitudes de cita en 24 horas\./, /^You can send up to 15 booking requests in 24 hours\./, 'quince en total');
    viejas(Leo); bien(await pide('dos', Leo, 7, 11), 'al día siguiente'); ok(true, 'pasadas las 24 horas, puede otra vez');

    console.log('5 · El cupo del mes de un negocio Free');
    // S-43 (0862): lo que se cancela sin que el negocio lo aceptara no gasta su mes; lo aceptado sí, aunque después se cancele.
    { const c = await pedida('pro', Noe, 7, 9); bien(await que(Noe, c, 'cancelar'), 'cancelar'); ok(sql(`select free_quota_month is null from operations where number = '${c}'`) === 't', 'cancelada sin aceptar: no gasta el mes del negocio'); }
    for (let k = 0; k < 5; k++) { const c = await pedida('pro', Noe, 7, 9); pone(c, `status = 'confirmed', confirmed_at = now()`); bien(await que(Noe, c, 'cancelar'), 'cancelar'); }
    niega(await pide('pro', Noe, 7, 9), /^Ya usaste tus solicitudes en línea de este mes con Negocio tpro CN\. .*llama al negocio\.$/, /^You have used your online requests with Negocio tpro CN for this month\. .*call the business\.$/, 'la mitad del cupo, y no más'); bien(await pide('pro', Eva, 7, 9), 'la siguiente persona'); ok(true, 'y a la siguiente persona le queda');

    console.log('6 · Dos envíos a la vez');
    const p2 = await Bea.p.context().newPage(); await p2.goto(B + '/'); const Bea2 = { ...Bea, p: p2 }; politica(N.auto, false); politica(N.dos, false);
    const espera = (n) => cuantas(Bea, `status = 'pending' ${n ? `and business_id = '${n.id}'` : ''}`), aLaVez = async (a, b) => { const t = Date.now(), R = await Promise.all([a, b]); return { R, s: (Date.now() - t) / 1000, si: R.filter((x) => x?.ok), no: R.find((x) => !x?.ok) }; };
    for (const h of [9, 10, 11]) await pedida('auto', Bea, 9, h); r = await aLaVez(pide('auto', Bea, 10, 9), pide('auto', Bea2, 10, 11));
    ok(r.si.length === 1 && espera(N.auto) === 4, 'al mismo negocio, con tres puestas: entra una'); niega(r.no, /^Puedes tener hasta 4 citas/, /^You can have up to 4/, 'y la otra lo explica');
    await pedida('salud', Bea, 9, 9).then((c) => pone(c, "status = 'pending', respond_by = now() + interval '1 day'"));
    for (let k = 0; k < 4; k++) { // cada vuelta, en el orden contrario
      const uno = ['dos', 9 + k], otro = ['bell', 9 + k], [a, b] = k % 2 ? [otro, uno] : [uno, otro];
      r = await aLaVez(pide(a[0], Bea, 10, a[1]), pide(b[0], Bea2, 10, b[1])); if (r.si.length !== 1 || espera() !== 6 || r.s > 15) throw new Error(`ASSERT a dos negocios a la vez: ${JSON.stringify(r)} con ${espera()}`);
      niega(r.no, /^Puedes tener hasta 6 citas/, /^You can have up to 6/, `a dos negocios distintos a la vez, con cinco puestas (vuelta ${k + 1}, ${r.s.toFixed(1)} s): entra una sola`); bien(await que(Bea, r.si[0].numero, 'cancelar'), 'cancelar');
    }

    console.log('7 · Configuración');
    const Admin = await (await br.newContext(X.TEL)).newPage(); await X.entrar(Admin, '5705550199'); await Admin.goto(B + '/admin'); const CFG = idDe('configCambiar', 'acciones-config'), K = 'tope_persona_esperando_negocio';
    for (const k of [K, 'tope_persona_esperando_total']) volver.push(X.configurar(k, k === K ? 4 : 6));
    for (const v of ['0', '51']) if ((await accion(Admin, CFG, [K, v, 'prueba']))?.ok !== false) throw new Error('ASSERT fuera de 1 a 50 no entra');
    bien(await accion(Admin, CFG, ['tope_persona_esperando_total', '9', 'prueba']), 'configuración'); niega(await pide('bell', Ana, 5, 9), /^Puedes tener hasta 4 citas esperando respuesta de/, /up to 4/, 'subir el total no sube el de un negocio');
    bien(await accion(Admin, CFG, [K, '5', 'prueba']), 'configuración'); await pedida('bell', Ana, 5, 9); niega(await pide('bell', Ana, 5, 10), /^Puedes tener hasta 5 citas/, /up to 5/, 'con 5 en Configuración entra la quinta y no la sexta');
    ok(/^7$/m.test(sql(`begin; insert into config_keys (key, min, max, def, unit, section, label, sort) select 'tope_appointment_esperando_negocio', min, max, 7, unit, section, label, sort from config_keys where key = '${K}'; select tope_persona_valor('appointment', 'esperando_negocio'); rollback;`)), 'si un tipo tiene su propio valor, manda ese'); while (volver.length) volver.pop()();

    console.log('8 · Lo que no cuenta');
    const tope = (g, n, dep = false) => sql(`select coalesce(tope_persona('${g.id}', '${n.id}', 'appointment', ${dep}), 'pasa')`), T = await X.persona(br, 'Tia');
    for (const det of [{ plan: 'PL-1' }, { emer: { num: 'E-1' } }, { warr: 'H-1' }]) for (let k = 0; k < 5; k++) cita(N.auto.id, T, 'auto', { d: 9, h: 9 + k }, { det }); ok(tope(T, N.auto) === 'pasa', 'quince de plan, urgencia y garantía: no cuentan');
    for (let k = 0; k < 8; k++) cita(N.auto.id, T, 'auto', { d: 9, h: 9 + k }); ok(tope(T, N.auto) === 'enviadas_negocio' && tope(T, N.auto, true) === 'enviadas_negocio', 'ocho por delante y ocho enviadas hoy: dice lo de las 24 horas, que no manda cancelar para nada'); viejas(T);
    ok(tope(T, N.auto) === 'vivas_negocio' && tope(T, N.auto, true) === 'pasa' && tope(T, N.dos) === 'pasa', 'al día siguiente, las ocho por delante sí cuentan, y solo en ese negocio');
    politica(N.auto, true); viejas(Mia); const hecha = cita(N.auto.id, Mia, 'auto', -3000, { status: 'done', svc: S.auto }), H = 'H-' + sql(`select nextval('help_request_number_seq')`);
    sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status, decision) select '${H}', id, business_id, city_id, user_id, 'igual', 'reponer', 'Prueba del tope.', 'answered', 'ok' from operations where number = '${hecha}'`);
    niega(await pide('auto', Mia, 10, 15), /por delante en/, /coming up with/, 'con ocho por delante, una normal no entra'); r = await pide('auto', Mia, 10, 15, { warr: H }); bien(r, 'garantía'); ok(op(r.numero, "details->>'warr'") === H, 'la visita sin cargo de una garantía sí');

    console.log('9 · «Voy tarde»');
    const c = cita(N.bell.id, Eva, '', 30), va = () => `${avisos(c, 'biz_cita_tarde')}|${eventos(c, 'late')}|${op(c, "details->>'late'")}`;
    for (let k = 0; k < 3; k++) bien(await que(Eva, c, 'tarde', 10), 'tarde'); ok(va() === '1|1|10', 'el mismo aviso tres veces: el negocio recibe uno'); bien(await que(Eva, c, 'tarde', 5), 'tarde'); ok(va() === '1|1|10', 'menos minutos: responde bien y no avisa');
    bien(await que(Eva, c, 'tarde', 15), 'tarde'); ok(va() === '2|2|15', 'más minutos: avisa otra vez');

    console.log('10 · «Avísame si se libera una hora»');
    const AL = idDe('avisameHora', 'acciones-cita'), alerta = (g, n, con, i, on = true) => accion(g.p, AL, [n.id, con, i, on]), vivas = (g) => Number(sql(`select count(*) from appointment_alerts where user_id = '${g.id}' and removed_at is null and notified_at is null`));
    const ido = X.miembro(N.bell.id, 'Ida CN'); sql(`update business_members set status = 'removed' where id = '${ido}'`);
    for (const [con, q] of [[N.auto.dueno, 'de otro negocio'], [randomUUID(), 'que no existe'], [ido, 'que ya no está']]) niega(await alerta(Noe, N.bell, con, 1), /^Esa persona ya no atiende en este negocio/, /^That person no longer works/, `alguien ${q}`);
    ok(vivas(Noe) === 0, 'y no queda nada guardado'); bien(await alerta(Noe, N.bell, N.bell.dueno, 1), 'alerta'); bien(await alerta(Noe, N.bell, N.bell.dueno, 1), 'alerta'); ok(vivas(Noe) === 1, 'con alguien del negocio, sí; repetida es la misma');
    for (let i = 1; i < 9; i++) bien(await alerta(Noe, N.bell, 'any', i), 'alerta'); const Noe2 = { ...Noe, p: await Noe.p.context().newPage() }; await Noe2.p.goto(B + '/'); r = await aLaVez(alerta(Noe, N.bell, 'any', 9), alerta(Noe2, N.dos, 'any', 9));
    ok(r.si.length === 1 && vivas(Noe) === 10, 'dos a la vez, con nueve: entra una'); niega(r.no, /^Puedes tener hasta 10 avisos de hora libre a la vez/, /^You can have up to 10 open-time alerts/, 'y la otra lo explica');
    // La pantalla: un negocio sin horas en 14 días enseña «Avísame» y, al tocarlo, por qué no.
    sql(`update business_hours set ranges = '[["00:00","00:40"]]'::jsonb where business_id = '${N.bell.id}'`); await Noe.p.goto(`${B}/n/${N.bell.id}/cita?s=${S.bell}`); const boton = Noe.p.getByRole('button', { name: /Avísame si se libera una hora/ }); await boton.first().waitFor({ timeout: 15000 });
    sql(`update appointment_alerts set day = day + 20 where user_id = '${Noe.id}'`); await boton.first().click(); await Noe.p.getByRole('alert').filter({ hasText: /Puedes tener hasta 10 avisos/ }).first().waitFor({ timeout: 10000 }); if (process.env.CAPTURA) await Noe.p.screenshot({ path: process.env.CAPTURA });
    ok(await Noe.p.getByText(/Te avisamos en Avisos/).count() === 0, 'la pantalla lo explica y no dice que quedó puesto'); sql(`update appointment_alerts set notified_at = now() where id = (select min(id) from appointment_alerts where user_id = '${Noe.id}' and removed_at is null)`);
    await boton.first().click(); await Noe.p.getByText(/Te avisamos en Avisos/).first().waitFor({ timeout: 10000 }); ok(await Noe.p.getByRole('alert').filter({ hasText: /avisos/ }).count() === 0, 'una ya avisada no cuenta: entra, y el mensaje se quita');

    if (errores.length) throw new Error('errores de página: ' + errores.slice(0, 3).join(' · '));
    console.log('  ✓ sin errores en las páginas'); console.log('LISTO');
  } finally {
    while (volver.length) volver.pop()();
    sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where business_id like 'cn-t%-${X.RUN}' and status in ('pending', 'change_proposed', 'confirmed')`); X.limpiar(); await br.close();
  }
})().catch((e) => { console.error('✗', e); process.exit(1); });
