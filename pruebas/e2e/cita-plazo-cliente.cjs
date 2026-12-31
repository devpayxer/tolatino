// 23 dic (Hogar H-1b, P5; docs/diseno/plan/hogar-1b.md) · Cuánto tiempo tiene el cliente cuando el negocio le propone otra hora, con el servidor real:
//   1. La solicitud nueva contestada con «Otra hora» tiene las mismas horas que la cita confirmada (antes, 2 h y se cancelaba).   2. Una sola cuenta: las horas de Configuración · cita_prop_h, y
//   nunca después de la hora propuesta ni, en la confirmada, de la hora de la cita. Lo ya propuesto conserva su plazo.   3. La hora límite se dice con su día.   4. «Retirar la propuesta».
//   5. Las carreras: gana uno.   6. Dos personas a por la misma hora mientras está guardada por una propuesta.
const { chromium } = require('playwright');
const { randomUUID } = require('crypto');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, ok, bien, malo, accion, idDe, cita, op, est, pago, avisos, aviso, eventos, abiertas, barrido, deOp, B, TZ, ENT } = X;
const { Client } = require(require.resolve('pg', { paths: [ENT.RAIZ + '/apps/web'] }));
const DE = (n) => `from change_proposals where operation_id = ${deOp(n)} order by id desc limit 1`, prop1 = (n, q) => sql(`select ${q} ${DE(n)}`);
/* Lo que falta para que venza, en minutos. */
const faltan = (n) => Number(prop1(n, `round(extract(epoch from respond_by - now()) / 60)`));
const cerca = (a, b) => Math.abs(a - b) <= 2;
const enLaPropuesta = (n) => prop1(n, `respond_by = ((proposed->>'ymd')::date + make_interval(mins => (proposed->>'m')::int)) at time zone '${TZ}'`) === 't';
const enLaCita = (n) => sql(`select p.respond_by = o.scheduled_at from change_proposals p join operations o on o.id = p.operation_id where o.number = '${n}' order by p.id desc limit 1`) === 't';
/* Como si la propuesta se hubiera mandado `min` minutos antes. */
const pasan = (n, min) => sql(`update change_proposals set respond_by = respond_by - interval '${min} minutes', created_at = created_at - interval '${min} minutes' where status = 'open' and operation_id = ${deOp(n)}`);
const hora = (n) => op(n, `scheduled_at::text`);
const aLaPropuesta = (n) => sql(`select o.scheduled_at = ((p.proposed->>'ymd')::date + make_interval(mins => (p.proposed->>'m')::int)) at time zone '${TZ}' from change_proposals p join operations o on o.id = p.operation_id where o.number = '${n}' order by p.id desc limit 1`) === 't';
const espera = (ms) => new Promise((s) => setTimeout(s, ms));

