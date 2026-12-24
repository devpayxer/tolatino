// C-11a (24 dic, 1281) · La tarjeta en garantía de una mesa, contra la base y con el código REAL (mesa-garantia, reservas, cobros, cobro-fuera y el simulador de la pasarela): apagada no pide nada;
// el cliente lee el monto antes de aceptar; quién debe y quién no; 48 horas desde el aviso; un cobro por reservación; el «no» del banco es un no; perdonar, «Sí vinieron», «No estoy de acuerdo» y lo que
// decide el equipo; lo que queda a medias se suelta. Precondiciones propias (corre dos veces seguidas) y la bandera vuelve a como estaba.
// Uso: node pruebas/e2e/c11-garantia-base.cjs (la base de pruebas arriba; sin servidor). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/alt-fin.cjs › ok).
const A = require('../lib/alt-fin.cjs');
const { completarPasarela } = require('../lib/pasarela-mentira.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { db, q1, n1, ok, avisados } = A;
const real = { pasarela: completarPasarela({ salidas: [], freno: null,
  async cobrarFuera(x) { this.salidas.push(x.idem); if (this.freno) await this.freno(); return this.sim(x); } }, A.D) };
real.pasarela.sim = (x) => completarPasarela({}, A.D).cobrarFuera(x);
const F = { './db': A.D, './avisos': { ...A.avisos, avisarResultado: async () => undefined }, './pagos/pasarela': real, './vista-equipo': { soloLectura: () => false }, './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined } };
const cobros = cargarApp('apps/web/lib/cobros.ts', F);
const CF = cargarApp('apps/web/lib/cobro-fuera.ts', { ...F, './cobros': cobros });
const G = cargarApp('apps/web/lib/mesa-garantia.ts', { ...F, './cobros': cobros, './cobro-fuera': CF });
// La lista única de lo que depende de una tarjeta (POR-2) dice también la mesa: su nombre, o null.
const TD = cargarApp('apps/web/lib/tarjeta-depende.ts', { ...F, './cobros': cobros, './cobro-fuera': CF });
const guardaMesa = async (quien, pm) => (await TD.verLoQueDepende(quien, pm)).find((d) => d.tipo === 'mesa' && d.modo === 'espera')?.nombre.es ?? null;
CF.__garantia = G;
const R = cargarApp('apps/web/lib/reservas.ts', { ...F, './cobros': cobros, './mesa-garantia': G });

// Envejecer lo que la base no deja tocar: sin los disparadores, en su propia transacción (solo en la base de pruebas).
const crudo = async (f) => { const k = await db.connect(); try { await k.query('begin'); await k.query(`set local session_replication_role = replica`); await f(k); await k.query('commit'); } catch (e) { await k.query('rollback'); throw e; } finally { k.release(); } };
let bandera = null, propios = [];
(async () => {
  try {
    bandera = await q1(`select enabled, scope from feature_flags where key = 'mesa_garantia'`).catch(async () => q1(`select enabled from feature_flags where key = 'mesa_garantia'`));
    ok(bandera && bandera.enabled === false, 'la garantía nace apagada');
    const u = await A.usuario('GarCliente'), jefe = await A.usuario('GarJefe'), eq = await A.usuario('GarEquipo');
    const B = await A.negocio('gar', 'NEG-FOOD', 'Prueba garantia'), B2 = await A.negocio('garb', 'NEG-FOOD', 'Prueba garantia vecino'); propios = [B, B2];
    for (const b of propios) {
      await db.query(`update businesses set modules_on = array['rsv'] where id = $1`, [b]);
      await db.query(`insert into subscriptions (business_id, status, trial_started_at, trial_ends_at, payer_user_id) values ($1, 'trial', now() - interval '2 days', now() + interval '28 days', $2)`, [b, jefe]);
      await db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
      await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [b, `acct_sim_${b}`]);
      await db.query(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [b]);
      await db.query(`insert into reservation_settings (business_id, areas, periods, auto_confirm, cancel_free_h, guarantee_on, guarantee_cents, guarantee_from) values ($1, '{"salon":{"on":true,"t":{"2":0,"4":0,"6":0,"8":30}}}'::jsonb, '{"cena":{"on":true,"f":1020,"t":1260}}'::jsonb, true, 2, true, 1000, 6)`, [b]);
      for (let w = 0; w < 7; w++) await db.query(`insert into business_hours (business_id, weekday, open, ranges, module) values ($1, $2, true, '[["11:00","23:00"]]'::jsonb, '') on conflict do nothing`, [b, w]);
    }
    const S = A.hex().slice(0, 8), pm = { ok: `pm_sim_visa_4242_${S}`, no: `pm_sim_visa_0002_${S}`, tds: `pm_sim_visa_3184_${S}`, calla: `pm_sim_visa_0408_${S}`, mudo: `pm_sim_visa_0404_${S}`, ajena: `pm_sim_visa_1111_${S}` };
    for (const [k, v] of Object.entries(pm)) await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, simulated) values ($1, $2, 'visa', $3, '12/30', true)`, [k === 'ajena' ? jefe : u, v, v.split('_')[3]]);

    const f0 = { occ: '', needs: [], note: '', other: false, otherName: '', sms: false };
    const hold = async (p = 6, dia = 3, quien = u, editar = null, b = B) => { const h = await R.rsvRetener(quien, b, dia, 1140, p, '', editar); if (!h.ok) throw new Error(JSON.stringify(h)); return h.hold; };
    const g = (num) => q1(`select g.*, g.operation_id::text as op, o.status as ost, o.status_detail as det, to_char(g.due_at - now(), 'HH24') as h from reservation_guarantees g join operations o on o.id = g.operation_id where o.number = $1`, [num]);
    const intentos = async (num) => n1(`select count(*)::int as n from offsession_charges x join operations o on o.id::text = x.ref_id where x.kind = 'mesa' and o.number = $1`, [num]);
    const pagos = async (num) => (await db.query(`select p.status, p.amount_cents::int as m, p.refunded_cents::int as r from payments p join operations o on o.id = p.operation_id where o.number = $1`, [num])).rows;
    const antes = (num, i) => db.query(`update operations set scheduled_at = now() - $2::interval where number = $1`, [num, i]);

    console.log(' · apagada y encendida');
    const h0 = await hold(); ok((await R.rsvHold(u, h0)).garantia === null, 'apagada por To’Latino: aunque el restaurante la active, no se pide');
    const sin = await R.rsvEnviar(u, h0, f0, 'pruebas'); ok(sin.ok && !(await g(sin.numero)), 'y la mesa se reserva sin tarjeta');
    await db.query(`update feature_flags set enabled = true where key = 'mesa_garantia'`);
    ok((await R.rsvHold(u, await hold(5))).garantia === null, 'un grupo de 5 no llega al mínimo de 6: sin garantía');
    const h1 = await hold(7), v1 = await R.rsvHold(u, h1);
    ok(v1.garantia && v1.garantia.monto === 7000 && v1.garantia.porPersona === 1000 && /\$70 /.test(v1.garantia.t.es) && /48/.test(v1.garantia.t.es) && /\$70 /.test(v1.garantia.t.en), `un grupo de 7 lee $70 y las 48 horas, ES y EN (${v1.garantia && v1.garantia.t.es})`);

    console.log(' · lo que el cliente acepta');
    const e = (h, x, quien = u) => R.rsvEnviar(quien, h, { ...f0, ...(x ? { garantia: x } : {}) }, 'pruebas');
    const r1 = await e(h1), r2 = await e(h1, { pm: pm.ok, visto: 6000, cxH: 2 }), r3 = await e(h1, { visto: 7000, cxH: 2 }), r4 = await e(h1, { pm: pm.ajena, visto: 7000, cxH: 2 }), r5 = await e(h1, { pm: 'x', visto: 7000, cxH: 2 }), r6 = await e(h1, { pm: pm.ok, visto: 7000, cxH: 24 });
    ok([r1, r2, r3, r4, r5, r6].every((x) => !x.ok && x.garantia), 'sin leerla, con otro monto, con otro plazo para cancelar, sin tarjeta, con la de otra persona o con una inventada: no se reserva');
    ok((await n1(`select count(*)::int as n from operations where business_id = $1 and user_id = $2 and party_size = 7`, [B, u])) === 0, 'y no quedó ninguna reservación a medias');
    const s1 = await e(h1, { pm: pm.ok, visto: 7000, cxH: 2 }), g1 = await g(s1.numero);
    // S-119 · El mismo envío dos veces a la vez: una sola mesa, una sola garantía y el mismo número para los dos.
    for (let v = 0; v < 3; v++) {
      const hd = await hold(7, 5 + v), dos = await Promise.all([1, 2].map(() => e(hd, { pm: pm.ok, visto: 7000, cxH: 2 })));
      const cu = await q1(`select count(*)::int as n, count(g.operation_id)::int as gar from operations o left join reservation_guarantees g on g.operation_id = o.id where o.user_id = $1 and o.number = any($2)`, [u, dos.map((z) => z.numero ?? '')]);
      ok(dos.every((z) => z.ok) && dos[0].numero === dos[1].numero && cu.n === 1 && cu.gar === 1 && dos.filter((z) => z.repetida).length === 1, `S-119 · la mesa enviada dos veces a la vez (${v + 1}) es una (${JSON.stringify(dos)} · ${JSON.stringify(cu)})`);
    }
    ok(s1.ok && g1.status === 'active' && g1.amount_cents === 7000 && g1.terms.es === v1.garantia.t.es, 'aceptada: queda activa, con el monto y el texto que leyó');
    ok((await pagos(s1.numero)).length === 0 && (await intentos(s1.numero)) === 0 && !real.pasarela.salidas.length, 'hoy no se cobra ni se retiene nada');
    const vC = await R.rsvDe(u, s1.numero), vN = await R.mesaDetalle(B, s1.numero);
    ok(/4242/.test(vC.gar.tarjeta) && vC.cargoSiCancela === null && !JSON.stringify(vN.gar).includes('4242') && !JSON.stringify(vN).includes(pm.ok), 'el cliente ve su tarjeta; el restaurante, nunca');
    ok((await guardaMesa(u, pm.ok)) !== null && (await guardaMesa(u, pm.no)) === null, 'esa tarjeta guarda una mesa: no se quita de la cuenta');
    const mal = await db.query(`update reservation_guarantees set amount_cents = 9000 where operation_id = $1::bigint`, [g1.op]).then(() => 'pasó', (x) => x.message);
    const mal2 = await db.query(`update reservation_guarantees set status = 'charging' where operation_id = $1::bigint`, [g1.op]).then(() => 'pasó', (x) => x.message);
    ok(/nunca sube/.test(mal) && /no pasa/.test(mal2), 'la base no deja subir el monto ni cobrar una que nadie debe');

    console.log(' · quién no debe nada');
    ok((await R.rsvCliente(u, s1.numero, 'cancelar', 'planes')).ok && (await g(s1.numero)).status === 'released' && (await g(s1.numero)).reason === 'a_tiempo', 'cancelar a tiempo: sin cargo');
    const nueva = async (t = pm.ok, p = 6, b = B, dia = 3) => { await crudo((k) => k.query(`update operations set sent_at = sent_at - interval '2 days' where user_id = $1`, [u])); // el tope por persona (8 en 24 horas) no es lo que se prueba
      const h = await hold(p, dia, u, null, b), z = await e(h, { pm: t, visto: p * 1000, cxH: 2 }); if (!z.ok) throw new Error(JSON.stringify(z)); return z.numero; };
    const s2 = await nueva(); await db.query(`update reservation_guarantees set free_until = now() - interval '1 minute' where operation_id = $1::bigint`, [(await g(s2)).op]);
    ok((await R.rsvPaso(B, s2, 'cancelar', jefe, undefined, 'cierre')).ok && (await g(s2)).status === 'released' && (await g(s2)).reason === 'cancelo_negocio', 'cancela el restaurante, aunque ya fuera tarde: se suelta entera');
    const s3 = await nueva(); await antes(s3, '20 minutes');
    ok((await R.rsvPaso(B, s3, 'llegaron', jefe)).ok && (await R.rsvPaso(B, s3, 'sefueron', jefe)).ok && (await g(s3)).status === 'released', 'llegaron: sin cargo');

    console.log(' · cancelar tarde');
    const s4 = await nueva(); await db.query(`update reservation_guarantees set free_until = now() - interval '1 minute' where operation_id = $1::bigint`, [(await g(s4)).op]);
    ok((await R.rsvDe(u, s4)).cargoSiCancela === 6000, 'pasada la hora, su pantalla dice cuánto cuesta cancelar');
    const c1 = await R.rsvCliente(u, s4, 'cancelar', 'planes'), c2 = await R.rsvCliente(u, s4, 'cancelar', 'otro', 'compa'), c3 = await R.rsvCliente(u, s4, 'cancelar', 'planes', 'user', 100);
    ok(!c1.ok && !c2.ok && !c3.ok && (await g(s4)).ost === 'confirmed', 'sin haber leído ese monto no se cancela (tampoco por El Compa)');
    ok((await R.rsvCliente(u, s4, 'cancelar', 'planes', 'user', 6000)).ok && (await g(s4)).status === 'due' && (await g(s4)).cause === 'late', 'leyéndolo, se cancela y el cargo queda pendiente');
    await G.seguirNumero(s4); const g4 = await g(s4), av4 = () => avisados.filter((x) => x[2] === 'mesa_gar_debe' && x[1] === u);
    ok(g4.notice_owed === null && Number((await q1(`select extract(epoch from due_at - now())::int as s from reservation_guarantees where operation_id = $1::bigint`, [g4.op])).s) > 47 * 3600 && av4().length === 1, 'sale su aviso y las 48 horas corren desde ahí');
    ok(av4()[0][3].monto === '$60' && av4()[0][3].hasta.es && av4()[0][3].hasta.en && av4()[0][3].porque.es, 'el aviso dice cuánto, por qué y hasta cuándo');
    await G.seguirNumero(s4); await G.barrerGarantias();
    ok(av4().length === 1 && (await intentos(s4)) === 0, 'otra pasada: ni otro aviso ni un cobro antes de tiempo');

    console.log(' · el cobro');
    const vence = async (num) => db.query(`update reservation_guarantees set due_at = now() - interval '1 minute' where operation_id = (select id from operations where number = $1)`, [num]);
    await vence(s4); await Promise.all([G.seguirNumero(s4), G.seguirNumero(s4), G.barrerGarantias()]);
    let p4 = await pagos(s4);
    ok((await g(s4)).status === 'charged' && p4.length === 1 && p4[0].m === 6000 && (await intentos(s4)) === 1, `a las 48 horas, tres a la vez: un solo cobro de $60 (${JSON.stringify(p4)})`);
    ok(avisados.filter((x) => x[2] === 'mesa_gar_cobrada' && x[1] === u).length === 1 && avisados.filter((x) => x[2] === 'biz_mesa_gar_cobrada' && x[1] === B).length === 1, 'el cliente y el restaurante lo saben, una vez cada uno');
    ok(!(await G.perdonarGarantia(B, s4, jefe, false)).ok && (await G.garantiaCobrada(B, s4)) && (await g(s4)).status === 'charged', 'quien no maneja Cobros no devuelve lo ya cobrado');
    ok(!(await G.perdonarGarantia(B2, s4, jefe, true)).ok && (await G.perdonarGarantia(B, s4, jefe, true)).ok, 'solo ese restaurante lo puede devolver');
    p4 = await pagos(s4);
    ok((await g(s4)).status === 'refunded' && p4[0].r === 6000 && avisados.some((x) => x[2] === 'mesa_gar_devuelta'), 'ya cobrada, se devuelve entera y se avisa');
    ok(!(await G.perdonarGarantia(B, s4, jefe, true)).ok && (await pagos(s4))[0].r === 6000, 'otra vez no devuelve más');

    const noshow = async (t, p) => { const z = await nueva(t, p); await antes(z, '20 minutes'); if (!(await R.rsvPaso(B, z, 'nollegaron', jefe)).ok) throw new Error('nollegaron'); await G.seguirNumero(z); return z; };
    const s5 = await noshow(pm.no); await vence(s5); await G.seguirNumero(s5); await vence(s5).catch(() => 0); await G.barrerGarantias();
    ok((await g(s5)).status === 'failed' && (await pagos(s5)).length === 0 && (await intentos(s5)) === 1 && avisados.filter((x) => x[2] === 'biz_mesa_gar_nopaso' && x[1] === B).length === 1, 'el banco dice que no: sin cargo, un solo intento y el restaurante lo sabe');
    const s6 = await noshow(pm.tds); await vence(s6); await G.seguirNumero(s6);
    ok((await g(s6)).status === 'failed' && (await pagos(s6)).length === 0, 'el banco pide verificar: también es un no');
    const s7 = await noshow(pm.calla); await vence(s7); await G.seguirNumero(s7); const m7 = (await g(s7)).status, op7 = (await g(s7)).op;
    await crudo((k) => k.query(`update offsession_charges set created_at = created_at - interval '10 minutes' where kind = 'mesa' and ref_id = $1`, [op7])); await CF.barrerCobrosFuera();
    ok(m7 === 'charging' && (await g(s7)).status === 'charged' && (await pagos(s7)).length === 1, `se cobró y la respuesta se perdió: queda en camino y el barrido la termina una vez (${m7} → ${(await g(s7)).status})`);

    console.log(' · mientras se está cobrando');
    const s8 = await noshow(pm.ok); await vence(s8);
    real.pasarela.freno = async () => { real.pasarela.freno = null; ok((await R.rsvPaso(B, s8, 'sivinieron', jefe)).ok, '«Sí vinieron» justo cuando el cobro va hacia el banco'); };
    await G.seguirNumero(s8);
    ok((await g(s8)).status === 'refunded' && (await pagos(s8))[0].r === 6000, `lo cobrado se devuelve entero (${(await g(s8)).status})`);

    console.log(' · no está de acuerdo');
    const s9 = await noshow(pm.ok);
    ok((await R.rsvCliente(u, s9, 'noestoy', undefined, 'user', undefined, 'Llámame al 570-555-0199')).ok === false && (await g(s9)).status === 'due', 'su nota no lleva teléfonos');
    ok((await R.rsvCliente(u, s9, 'noestoy', undefined, 'user', undefined, 'Avisé por teléfono en la tarde')).ok && (await g(s9)).status === 'disputed', 'lo dice y el cobro se detiene');
    await vence(s9).catch(() => 0); await G.seguirNumero(s9); await G.barrerGarantias();
    ok((await intentos(s9)) === 0 && avisados.some((x) => x[2] === 'biz_mesa_gar_disputa'), 'detenido no se cobra, y el restaurante lo sabe');
    let visto9 = null; const s = { id: eq, cities: [] }, aud = async () => undefined, L = await G.garantiasPorDecidir(s), f9 = L.find((x) => x.num === s9);
    ok(f9 && f9.monto === 6000 && f9.nota === 'Avisé por teléfono en la tarde' && !f9.suya, 'el equipo la ve con lo que dijo');
    ok(!(await G.garantiasPorDecidir({ id: eq, cities: ['atw'] })).some((x) => x.num === s9) && !(await G.decidirGarantia({ id: eq, cities: ['atw'] }, s9, 'cobrar', aud)).ok, 'quien no lleva esa ciudad ni la ve ni la decide');
    ok(!(await G.decidirGarantia({ id: u, cities: [] }, s9, 'soltar', aud)).ok, 'nadie decide sobre la suya');
    ok((await G.decidirGarantia(s, s9, 'cobrar', async (_c, x) => { visto9 = x; })).st === 'charged' && visto9.op === (await g(s9)).op && (await g(s9)).status === 'charged' && !(await G.decidirGarantia(s, s9, 'soltar', aud)).ok, 'el equipo decide cobrar: sale en el momento, una vez');
    const s10 = await noshow(pm.ok); await R.rsvCliente(u, s10, 'sifuimos'); const m10 = (await g(s10)).status, k10 = `mesa:${(await g(s10)).op}`;
    const vieja = (dias) => crudo((k) => k.query(`update reservation_guarantees set status_at = now() - make_interval(days => $2) where 'mesa:' || operation_id = $1`, [k10, dias])), al = () => q1(`select count(*)::int as n, max(a.detail->>'es') as t, max((select x.action from money_alert_notes x where x.alert_id = a.id order by x.at desc, x.id desc limit 1)) as nota from money_alerts a where a.kind = 'mesa_disputa' and a.subject_id = $1`, [k10]);
    await vieja(4); await G.barrerGarantias(); ok((await al()).n === 0, 'a los 4 días sin decidir, todavía no molesta al equipo');
    await vieja(5); await G.barrerGarantias(); await G.barrerGarantias(); const a10 = await al(); ok(a10.n === 1 && a10.t.includes(s10) && a10.t.includes('en 2 días se suelta') && a10.nota === null && (await g(s10)).status === 'disputed', `a los 5, una sola alerta y sigue por decidir (${a10.t})`);
    ok((await G.garantiasPorDecidirN({ id: eq, cities: [], puede: () => true })) >= 1 && (await G.garantiasPorDecidirN({ id: eq, cities: ['atw'], puede: () => true })) === 0 && (await G.garantiasPorDecidirN({ id: eq, cities: [], puede: () => false })) === null, 'Colas las cuenta por ciudad y solo a quien ve Transacciones');
    ok(m10 === 'disputed' && (await G.decidirGarantia(s, s10, 'soltar', aud)).ok && (await g(s10)).status === 'released' && (await pagos(s10)).length === 0, '«Sí fuimos» también lo detiene; el equipo lo suelta sin cargo');
    await G.barrerGarantias(); ok((await al()).nota === 'resuelta_sola', 'decidida, la alerta se cierra sola');

    console.log(' · lo que se suelta a favor del cliente');
    const s11 = await noshow(pm.ok); await vence(s11); await db.query(`update feature_flags set enabled = false where key = 'mesa_garantia'`); await G.seguirNumero(s11); await db.query(`update feature_flags set enabled = true where key = 'mesa_garantia'`);
    ok((await g(s11)).status === 'released' && (await g(s11)).reason === 'apagada' && (await intentos(s11)) === 0, 'To’Latino la apaga: lo pendiente no se cobra');
    const s12 = await nueva(); await antes(s12, '3 days'); await R.rsvPaso(B, s12, 'nollegaron', jefe);
    ok((await g(s12)).status === 'released', 'marcada a los 3 días: ya no hay cargo');
    const s13 = await nueva(); await antes(s13, '3 days'); await G.barrerGarantias();
    ok((await g(s13)).status === 'released' && (await g(s13)).reason === 'sin_marcar', 'nadie la marcó: se suelta sola');
    const s14 = await noshow(pm.mudo); await vence(s14); await G.seguirNumero(s14);
    ok((await pagos(s14)).length === 0 && ['charging', 'due'].includes((await g(s14)).status), 'el banco no contesta: no se da por cobrada');

    console.log(' · la revisión del 24 dic');
    const s17 = await noshow(pm.ok); await vence(s17); await db.query(`update users set delete_at = now() + interval '30 days' where id = $1`, [u]); await G.seguirNumero(s17); await db.query(`update users set delete_at = null where id = $1`, [u]);
    ok((await g(s17)).status === 'charged', 'pedir borrar la cuenta (y volver) no se salta lo que ya aceptó');
    const op17 = (await g(s17)).op, dev = real.pasarela.devolver, fallidas = () => n1(`select count(*)::int as n from refunds where payment_id = (select payment_id from reservation_guarantees where operation_id = $1::bigint)`, [op17]);
    real.pasarela.devolver = async () => ({ ok: false, codigo: 'charge_disputed', mensaje: { es: 'no', en: 'no' } });
    try { await G.perdonarGarantia(B, s17, jefe, true); await G.barrerGarantias(); await G.barrerGarantias(); await G.seguirNumero(s17); } finally { real.pasarela.devolver = dev; }
    ok((await g(s17)).status === 'owed_back' && (await fallidas()) === 1, `Stripe no deja devolver: queda debiéndose con su alerta, y no se repite sola (${await fallidas()})`);
    const s18 = await noshow(pm.ok); await vence(s18); await G.seguirNumero(s18); const op18 = (await g(s18)).op, dv = () => avisados.filter((x) => x[2] === 'mesa_gar_devuelta' && x[1] === u).length, dv0 = dv();
    await cobros.devolverOperacion({ opId: op18, centavos: 2000, kinds: ['full'], por: 'admin', actorId: eq, motivo: 'prueba', idem: `adm-${A.hex()}` }); await G.garantiaDevuelta(op18);
    ok((await g(s18)).status === 'charged' && (await R.mesaDetalle(B, s18)).gar.devuelto === 2000, 'el equipo devolvió una parte: el restaurante lo lee');
    await cobros.devolverOperacion({ opId: op18, centavos: 4000, kinds: ['full'], por: 'admin', actorId: eq, motivo: 'prueba', idem: `adm-${A.hex()}` }); await G.garantiaDevuelta(op18);
    ok((await g(s18)).status === 'refunded' && dv() === dv0 && (await pagos(s18))[0].r === 6000, 'y al devolverla entera queda devuelta, sin otro aviso');
    ok((await R.mesaDetalle(B, s18)).gar.razon === null, 'el restaurante no recibe por qué quedó así');
    const s19 = await nueva(), s20 = await noshow(pm.ok); await antes(s19, '20 minutes'); await db.query(`update feature_flags set enabled = false where key = 'mesa_garantia'`);
    await R.rsvPaso(B, s19, 'nollegaron', jefe); await G.seguirNumero(s19); await G.barrerGarantias(); await db.query(`update feature_flags set enabled = true where key = 'mesa_garantia'`);
    ok((await g(s19)).reason === 'apagada' && !avisados.some((x) => x[2] === 'mesa_gar_debe' && JSON.stringify(x).includes(s19)) && (await g(s20)).reason === 'apagada', 'apagada: «No llegaron» ya no anuncia un cargo, y lo que estaba pendiente se suelta sin esperar');
    const otra = await A.usuario('GarFusion'), s21 = await nueva(); await crudo(async (k) => { await k.query(`update users set status = 'merged', merged_into = $2 where id = $1`, [u, otra]); await k.query(`update operations set user_id = $2 where number = $1`, [s21, otra]); });
    await antes(s21, '20 minutes'); await R.rsvPaso(B, s21, 'nollegaron', jefe); await G.seguirNumero(s21); const av21 = avisados.filter((x) => x[2] === 'mesa_gar_debe').pop(), guarda = await guardaMesa(otra, pm.ok);
    await crudo((k) => k.query(`update users set status = 'active', merged_into = null where id = $1`, [u]));
    ok(av21[1] === otra && !!guarda, 'con dos cuentas unidas, el aviso llega a la que sigue y su tarjeta sigue guardando la mesa');

    console.log(' · cambiar la reservación');
    const s15 = await nueva(pm.ok, 8), h15 = await hold(6, 4, u, s15), v15 = await R.rsvHold(u, h15);
    ok(v15.garantia === null && v15.garantiaPuesta && v15.garantiaPuesta.monto === 8000, 'al cambiarla lee que su tarjeta sigue en garantía');
    const x15 = await e(h15); await R.rsvCambio(B, s15, 'aceptar', jefe).catch(() => 0); const g15 = await g(s15);
    ok(x15.ok && g15.party_size === 6 && g15.amount_cents === 6000 && g15.status === 'active', `con menos personas, la garantía baja (${g15.party_size}, ${g15.amount_cents})`);
    const p5 = await e(await hold(5)), h16 = await hold(6, 4, u, p5.numero), x16 = await e(h16);
    ok(p5.ok && !x16.ok, 'pasar de 5 a 6 cambiando una sin garantía no se puede: se hace una nueva');
  } catch (e) { A.fallo(e); } finally {
    await db.query(`update feature_flags set enabled = $1 where key = 'mesa_garantia'`, [bandera ? bandera.enabled : false]).catch(() => 0);
    // El cobro que se dejó sin respuesta a propósito no se queda en camino: el barrido de otra prueba lo tomaría.
    await db.query(`update offsession_charges set status = 'failed', last_error = 'fin_de_prueba' where kind = 'mesa' and status = 'pending' and business_id = any($1::text[])`, [propios]).catch(() => 0);
    for (const b of propios) { await db.query(`update reservation_settings set guarantee_on = false where business_id = $1`, [b]).catch(() => 0); await db.query(`update businesses set status = 'paused' where id = $1`, [b]).catch(() => 0); }
    await A.cerrar('c11-garantia-base');
  }
})();
