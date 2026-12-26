// 24 dic (reservas) · La visita «que vuelva sin cargo» que el negocio aceptó, por el servidor de verdad y hasta la base. Auto y Hogar.
//   A · Cubre lo de la cita original: su servicio, sus opciones y sus extras, a $0. Otra cosa se rechaza y dice qué hacer. Una por solicitud, también con dos toques a la vez.
//   B · Lo aceptado se cumple: tras una emergencia, con el servicio fuera de la venta y con la lista cambiada, con lo que la cita original guardó. Nada vuelve a la venta.
//   C · Lo que no se puede (el negocio cerró, está en pausa, sin horas; la de un plan) se dice, y la persona puede pedir revisión. Mientras se pueda reservar, no.
// Precondiciones: la base sembrada y DATABASE_URL; no necesita la app servida. Uso: node pruebas/e2e/visita-garantia.cjs   (CITA_REF=<commit> la corre con apps/web de ese commit.)
const citas = require('../lib/citas-de-verdad.cjs');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 420)}`); } };
const parte = (t) => console.log(`\n${t}`);
(async () => {
  const T = await citas({ prefijo: 'vga', ref: process.env.CITA_REF || null });
  try {
    const VI = T.L('visitas'), AY = T.L('ayuda-cita'), VG = (() => { try { return T.L('visita-garantia'); } catch { return null; } })();
    const n = (es) => ({ es, en: `${es} EN` });
    const X = [{ n: n('Encerado'), p: 3000, m: 30 }, { n: n('Motor'), p: 4000, m: 20 }, { n: n('Ozono'), p: 2000, m: 10 }], OPTS = [{ t: n('Aceite'), o: [{ n: n('Normal'), p: 0, m: 0 }, { n: n('Sintético'), p: 2000, m: 0 }] }];
    const taller = await T.negocio('NEG-AUTO', { auto: false, dep: 2500 }, 2), plomero = await T.negocio('NEG-HOGAR', { auto: true, dep: 4000 }, 2);
    const veh = await T.vehiculo(T.ana), casa = await T.casa(T.ana);
    const lavado = await T.servicio(taller, 'Lavado completo', 12000, { dur: 60, a: { x: X, w: 'espera' }, opts: OPTS }), otro = await T.servicio(taller, 'Frenos', 30000), fuga = await T.servicio(plomero, 'Arreglar fuga', 15000, { dur: 90, a: { x: X } });
    const dA = { rubro: 'auto', svc: n('Lavado completo'), svcId: lavado, k: 'fijo', sel: { 0: 1 }, opts: [{ g: n('Aceite'), o: n('Sintético'), p: 2000 }], adds: [{ name: X[1].n, cents: 4000 }], w: 'espera', luces: [], piezas: false, veh: { id: veh, t: '2018 Toyota Camry', size: 'c', mi: 80000 } };
    const dH = { rubro: 'hogar', svc: n('Arreglar fuga'), svcId: fuga, k: 'fijo', sel: {}, opts: [], adds: [{ name: X[0].n, cents: 3000 }], casa: { id: casa, dir: '112 W Oak St, 18201', tenure: 'dueno' }, area: 'bano', acceso: 'casa', accesoNota: null, landlord: null, piezas: false };
    let k = 0; const turno = () => { k++; return { i: 1 + Math.floor(k / 5), m: 480 + 120 * (k % 5) }; };
    const pedir = (b, h, x = {}) => { const t = x.t ?? turno(); return VI.enviarVisita(T.ana, b, { svc: b === taller ? lavado : fuga, opts: b === taller ? { 0: 1 } : {}, adds: [], z: null, w: null, i: t.i, m: t.m, clave: T.uuid(), sms: false, acceso: 'casa', visto: { total: 0, dep: 0 }, vistoGratis: false, warr: h, ...x, t: undefined }, 'pruebas').catch((e) => ({ ok: false, msg: { es: `tiró: ${e.message}`, en: '' } })); };
    const gratis = (c) => !!c && c.total === 0 && c.dep === 0 && c.modo === 'none' && c.cupo === null;

    parte('A · Solo lo que cubre');
    for (const [q, b, det, idx] of [['Auto', taller, dA, 1], ['Hogar', plomero, dH, 0]]) {
      const g = await T.conGarantia(T.ana, b, det, { total: 18000 });
      const mal = async (x, re, que) => { const r = await pedir(b, g.h, x); ok(!r.ok && re.test(r.msg.es) && !!r.msg.en, `${q} · ${que}: no se reserva y dice por qué`, r); };
      await mal({ adds: [0, 1, 2] }, /ese extra no estaba.*otra cita y se paga aparte/, 'extras que la cita no llevaba');
      await mal({ adds: [2] }, /ese extra no estaba/, 'otro extra');
      await mal({ svc: b === taller ? otro : '1' }, /mismo servicio/, 'otro servicio');
      if (b === taller) await mal({ opts: { 0: 0 } }, /mismas opciones/, 'otra opción');
      await mal({ n: 3 }, /una sola unidad/, 'tres unidades');
      ok((await T.v1(`select warranty_op_id as w from help_requests where number = $1`, [g.h])).w === null, `${q} · lo rechazado no gasta la garantía`);
      const t = turno(), D = await Promise.all([1, 2].map(() => pedir(b, g.h, { adds: [idx], t })));
      const bien = D.filter((x) => x.ok), c = bien[0] ? await T.cita(bien[0].numero) : null, L = c ? await T.lineas(bien[0].numero) : [];
      ok(bien.length === 1 && /ya la reservaste/.test(D.find((x) => !x.ok)?.msg.es ?? ''), `${q} · dos toques a la vez: una sola visita`, D);
      ok(gratis(c) && L.length === 2 && L.every((x) => x.tot === 0) && L[1].n === det.adds[0].name.es && c.det.warr === g.h && c.det.garantiaDe === g.num, `${q} · con lo que cubre: $0, sin depósito, con su servicio y su extra`, { c, L });
      ok(c && JSON.stringify(c.det.opts.map((o) => o.o.es)) === JSON.stringify(det.opts.map((o) => o.o.es)) && (b === taller ? c.veh === veh && c.det.veh.id === veh : c.det.casa.id === casa) && c.dur === (b === taller ? 60 : 120), `${q} · con las opciones, el carro o la casa y la duración de la cita original`, c);
      const de = await pedir(b, g.h); ok(!de.ok && /ya la reservaste/.test(de.msg.es), `${q} · una por solicitud`, de);
      ok((await T.v1(`select count(*)::int as n from payments p join operations o on o.id = p.operation_id where o.number = $1`, [bien[0]?.numero ?? ''])).n === 0, `${q} · ningún cobro`);
      const ajena = await VI.enviarVisita(T.duena, b, { svc: det.svcId, opts: {}, adds: [], z: null, w: null, ...turno(), clave: T.uuid(), warr: g.h }, 'pruebas'); ok(!ajena.ok, `${q} · la de otra persona, no`);
    }

    parte('B · Lo aceptado se cumple');
    const emA = { ...dA, k: 'grua', w: 'dom', dom: true, sel: {}, opts: [], adds: [], emer: { num: 'E-1', ek: 'grua', eta: 30 }, win: 600 }, emH = { ...dH, k: 'emer', adds: [], emer: { num: 'E-2', ek: 'fuga', eta: 30 }, win: 600 };
    const sinV = (d) => { const { svcId, ...r } = d; void svcId; return r; };
    await T.q(`update items set svc_kind = 'emer' where id = $1::bigint`, [fuga]);
    for (const [que, b, det, o] of [['Auto, una emergencia', taller, emA, { dur: 120, lugar: 'I-81 salida 143, 18201', ref: 'carril derecho' }], ['Hogar, una emergencia', plomero, emH, { dur: 120 }], ['Hogar, sin servicio de la lista', plomero, sinV(emH), { dur: 120 }]]) {
      const g = await T.conGarantia(T.ana, b, det, o), r = await pedir(b, g.h, { svc: det.svcId ?? '', opts: {} }), c = r.ok ? await T.cita(r.numero) : null;
      ok(gratis(c) && c.det.k === 'fijo' && !c.det.emer && c.dur === 120 && c.det.svc.es === det.svc.es && (b === taller ? c.dir === o.lugar : c.det.casa.dir === det.casa.dir), `${que}: se reserva, con su lugar, como visita normal`, { r, c });
    }
    await T.q(`update items set svc_kind = 'fijo' where id = $1::bigint`, [fuga]);
    // Fuera de la venta: apagado, quitado y con la lista cambiada.
    for (const [que, sqlx] of [['apagado', `update items set sell = false, status = 'hidden' where id = $1::bigint`], ['quitado', `update items set removed_at = now() where id = $1::bigint`], ['con otros extras en la lista', `update items set svc_attrs = jsonb_set(svc_attrs, '{x}', '[]') where id = $1::bigint`]]) {
      const g = await T.conGarantia(T.ana, taller, dA); await T.q(sqlx, [lavado]);
      const antes = await T.v1(`select sell, status, removed_at, svc_attrs from items where id = $1::bigint`, [lavado]);
      const r = await pedir(taller, g.h), c = r.ok ? await T.cita(r.numero) : null, L = c ? await T.lineas(r.numero) : [];
      ok(gratis(c) && c.det.svc.es === 'Lavado completo' && L.length === 2, `Auto, el servicio ${que}: se reserva con lo que la cita guardó`, { r, L });
      ok(JSON.stringify(await T.v1(`select sell, status, removed_at, svc_attrs from items where id = $1::bigint`, [lavado])) === JSON.stringify(antes), `Auto, el servicio ${que}: sigue igual`);
      if (que !== 'con otros extras en la lista') { const x = await VI.enviarVisita(T.ana, taller, { svc: lavado, opts: { 0: 1 }, adds: [], z: null, w: null, ...turno(), clave: T.uuid(), visto: { total: 14000, dep: 2500 } }, 'pruebas'); ok(!x.ok, `Auto, el servicio ${que}: sin garantía no se reserva`, x); }
      await T.q(`update items set sell = true, status = 'live', removed_at = null, svc_attrs = $2::jsonb where id = $1::bigint`, [lavado, JSON.stringify({ x: X, w: 'espera' })]);
    }

    parte('C · Lo que no se puede, se dice');
    const g = await T.conGarantia(T.ana, plomero, dH, { st: 'resolved' });
    const vista = async () => (await AY.ayudaDeCita(T.ana, g.num))?.garantia ?? null, revisar = () => AY.citaAyudaCliente(T.ana, g.num, 'revisar', T.uuid());
    const st = async () => (await T.v1(`select status, (select count(*)::int from queue_items where subject_kind = 'help_request' and subject_id = h.id::text) as cola from help_requests h where number = $1`, [g.h]));
    ok((await vista())?.num === g.h && (await vista())?.no === null, 'mientras se puede, la ayuda ofrece reservarla');
    const r0 = await revisar(); ok(!r0.ok && (await st()).status === 'resolved', 'y no se puede mandar a revisión', r0);
    const cases = [['cerró', `update businesses set status = 'closed' where id = $1`, /cerró/], ['suspendido', `update businesses set status = 'suspended' where id = $1`, /no está recibiendo citas/], ['sin horas', `update business_hours set open = false where business_id = $1`, /no le quedan horas/]];
    for (const [que, sqlx, re] of cases) {
      await T.q(sqlx, [plomero]); const w = await vista(), r = await pedir(plomero, g.h);
      ok(re.test(w?.no?.es ?? '') && !!w?.no?.en && !r.ok, `${que}: la ayuda dice por qué y no se reserva`, { w, r });
      if (que !== 'sin horas') await T.q(`update businesses set status = 'active' where id = $1`, [plomero]);
    }
    const r1 = await revisar(), s1 = await st(); ok(r1.ok && s1.status === 'escalated' && s1.cola === 1, 'pide revisión: queda en la cola de To’Latino, una vez', { r1, s1 });
    const r1b = await revisar(); ok(!r1b.ok && (await st()).cola === 1, 'otro toque no abre otro caso', r1b);
    // El equipo decide (como decidirSop): vale lo que decidió. Ni se reserva además la visita, ni se vuelve a mandar a revisión.
    await T.q(`update help_requests set status = 'resolved', resolution = 'Devuelto', resolved_at = now(), closed_by = 'admin', refunded_cents = 4000 where number = $1`, [g.h]); await T.q(`update queue_items set status = 'decided', decision = 'resuelta', decided_at = now() where subject_kind = 'help_request' and subject_id = (select id::text from help_requests where number = $1)`, [g.h]);
    const r2 = await revisar(), r3 = await pedir(plomero, g.h); ok(!r2.ok && (await st()).status === 'resolved' && !r3.ok, 'lo que decidió el equipo no se manda otra vez a revisión', { r2, r3 });
    await T.q(`update business_hours set open = true where business_id = $1`, [plomero]);
    const r4 = await pedir(plomero, g.h); ok(!r4.ok && /ya revisó y cerró/.test(r4.msg.es) && !!r4.msg.en && (await vista()) === null, 'y con horas otra vez, tampoco se reserva la visita gratis', r4);
    const p = await T.conGarantia(T.ana, plomero, { ...dH, plan: 'PL-1' }), rp = await pedir(plomero, p.h); ok(!rp.ok && /plan/.test(rp.msg.es), 'la de un plan: dice cómo acordarla', rp);
    if (VG) ok((await VG.visitaDeGarantia(T.DB.db(), T.ana, p.h)).por === 'plan', 'visitaDeGarantia es la puerta: dice que viene de un plan');
  } catch (e) { fallas++; console.log(`  ✗ ${e.stack || e.message}`); }
  finally { await T.cerrar(); }
  console.log(`\n${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`);
  process.exit(fallas ? 1 : 0);
})();