(async () => {
  const br = await chromium.launch(); let volver = null; const K = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Eva = await X.persona(br, 'Eva'), Dora = await X.persona(br, 'Dora'), Leo = await X.persona(br, 'Leo');
    const N = { bell: X.negocio('NEG-BELL', 'bell', Dora), hogar: X.negocio('NEG-HOGAR', 'hogar', Dora), salud: X.negocio('NEG-SALUD', 'salud', Dora) };
    X.miembro(N.bell.id, 'Leo Citas', { uid: Leo.id, acc: 'svc' }); // del equipo, sin «Hoy y pedidos»
    await Dora.p.goto(B + `/panel/${N.bell.id}/hoy`); for (const q of [Ana, Eva, Leo]) await q.p.goto(B + '/');
    const AC = 'acciones-citas', PASO = idDe('citaResponder', AC), VER = idDe('citaSalidas', AC), PROP = idDe('citaProponer', AC), CX = idDe('citaCancelar', AC), QUE = idDe('citaAccion', 'cita/[num]/acciones');
    const otra = (n, num, q = Dora.p) => accion(q, PASO, [n.id, num, 'otra', null, null]), ver = (n, num) => accion(Dora.p, VER, [n.id, num]), prop = (n, num, i, m, q = Dora.p) => accion(q, PROP, [n.id, num, i, m]);
    const yo = (num, que, q = Ana.p) => accion(q, QUE, [num, que]);
    let r, rs;

    console.log('1 · La solicitud nueva contestada con «Otra hora»');
    const a = cita(N.bell.id, Ana, '', { d: 3, h: 10 }, { status: 'pending', dep: 1000, pago: 'held' });
    bien(await otra(N.bell, a), 'otra hora'); console.log(`  · vence en ${faltan(a)} minutos`); pasan(a, 125); await barrido('citas');
    ok(est(a) === 'change_proposed||' && pago(a) === 'held|0', `dos horas y cinco minutos después sigue esperando al cliente (${est(a)} · ${pago(a)})`);
    ok(cerca(faltan(a) + 125, 1440), `tiene 24 horas (${faltan(a) + 125} minutos)`);
    ok(avisos(a, 'cita_alt') === 1 && /Tienes hasta las \d{1,2}:\d\d [AP]M del \d{1,2} (?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)\.$/.test(aviso(a, 'cita_alt')), `el aviso dice hasta cuándo, con el día («${aviso(a, 'cita_alt')}»)`);
    ok(sql(`select count(*) from notif_templates where key in ('cita_alt', 'sal_cita_alt') and body::text not like '%{hasta}%' and body->>'es' like '%{dev}' and body->>'en' like '%{dev}'`) === '2', 'la hora límite va en la cola que toda versión de la app llena');
    pasan(a, 1320); await barrido('citas'); await barrido('citas');
    ok(est(a) === 'cancelled||alt_vencida' && pago(a) === 'released|0' && eventos(a, 'alt_expired') === 1 && avisos(a, 'cita_alt_fin') === 1, 'pasadas las 24 horas sin respuesta no hay cita, se suelta lo retenido y se avisa una vez');

    console.log('2 · Una sola cuenta para los dos caminos');
    const c1 = cita(N.bell.id, Ana, '', { d: 4, h: 10 }); bien(await prop(N.bell, c1, 5, 600), 'proponer'); ok(cerca(faltan(c1), 1440) && est(c1) === 'confirmed||', `confirmada: también 24 horas (${faltan(c1)} minutos)`);
    const c2 = cita(N.bell.id, Ana, '', 300); bien(await prop(N.bell, c2, 5, 720), 'proponer'); ok(cerca(faltan(c2), 300) && enLaCita(c2), `la cita es en 5 horas: vence a la hora de la cita (${faltan(c2)} minutos)`);
    // La hora libre más cercana a tres horas desde ahora (de noche puede tocar la primera del día siguiente). En otro negocio: la cita de dentro de cinco horas (c2) sigue ocupando la suya, y entre las 7:30 y las 8 de la noche las dos chocaban.
    const solo = X.negocio('NEG-BELL', 'bell2', Dora);
    const c3 = cita(solo.id, Ana, '', { d: 6, h: 10 }), [dd, mm] = sql(`select (t::date - (now() at time zone '${TZ}')::date) || '|' || (ceil((extract(hour from t) * 60 + extract(minute from t)) / 30) * 30)::int from (select (now() at time zone '${TZ}') + interval '3 hours' as t) x`).split('|').map(Number);
    const [d3, m3] = mm > 1350 ? [dd + 1, 0] : [dd, mm]; bien(await prop(solo, c3, d3, m3), 'proponer'); ok(enLaPropuesta(c3) && faltan(c3) < 330, `propone una hora de dentro de tres: vence a esa hora (${faltan(c3)} minutos)`);
    // La solicitud nueva: la hora pedida ya no cuenta (el negocio no puede), la propuesta sí.
    const c4 = cita(N.bell.id, Ana, '', 120, { status: 'pending' }); bien(await otra(N.bell, c4), 'otra hora'); ok(enLaPropuesta(c4) && prop1(c4, `respond_by > (select scheduled_at from operations where id = operation_id)`) === 't', `solicitud para dentro de dos horas: vence a la hora propuesta, no a la pedida (${faltan(c4)} minutos)`);
    // Configuración, por su acción real.
    const S = await (await br.newContext(X.TEL)).newPage(); await X.entrar(S, '5705550199'); await S.goto(B + '/admin'); const CFG = idDe('configCambiar', 'acciones-config'); volver = X.configurar('cita_prop_h', 24);
    for (const v of ['1', '73']) if ((await accion(S, CFG, ['cita_prop_h', v, 'prueba']))?.ok !== false) throw new Error('ASSERT fuera de 2 a 72 no entra');
    const antes = prop1(c1, 'respond_by::text'); bien(await accion(S, CFG, ['cita_prop_h', '48', 'prueba']), 'configuración');
    const c5 = cita(N.bell.id, Ana, '', { d: 7, h: 10 }), c6 = cita(N.bell.id, Ana, '', { d: 7, h: 14 }, { status: 'pending' }); bien(await prop(N.bell, c5, 8, 600), 'proponer'); bien(await otra(N.bell, c6), 'otra hora');
    ok(cerca(faltan(c5), 2880) && cerca(faltan(c6), 2880) && prop1(c1, 'respond_by::text') === antes, 'con 48 horas en Configuración, los dos caminos dan 48, y lo ya propuesto conserva su plazo'); volver(); volver = null;
    // Lo que pide el cliente lo contesta el negocio, con el plazo del negocio.
    const c7 = cita(N.hogar.id, Ana, 'hogar', { d: 5, h: 10 }); bien(await accion(Ana.p, idDe('pedirCambio', 'visita/acciones'), [N.hogar.id, c7, 5, 1080]), 'pide un cambio'); const suyo = Number(sql(`select round(extract(epoch from vence - now()) / 60) from plazo_negocio('${N.hogar.id}', now(), 120, null, null, true)`)); ok(cerca(faltan(c7), suyo) && suyo < 1380, `el cambio que pide el cliente sigue con el plazo del negocio (${faltan(c7)} de ${suyo} minutos; de noche contesta por la mañana)`);
    // «Otra hora» también en Doctores (antes la rechazaba siempre): el aviso es neutro y dice el día.
    const c8 = cita(N.salud.id, Ana, 'salud', { d: 6, h: 10 }, { status: 'pending' }); bien(await otra(N.salud, c8), 'otra hora'); ok(/Tienes hasta las .* del \d/.test(aviso(c8, 'sal_cita_alt')) && !/Negocio|Servicio/.test(aviso(c8, 'sal_cita_alt')), `Doctores («${aviso(c8, 'sal_cita_alt')}»)`);

    console.log('3 · La hora límite, con su día');
    const lee = async (q, ruta) => { await q.goto(B + ruta, { waitUntil: 'load' }); await q.waitForTimeout(900); return (await q.evaluate(() => document.body.innerText)).replace(/\s+/g, ' '); };
    let t = await lee(Ana.p, `/cita/${c1}`); ok(/Responde antes de mañana a las? \d{1,2}:\d\d [AP]M\./.test(t), 'Tu cita confirmada: «Responde antes de mañana a las…»');
    if (process.env.CAP) { await Ana.p.locator('[data-screen-label="Cita · otra hora propuesta"]').scrollIntoViewIfNeeded(); await Ana.p.screenshot({ path: process.env.CAP + '/p5-cliente.png' }); }
    t = await lee(Ana.p, `/cita/${c6}`); ok(/Responde antes del \d{1,2} (?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic) a las? \d{1,2}:\d\d [AP]M; si no, no hay cita\./.test(t), 'Tu solicitud: con la fecha, y qué pasa si no contestas');
    t = await lee(Dora.p, `/panel/${N.bell.id}/hoy?det=cita:${c1}`); ok(/Tiene hasta mañana a las? \d{1,2}:\d\d [AP]M\./.test(t) && /Retirar la propuesta/.test(t), 'el panel, igual, con «Retirar la propuesta»');
    if (process.env.CAP) { await Dora.p.getByText('Retirar la propuesta').scrollIntoViewIfNeeded(); await Dora.p.screenshot({ path: process.env.CAP + '/p5-panel.png' }); await Dora.p.setViewportSize({ width: 1280, height: 800 }); await Dora.p.waitForTimeout(400); await Dora.p.screenshot({ path: process.env.CAP + '/p5-panel-escritorio.png' }); await Dora.p.setViewportSize(X.TEL.viewport); await Ana.p.setViewportSize({ width: 1280, height: 800 }); await lee(Ana.p, `/cita/${c1}`); await Ana.p.screenshot({ path: process.env.CAP + '/p5-cliente-escritorio.png' }); await Ana.p.setViewportSize(X.TEL.viewport); }
    t = await lee(Dora.p, `/panel/${N.bell.id}/hoy?det=cita:${c6}`); ok(/tiene hasta el \d{1,2} (?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic) a las? .* para responder\. Si no contesta, no hay cita/.test(t) && !/Retirar la propuesta/.test(t) && await Dora.p.getByRole('button', { name: 'No puedo', exact: true }).count() > 0, 'en la solicitud nueva no se ofrece retirar; sí «No puedo»');
    if (process.env.CAP) { await Dora.p.getByRole('button', { name: 'No puedo', exact: true }).first().scrollIntoViewIfNeeded(); await Dora.p.screenshot({ path: process.env.CAP + '/p7-panel-no-puedo.png' }); await Dora.p.setViewportSize({ width: 1280, height: 800 }); await Dora.p.waitForTimeout(400); await Dora.p.screenshot({ path: process.env.CAP + '/p7-panel-no-puedo-escritorio.png' }); await Dora.p.setViewportSize(X.TEL.viewport); }
    // El día pedido ya pasó y la propuesta sigue abierta: sigue en «Próximas».
    const c9 = cita(N.bell.id, Ana, '', { d: 8, h: 10 }, { status: 'pending', det: { svc: { es: 'Espera Respuesta CN', en: 'Waiting CN' } } }); bien(await otra(N.bell, c9), 'otra hora'); sql(`update operations set scheduled_at = now() - interval '30 hours' where number = '${c9}'`); t = await lee(Ana.p, '/cuenta/citas'); ok(/ESPERA RESPUESTA CN/i.test(t), 'la solicitud que espera tu respuesta sigue en Próximas aunque el día pedido ya pasó');
    // El Compa: el mismo límite, por el lector real de lo que sabe de la persona.
    const T = require('../lib/ts-servidor.cjs'), V = T.cargarApp('apps/web/lib/compa/contexto-vecino.ts'), estC = async (n) => (await V.contextoVecino(Ana.id, 'es')).datos.operaciones.find((o) => o.numero === n)?.estado;
    ok(/^confirmada; el negocio le propone otra hora: contesta en su cita antes de mañana a las? .*; si no, la cita sigue igual$/.test(await estC(c1)) && /; contesta en su cita antes del \d.*; si no, no hay cita$/.test(await estC(c6)), `El Compa («${await estC(c1)}»)`);

    console.log('4 · Retirar la propuesta');
    const RET = idDe('citaRetirar', AC), ret = (n, num, q = Dora.p) => accion(q, RET, [n.id, num]);
    const h1 = hora(c1); for (const [q, n] of [[Leo.p, N.bell], [Eva.p, N.bell], [Dora.p, N.hogar], [S, N.bell]]) if ((await ret(n, c1, q))?.ok !== false) throw new Error('ASSERT permiso');
    ok(abiertas(c1) === '1', 'sin «Hoy y pedidos», de fuera, desde otro negocio o el equipo que solo mira: no'); bien(await ret(N.bell, c1), 'retirar');
    ok(est(c1) === 'confirmed||' && hora(c1) === h1 && abiertas(c1) === '0' && eventos(c1, 'change_withdrawn') === 1 && sql(`select count(*) from audit_entries where action = 'cita.retirar' and after->>'cita' = '${c1}'`) === '1', 'la cita sigue igual, con su historia y su auditoría');
    ok(avisos(c1, 'cita_prop_ret') === 1 && !/\{/.test(aviso(c1, 'cita_prop_ret')), `el cliente, que ya tenía la propuesta, lo sabe («${aviso(c1, 'cita_prop_ret')}»)`); malo(await ret(N.bell, c1), /ya no está abierta/, 'dos veces, no'); malo(await yo(c1, 'aceptar'), /ya cambió/, 'retirada ya no se acepta');
    bien(await prop(N.bell, c1, 5, 600), 'esa hora quedó libre: se propone otra vez');
    sql(`delete from notifications where tpl = 'cita_prop' and ref_id = '${c5}'`); bien(await ret(N.bell, c5), 'retirar'); ok(avisos(c5, 'cita_prop_ret') === 0, 'si la propuesta no le había llegado, no se le avisa');
    malo(await ret(N.bell, c6), /ya cambió/, 'en la solicitud nueva no se retira'); ok(est(c6) === 'change_proposed||' && abiertas(c6) === '1', 'y sigue esperando'); malo(await ret(N.hogar, c7), /ya no está abierta/, 'el cambio que pidió el cliente no lo retira el negocio'); ok(abiertas(c7) === '1', 'y sigue abierto');

    console.log('5 · Las carreras');
    let gana = {};
    for (let i = 0; i < 6; i++) {
      // Aceptar justo cuando vence, con otra conexión que la cierra (el negocio que abre esa cita). La mitad, solicitudes nuevas; la otra, confirmadas.
      const nueva = i % 2 === 0, n = N.bell, x = cita(n.id, Ana, '', { d: 9, h: 6 + i * 2 }, nueva ? { status: 'pending', dep: 1000, pago: 'held' } : { dep: 1000 }); bien(nueva ? await otra(n, x) : await prop(n, x, 10, 360 + i * 120), 'proponer'); const h = hora(x);
      sql(`update change_proposals set respond_by = now() + interval '${60 + i * 25} milliseconds' where status = 'open' and operation_id = ${deOp(x)}`);
      rs = await Promise.all([yo(x, 'aceptar'), espera(i * 15).then(() => otra(n, x)), espera(40 + i * 15).then(() => otra(n, x))]); await barrido('citas');
      const si = rs[0]?.ok === true, e = est(x); gana[si ? 'aceptó' : 'venció'] = (gana[si ? 'aceptó' : 'venció'] ?? 0) + 1;
      if (si ? !(e === 'confirmed||' && aLaPropuesta(x) && eventos(x, 'alt_expired') === 0 && prop1(x, 'status') === 'accepted' && pago(x) === 'captured|0') : !(eventos(x, 'alt_accepted') === 0 && eventos(x, 'alt_expired') === 1 && prop1(x, 'status') === 'expired' && hora(x) === h && (nueva ? e === 'cancelled||alt_vencida' && pago(x) === 'released|0' : e === 'confirmed||' && pago(x) === 'captured|0'))) throw new Error(`ASSERT aceptar y vencer: ${JSON.stringify(rs[0])} ${e} ${pago(x)}`);
    }
    ok(true, `aceptar y vencer a la vez: siempre uno, y el dinero va con él (${JSON.stringify(gana)})`);
    // Quien acepta tiene la cita y va por la propuesta; el que cierra lo vencido no la espera ni la traba.
    const z = cita(N.bell.id, Ana, '', { d: 11, h: 8 }, { status: 'pending' }); bien(await otra(N.bell, z), 'otra hora'); pasan(z, 1500); const k = new Client({ connectionString: ENT.DBURL }); await k.connect(); K.push(k);
    await k.query('begin'); await k.query(`select 1 from operations where number = $1 for update`, [z]); await Promise.race([barrido('citas'), espera(15000).then(() => { throw new Error('ASSERT el barrido se quedó esperando'); })]);
    await k.query(`select 1 from change_proposals where operation_id = ${deOp(z)} and status = 'open' for update`); await k.query('commit'); ok(est(z) === 'change_proposed||' && abiertas(z) === '1', 'con la cita tomada, el barrido la deja para después'); await barrido('citas'); ok(est(z) === 'cancelled||alt_vencida' && eventos(z, 'alt_expired') === 1, 'y a la vuelta siguiente la cierra');
    gana = {};
    for (let i = 0; i < 5; i++) {
      const x = cita(N.bell.id, Ana, '', { d: 11, h: 10 + i * 2 }, { dep: 1000 }), h = hora(x); bien(await prop(N.bell, x, 12, 600 + i * 120), 'proponer');
      rs = i % 2 ? await Promise.all([yo(x, 'aceptar'), ret(N.bell, x)]) : (await Promise.all([ret(N.bell, x), yo(x, 'aceptar')])).reverse(); const si = rs[0]?.ok === true; gana[si ? 'aceptó' : 'retiró'] = (gana[si ? 'aceptó' : 'retiró'] ?? 0) + 1;
      if (rs.filter((y) => y?.ok).length !== 1 || est(x) !== 'confirmed||' || abiertas(x) !== '0' || pago(x) !== 'captured|0' || X.cobros(x) !== '1|1000' || eventos(x, 'alt_accepted') !== (si ? 1 : 0) || eventos(x, 'change_withdrawn') !== (si ? 0 : 1) || avisos(x, 'cita_prop_ret') !== (si ? 0 : 1) || (hora(x) !== h) !== si) throw new Error(`ASSERT retirar y aceptar: ${JSON.stringify(rs)} ${est(x)}`);
    }
    ok(true, `retirar y aceptar a la vez: gana uno (${JSON.stringify(gana)})`);
    const w = cita(N.bell.id, Ana, '', { d: 13, h: 8 }); bien(await prop(N.bell, w, 13, 600), 'proponer'); rs = await Promise.all([ret(N.bell, w), ret(N.bell, w)]); ok(rs.filter((y) => y?.ok).length === 1 && eventos(w, 'change_withdrawn') === 1 && avisos(w, 'cita_prop_ret') === 1, 'dos veces a la vez se retira una, con un aviso');

    const nop = (n, num, q = Dora.p) => accion(q, PASO, [n.id, num, 'nopuedo', null, null]), u = cita(N.bell.id, Ana, '', { d: 13, h: 14 }, { status: 'pending', dep: 1000, pago: 'held' }); bien(await otra(N.bell, u), 'otra hora');
    for (const [q, n] of [[Leo.p, N.bell], [Eva.p, N.bell], [Dora.p, N.hogar]]) if ((await nop(n, u, q))?.ok !== false) throw new Error('ASSERT permiso'); malo(await accion(Dora.p, PASO, [N.bell.id, u, 'confirmar', null, null]), /ya cambió/, 'mientras espera al cliente no se confirma por él');
    ok(est(u) === 'change_proposed||' && abiertas(u) === '1' && pago(u) === 'held|0', 'y todo sigue igual'); bien(await nop(N.bell, u), 'no puedo');
    ok(est(u).startsWith('declined|') && abiertas(u) === '0' && prop1(u, 'status') === 'declined' && pago(u) === 'released|0' && avisos(u, 'cita_no') === 1 && !/\{/.test(aviso(u, 'cita_no')), `«No puedo» mientras espera al cliente: cierra la propuesta, suelta lo retenido y avisa una vez (${est(u)} · «${aviso(u, 'cita_no')}»)`);
    malo(await nop(N.bell, u), /ya cambió/, 'dos veces, no'); malo(await yo(u, 'aceptar'), /ya cambió/, 'y ya no se acepta'); gana = {};
    for (let i = 0; i < 6; i++) {
      const x = cita(N.bell.id, Ana, '', { d: 12, h: 8 + i * 2 }, { status: 'pending', dep: 1000, pago: 'held' }); bien(await otra(N.bell, x), 'otra hora');
      rs = await Promise.all([espera(i % 3 === 0 ? 40 : 0).then(() => yo(x, 'aceptar')), espera(i % 3 === 1 ? 40 : 0).then(() => nop(N.bell, x))]); const si = rs[0]?.ok === true; gana[si ? 'aceptó' : 'no pudo'] = (gana[si ? 'aceptó' : 'no pudo'] ?? 0) + 1;
      if (rs.filter((y) => y?.ok).length !== 1 || abiertas(x) !== '0' || prop1(x, 'status') !== (si ? 'accepted' : 'declined') || (si ? est(x) !== 'confirmed||' || pago(x) !== 'captured|0' : !est(x).startsWith('declined|') || pago(x) !== 'released|0') || avisos(x, 'cita_no') !== (si ? 0 : 1)) throw new Error(`ASSERT no puedo y aceptar: ${JSON.stringify(rs)} ${est(x)} ${pago(x)}`);
    }
    ok(true, `«No puedo» y aceptar a la vez: gana uno, y el dinero va con él (${JSON.stringify(gana)})`);

    console.log('6 · Dos personas a por la misma hora');
    const n = X.negocio('NEG-BELL', 'dos', Dora), it = X.servicio(n.id, null, 4000); X.hace(it, n.dueno); const PIDE = idDe('pedirCita', 'acciones-cita');
    const pide = (q, m, i = 2) => accion(q, PIDE, [n.id, { svc: it, opts: {}, adds: [], con: n.dueno, i, m, para: 'me', clave: randomUUID() }]);
    const g = cita(n.id, Ana, '', { d: 2, h: 9 }, { svc: it }); bien(await prop(n, g, 2, 840), 'proponer'); malo(await pide(Eva.p, 840), /ya no está libre/, 'la hora guardada por la propuesta no la obtiene otra persona'); malo(await pide(Eva.p, 540), /ya no está libre/, 'ni la de la cita, que sigue en pie');
    bien(await ret(n, g), 'retirar'); r = bien(await pide(Eva.p, 840), 'pedir'); ok(op(r.numero, `status`) === 'pending', 'retirada, queda libre al momento');
    bien(await prop(n, g, 2, 960), 'proponer'); sql(`update change_proposals set respond_by = now() - interval '1 second' where status = 'open' and operation_id = ${deOp(g)}`); r = bien(await pide(Eva.p, 960), 'pedir'); ok(true, 'vencida, también, sin esperar al barrido'); malo(await yo(g, 'aceptar'), /ya cambió|Pasó el tiempo/, 'y quien la dejó vencer ya no la acepta');
    // La hora que guardaba la otra propuesta queda libre en cuanto el negocio dice «No puedo».
    const s = cita(n.id, Ana, '', { d: 3, h: 9 }, { svc: it, status: 'pending' }); bien(await otra(n, s), 'otra hora'); const [sd, sm] = prop1(s, `((proposed->>'ymd')::date - (now() at time zone '${TZ}')::date) || '|' || (proposed->>'m')`).split('|').map(Number);
    malo(await pide(Eva.p, sm, sd), /ya no está libre/, 'la hora propuesta en una solicitud, guardada'); bien(await nop(n, s), 'no puedo');
    sql(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now() where number = '${r.numero}'`); // 23 dic · una persona tiene hasta 2 solicitudes sin contestar en el mismo negocio (regla 13)
    bien(await pide(Eva.p, sm, sd), 'dicho «No puedo», queda libre');
    sql(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now() where business_id = '${n.id}' and user_id = '${Eva.id}'`); gana = {};
    for (let i = 0; i < 4; i++) {
      // La propuesta se retira y, a la vez, una persona pide esa hora y la otra la acepta: nunca quedan dos citas a la misma hora con la misma persona.
      const m = 600 + i * 90, x = cita(n.id, Ana, '', { d: 4, h: 8 }, { svc: it }); bien(await prop(n, x, 5, m), 'proponer'); rs = await Promise.all([ret(n, x), espera(i % 2 ? 90 : 0).then(() => pide(Eva.p, m, 5)), espera(i % 2 ? 90 : 0).then(() => yo(x, 'aceptar'))]);
      const c = Number(sql(`select count(*) from operations where business_id = '${n.id}' and status in ('pending', 'confirmed') and (scheduled_at at time zone '${TZ}') = (now() at time zone '${TZ}')::date + 5 + make_interval(mins => ${m})`)), q = rs[2]?.ok ? 'aceptó' : rs[1]?.ok ? 'la pidió otra' : 'nadie'; gana[q] = (gana[q] ?? 0) + 1;
      if (c > 1 || (rs[1]?.ok && rs[2]?.ok) || c !== (rs[1]?.ok || rs[2]?.ok ? 1 : 0)) throw new Error(`ASSERT una hora, una cita: ${c} ${JSON.stringify(rs)}`);
      sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where business_id = '${n.id}' and status in ('pending', 'confirmed') and number <> '${g}'`);
    }
    rs = await Promise.all([pide(Eva.p, 1200, 6), pide(Leo.p, 1200, 6)]); ok(rs.filter((y) => y?.ok).length === 1, `a la vez, gana uno (${JSON.stringify(gana)})`);
  } finally { volver?.(); for (const k of K) await k.end().catch(() => {}); X.limpiar(); await br.close(); }
  console.log('cita-plazo-cliente ✓'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
