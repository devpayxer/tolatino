// 24 dic (dinero) · El estimado o «Algo más» que el cliente no contesta (lib/estimado-silencio.ts), con el motor real y sin navegador, en Auto y en Hogar. El tiempo pasa moviendo hacia atrás lo que está escrito.
//   1. 4 h, 24 h y 48 h: recordatorio, recordatorio con la hora límite y, si nadie contesta, «no». De madrugada no sale nada ni vence nada.   2. Paga solo la visita o el diagnóstico, y el depósito que sobra vuelve al cerrar.
//   3. El recordatorio que no salió: el plazo no existe hasta que salga.   4. Contestar justo cuando vence, y dos barridos a la vez: gana uno.   5. Otra versión, retirarlo, y la pantalla que se quedó vieja.
//   6. «Algo más» con lo anterior aprobado y retenido.   7. Cancelar cada parte en cada estado, y pedir parar: el dinero no se mueve hasta que el equipo decida o el negocio termine.   8. Con una Ayuda o una disputa, el plazo no corre.   9. Una espera de hace meses.   10. Lo que ven las tres partes.
const L = require('../lib/llegada-base.cjs'), X = require('../lib/citas-negocio-base.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs'), { tarjeta } = require('../lib/negocio-nuevo.cjs');
const ENT = require('../lib/entorno.cjs');
const { sql, op, deOp, est, primero, avisos, aviso, eventos, salio, pago, ok, fin } = L;
X.persona = async (_b, n) => L.persona(n);
const igual = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) === JSON.stringify(b) ? m : `${m} → ${JSON.stringify(a)} y se esperaba ${JSON.stringify(b)}`);
(async () => {
  const S = await require('../lib/silencio-base.cjs')(null, 'esr'), { Ana, Dora, N, CF, DIA, NOCHE } = S, stub = { 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false } };
  const ES = cargarApp('apps/web/lib/estimado-silencio.ts', stub), E = cargarApp('apps/web/lib/estimados.ts', stub), CN = cargarApp('apps/web/lib/citas-negocio.ts', stub), V = cargarApp('apps/web/lib/citas.ts', stub), P = cargarApp('apps/web/lib/citas-panel.ts', stub), TX = cargarApp('apps/web/lib/admin-tx.ts', stub), CS = cargarApp('apps/web/lib/cita-silencio.ts', stub);
  try {
    const barre = (n, a = CF.AVISOS) => ES.barrerEstimadosSinRespuesta(a, n);
    /* Una cita que ya recibió su estimado de dos líneas ($50 y $20 en piezas). */
    const manda = (n, v = 1) => sql(`with e as (insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents) select id, city_id, ${v}, 'sent', 9000, 0, 0, total_cents, total_cents from operations where number = '${n}' returning id, operation_id)
      insert into estimate_lines (estimate_id, operation_id, sort, urgency, title, why, parts, parts_cents, labor_hours) select id, operation_id, x.i, 'now', jsonb_build_object('es', 'Arreglo ' || x.i, 'en', 'Repair ' || x.i), '{"es":"Hace falta","en":"Needed"}', '[]', x.c, 0 from e, (values (1, 5000), (2, 2000)) x(i, c)`);
    const cita = (k, o = {}) => { const n = S.cita(k, -120, { paso: 'est', ...o, det: { k: k === 'auto' ? 'diag' : 'visita', ...(o.det ?? {}) } }); if (!o.sin) manda(n); return n; };
    /* Pasan h horas: se corre todo lo escrito, también la marca del aviso, que lleva la hora límite en su llave. */
    const pasa = (n, h, conMarca = true) => { const id = op(n, 'id'), antes = op(n, `extract(epoch from (details #>> '{ee,hasta}')::timestamptz)::bigint`);
      sql(`update estimates set created_at = created_at - interval '${h} hours' where operation_id = ${id}`); sql(`update estimate_lines set created_at = created_at - interval '${h} hours', decided_at = decided_at - interval '${h} hours' where operation_id = ${id}`);
      sql(`update operations set details = jsonb_set(details, '{ee}', (select jsonb_object_agg(e.k, case when e.k = 'k' then e.v else to_jsonb((e.v #>> '{}')::timestamptz - interval '${h} hours') end) from jsonb_each(details->'ee') e(k, v))) where id = ${id} and details ? 'ee'`);
      if (antes && conMarca) sql(`insert into notif_once (key) select replace(key, ':${antes}:', ':' || (${antes} - ${Math.round(h * 3600)}) || ':') from notif_once where key like '%est_espera2:${id}:%:${antes}:%' on conflict do nothing`); };
    const lineas = (n) => sql(`select string_agg(coalesce(decision, '-'), ',' order by is_extra, sort) from estimate_lines where operation_id = ${deOp(n)}`), ver = (n) => sql(`select status || '|' || coalesce(visit_min::text, '-') from estimates where operation_id = ${deOp(n)} order by version desc limit 1`);
    const retenido = (n) => sql(`select coalesce(sum(amount_cents) filter (where status = 'held'), 0) || '|' || coalesce(sum(amount_cents) filter (where status = 'released'), 0) from payments where operation_id = ${deOp(n)} and kind <> 'deposit'`);
    const total = (n) => Number(sql(`select total from cita_total_final(${op(n, 'id')})`)), zona = (n, c) => sql(`update operations set city_id = '${c}' where number = '${n}'`);
    /* Hasta la víspera: los dos recordatorios ya salieron y faltan minutos o ya pasó. */
    const conPlazo = async (n) => { pasa(n, 5); await barre(n); pasa(n, 20); await barre(n); return n; };
    const vencida = async (n) => { await conPlazo(n); pasa(n, 26); return n; };

    const pm = tarjeta(sql(`select phone from users where id = '${Ana.id}'`).replace('+1', ''));
    console.log('1 · 4 h, 24 h y 48 h');
    for (const k of ['auto', 'hogar']) {
      const n = cita(k); pasa(n, 3); await barre(n); ok(avisos(n, 'est_espera') === 0, `${k}: a las 3 h, nada`);
      pasa(n, 1.5); zona(n, NOCHE); await barre(n); ok(avisos(n, 'est_espera') === 0, 'de madrugada no sale'); zona(n, DIA);
      await barre(n); await barre(n); ok(avisos(n, 'est_espera') === 1 && aviso(n, 'est_espera').includes(n), `a las 4 h, el recordatorio, una sola vez y con su número («${aviso(n, 'est_espera')}»)`);
      pasa(n, 10); await barre(n); ok(avisos(n, 'est_espera2') === 0 && est(n) === 'confirmed|est|', 'a las 14 h, nada más');
      pasa(n, 10); zona(n, NOCHE); await barre(n); ok(avisos(n, 'est_espera2') === 0, 'de madrugada tampoco sale el segundo'); zona(n, DIA);
      await barre(n); await barre(n); ok(avisos(n, 'est_espera2') === 1 && avisos(n, 'biz_est_espera2') === 1, 'a las 24 h, el de la hora límite, a las dos partes, una vez');
      const t = aviso(n, 'est_espera2'); ok(/antes del \d{1,2} (?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic) a (?:la 1|las (?:[2-9]|1[0-2]))(:\d\d)? [AP]M/.test(t) && /lo tomamos como que no/.test(t), `dice la hora («${t}»)`);
      const h = Number(op(n, `round(extract(epoch from (details #>> '{ee,hasta}')::timestamptz - now()) / 3600)`)), l = Number(op(n, `(select extract(hour from (details #>> '{ee,hasta}')::timestamptz at time zone c.timezone) from cities c where c.id = city_id)`));
      ok(h >= 23 && h <= 36 && l >= 9 && l <= 21, `quedan ${h} h y termina de día (${l}:00)`);
      pasa(n, h - 1); await barre(n); ok(est(n) === 'confirmed|est|', 'una hora antes, sigue esperando');
      pasa(n, 1.1); zona(n, NOCHE); await barre(n); ok(est(n) === 'confirmed|est|', 'vencido de madrugada, espera a que sea de día'); zona(n, DIA);
      await Promise.all([barre(n), barre(n), barre(n)]);
      igual([est(n), lineas(n), ver(n), eventos(n, 'ready')], ['confirmed|ready|', 'no,no', 'answered|true', 1], 'vencido: es «no» a todo, igual que «No hacer arreglos», y una sola vez con tres barridos juntos');
      ok(avisos(n, 'est_callo') === 1 && avisos(n, 'biz_est_callo') === 1, 'las dos partes lo saben, una vez'); ok(total(n) === 8900 && /Pagas solo (el diagnóstico|la visita): \$89/.test(aviso(n, 'est_callo')), `paga solo lo que aceptó al reservar («${aviso(n, 'est_callo')}»)`);
      ok(retenido(n) === '0|0' && op(n, `details ? 'ee'`) === 'f', 'no se retuvo nada y no queda plazo escrito');
    }

    console.log('2 · El depósito');
    { const n = await vencida(cita('hogar', { dep: 12000 })); await barre(n); ok(pago(n) === 'captured|0' && /Al cerrarse vuelven \$31 a tu tarjeta/.test(aviso(n, 'est_callo')), `lo dice antes de cerrar («${aviso(n, 'est_callo')}»)`);
      const r = await CF.citaPaso(N.hogar.id, n, 'entregado', Dora.id, undefined, null, { pago: 'cash' }); ok(r.ok, `el negocio la cierra (${r.msg?.es ?? 'ok'})`); igual([est(n), salio(n)], ['done|done|', '1|3100'], 'pagó la visita de $89 y volvieron $31'); }
    { const n = cita('hogar', { total: 0 }); await vencida(n); await barre(n); ok(total(n) === 0 && /No debes nada/.test(aviso(n, 'est_callo')), 'una visita sin costo no deja nada que pagar'); }

    console.log('3 · El recordatorio que no salió');
    { const n = cita('auto'), roto = { cliente: async () => { throw new Error('sin avisos'); }, negocio: async () => {} }, calla = { cliente: async () => {}, negocio: async () => {} };
      pasa(n, 5); await barre(n); pasa(n, 20);
      for (const a of [roto, calla]) { await barre(n, a).catch(() => {}); ok(op(n, `details #>> '{ee,p2}' is null`) === 't', 'sin la marca del aviso no hay plazo'); }
      pasa(n, 60); await barre(n, calla); ok(est(n) === 'confirmed|est|', 'días después, sin aviso, nada vence');
      await barre(n); const h = Number(op(n, `round(extract(epoch from (details #>> '{ee,hasta}')::timestamptz - now()) / 3600)`)); ok(avisos(n, 'est_espera2') === 1 && h >= 23 && est(n) === 'confirmed|est|', `cuando por fin sale, el plazo corre desde ahí (${h} h)`);
      pasa(n, h + 1, false); await barre(n); ok(est(n) === 'confirmed|est|', 'si la marca del aviso no está, no vence'); }

    console.log('4 · Contestar justo cuando vence');
    for (let i = 0; i < 3; i++) { const n = await vencida(cita(i % 2 ? 'hogar' : 'auto')), ids = sql(`select string_agg(id::text, ',') from estimate_lines where operation_id = ${deOp(n)}`).split(',');
      const [r] = await Promise.all([E.decidirEstimado(Ana.id, n, ids, pm, true, { v: 1 }), barre(n)]), e = est(n);
      ok(r.ok ? e === 'confirmed|work|' && lineas(n) === 'ok,ok' && avisos(n, 'est_callo') === 0 : e === 'confirmed|ready|' && lineas(n) === 'no,no' && avisos(n, 'est_callo') === 1, `gana uno solo (${r.ok ? 'el cliente' : 'el plazo'}): ${e} ${lineas(n)}`); }
    { const n = await vencida(cita('auto')); const r = await E.decidirEstimado(Ana.id, n, [], pm, true, { v: 1 }); await barre(n); ok(r.ok && est(n) === 'confirmed|ready|' && avisos(n, 'est_callo') === 0, `vencido pero sin barrer, todavía puede contestar él (${r.msg?.es ?? est(n)})`); }

    console.log('5 · Otra versión y retirarlo');
    { const n = await conPlazo(cita('auto')); pasa(n, 26); let r = await ES.retirarLoMandado(N.auto.id, n, Dora.id); ok(r.ok && est(n) === 'confirmed|in|' && ver(n).startsWith('superseded'), `el negocio retira el estimado (${r.msg?.es ?? 'ok'})`);
      ok(avisos(n, 'est_retiro') === 1, 'el cliente lo sabe'); await barre(n); ok(est(n) === 'confirmed|in|', 'y ya no vence nada'); r = await ES.retirarLoMandado(N.auto.id, n, Dora.id); ok(!r.ok, 'dos veces no');
      manda(n, 2); sql(`update operations set status_detail = 'est' where number = '${n}'`); await barre(n); ok(est(n) === 'confirmed|est|' && avisos(n, 'est_espera') === 1, 'la versión nueva empieza de cero');
      r = await E.decidirEstimado(Ana.id, n, [], pm, true, { v: 1 }); ok(!r.ok && /versión nueva/.test(r.msg.es) && est(n) === 'confirmed|est|', 'la pantalla que se quedó con la versión vieja no contesta la nueva');
      pasa(n, 5); await barre(n); ok(avisos(n, 'est_espera') === 2, 'y tiene sus propios recordatorios'); pasa(n, 20); await barre(n); pasa(n, 37); await barre(n); ok(est(n) === 'confirmed|ready|', 'y su propio plazo'); }

    console.log('6 · «Algo más» con lo anterior aprobado y retenido');
    sql(`insert into delivery_settings (business_id, pay_card) values ('${N.hogar.id}', true) on conflict (business_id) do update set pay_card = true`); 
    const extra = (n) => { sql(`insert into estimate_lines (estimate_id, operation_id, sort, urgency, title, why, parts, parts_cents, labor_hours, is_extra) select id, operation_id, 9, 'now', '{"es":"Válvula","en":"Valve"}', '{"es":"Gotea","en":"Leaks"}', '[]', 3000, 0, true from estimates where operation_id = ${deOp(n)} order by version desc limit 1`); sql(`update operations set status_detail = 'xtra' where number = '${n}'`); };
    const enXtra = async () => { const n = cita('hogar'), ids = sql(`select string_agg(id::text, ',') from estimate_lines where operation_id = ${deOp(n)}`).split(','); const r = await E.decidirEstimado(Ana.id, n, ids, pm, true, { v: 1 }); if (!r.ok) throw new Error('no aprobó: ' + JSON.stringify(r)); extra(n); return n; };
    { const n = await enXtra(), antes = retenido(n); ok(/^[1-9]\d*\|0$/.test(antes), `lo aprobado está retenido (${antes})`); await conPlazo(n); ok(avisos(n, 'xtra_espera') === 1 && avisos(n, 'est_espera') === 0 && avisos(n, 'xtra_espera2') === 1 && /algo más/.test(aviso(n, 'xtra_espera')) && aviso(n, 'xtra_espera').includes(n), `sus recordatorios hablan de «Algo más» («${aviso(n, 'xtra_espera')}»)`);
      pasa(n, 37); await Promise.all([barre(n), barre(n)]); igual([est(n), lineas(n), retenido(n), eventos(n, 'extra_no')], ['confirmed|work|', 'ok,ok,no', antes, 1], 'vencido: «no» a lo nuevo, lo aprobado sigue igual y retenido, y el trabajo sigue');
      ok(avisos(n, 'xtra_callo') === 1 && avisos(n, 'biz_xtra_callo') === 1, 'las dos partes lo saben');
      extra(n); await barre(n); const r = await E.decidirExtra(Ana.id, n, false, null, { linea: '1' }); ok(!r.ok && est(n) === 'confirmed|xtra|', 'otro «Algo más» empieza de cero, y una pantalla vieja no lo contesta');
      const q = await ES.retirarLoMandado(N.hogar.id, n, Dora.id); ok(q.ok && est(n) === 'confirmed|work|' && retenido(n) === antes, 'el negocio lo retira y sigue con lo aprobado'); }

    console.log('7 · Cancelar cada parte');
    for (const k of ['auto', 'hogar']) {
      let n = await conPlazo(cita(k, { dep: 2000 })); let r = await CN.cancelarCitaNegocio(N[k].id, n, 'no tenemos la pieza', Dora.id, true);
      ok(r.ok, `${k}, estimado sin contestar: el negocio cancela (${r.msg?.es ?? 'ok'})`); igual([est(n).slice(0, 9), salio(n)], ['cancelled', '1|2000'], 'y el depósito vuelve entero'); await barre(n); ok(est(n).startsWith('cancelled'), 'el plazo ya no la toca');
      n = await conPlazo(cita(k, { dep: 2000 })); r = await E.decidirEstimado(Ana.id, n, [], pm, true, { v: 1 }); ok(r.ok && est(n) === 'confirmed|ready|' && salio(n) === '0|0' && total(n) === 8900, `el cliente sale con «No hacer arreglos»: paga solo la visita o el diagnóstico (${r.msg?.es ?? est(n) + ' ' + salio(n) + ' ' + total(n)})`);
      n = cita(k); sql(`update estimate_lines set decision = 'ok', decided_at = now() where operation_id = ${deOp(n)}`); sql(`update estimates set status = 'answered', answered_at = now() where operation_id = ${deOp(n)}`);
      for (const p of ['work', 'xtra']) { sql(`update operations set status_detail = '${p}' where number = '${n}'`); r = await CN.cancelarCitaNegocio(N[k].id, n, 'ya no puedo seguir', Dora.id, true); ok(!r.ok && est(n) === `confirmed|${p}|`, `con trabajo aprobado (${p}) no cancela solo: «${r.msg?.es}»`); }
      r = await ES.pedirPararAlEquipo(N[k].id, n, 'no', Dora.id); ok(!r.ok, 'para pedir que pare hay que decir por qué');
      r = await ES.pedirPararAlEquipo(N[k].id, n, 'La pieza ya no se fabrica y no puedo terminar', Dora.id); ok(r.ok && est(n) === 'confirmed|xtra|' && S.alerta(n).startsWith('1|') && avisos(n, 'cita_equipo_pide') === 1, `lo decide el equipo, con su alerta, y el cliente lo sabe (${r.msg?.es ?? S.alerta(n)})`);
      r = await ES.pedirPararAlEquipo(N[k].id, n, 'La pieza ya no se fabrica y no puedo terminar', Dora.id); ok(!r.ok && /ya la revisa/.test(r.msg.es), 'una sola vez'); }

    console.log('7b · Pedir parar frena el dinero');
    { const POR = 'La pieza ya no se fabrica y no puedo terminar', H = N.hogar.id, reviso = /está revisando esta cita/, mas = { urg: 'now', t: 'Otra cosa', why: 'Hace falta', piezas: [{ n: 'Pieza', cents: 1000 }], horas: 0, foto: '00000000-0000-4000-8000-000000000001' };
      const parada = async (n) => { await CS.pasarAlEquipo(CF.AVISOS, n); return `${S.alerta(n)}|${(await V.citaVista(Ana.id, n)).parar}|${(await P.citaPanel(H, n, Dora.id)).parar}`; };
      let n = await enXtra(), antes = retenido(n), r = await ES.pedirPararAlEquipo(H, n, POR, Dora.id); ok(r.ok && avisos(n, 'cita_equipo_pide') === 1 && /no se retiene nada nuevo/.test(aviso(n, 'cita_equipo_pide')), `el cliente lo sabe («${aviso(n, 'cita_equipo_pide')}»)`);
      ok(sql(`select count(*) from notif_once where key like 'cita_equipo_pide:${op(n, 'id')}:' || extract(epoch from '${op(n, `details #>> '{sm,eq}'`)}'::timestamptz)::bigint || ':%'`) === '1', 'su aviso lleva la llave de esa vez');
      r = await E.decidirExtra(Ana.id, n, true, pm); ok(!r.ok && reviso.test(r.msg.es) && est(n) === 'confirmed|xtra|' && lineas(n) === 'ok,ok,-' && retenido(n) === antes, `el cliente dice que sí: no se retiene nada (${r.msg?.es ?? 'pasó'} · ${retenido(n)})`);
      r = await ES.retirarLoMandado(H, n, Dora.id); ok(!r.ok && reviso.test(r.msg.es) && est(n) === 'confirmed|xtra|', `el negocio no lo retira (${r.msg?.es ?? 'pasó'})`); igual(await parada(n), '1||true|true', 'la conserva el equipo');
      r = await E.decidirExtra(Ana.id, n, false, null); ok(r.ok && est(n) === 'confirmed|work|' && retenido(n) === antes, 'un «no» no mueve dinero'); igual(await parada(n), '1||true|true', 'y la sigue teniendo el equipo');
      r = await E.pedirExtra(H, n, Dora.id, mas); ok(!r.ok && reviso.test(r.msg.es) && est(n) === 'confirmed|work|', `pidió parar: no pregunta por algo más (${r.msg?.es ?? 'pasó'})`);
      r = await CF.citaPaso(H, n, 'listo', Dora.id); ok(r.ok && est(n) === 'confirmed|ready|' && op(n, `details #>> '{sm,pide}' is null`) === 't', `si al final lo termina, la suelta (${r.msg?.es ?? 'ok'})`); igual(await parada(n), '1|resuelta_sola|false|false', 'y su alerta se cierra sola');
      n = await enXtra(); antes = retenido(n); await ES.pedirPararAlEquipo(H, n, POR, Dora.id); r = await CF.citaPaso(H, n, 'listo', Dora.id); ok(r.ok && est(n) === 'confirmed|ready|' && lineas(n) === 'ok,ok,no' && retenido(n) === antes, `con «Algo más» esperando también puede terminarlo, solo con lo aprobado (${r.msg?.es ?? lineas(n)})`);
      n = await enXtra(); r = await CF.citaPaso(H, n, 'listo', Dora.id); ok(!r.ok && est(n) === 'confirmed|xtra|', 'sin haber pedido parar, no: espera al cliente');
      n = await enXtra(); antes = retenido(n); sql(`update operations set details = jsonb_set(details, '{sm}', jsonb_build_object('eq', now(), 'ep', 'xtra')) where number = '${n}'`); r = await ES.pedirPararAlEquipo(H, n, POR, Dora.id); const s = await E.decidirExtra(Ana.id, n, true, pm); ok(r.ok && !s.ok && retenido(n) === antes, `si el equipo ya la tenía por atascada, pedir parar también frena (${r.msg?.es ?? s.msg?.es})`);
      for (const [de, cuando] of [['de hace 90 días', "now() - interval '90 days'"], ['de mañana, con el carro ya en el taller', "now() + interval '1 day'"]]) { n = cita('auto'); sql(`update estimate_lines set decision = 'ok', decided_at = now() where operation_id = ${deOp(n)}`); sql(`update estimates set status = 'answered', answered_at = now() where operation_id = ${deOp(n)}`); sql(`update operations set status_detail = 'work', scheduled_at = ${cuando} where number = '${n}'`);
        r = await ES.pedirPararAlEquipo(N.auto.id, n, POR, Dora.id); ok(r.ok && S.alerta(n).startsWith('1|') && avisos(n, 'cita_equipo_pide') === 1, `una cita ${de} también tiene su alerta (${S.alerta(n)})`);
        sql(`insert into money_alert_notes (alert_id, action, note, staff_id) select id, 'resuelta', 'Prueba: hablamos con los dos', '${Dora.id}' from money_alerts where kind = 'visit_stuck' and subject_id = 'cita:' || ${deOp(n)}`); await S.barre(); ok(est(n) === 'expired|sinmarcar|', `y se cierra cuando el equipo la resuelve (${est(n)})`); } }

    console.log('8 · Con algo por resolver');
    { const n = await vencida(cita('hogar')), { Client } = require(require.resolve('pg', { paths: [ENT.RAIZ + '/apps/web'] })), C = new Client({ connectionString: ENT.DBURL }); await C.connect(); // la Ayuda entra mientras el plazo espera el candado de la cita
      try { await C.query('begin'); await C.query('select 1 from operations where number = $1 for update', [n]); await C.query(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status) select 'H-' || nextval('help_request_number_seq'), id, business_id, city_id, user_id, 'medias', 'devolver', 'Prueba del silencio.', 'open' from operations where number = $1`, [n]);
        const espera = () => Number(sql(`select count(*) from pg_stat_activity where wait_event_type = 'Lock' and query like 'select w.k from%'`)), va = barre(n); let hay = 0; for (let i = 0; i < 40 && !hay; i++) { await new Promise((z) => setTimeout(z, 500)); hay = espera(); } await C.query('commit'); await va; ok(hay >= 1 && est(n) === 'confirmed|est|' && lineas(n) === '-,-', `una Ayuda que entra justo antes gana al plazo (${hay} esperando, ${est(n)})`); } finally { await C.end(); } }
    for (const que of ['una Ayuda abierta', 'una disputa abierta']) { const n = await vencida(cita('hogar', { dep: 2000 })); S.pon[que](n); await barre(n); ok(est(n) === 'confirmed|est|' && op(n, `details #>> '{ee,hasta}' is null`) === 't', `con ${que} no vence, y el plazo queda en pausa`);
      sql(`update help_requests set status = 'resolved' where operation_id = ${deOp(n)}`); sql(`update disputes set status = 'won' where operation_id = ${deOp(n)}`); const vuelve = X.configurar('est_silencio_h', 50); try { await barre(n); } finally { vuelve(); } ok(est(n) === 'confirmed|est|' && avisos(n, 'est_espera2') === 2 && op(n, `(details #>> '{ee,hasta}')::timestamptz > now() + interval '20 hours'`) === 't', 'resuelto, otro recordatorio con otra hora'); }
    { const n = await conPlazo(cita('hogar')); S.pasa(n, 80); await CS.pasarAlEquipo(CF.AVISOS, n); ok(S.alerta(n).startsWith('0|'), 'mientras corre el plazo, el equipo no la toma por atascada'); }

    console.log('9 · Una espera de hace meses');
    { const n = cita('auto'); pasa(n, 24 * 90); await barre(n); await barre(n); ok(avisos(n, 'est_espera') === 1 && avisos(n, 'est_espera2') === 0 && est(n) === 'confirmed|est|', 'primero el recordatorio, y nada más el mismo día'); pasa(n, 5); await barre(n); const h = Number(op(n, `round(extract(epoch from (details #>> '{ee,hasta}')::timestamptz - now()) / 3600)`)); ok(h >= 23 && est(n) === 'confirmed|est|', `después el de la hora límite, con ${h} h por delante`); }

    console.log('10 · Lo que ven');
    { const n = await conPlazo(cita('auto')), v = (await V.citaVista(Ana.id, n)).esperaEst, p = (await P.citaPanel(N.auto.id, n, Dora.id)).esperaEst, a = sql(`select ${ES.ESPERA_EST_SQL("(select ci.timezone from cities ci where ci.id = o.city_id)")} from operations o where o.number = '${n}'`);
      ok(v && v.firme && !v.pausa && !v.extra && JSON.stringify(v) === JSON.stringify(p) && JSON.stringify(JSON.parse(a)) === JSON.stringify(v), `el cliente, el negocio y el Super Admin leen la misma hora (${JSON.stringify(v?.hasta)})`); void TX; }
  } catch (e) { ok(false, 'EXCEPCIÓN ' + (e.stack || e)); }
  finally { S.quitaCiudades(); }
  fin('✓ el estimado sin respuesta');
})();
