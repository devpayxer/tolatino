// 24 dic · Seguridad · S-87 · La llegada a domicilio, al minuto: «Voy en camino» y «Llegué» valen hasta 60 minutos después de la franja; desde el fin se puede proponer otra hora; «No había nadie» pide
// haber llegado y esperar; y el negocio cancela también ya en la casa mientras nada se aprobó. En Hogar y en Auto a domicilio, y en las urgencias con su hora prometida.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/llegada-tope.cjs   (el código del servidor contra la base; pasarela simulada; llega hasta payments, refunds y el simulador)
const L = require('../lib/llegada-base.cjs');
const { sql, ok, cita, est, pago, salio, devs, pon, op, deOp, avisa, aviso, texto, eventos, abiertas, configurar } = L;
(async () => {
  const Ana = L.persona('Ana'), Dora = L.persona('Dora'), A = L.app(), volver = [];
  const N = { hogar: L.negocio('NEG-HOGAR', 'thogar', Dora), auto: L.negocio('NEG-AUTO', 'tauto', Dora) };
  const paso = (n, x, p) => A.F.citaPaso(n.id, x, p, Dora.id), yo = (x, que, extra) => A.F.citaCliente(Ana.id, x, que, extra, 'user', 999999), cx = (n, x, pay = true) => A.N.cancelarCitaNegocio(n.id, x, 'Se dañó la camioneta', Dora.id, pay);
  const ver = (n, x) => A.N.salidasNegocio(n.id, x, true), prop = (n, x, i, m) => A.N.proponerHora(n.id, x, { i, m }, Dora.id), horas = (n, x, i) => A.N.horasNegocio(n.id, x, i);
  /* Una cita a domicilio que empieza en `min` minutos (franja de 2 h: fin+60 = min −180). */
  const nueva = (k, min, o = {}) => { const x = cita(N[k].id, Ana, k, min, { dom: k === 'auto', dep: 2000, ...o }); pon(x, min); return x; };
  const no = (r, re, m) => ok(r?.ok === false && re.test(texto(r)), `${m} («${texto(r)}»)`), si = (r, m) => ok(r?.ok === true, `${m}${r?.ok ? '' : ` («${texto(r)}»)`}`);
  const llego = (x, haceMin) => { sql(`update operations set status_detail = 'in', updated_at = now() - interval '${haceMin} minutes' where number = '${x}'`); sql(`insert into operation_events (operation_id, kind, actor, at) values (${deOp(x)}, 'arrived', 'member', now() - interval '${haceMin} minutes')`); };
  try {
    for (const k of ['hogar', 'auto']) {
      const n = N[k]; console.log(`\n${k} a domicilio`);
      console.log('«Voy en camino» y «Llegué», con su tope');
      const a = nueva(k, -179), b = nueva(k, -179); si(await paso(n, a, 'camino'), 'fin+59: «Voy en camino» vale'); si(await paso(n, b, 'llegue'), 'fin+59: «Llegué» vale');
      if (k === 'hogar') ok(!/franja/.test(aviso(a, 'cita_camino')), `pasada la franja, el aviso no dice «dentro de tu franja» («${aviso(a, 'cita_camino')}»)`);
      ok(est(b) === 'confirmed|in|' && avisa(b, 'cita_llego') === 1 && /abre|ábrela/.test(aviso(b, 'cita_llego')), `y al cliente se le avisa que llegaron («${aviso(b, 'cita_llego')}»)`);
      const c = nueva(k, -180), c2 = nueva(k, -180, { paso: 'road' }); no(await paso(n, c, 'camino'), /otra hora o cancela/, 'fin+60: «Voy en camino» ya no'); no(await paso(n, c, 'llegue'), /otra hora o cancela/, 'fin+60: «Llegué» ya no'); no(await paso(n, c2, 'llegue'), /otra hora o cancela/, 'fin+60, ya en camino: tampoco');
      ok(est(c) === 'confirmed||' && est(c2) === 'confirmed|road|' && avisa(c, 'cita_llego') === 0, 'y nada cambia');
      const e = nueva(k, 62), f = nueva(k, 60); no(await paso(n, e, 'llegue'), /temprano/, 'antes de hora: 61 minutos antes, «Llegué» no'); si(await paso(n, f, 'llegue'), '60 minutos antes, sí');
      if (k === 'hogar') { const g = nueva(k, 30, {}); await paso(n, g, 'camino'); ok(/franja/.test(aviso(g, 'cita_camino')), `a tiempo, sí lo dice («${aviso(g, 'cita_camino')}»)`); }
      si(await yo(c, 'nollego'), 'fin+60: el cliente marca «No llegó»'); ok(est(c) === 'cancelled||no_llego' && new RegExp(`^cx-${c}-p\\d+ 2000 done$`).test(devs(c)) && salio(c) === '1|2000', 'y vuelve todo');
      si(await yo(c2, 'cancelar'), 'fin+60, en camino: cancelar da lo mismo'); ok(pago(c2) === 'refunded|2000' && /no_llego$/.test(est(c2)), 'y vuelve todo');
      const h = nueva(k, -179); no(await yo(h, 'nollego'), /Todavía no/, 'fin+59: «No llegó» todavía no');
      const g1 = nueva(k, -181), rs = await Promise.all([paso(n, g1, 'llegue'), yo(g1, 'nollego')]); ok(rs[0].ok === false && rs[1].ok === true && pago(g1) === 'refunded|2000' && salio(g1) === '1|2000', '«Llegué» y «No llegó» a la vez, pasado el tope: es del cliente');
      const g2 = nueva(k, -179), rs2 = await Promise.all([paso(n, g2, 'llegue'), yo(g2, 'nollego')]); ok(rs2[0].ok === true && rs2[1].ok === false && pago(g2) === 'captured|0', 'a la vez un minuto antes: es del negocio');

      console.log('Otra hora desde el fin de la franja');
      const t0 = nueva(k, -119); no(await prop(n, t0, 2, 600), /poco|empezó|franja/, 'dentro de la franja, no');
      const t = nueva(k, -121, { paso: 'road' }), v = await ver(n, t); ok(v?.hora.puede === true, 'desde el fin de la franja el panel lo ofrece, también en camino');
      const H = await horas(n, t, 2); ok(H && 'sl' in H && H.sl.some((z) => z.free), 'y enseña las horas libres'); const antes = op(t, 'scheduled_at');
      si(await prop(n, t, 2, 600), 'propone pasado mañana a las 10'); ok(est(t) === 'confirmed|road|' && op(t, 'scheduled_at') === antes && abiertas(t) === '1' && avisa(t, 'cita_prop') === 1, 'la cita sigue a su hora hasta el sí');
      ok(Number(sql(`select extract(epoch from respond_by - now()) / 3600 from change_proposals where operation_id = ${deOp(t)} and status = 'open'`)) > 1, 'y el cliente tiene su plazo para contestar');
      no(await prop(n, t, 2, 720), /sin responder/, 'una sola a la vez'); si(await yo(t, 'aceptar'), 'el cliente acepta');
      ok(est(t) === 'confirmed||' && pago(t) === 'captured|0' && avisa(t, 'biz_cita_alt_ok') === 1 && op(t, `(details->>'win')::int`) === (k === 'hogar' ? '720' : op(t, `(details->>'win')::int`)) && op(t, 'scheduled_at > now()') === 't', 'el depósito sigue, la franja es la nueva y vuelve a estar sin empezar');
      const u = nueva(k, -130); si(await prop(n, u, 2, 720), 'otra, sin marcar nada'); si(await yo(u, 'nogracias'), 'el cliente dice que no'); ok(est(u) === 'confirmed||' && avisa(u, 'biz_cita_prop_no') === 1 && pago(u) === 'captured|0', 'y nada cambia');
      const w = nueva(k, -130); await prop(n, w, 2, 840); si(await A.N.retirarHora(n.id, w, Dora.id), 'el negocio la puede retirar'); await prop(n, w, 2, 840); await prop(n, w, 2, 840); await A.N.retirarHora(n.id, w, Dora.id); await prop(n, w, 2, 840); await A.N.retirarHora(n.id, w, Dora.id); no(await prop(n, w, 2, 840), /3 horas/, 'hasta 3 veces por cita');
      const y = nueva(k, -170); si(await prop(n, y, 2, 960), 'propone'); pon(y, -181); si(await yo(y, 'nollego'), 'con la propuesta sin contestar, «No llegó» sigue valiendo'); ok(pago(y) === 'refunded|2000' && abiertas(y) === '0', 'vuelve todo y la propuesta se cierra'); no(await yo(y, 'aceptar'), /cambió/, 'y ya no se acepta');
      const z = nueva(k, -170); si(await prop(n, z, 2, 1080), 'propone'); si(await paso(n, z, 'llegue'), 'si llega antes de la respuesta'); ok(abiertas(z) === '0', 'la propuesta se cierra: ya no hay hora que cambiar');
      const pl = nueva(k, -130, { det: k === 'hogar' ? { plan: 'P-0' } : { emer: { eta: 30 } } }); no(await prop(n, pl, 2, 600), /no cambia de hora/, k === 'hogar' ? 'una visita de plan no propone' : 'una urgencia no propone');

      console.log('«No había nadie»: haber llegado, esperar y a tiempo');
      const m1 = nueva(k, -30), m2 = nueva(k, -30, { paso: 'road' }); no(await paso(n, m1, 'nadie'), /primero marca «Llegué»/i, 'sin «Llegué», no'); no(await paso(n, m2, 'nadie'), /primero marca «Llegué»/i, 'en camino, tampoco');
      ok((await ver(n, m1))?.nadie?.puede === false, 'y el panel no lo ofrece');
      const m3 = nueva(k, -30); llego(m3, 9); no(await paso(n, m3, 'nadie'), /Espera hasta las? /, 'a los 9 minutos de llegar, no'); const m4 = nueva(k, -30); llego(m4, 11); ok((await ver(n, m4))?.nadie?.puede === true, 'a los 11, el panel lo ofrece'); si(await paso(n, m4, 'nadie'), 'y se marca');
      ok(est(m4) === 'done|noshow|' && pago(m4) === 'captured|0' && avisa(m4, k === 'auto' ? 'cita_nadie_auto' : 'cita_nadie') === 1, 'el depósito se queda y al cliente se le dice');
      const m5 = nueva(k, 0); llego(m5, 60); no(await paso(n, m5, 'nadie'), /Espera hasta las? /, 'llegó una hora antes: a la hora en punto todavía no'); pon(m5, -9); no(await paso(n, m5, 'nadie'), /Espera/, 'a los 9 minutos de la hora, no'); pon(m5, -10); si(await paso(n, m5, 'nadie'), 'a los 10, sí');
      const m6 = nueva(k, -12, { det: { late: 15 } }); llego(m6, 40); no(await paso(n, m6, 'nadie'), /Espera/, 'el cliente avisó que va 15 minutos tarde: se le esperan también'); pon(m6, -25); si(await paso(n, m6, 'nadie'), 'cumplidos los dos, sí');
      const m7 = nueva(k, -180); llego(m7, 61); no(await paso(n, m7, 'nadie'), /antes de las? /, 'fin+60: ya no'); si(await cx(n, m7), 'pero cancelar, sí'); ok(pago(m7) === 'refunded|2000', 'y vuelve todo');
      for (const s of ['open', 'escalated', 'answered']) { const q = nueva(k, -30); llego(q, 20); L.ayuda(q, 'win', s); no(await paso(n, q, 'nadie'), /Ayuda/, `con una Ayuda (${s}) sin resolver, no`); }
      const m8 = nueva(k, -30); llego(m8, 20); L.ayuda(m8, 'win', 'resolved'); si(await paso(n, m8, 'nadie'), 'ya resuelta, sí');
      volver.push(configurar('nadie_espera_min', 0)); const m9 = nueva(k, -1); llego(m9, 1); si(await paso(n, m9, 'nadie'), 'con la espera en 0 (Configuración), al empezar la franja'); volver.pop()();

      console.log('El negocio cancela');
      for (const [d, quien] of [[null, 'sin empezar'], ['road', 'en camino'], ['in', 'ya en la casa'], ['est', 'con el precio sin contestar']]) { const x = nueva(k, -30, { paso: d }); no(await cx(n, x, false), /Cobros/, `${quien}: sin el permiso de Cobros no, si hay dinero`);
        ok((await ver(n, x))?.cancelar.vuelve === 2000, '… el panel dice lo que vuelve'); si(await cx(n, x), `${quien}: cancela`); ok(/^cancelled\|.*\|negocio$/.test(est(x)) && new RegExp(`^cbx-${x}-p\\d+ 2000 done$`).test(devs(x)) && pago(x) === 'refunded|2000' && salio(x) === '1|2000' && avisa(x, 'cita_biz_cx') === 1, '… y vuelve todo, una vez'); }
      for (const d of ['work', 'xtra', 'ready']) { const x = nueva(k, -30, { paso: d }); no(await cx(n, x), /cambió|aprob/, `«${d}»: ya no se cancela`); ok(est(x) === `confirmed|${d}|` && pago(x) === 'captured|0' && !(await ver(n, x))?.cancelar?.puede, '… ni se ofrece'); }
      const ap = nueva(k, -30, { paso: 'in' }); sql(`with e as (insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents) values (${deOp(ap)}, 'hzl', 1, 'answered', 10000, 0, 0, 0) returning id) insert into estimate_lines (estimate_id, operation_id, urgency, title, why, parts_cents, labor_hours, decision, decided_at) select id, ${deOp(ap)}, 'now', '{"es":"Cambiar la llave","en":"Replace the valve"}', '{"es":"Gotea","en":"It leaks"}', 5000, 1, 'ok', now() from e`);
      no(await cx(n, ap), /aprob/, 'con una línea aprobada, tampoco'); llego(ap, 20); no(await paso(n, ap, 'nadie'), /aprob/, 'ni «No había nadie»'); ok(pago(ap) === 'captured|0', 'y el dinero no se mueve');
      const carrera = nueva(k, -30, { paso: 'in' }); L.ayuda(carrera, 'win'); const r3 = await Promise.all([cx(n, carrera), cx(n, carrera)]); ok(r3.filter((r) => r.ok).length === 1 && salio(carrera) === '1|2000' && eventos(carrera, 'cancelled') === 1, 'dos toques: una cancelación y una devolución');
    }

    console.log('\nUrgencias: cuenta la hora prometida');
    for (const k of ['hogar', 'auto']) { const n = N[k], x = nueva(k, -39, { dep: 0, det: { emer: { eta: 30 } } }); llego(x, 38); no(await paso(n, x, 'nadie'), /Espera hasta las? /, `${k}: prometió 30 minutos; a los 39 todavía no`); pon(x, -40); si(await paso(n, x, 'nadie'), 'a los 40, sí'); ok(est(x) === 'done|noshow|', 'queda como «No había nadie»');
      const c = nueva(k, -5, { dep: 0, paso: 'in', det: { emer: { eta: 30 } } }); si(await cx(n, c, false), 'y cancelar, siempre: no hay dinero, no pide Cobros');
      // La hora prometida es la guardada (operations.promised_at), no los minutos de la solicitud.
      const g = (min, prom, paso) => { const y = nueva(k, min, { dep: 0, paso, det: { emer: { eta: 30 } } }); sql(`update operations set promised_at = scheduled_at + interval '${prom} minutes' where number = '${y}'`); return y; };
      const g1 = g(-59, 50); llego(g1, 58); no(await paso(n, g1, 'nadie'), /Espera hasta las? /, 'prometió a los 50 (guardado): a los 59 todavía no'); const g2 = g(-60, 50); llego(g2, 59); si(await paso(n, g2, 'nadie'), 'a los 60, sí');
      const g3 = g(-100, 50); llego(g3, 11); ok((await ver(n, g3))?.nadie?.puede === true, 'llegó 39 minutos tarde: el panel lo ofrece 10 minutos después de llegar'); si(await paso(n, g3, 'nadie'), 'y se marca'); const g4 = g(-100, 50); llego(g4, 9); no(await paso(n, g4, 'nadie'), /Espera/, 'a los 9 de llegar, no');
      const g5 = g(-30, 20, 'road'); no(await paso(n, g5, 'nadie'), /primero marca «Llegué»/i, 'sin «Llegué», no'); const g6 = g(-109, 50, 'road'), g7 = g(-110, 50, 'road'); si(await paso(n, g6, 'llegue'), '«Llegué» vale hasta 60 minutos después de lo prometido'); ok(avisa(g6, 'cita_llego') === 0, 'y no sale el aviso de una visita normal');
      no(await paso(n, g7, 'llegue'), /Prometiste llegar a las? .*Cancela la visita/, 'a los 60, ya no'); ok(!(await ver(n, g7))?.llegue, 'ni lo ofrece el panel'); }

    console.log('\nEl tope sale de Configuración, y nunca le quita su botón al cliente');
    volver.push(configurar('llegue_tope_min', 30)); const p1 = nueva('hogar', -149), p2 = nueva('hogar', -150); si(await paso(N.hogar, p1, 'llegue'), 'con 30: fin+29, sí'); no(await paso(N.hogar, p2, 'llegue'), /otra hora/, 'fin+30, no'); volver.pop()();
    volver.push(configurar('llegue_tope_min', 240)); const p3 = nueva('hogar', -180); no(await paso(N.hogar, p3, 'llegue'), /otra hora/, 'con 240: manda la hora del cliente (fin+60)'); si(await yo(p3, 'nollego'), 'y «No llegó» sigue siendo suyo'); volver.pop()();

    console.log('\nEl taller sigue igual');
    const ta = cita(N.auto.id, Ana, 'auto', -30, { dep: 2000, paso: 'in' }); no(await cx(N.auto, ta), /cambió/, 'con el carro en el taller, el negocio no cancela por aquí'); no(await prop(N.auto, cita(N.auto.id, Ana, 'auto', -200, { dep: 2000 }), 2, 600), /poco|pasó/, 'ni propone otra hora pasada la suya');
  } finally { for (const f of volver) f(); }
  L.fin('✓ la llegada, al minuto');
})().catch((e) => { console.error(e); process.exit(1); });
