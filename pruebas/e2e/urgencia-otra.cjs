// 24 dic · Urgencias que se caen (Hogar y Auto): si el negocio cancela, la MISMA solicitud sale sola a los demás en el momento y sin él; si no llega a su hora prometida + 15, se pregunta y
// «Buscar a otro» hace lo mismo; si cancela la persona, no se vuelve a mandar; si no queda nadie, se dice y se dan los teléfonos. Quien la dejó pierde la dirección, cómo entrar, el destino y
// el teléfono. No hay dinero en la app. Con la ciudad cerca de medianoche y a las 3 AM. Lo que se sirve y lo que queda en la base; nada de textos sueltos.
const { B, sql, ok, TXT, RUBROS, montar, cuantas } = require('../lib/urgencia-base.cjs');
const TEL = (u) => sql(`select right(phone, 10) from users where id = '${u}'`);
// ¿Sale su teléfono? Entero, con o sin separadores, o sus 4 últimos sueltos. No dentro de un código o un id: al azar salían 240 de los 10.000 finales posibles en cada página.
const sale = (h, u) => { const t = TEL(u), f = t.slice(-4); return new RegExp(`${t.slice(3, 6)}\\D{0,3}${f}|(?<!\\w|[\\da-f]-)${f}(?![\\w-])`).test(h); };
(async () => {
  const X = await montar(), zona = (id) => sql(`select timezone from cities where id = '${id}'`), HZL = zona('hzl');
  const aLas = (h) => { const u = +sql(`select extract(hour from now() at time zone 'UTC')::int`); let d = h - u; if (d > 14) d -= 24; if (d < -12) d += 24; return `Etc/GMT${d > 0 ? '-' : '+'}${Math.abs(d)}`; }; // la zona donde ahora son las h y pico
  try {
    for (const rubro of ['hogar', 'auto']) {
      const R = RUBROS[rubro];
      console.log(`${rubro} · U1 y U13 · el negocio cancela: sale sola, sin él, y él ya no ve nada`);
      const E = await X.pedir(rubro), antes = sql(`select form::text || coalesce(address_text, '') || coalesce(address_ref, '') || coalesce(tow_dest, '') || coalesce(home_id::text, '') from service_requests where number = '${E}'`), salio = X.viva(E);
      ok(salio.includes(R.a) && salio.includes(R.b), `${E} salió a ${salio.length}, con ${R.a} y ${R.b}`);
      const C = await X.tomada(R.a, E), con = await X.ver(X.eq, `/panel/${R.a}/hoy?det=cita:${C}`);
      ok(con.includes(R.calle) && sale(con, X.CL), 'mientras va, ve la dirección y el teléfono');
      // Si la persona cambia su casa de siempre, la urgencia sigue siendo en la de la solicitud.
      if (rubro === 'hogar') sql(`update user_homes set is_default = false where user_id = '${X.CL}'; insert into user_homes (user_id, address_id, kind, tenure, is_default) values ('${X.CL}', '${X.otra}', 'casa', 'dueno', true);`);
      const s = await X.suelta(R.a, C); ok(s.ok === true, `${R.a} cancela ${C}`);
      ok(X.st(E) === 'sent' && X.viva(E).includes(R.b) && !X.viva(E).includes(R.a), 'la misma solicitud sale en el momento a los demás, sin el que canceló');
      ok(sql(`select (respond_by > now() + interval '10 minutes') || '|' || (operation_id is null) || '|' || (accepted_business_id is null) || '|' || em_round from service_requests where number = '${E}'`) === 'true|true|true|2', 'con su plazo entero, sin cita y en su segunda salida');
      ok(sql(`select form::text || coalesce(address_text, '') || coalesce(address_ref, '') || coalesce(tow_dest, '') || coalesce(home_id::text, '') from service_requests where number = '${E}'`) === antes, 'con lo mismo: nota, lugar, cómo entrar y destino');
      ok(X.avisosMios('em_otra', E) === 1 && X.avisosMios('cita_biz_cx', C) === 0, 'la persona recibe un aviso: estamos buscando a otro (no el de una cita normal)');
      if (rubro === 'hogar') sql(`update user_homes set removed_at = now(), is_default = false where user_id = '${X.CL}' and address_id = '${X.otra}'; update user_homes set is_default = true where user_id = '${X.CL}' and address_id = '${X.casa}';`);
      for (const u of [`/panel/${R.a}/hoy?det=cita:${C}`, `/panel/${R.a}/hoy?det=sol:${E}`]) { const h = await X.ver(X.eq, u);
        ok(h.includes(u.split(':')[1]) && !sale(h, X.CL) && ![R.calle, R.secreto, ...(R.dest ? [R.dest] : [])].some((t) => h.includes(t)), `el que canceló ya no ve la dirección, cómo entrar, el destino ni el teléfono (${u.split('?')[1]})`); }
      ok(sql(`select (details ? 'accesoNota')::text from operations where number = '${C}'`) === 'false', 'ni se queda guardado en su cita cómo entrar');
      const otraVez = await X.tomar(R.a, E); ok(otraVez.ok === false && /no te vuelve a salir/.test(TXT(otraVez)), 'y no la puede tomar otra vez');
      let paso = ''; try { sql(`update request_targets set status = 'sent' where business_id = '${R.a}' and request_id = (select id from service_requests where number = '${E}')`); paso = 'sí'; } catch {} ok(paso === '', 'la base tampoco deja mandársela');
      ok(!/VA EN CAMINO/.test(await X.ver(X.cl, `/pre/${E}`)), 'su solicitud ya no dice «va en camino»');

      console.log(`${rubro} · U8 y U11 · el segundo la toma; «Llegué» sin nadie; y al final no queda a quién mandarla`);
      const C2 = await X.tomada(R.b, E); ok(C2 !== C && X.citasDe(E) === 1, `${R.b} la toma: ${C2}, una sola cita viva`);
      const ok2 = sql(`select body from notifications where tpl = 'em_ok' and ref_id = '${C2}'`); ok(/cerca de las \d/.test(ok2) && /Salida: \$\d/.test(ok2), `se le dice la hora y lo que cobra este: ${ok2}`);
      ok((await X.paso(R.b, C2, 'llegue')).ok === true && sql(`select status_detail from operations where number = '${C2}'`) === 'in', 'marca «Llegué»');
      const sin = await X.cita(C2, 'nollego'); ok(sin.ok === false && /dice que ya llegó/.test(TXT(sin)) && X.st(E) === 'taken', 'si su pantalla era la de antes, no cancela: se le dice que el negocio marcó que llegó');
      sql(`update request_targets set status = 'no' where request_id = (select id from service_requests where number = '${E}') and business_id not in ('${R.a}', '${R.b}')`); // los demás ya dijeron que no
      const nad = await X.cita(C2, 'nollego', 1); ok(nad.ok === true && X.st(E) === 'nobody', '«No hay nadie» la suelta y, sin a quién mandarla, queda sin nadie en el momento');
      ok(X.avisosMios('em_cayo', E) === 1 && sql(`select fell_why from request_targets where business_id = '${R.b}' and request_id = (select id from service_requests where number = '${E}')`) === 'not_there', 'y se le avisa');
      const re = await X.soli(E, 'reenviar'); ok(re.ok === false && X.viva(E).length === 0, 'mandarla otra vez a mano tampoco vuelve a los que fallaron');
      ok(sql(`select count(*) from payments p join operations o on o.id = p.operation_id where o.details#>>'{emer,num}' = '${E}'`) === '0' && sql(`select count(*) from notifications where user_id = '${X.CL}' and ref_id in ('${E}', '${C}', '${C2}') and (body ilike '%devol%' or body ilike '%refund%')`) === '0', 'sin un pago en la app y sin decir que se devolvió algo');
      X.limpiar();

      console.log(`${rubro} · U5 y U6 · la hora prometida: 14 minutos no, 15 sí; se pregunta una vez`);
      const E2 = await X.pedir(rubro), D = await X.tomada(R.a, E2);
      ok(sql(`select (abs(extract(epoch from arrive_by - (scheduled_at + make_interval(mins => (details#>>'{emer,eta}')::int)))) < 5)::text from operations where number = '${D}'`) === 'true', 'guarda la hora prometida, con su fecha');
      X.prometida(D, 1); await X.barrido(); await X.barrido();
      // 1381: lo de una urgencia ya tomada le llega al dueño y a quien la lleva, y a nadie más del equipo.
      const DU = sql(`select count(distinct m.user_id) from business_members m join operations o on o.business_id = m.business_id where o.number = '${D}' and m.status = 'active' and m.user_id is not null and (m.kind = 'owner' or m.id = o.member_id)`);
      ok(X.avisos('biz_em_tarde', D) === +DU && X.avisos('em_llego', D) === 0, 'a la hora prometida: al dueño y a quien va, una vez; a la persona, todavía no');
      X.prometida(D, 14); const pronto = await X.cita(D, 'nollego'); ok(pronto.ok === false && /Podrás buscar a otro desde/.test(TXT(pronto)) && X.st(E2) === 'taken', 'a los 14 minutos todavía no');
      X.prometida(D, 15); await X.barrido(); await X.barrido(); ok(X.avisosMios('em_llego', D) === 1, 'a los 15 se le pregunta, una sola vez aunque el barrido pase dos');
      const bo = await X.cita(D, 'nollego'); ok(bo.ok === true && X.st(E2) === 'sent' && !X.viva(E2).includes(R.a), '«Buscar a otro» cancela y la manda a los demás, sin él');
      ok(sql(`select status || '|' || cancelled_by || '|' || cancel_reason from operations where number = '${D}'`) === 'cancelled|user|no_llego' && X.avisos('biz_em_cx', D) === +DU && X.avisos('biz_cita_nollego', D) === 0, 'al negocio le llega «No vayas»');
      ok(X.avisosMios('em_otra', E2) === 0, 'y a ella no se le avisa lo que acaba de tocar');

      console.log(`${rubro} · U7 · la persona cancela: no se vuelve a mandar, ni pasada la hora`);
      const F = await X.tomada(R.b, E2); X.prometida(F, 40);
      const cx = await X.cita(F, 'cancelar'); ok(cx.ok === true && X.st(E2) === 'cancelled' && X.viva(E2).length === 0, 'cancela y ahí se queda');
      await X.barrido(); ok(X.st(E2) === 'cancelled', 'el barrido tampoco la manda');
      const t = await X.tomar(R.b, E2); ok(t.ok === false, 'nadie la puede tomar'); X.limpiar();

      console.log(`${rubro} · U10 · dentro de 6 horas sale sola; después no, y queda el botón`);
      for (const [min, st] of [[359, 'sent'], [361, 'nobody']]) { const e = await X.pedir(rubro), c = await X.tomada(R.a, e); sql(`update service_requests set accepted_at = now() - interval '${min} minutes' where number = '${e}'`);
        ok((await X.suelta(R.a, c)).ok === true && X.st(e) === st, `a los ${min} minutos: ${st}`); if (st === 'nobody') { ok(X.avisosMios('em_cayo', e) === 1, 'se le avisa que nadie la tiene'); ok((await X.soli(e, 'reenviar')).ok === true && X.viva(e).includes(R.b) && !X.viva(e).includes(R.a), 'y la puede mandar otra vez, sin el que canceló'); } X.limpiar(); }

      console.log(`${rubro} · U4 y U12 · R1: con quien va en camino no se pide otra; y nadie en la segunda salida`);
      const G = await X.pedir(rubro), g = await X.tomada(R.a, G); ok((await X.pedir(rubro)) === G, 'pedir otra abre la que ya tiene');
      await X.suelta(R.a, g); sql(`update service_requests set respond_by = now() - interval '1 second' where number = '${G}'`); await X.barrido();
      ok(X.st(G) === 'nobody' && X.viva(G).length === 0 && X.avisosMios('em_nadie', G) === 1, 'nadie la tomó en la segunda salida: se cierra y se le avisa');
      const pg = await X.ver(X.cl, `/pre/${G}`); ok(/911/.test(pg), 'el 911 sigue a la vista'); X.limpiar();
    }

    console.log('Hogar · U8 · con un estimado mandado ya no se busca a otro');
    { const e = await X.pedir('hogar'), c = await X.tomada(RUBROS.hogar.a, e); await X.paso(RUBROS.hogar.a, c, 'llegue'); sql(`insert into estimates (operation_id, city_id, version, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents) select id, city_id, 1, 9000, 0, 0, 0 from operations where number = '${c}'`);
      const r = await X.cita(c, 'nollego', 1); ok(r.ok === false && /estimado/.test(TXT(r)) && X.st(e) === 'taken', 'se le dice que lo conteste o pida ayuda'); X.limpiar(); }

    console.log('El límite de las que un negocio deja en 24 horas');
    { const R = RUBROS.auto, N = +sql(`select cfg_int('em_suelta_n')`), e = await X.pedir('auto');
      sql(`insert into request_targets (request_id, business_id, status, fell_at, fell_why) select r.id, '${R.a}', 'closed', now() - interval '1 hour', 'cancelled' from service_requests r where r.user_id = '${X.CL}' and r.number <> '${e}' and not exists (select 1 from request_targets t where t.request_id = r.id and t.business_id = '${R.a}') limit ${N};
           update request_targets t set status = 'closed', fell_at = now() - interval '1 hour', fell_why = 'cancelled' where t.id in (select z.id from request_targets z join service_requests r on r.id = z.request_id where r.user_id = '${X.CL}' and r.number <> '${e}' and z.business_id = '${R.a}' order by z.id desc limit ${N});`);
      const r = await X.tomar(R.a, e); ok(r.ok === false && /Dejaste \d+ urgencias/.test(TXT(r)), `con ${N} no toma otra, y se le dice`);
      await X.soli(e, 'cancelar'); const e2 = await X.pedir('auto'); ok(!X.viva(e2).includes(R.a) && X.viva(e2).includes(R.b), 'ni la recibe'); X.limpiar(); }

    console.log('U5b y U15 · Cerca de medianoche y a las 3 AM');
    { const R = RUBROS.auto, eta = sql(`select coalesce(emergency_eta_min::text, 'null') from trade_settings where business_id = '${R.a}'`);
      try { sql(`update cities set timezone = '${aLas(23)}' where id = 'hzl'; update trade_settings set emergency_eta_min = 90 where business_id = '${R.a}'`); const e = await X.pedir('auto'), c = await X.tomada(R.a, e);
        ok(sql(`select ((arrive_by at time zone z.timezone)::date > (scheduled_at at time zone z.timezone)::date)::text from operations o join cities z on z.id = o.city_id where number = '${c}'`) === 'true', 'aceptada pasadas las 11 PM, promete para el día siguiente');
        // 25 dic · Solo el FINAL cortado a medianoche es el fallo: pedida en el minuto 59, la franja empieza de verdad a las 11:59 PM (CI 51799008402).
        const fin = sql(`select to_char(o.arrive_by at time zone z.timezone, 'FMHH12:MI AM') from operations o join cities z on z.id = o.city_id where number = '${c}'`), lee = async (p, u) => { await p.goto(B + u, { waitUntil: 'networkidle' }); return (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, ' '); };
        const suya = await lee(X.cl, `/cita/${c}`), delTaller = await lee(X.eq, `/panel/${R.a}/hoy?det=cita:${c}`);
        ok(suya.includes(`– ${fin}`) && delTaller.includes(`– ${fin}`) && !/– 11:59 PM/.test(suya + delTaller), `la persona y el taller leen la misma hora de llegada, la prometida (${fin}), no 11:59 PM`);
        ok((await X.cita(c, 'nollego')).ok === false, 'y no se da por tarde al cambiar el día'); await X.cita(c, 'cancelar'); X.limpiar();
        sql(`update cities set timezone = '${aLas(3)}' where id = 'hzl'`); const e3 = await X.pedir('auto'), c3 = await X.tomada(R.a, e3); await X.suelta(R.a, c3);
        ok(sql(`select count(*) from notifications where ref_id in ('${e3}', '${c3}') and tpl in ('biz_em', 'em_ok', 'em_otra') and (push_status = 'silencio' or sms_status = 'silencio')`) === '0' && X.avisosMios('em_otra', e3) === 1, 'a las 3 AM los avisos de la urgencia no se callan');
      } finally { sql(`update cities set timezone = '${HZL}' where id = 'hzl'; update trade_settings set emergency_eta_min = ${eta} where business_id = '${R.a}'`); X.limpiar(); } }

    console.log('U16 · Lo de otra persona no existe');
    { const e = await X.pedir('auto'), c = await X.tomada(RUBROS.auto.a, e); X.prometida(c, 30); const { llamar } = require('../lib/urgencia-base.cjs');
      const r = await llamar(X.eq, `/cita/${c}`, 'cita/[num]/acciones.ts', 'citaAccion', [c, 'nollego']); ok(r.ok === false && /no existe/.test(TXT(r)) && X.st(e) === 'taken', '«Buscar a otro» en la de otra persona'); }
    console.log(`urgencia-otra: ${cuantas()} ✓`);
  } finally { sql(`update cities set timezone = '${HZL}' where id = 'hzl'`); await X.fin(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
