// 24 dic · Super Admin › Transacciones › «Devolver» en una cita: lo que propone la pantalla es lo que deja el servidor, con las acciones reales, el simulador de pagos y el navegador.
//   1 precio aprobado sin depósito: sale el botón, se devuelve una parte y después lo que queda · 2 con depósito: propone lo que queda de toda la cita · 3 en camino ·
//   7 a 13 · Auto y Hogar, con todos sus cobros, desde Transacciones, la cola de Ayuda y Soporte: en varias veces, a la vez dos personas, una disputa en uno de sus cobros, una parte rechazada, la Ayuda del negocio a la vez.
//   4 nunca más de lo cobrado y dos toques no devuelven dos veces · 5 una disputa del banco en cualquiera de sus cobros frena · 6 un rol sin permiso.
// Teléfono y computadora. Datos propios. Uso: node pruebas/e2e/tx-devolver-queda.cjs (base y app arriba). Escribe un ✓ por comprobación.
const { chromium } = require('playwright'); const { randomUUID } = require('crypto'); const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs'); const { tarjeta } = require('../lib/negocio-nuevo.cjs');
const { sql, ok, bien, malo, accion, idDe, deOp, salio, B, ENT } = X;
const OUT = ENT.rec('capturas') + '/'; fs.mkdirSync(OUT, { recursive: true });
const L = (cents) => ({ urg: 'soon', t: 'Trabajo TD', why: 'Lo pide la revisión.', piezas: [{ n: 'Pieza', cents }], horas: 0, foto: null }); // más 6 % de la pieza
const linea = (num) => sql(`select l.id from estimate_lines l join estimates e on e.id = l.estimate_id where l.operation_id = ${deOp(num)} and not l.is_extra and e.status <> 'superseded' order by l.id desc limit 1`);
const libro = (num) => sql(`select coalesce(string_agg(kind || ':' || status || ':' || amount_cents || ':' || refunded_cents, ',' order by id), '-') from payments where operation_id = ${deOp(num)} and status in ('captured', 'partially_refunded', 'refunded')`);
const auditadas = (num) => Number(sql(`select count(*) from audit_entries where action = 'transacciones.devolver' and target_id = ${deOp(num)}::text`));
const limpio = (t) => t.replace(/\s+/g, ' ').trim();

(async () => {
  const br = await chromium.launch(), errores = []; let rolId = null, evaId = null;
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), Luz = await X.persona(br, 'Luz'), Eva = await X.persona(br, 'Eva'), pm = tarjeta(Ana.tel);
    sql(`insert into staff_members (user_id, role, cities) values ('${Eva.id}', 'admin', '{}')`); sql(`insert into staff_mfa_pruebas (phone, note) values ('+1${Eva.tel}', 'tx-devolver-queda') on conflict do nothing`); evaId = Eva.id; await Eva.p.goto(B + '/admin/transacciones');
    const N = X.negocio('NEG-HOGAR', 'tdhogar', Dora); sql(`insert into delivery_settings (business_id, pay_card) values ('${N.id}', true) on conflict (business_id) do update set pay_card = true`);
    const S = X.servicio(N.id, 'pres', 0);
    const PASO = idDe('citaResponder', 'acciones-citas'), MANDAR = idDe('estimadoMandar', 'acciones-estimado'), DECIDIR = idDe('estimadoDecidir', 'cita/[num]/acciones'), DEV = idDe('devolverTx', 'acciones-tx'), DISP = idDe('disputaSimular', 'acciones-tx');
    const pc = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), tel = await (await br.newContext(X.TEL)).newPage();
    for (const p of [pc, tel]) { await X.entrar(p, '5705550199'); p.on('pageerror', (e) => errores.push(e.message)); }
    await Ana.p.goto(B + '/'); await Dora.p.goto(B + `/panel/${N.id}/hoy`);
    /* Una cita cerrada con su precio aprobado cobrado a la tarjeta: $106 más, con o sin depósito. */
    const cobrada = async (dep) => {
      const num = X.cita(N.id, Ana, 'hogar', -60, { total: 0, paso: 'in', svc: S, dep, det: { k: 'pres' } });
      bien(await accion(Dora.p, MANDAR, [N.id, num, [L(dep ? 15000 : 10000)]]), 'mandar'); bien(await accion(Ana.p, DECIDIR, [num, [linea(num)], pm]), 'aprobar');
      for (const p of ['listo', 'entregado']) bien(await accion(Dora.p, PASO, [N.id, num, p, null, null]), p);
      return num;
    };
    const fila = async (p, num) => { await p.goto(B + `/admin/transacciones?q=${num}`); await p.getByText(num).filter({ visible: true }).first().waitFor({ timeout: 20000 }); await p.waitForTimeout(500); return limpio(await p.locator('body').innerText()); };
    const boton = (p) => p.getByRole('button', { name: 'Devolver', exact: true }).filter({ visible: true });
    const monto = (p) => p.locator('input').evaluateAll((L) => L.filter((x) => x.offsetParent && /^\d+\.\d\d$/.test(x.value)).map((x) => x.value).join());
    const abrir = async (p, num) => { await fila(p, num); await boton(p).first().click(); await p.getByText(`Devolver dinero · cita ${num}`).filter({ visible: true }).first().waitFor({ timeout: 15000 }); return limpio(await p.locator('body').innerText()); };
    const visto = (num) => Number(sql(`select coalesce(sum(refunded_cents), 0) from payments where operation_id = ${deOp(num)}`)); // S-65 · lo devuelto que decía la pantalla
    const directo = (p, num, m, k = randomUUID()) => accion(p, DEV, [num, m, 'No se hizo como se acordó.', k, visto(num)]);

    console.log('1 · Precio aprobado, sin depósito');
    const a = await cobrada(0); ok(libro(a) === 'estimate:captured:10600:0', `se cobró $106 y no hubo depósito (${libro(a)})`);
    let t = await fila(pc, a); ok((await boton(pc).count()) === 1 && /se puede devolver hasta \$106\.00/.test(t), 'la fila dice lo que se puede devolver y trae «Devolver»');
    ok(/En citas, la tarjeta cubre lo que se cobra en la app: el depósito, la visita, el estimado aprobado/.test(t), 'arriba dice qué cubre la tarjeta en una cita');
    t = await abrir(pc, a); ok(/Hasta \$106\.00: \$106\.00 cobrados en la app en toda la cita\. Vuelve/.test(t) && (await monto(pc)) === '106.00', 'la hoja propone $106.00'); await pc.screenshot({ path: OUT + 'tx-devolver-computadora.png', fullPage: true });
    await pc.locator('input').filter({ visible: true }).first().fill('40'); await pc.getByText('El trabajo no se hizo como se acordó.').filter({ visible: true }).first().click();
    await boton(pc).last().dblclick(); await pc.getByText(/Devueltos \$40\.00/).first().waitFor({ timeout: 20000 });
    ok(salio(a) === '1|4000' && libro(a) === 'estimate:partially_refunded:10600:4000' && auditadas(a) === 1, `una parte, con doble toque en el botón: salió una vez (${salio(a)})`);
    // HGR-63 · La comisión de la fila es la que queda: baja con lo devuelto, igual que en el panel del negocio.
    { const [fee, svc, amt] = sql(`select fee_cents || '|' || coalesce(service_cents, 0) || '|' || amount_cents from payments where operation_id = ${deOp(a)} and status = 'partially_refunded'`).split('|').map(Number), toca = Math.trunc(fee * (amt - 4000) / amt) - Math.trunc(svc * (amt - 4000) / amt), usd = (n) => `$${(n / 100).toFixed(2)}`;
      ok(fee > 0 && toca < fee - svc, `antes era ${usd(fee - svc)} y ahora toca ${usd(toca)}`);
      for (const [p, n] of [[pc, 'computadora'], [tel, 'telefono']]) { t = await fila(p, a); ok(t.includes(`comisión ${usd(toca)}`) && !t.includes(`comisión ${usd(fee - svc)}`), `${n}: la fila dice comisión ${usd(toca)}`); await p.screenshot({ path: OUT + `tx-comision-${n}.png` }); }
      for (const p of [pc, tel]) { await p.goto(B + `/admin/negocios/${N.id}?tab=din`); await p.waitForTimeout(1500); const td = limpio(await p.locator('body').innerText()); ok(td.includes(usd(toca)) && !td.includes(usd(fee - svc)), 'Negocios › Dinero, la misma'); }
      await Dora.p.goto(B + `/panel/${N.id}/cobros`); await Dora.p.waitForTimeout(1500); const td = limpio(await Dora.p.locator('body').innerText()); ok(td.includes(usd(toca)), `el panel del negocio dice la misma: ${usd(toca)}`); await Dora.p.goto(B + `/panel/${N.id}/hoy`); }
    t = await fila(tel, a); ok(/\$40\.00 de \$106\.00/.test(t), 'la fila dice $40 de $106'); t = await abrir(tel, a); ok(/Hasta \$66\.00: \$106\.00 cobrados en la app en toda la cita, menos \$40\.00 ya devueltos\./.test(t) && (await monto(tel)) === '66.00', 'en el teléfono, la hoja ya enseña lo que queda: $66.00'); await tel.screenshot({ path: OUT + 'tx-devolver-telefono.png', fullPage: true });
    malo(await directo(pc, a, '66.01'), /hasta \$66/, 'un centavo de más, no'); ok(salio(a) === '1|4000', 'y no salió nada');
    bien(await directo(pc, a, '66.00'), 'el resto'); ok(salio(a) === '2|10600' && libro(a) === 'estimate:refunded:10600:10600', 'lo que quedaba: devuelto entero');
    t = await fila(pc, a); ok((await boton(pc).count()) === 0 && /DEVUELTO \$106\.00/i.test(t) && !/devuelto en parte/i.test(t), 'ya no sale «Devolver» y la fila lo dice'); malo(await directo(pc, a, '1'), /./, 'ni un dólar más');

    console.log('2 · Con depósito: lo que queda de toda la cita');
    const b = await cobrada(5000); ok(libro(b) === 'deposit:captured:5000:0,estimate:captured:10900:0', `depósito de $50 y $109 al cerrar (${libro(b)})`);
    t = await abrir(pc, b); ok(/Hasta \$159\.00: \$159\.00 cobrados/.test(t) && (await monto(pc)) === '159.00', 'propone $159.00, no el depósito');
    bien(await directo(pc, b, '20'), 'una parte'); t = await abrir(tel, b); ok(/Hasta \$139\.00: \$159\.00 cobrados en la app en toda la cita, menos \$20\.00 ya devueltos/.test(t) && (await monto(tel)) === '139.00', 'después de $20, propone $139.00');

    console.log('3 · Una devolución en camino');
    const PEND = `td-${randomUUID()}`; sql(`insert into refunds (payment_id, amount_cents, status, idem_key, initiated_by, reason, sent_at, last_sent_at, created_at) select id, 1000, 'pending', '${PEND}', 'admin', 'prueba', now() + interval '1 hour', now() + interval '1 hour', now() + interval '1 hour' from payments where operation_id = ${deOp(b)} and kind = 'deposit'`);
    t = await fila(pc, b); ok((await boton(pc).count()) === 0 && /\$20\.00 de \$159\.00/.test(t) && /devolución en camino \$10\.00 · cuando termine se puede devolver hasta \$129\.00/i.test(t), 'con una en camino no sale «Devolver»: la fila dice cuánto va, aparte de lo que ya volvió, y hasta cuánto se podrá'); malo(await directo(pc, b, '129'), /./, 'y el servidor tampoco la hace: espera a esa'); malo(await directo(pc, b, '129.01'), /hasta \$129/, 'y el servidor pone el mismo tope');
    sql(`delete from refunds where idem_key = '${PEND}'`);

    console.log('4 · Dos toques y dos personas');
    const k = randomUUID(), antes = salio(b).split('|').map(Number); await Promise.all([1, 2, 3].map(() => directo(pc, b, '9', k)));
    let d = salio(b).split('|').map(Number); ok(d[1] === antes[1] + 900, `tres toques con la misma hoja: $9 una vez (${salio(b)})`);
    const R = await Promise.all([directo(pc, b, '130'), directo(tel, b, '130')]); d = salio(b).split('|').map(Number);
    ok(d[1] <= 15900, `dos personas devuelven todo a la vez: nunca más de lo cobrado (${salio(b)}, ${JSON.stringify(R)})`);

    console.log('5 · Una disputa del banco');
    const c = await cobrada(5000), pid = sql(`select id from payments where operation_id = ${deOp(c)} and kind = 'estimate'`);
    bien(await accion(pc, DISP, [pid, 'product_not_received', 'Prueba de disputa.']), 'disputa del cobro que no es el depósito');
    { const st = 'needs_response'; t = await fila(pc, c); ok((await boton(pc).count()) === 0 && /con una disputa del banco no se devuelve desde aquí: mírala en Disputas/.test(t), `${st}: la fila lo dice y no sale «Devolver»`); malo(await directo(pc, c, '5'), /disputa/, `${st}: el servidor tampoco`); }
    ok(salio(c) === '0|0', 'no salió nada');
    sql(`update disputes set status = 'lost' where payment_id = ${pid}`); t = await abrir(pc, c); ok(/Hasta \$50\.00: \$159\.00 cobrados en la app en toda la cita, menos \$109\.00 que ya devolvió el banco/.test(t) && (await monto(pc)) === '50.00', 'perdida: queda solo el otro cobro'); malo(await directo(pc, c, '50.01'), /./, 'perdida: ni un centavo más');
    const c2 = await cobrada(5000), pid2 = sql(`select id from payments where operation_id = ${deOp(c2)} and kind = 'estimate'`); bien(await accion(pc, DISP, [pid2, 'product_not_received', 'Prueba de disputa.']), 'otra disputa');
    sql(`update disputes set status = 'won' where payment_id = ${pid2}`); await fila(pc, c2); ok((await boton(pc).count()) === 1, 'ganada: vuelve a salir');

    /* Citas ya terminadas con sus cobros en el libro y en el simulador. */
    const T = X.negocio('NEG-AUTO', 'tdauto', Dora), SA = X.servicio(T.id, 'diag', 0);
    const con = (rubro, L) => {
      const n = rubro === 'auto' ? T : N, dep = (L.find(([k]) => k === 'deposit') ?? [])[1] ?? 0, num = X.cita(n.id, Ana, rubro, -180, { status: 'done', svc: rubro === 'auto' ? SA : S, dep, total: L.reduce((s, x) => s + x[1], 0) });
      for (const [k, m] of L.filter(([k]) => k !== 'deposit')) {
        const pi = `pi_sim_td_${randomUUID().slice(0, 12)}`; sql(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ('${pi}', ${m}, 'acct_sim_${n.id}', 'succeeded', ${m}, 'pm_sim_visa_4242')`);
        sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated) select id, user_id, business_id, city_id, '${k}', 'card', '${pi}', ${m}, ${m}, 0, 'captured', 'visa', '4242', now(), now(), true from operations where number = '${num}'`);
      }
      return num;
    };
    const SOP = idDe('decidirSop', 'acciones-colas'), TK = idDe('sopDevolver', 'acciones-soporte'); let serie = Number(String(Date.now()).slice(-8));
    const enCola = (num) => { const h = sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, status) select 'H-TD${++serie}', id, business_id, city_id, user_id, 'cobro', 'devolver', 'escalated' from operations where number = '${num}' returning id`).split('\n')[0]; return { h, q: sql(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) select 'sop', 'help_request', '${h}', business_id, city_id from operations where number = '${num}' returning id`).split('\n')[0] }; };
    const enSoporte = (num) => { const tk = `TK-7${++serie}`; sql(`insert into support_cases (number, user_id, business_id, city_id, topic, operation_id, sla_due_at) select '${tk}', user_id, business_id, city_id, 'pago', id, now() + interval '1 day' from operations where number = '${num}'`); return tk; };
    const cola = (p, q, m) => accion(p, SOP, [q, 'Tienes razón, te lo devolvemos.', m, randomUUID(), null, null, sql(`select extract(epoch from h.updated_at)::text as v from help_requests h join queue_items q on h.id::text = q.subject_id where q.id = ${q}`)]), soporte = (p, tk, m, k = randomUUID()) => accion(p, TK, [tk, m, k, 'Tienes razón, te lo devolvemos.', null]);
    const llaves = (num) => sql(`select string_agg(substr(s.id, 8), ',' order by s.id) from sim_refunds s join payments p on p.stripe_payment_intent = s.payment_intent where p.kind = 'deposit' and p.operation_id = ${deOp(num)}`), llaveDos = (num, idem) => `${idem}-p${sql(`select id from payments where kind = 'deposit' and operation_id = ${deOp(num)}`)}-r1`;
    const dicho = (tk) => sql(`select vars->>'monto' from support_messages m join support_cases c on c.id = m.case_id where c.number = '${tk}' and sys_key = 'devuelto' order by m.id desc limit 1`);
    const caso = (tk) => sql(`select status || ':' || refunded_cents from support_cases where number = '${tk}'`), ayuda = (h) => sql(`select status || ':' || refunded_cents from help_requests where id = ${h}`);

    for (const rubro of ['auto', 'hogar']) {
      console.log(`7 · ${rubro}: sin depósito`);
      for (const [L, m] of [[[['estimate', 132500]], '1,325.00'], [[['extra', 13980]], '139.80']]) { const n = con(rubro, L); t = await fila(pc, n); ok((await boton(pc).count()) === 1 && t.includes(`se puede devolver hasta $${m}`), `solo ${L[0][0]}: sale «Devolver» hasta $${m}`); }
      console.log(`8 · ${rubro}: depósito devuelto y otro cobro vivo`);
      const e = con(rubro, [['deposit', 2500], ['estimate', 29300]]); bien(await accion(pc, DEV, [e, '293', 'Primero el estimado.', randomUUID(), 0]), '$293'); t = await fila(pc, e); ok((await boton(pc).count()) === 1 && /\$293\.00 de \$318\.00/.test(t), 'queda el depósito: sale «Devolver» y la fila dice $293 de $318'); bien(await directo(pc, e, '25'), 'los $25'); ok(salio(e) === '2|31800', 'todo devuelto en dos veces');
      const f = con(rubro, [['deposit', 2500], ['estimate', 29300]]); sql(`update payments set status = 'refunded', refunded_cents = amount_cents where kind = 'deposit' and operation_id = ${deOp(f)}`); t = await fila(pc, f); ok((await boton(pc).count()) === 1 && /hasta \$293\.00/.test(t), 'depósito devuelto entero: sale «Devolver» hasta $293');

      console.log(`9 · ${rubro}: depósito, estimado y algo más, desde los tres sitios`);
      const TRES = [['deposit', 2500], ['estimate', 29300], ['extra', 13980]], g = con(rubro, TRES), q1 = enCola(g), k1 = enSoporte(g); // $457.80
      await pc.goto(B + `/admin/colas?cola=sop&caso=${q1.q}`); await pc.getByText('$457.80', { exact: false }).filter({ visible: true }).first().waitFor({ timeout: 20000 }); t = limpio(await pc.locator('body').innerText()); ok(/\$457\.80 \(lo que queda de lo cobrado en la app en toda la cita\)/i.test(t), 'la cola dice lo que queda de todos los cobros'); await pc.screenshot({ path: OUT + `tx-devolver-cola-${rubro}.png` });
      await tel.goto(B + `/admin/soporte?caso=${k1}`); await tel.getByText('$457.80', { exact: false }).filter({ visible: true }).first().waitFor({ timeout: 20000 }); ok(/COBRADO \$457\.80/i.test(limpio(await tel.locator('body').innerText())), 'Soporte enseña lo cobrado en total'); await tel.screenshot({ path: OUT + `tx-devolver-soporte-${rubro}.png` });
      malo(await cola(pc, q1.q, '457.81'), /hasta \$457\.80/, 'cola: un centavo de más, no'); malo(await soporte(pc, k1, '457.81'), /hasta \$457\.80/, 'Soporte: un centavo de más, no'); ok(salio(g) === '0|0', 'y no salió nada');
      bien(await cola(pc, q1.q, '318'), 'cola $318'); ok(salio(g) === '2|31800' && ayuda(q1.h) === 'resolved:31800', `la cola devolvió $318 entre dos cobros y sumó el caso (${salio(g)}, ${ayuda(q1.h)})`);
      malo(await soporte(pc, k1, '139.81'), /hasta \$139\.80/, 'Soporte: el tope es lo que queda'); bien(await soporte(pc, k1, '139.80'), 'Soporte $139.80'); ok(salio(g).split('|')[1] === '45780' && /^resolved:13980$/.test(caso(k1)), `Soporte devolvió el resto y cerró el caso (${salio(g)}, ${caso(k1)})`);
      malo(await directo(pc, g, '1'), /./, 'Transacciones: ya no queda nada'); ok(sql(`select count(*) from payments where refunded_cents > amount_cents and operation_id = ${deOp(g)}`) === '0', 'ningún cobro pasó de lo suyo');
      const g2 = con(rubro, TRES), k2 = enSoporte(g2), K = sql(`insert into action_keys (user_id, kind, subject) select id, 'devolucion_caso', '${k2}' from users where phone like '%5705550199' returning id`).split('\n')[0]; ok(/^[0-9a-f-]{36}$/.test(K), 'la hoja de Soporte trae su llave del servidor'); bien(await soporte(pc, k2, '457.80', K), 'todo por Soporte'); ok(salio(g2) === '3|45780' && caso(k2) === 'resolved:45780' && sql(`select count(*) from support_messages m join support_cases c on c.id = m.case_id where c.number = '${k2}' and m.sender = 'staff' and not m.internal`) === '1', `tres cobros en un caso: tres partes y una sola respuesta (${salio(g2)}, ${caso(k2)})`);
      await soporte(pc, k2, '457.80', K); ok(salio(g2) === '3|45780', 'la misma hoja otra vez: nada más'); ok(sql(`select status || ':' || amount_cents from action_keys where id = '${K}'`) === 'done:45780', 'la llave queda usada, con el total que se mandó'); malo(await soporte(pc, k2, '100', K), /ya se devolvieron \$457\.80/, 'la misma hoja con otro monto: no, y dice lo que ya salió');

      console.log(`10 · ${rubro}: dos personas a la vez, en sitios distintos`);
      for (const [que, x, y] of [...Array(4).fill(['Transacciones y cola', (n) => directo(pc, n, '457.80'), (n, q) => cola(Eva.p, q, '457.80')]), ['cola y Soporte', (n, q) => cola(pc, q, '300'), (n, q, tk) => soporte(Eva.p, tk, '300')], ['Transacciones y Soporte', (n) => directo(pc, n, '300'), (n, q, tk) => soporte(Eva.p, tk, '300')]]) {
        const n = con(rubro, TRES), { q } = enCola(n), tk = enSoporte(n), r = await Promise.all([x(n, q, tk), y(n, q, tk)]), s = Number(salio(n).split('|')[1]), libroN = Number(sql(`select sum(refunded_cents) from payments where operation_id = ${deOp(n)}`));
        ok(s > 0 && s <= 45780 && s === libroN && r.some((z) => z?.ok === true) && r.every(Boolean), `${que}: salieron $${(s / 100).toFixed(2)} de $457.80 (${r.map((z) => X.msg(z)).join(' / ')})`);
      }

      const trabas = () => { sql('select pg_stat_force_next_flush()'); return Number(sql('select deadlocks from pg_stat_database where datname = current_database()')); }, antesT = trabas();
      for (let i = 0; i < 8; i++) {
        const n = con(rubro, i % 2 ? [['deposit', 2500], ['estimate', 29300], ['extra', 13980]] : [['deposit', 29300], ['estimate', 13980], ['extra', 2500]]), { q } = enCola(n), tk = enSoporte(n);
        const r = await Promise.all([cola(pc, q, '440'), soporte(Eva.p, tk, '440')]), s = Number(salio(n).split('|')[1]);
        if (!r.every((z) => z && typeof z.ok === 'boolean') || r.filter((z) => z.ok).length !== 1 || s !== 44000) throw new Error(`ASSERT a la vez, vuelta ${i}: ${s} ${JSON.stringify(r)}`);
      }
      await pc.waitForTimeout(1500); ok(trabas() === antesT, 'ocho veces a la vez con saldos en orden contrario: una pasa, la otra espera, y la base no cuenta ningún bloqueo mutuo');

      console.log(`11 · ${rubro}: un cobro en disputa y otro sin ella`);
      const w = con(rubro, [['deposit', 2500], ['estimate', 29300], ['extra', 1000]]), wp = sql(`select id from payments where kind = 'estimate' and operation_id = ${deOp(w)}`), wq = enCola(w), wk = enSoporte(w);
      bien(await accion(pc, DISP, [wp, 'product_not_received', 'Prueba de disputa.']), 'disputa'); malo(await directo(pc, w, '25'), /disputa/, 'Transacciones frena toda la cita');
await pc.goto(B + `/admin/colas?cola=sop&caso=${wq.q}`); await pc.getByText('$35.00', { exact: false }).filter({ visible: true }).first().waitFor({ timeout: 20000 }); ok(/disputa de uno de los cobros de esta cita/.test(limpio(await pc.locator('body').innerText())), 'la cola ofrece solo los otros ($35) y dice por qué');
      await tel.goto(B + `/admin/soporte?caso=${wk}`); await tel.getByText('$35', { exact: false }).filter({ visible: true }).first().waitFor({ timeout: 20000 }); ok(/disputa de uno de los cobros de esta cita/.test(limpio(await tel.locator('body').innerText())), 'Soporte, igual');
      malo(await cola(pc, wq.q, '35.01'), /disputa de uno de estos cobros.*hasta \$35/, 'cola: del disputado, nada'); malo(await soporte(pc, wk, '35.01'), /disputa de uno de estos cobros.*hasta \$35/, 'Soporte: del disputado, nada');
      bien(await cola(pc, wq.q, '25'), 'cola $25'); bien(await soporte(pc, wk, '10'), 'Soporte $10'); ok(salio(w) === '2|3500' && sql(`select refunded_cents from payments where id = ${wp}`) === '0', `salieron los otros dos y el disputado quedó intacto (${libro(w)})`);

      console.log(`12 · ${rubro}: la pasarela rechaza una de las partes`);
      const dos = [['deposit', 2500], ['estimate', 29300]], cae = (n, m) => sql(`update sim_intents set captured_cents = ${m} where id = (select stripe_payment_intent from payments where kind = 'deposit' and operation_id = ${deOp(n)})`);
      const u = con(rubro, dos), uq = enCola(u); cae(u, 0); malo(await cola(pc, uq.q, '318'), /Se devolvieron \$293\.00 de \$318\.00/, 'cola: sale la otra parte, el caso sigue abierto y lo dice'); ok(ayuda(uq.h) === 'escalated:0' && salio(u) === '1|29300', 'nada se suma hasta cerrar');
      const hoja = async (p, q) => { await p.goto(B + `/admin/colas?cola=sop&caso=${q}`); await p.getByRole('button', { name: 'Resolver y devolver' }).filter({ visible: true }).first().click(); await p.getByText('MONTO EN DÓLARES').filter({ visible: true }).first().waitFor({ timeout: 20000 }); return limpio(await p.locator('body').innerText()); };
      for (const p of [pc, tel]) { t = await hoja(p, uq.q); ok(/Ya salieron \$293\.00\. Escribe el total del caso\. Hasta \$318\.00/.test(t) && (await monto(p)) === '318.00', 'al reabrir, la hoja dice lo que ya salió y propone el total del caso'); await p.screenshot({ path: OUT + `tx-devolver-reabrir-${p === pc ? 'computadora' : 'telefono'}.png` }); }
      cae(u, 2500); bien(await cola(pc, uq.q, '318'), 'otra vez'); ok(llaves(u) === llaveDos(u, `sop-q${uq.q}`), `la parte rechazada salió con otra llave (${llaves(u)})`); ok(salio(u) === '2|31800' && ayuda(uq.h) === 'resolved:31800', `el mismo monto otra vez: sale solo lo que faltaba (${salio(u)}, ${ayuda(uq.h)})`);
      const v = con(rubro, dos), vk = enSoporte(v); cae(v, 0); malo(await soporte(pc, vk, '318'), /Se devolvieron \$293 de \$318/, 'Soporte: igual, y el caso sigue abierto'); ok(/^(?!resolved).*:29300$/.test(caso(vk)), `el caso suma lo que salió (${caso(vk)})`);
      cae(v, 2500); bien(await soporte(pc, vk, '25'), 'lo que faltaba'); ok(salio(v) === '2|31800' && caso(vk) === 'resolved:31800' && dicho(vk) === '$318', `y se cierra con lo que faltaba; a la persona se le dice el total (${salio(v)}, ${caso(vk)}, ${dicho(vk)})`);

      const o = con(rubro, dos), oq = enCola(o); cae(o, 0); malo(await cola(pc, oq.q, '318'), /Se devolvieron \$293\.00/, 'otra vez rechazada'); malo(await cola(pc, oq.q, '100'), /ya hay una devolución de \$293\.00 hecha/, 'menos de lo que ya salió, no');
      cae(o, 2500); bien(await cola(pc, oq.q, '300'), 'con otro monto'); ok(salio(o) === '2|30000' && ayuda(oq.h) === 'resolved:30000' && llaves(o) === llaveDos(o, `sop-q${oq.q}`), `reintentar con otro monto: salen solo los $7 que faltan, con otra llave (${salio(o)}, ${ayuda(oq.h)})`);
      const y = con(rubro, dos), yq = enCola(y); cae(y, 0); malo(await cola(pc, yq.q, '318'), /Se devolvieron \$293\.00/, 'y otra'); bien(await cola(pc, yq.q, ''), 'sin monto'); ok(salio(y) === '1|29300' && ayuda(yq.h) === 'resolved:29300', `cerrar sin monto: el caso cierra con lo que sí salió (${salio(y)}, ${ayuda(yq.h)})`);

      // SOP-1 · Corregir el monto en la misma hoja, con la pantalla de verdad: no cabe → el correcto; y la pasarela rechaza → otro monto. Soporte y Transacciones.
      for (const p of [pc, tel]) {
        const c1 = con(rubro, dos), c1k = enSoporte(c1), hojaS = async () => { await p.goto(B + `/admin/soporte?caso=${c1k}`); await p.getByRole('button', { name: 'Resolver y devolver' }).filter({ visible: true }).first().click(); await p.getByText('MONTO A DEVOLVER').filter({ visible: true }).first().waitFor({ timeout: 20000 }); };
        const pon = async (m, re) => { await p.locator('input').filter({ visible: true }).last().fill(m); await p.getByRole('button', { name: 'Resolver y devolver' }).filter({ visible: true }).last().click(); await p.getByText(re).filter({ visible: true }).first().waitFor({ timeout: 20000 }); };
        await hojaS(); await p.locator('textarea').last().fill('Tienes razón, te lo devolvemos.'); await pon('400', /Puedes devolver hasta \$318/); ok(salio(c1) === '0|0', 'Soporte, $400 de $318: no sale nada y dice el tope');
        await p.screenshot({ path: OUT + `sop1-tope-${rubro}-${p === pc ? 'computadora' : 'telefono'}.png` });
        cae(c1, 0); await pon('318', /Se devolvieron \$293 de \$318/); ok(salio(c1) === '1|29300', 'corregido en la misma hoja: sale lo que la pasarela deja');
        cae(c1, 2500); await hojaS(); await p.locator('textarea').last().fill('Tienes razón, te lo devolvemos.'); await p.locator('input').filter({ visible: true }).last().fill('25');
        // El primer toque no manda nada: dice que lo de antes sí quedó hecho y pide tocar otra vez. Se espera ESE aviso (con 2,5 s fijos, un servidor cargado perdía el segundo toque: 53261884689).
        const manda = () => p.getByRole('button', { name: 'Resolver y devolver' }).filter({ visible: true }).last().click();
        await manda(); await p.getByText(/Lo último que mandaste aquí sí quedó hecho/).filter({ visible: true }).first().waitFor({ timeout: 20000 }); ok(salio(c1) === '1|29300', 'al volver, el primer toque avisa de lo que ya salió y no manda nada');
        await manda(); for (let i = 0; i < 40 && salio(c1) !== '2|31800'; i++) await p.waitForTimeout(500);
        ok(salio(c1) === '2|31800' && caso(c1k) === 'resolved:31800', `y lo que faltaba, al volver a abrirla (${salio(c1)}, ${caso(c1k)})`);
      }
      const c2 = con(rubro, [['deposit', 5000], ['estimate', 5000]]), kt = () => sql(`insert into action_keys (user_id, kind, subject) select id, 'devolucion_tx', '${c2}' from users where phone like '%5705550199' returning id`).split('\n')[0];
      const sinSaldo = (n, m) => sql(`update sim_intents set captured_cents = ${m} where id in (select stripe_payment_intent from payments where operation_id = ${deOp(n)})`);
      const c2K = kt(), dev2 = (m, k) => accion(pc, DEV, [c2, m, 'Lo pidió la persona.', k, 0]); sinSaldo(c2, 0);
      const r2 = await dev2('60', c2K); malo(r2, /^(?!.*ya se devolvieron).*/, 'Transacciones, dos cobros: la pasarela rechaza la primera parte'); ok(r2.otra === true && salio(c2) === '0|0', 'no salió nada y la hoja pide otra llave'); sinSaldo(c2, 5000);
      const r2b = await dev2('80', c2K); malo(r2b, /no salió: no se devolvió nada/, 'otro monto con la llave de antes: no sale a medias, y dice la verdad'); ok(r2b.otra === true && salio(c2) === '0|0', 'nada se movió'); const c2N = kt(); bien(await dev2('80', c2N), 'con la llave nueva sale entero'); ok(salio(c2) === '2|8000', `las dos partes (${salio(c2)})`); malo(await dev2('90', c2N), /ya se devolvieron \$80/, 'y ahora sí: ya se devolvió'); ok(salio(c2) === '2|8000', 'y no sale más');
      // La hoja de verdad: rechaza, se corrige el monto sin cerrarla y sale.
      for (const p of [pc, tel]) {
        const c4 = con(rubro, [['deposit', 5000], ['estimate', 5000]]); sinSaldo(c4, 0); await fila(p, c4);
        if (!(await p.getByRole('button', { name: 'Devolver', exact: true }).filter({ visible: true }).count())) await p.getByText(c4).filter({ visible: true }).first().click();
        await p.getByRole('button', { name: 'Devolver', exact: true }).filter({ visible: true }).first().click(); await p.getByText('Cobro duplicado', { exact: false }).filter({ visible: true }).first().click();
        const manda = async (m, re) => { await p.locator('input').filter({ visible: true }).last().fill(m); await p.getByRole('button', { name: /^Devolver/ }).filter({ visible: true }).last().click(); await p.getByText(re).filter({ visible: true }).first().waitFor({ timeout: 20000 }); };
        await manda('60', /Stripe no pudo hacer la devolución/); ok(salio(c4) === '0|0', 'la hoja: rechazada, no sale nada'); await p.screenshot({ path: OUT + `sop1-tx-${rubro}-${p === pc ? 'computadora' : 'telefono'}.png` });
        sinSaldo(c4, 5000); await manda('80', /Devueltos \$80\.00/); ok(salio(c4) === '2|8000', `corregido en la misma hoja: sale entero (${salio(c4)})`);
      }
      const c3 = con(rubro, dos), c3k = enSoporte(c3), c3K = sql(`insert into action_keys (user_id, kind, subject) select id, 'devolucion_caso', '${c3k}' from users where phone like '%5705550199' returning id`).split('\n')[0];
      for (const m of ['400', '350']) malo(await soporte(pc, c3k, m, c3K), /Puedes devolver hasta \$318/, `Soporte, $${m}: no, y con la misma llave se puede corregir`); bien(await soporte(pc, c3k, '318', c3K), 'el correcto, con la misma llave'); ok(salio(c3) === '2|31800' && caso(c3k) === 'resolved:31800', `sale una vez (${salio(c3)})`); malo(await soporte(pc, c3k, '300', c3K), /ya se devolvieron \$318/, 'y ahora sí ya se devolvió');

      // Seguridad · S-124 · Un caso que la app de antes dejó hecho en parte y abierto: desde Colas no sale más dinero y se cierra con lo que ya salió.
      const s1 = con(rubro, dos), s1q = enCola(s1), s1p = sql(`select id from payments where kind = 'deposit' and operation_id = ${deOp(s1)}`), vieja = (st, llave) => sql(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values (${s1p}, 1000, 'Antes', 'admin', '${st}', '${llave}') returning id`).split('\n')[0];
      vieja('failed', `sop-q${s1q.q}~fallida-0`); const s1r = vieja('pending', `sop-q${s1q.q}`); sql(`update refunds set status = 'done', done_at = now(), stripe_refund_id = 're_antes_${s1q.q}' where id = ${s1r}`); sql(`update payments set refunded_cents = 1000, status = 'partially_refunded' where id = ${s1p}`);
      malo(await cola(pc, s1q.q, '318'), /ya hay una devolución de \$10\.00 hecha.*usa Transacciones/, 'el total otra vez, no'); ok(sql(`select count(*) from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${deOp(s1)}`) === '2', 'y no se anotó otra'); bien(await cola(pc, s1q.q, ''), 'sin monto'); ok(ayuda(s1q.h) === 'resolved:1000', `se cierra con lo que ya había salido (${ayuda(s1q.h)})`);

      // Una parte sin respuesta de la pasarela y otra rechazada: lo que va en camino nunca se dice devuelto.
      const muda = (k) => sql(`insert into sim_refunds (id, payment_intent, amount_cents) values ('re_sim_${k}', 'pi_sim_muda', 1)`), habla = (k) => sql(`delete from sim_refunds where id = 're_sim_${k}'`), est = (n) => sql(`select id from payments where kind = 'estimate' and operation_id = ${deOp(n)}`);
      const m1 = con(rubro, dos), m1q = enCola(m1), m1k = `sop-q${m1q.q}-p${est(m1)}`; cae(m1, 0); muda(m1k); const m1r = await cola(pc, m1q.q, '318'); malo(m1r, /^(?!.*Se devolvieron).*\$293\.00 van en camino y Stripe no pudo con el resto/, 'cola: una en camino y otra rechazada'); habla(m1k);
      const m2 = con(rubro, dos), m2k = enSoporte(m2), m2c = randomUUID(), m2p = `tk-${m2c}-p${est(m2)}`; cae(m2, 0); muda(m2p); malo(await soporte(pc, m2k, '318', m2c), /\$293 van en camino/, 'Soporte: igual'); habla(m2p);
      sql(`set session_replication_role = replica; update support_refunds set created_at = now() - interval '1 minute' where idem_key like 'tk-${m2c}%'`); malo(await soporte(pc, m2k, '318', m2c), /Se devolvieron \$293 de \$318/, 'al terminar la que iba en camino, el caso sigue abierto y no dice «Resuelto»');
      ok(/^(?!resolved).*:29300$/.test(caso(m2k)) && salio(m2) === '1|29300', `… y así quedó (${caso(m2k)}, ${salio(m2)})`);

      const z = con(rubro, dos), zk = enSoporte(z), zc = randomUUID(); bien(await soporte(pc, zk, '100', zc), 'una parte por Soporte'); sql(`update support_cases set status = 'reopened', resolved_at = null, resolved_by = null where number = '${zk}'`);
      const E = randomUUID(), zp = sql(`select id from payments where kind = 'estimate' and operation_id = ${deOp(z)}`), zi = `tk-${E}-p${zp}`; // la que se anotó y se quedó sin respuesta de la pasarela
      sql(`with s as (insert into support_refunds (case_id, payment_id, idem_key, amount_cents, staff_id) select id, ${zp}, '${zi}', 5000, '${Eva.id}' from support_cases where number = '${zk}' returning id, case_id)
        insert into support_messages (case_id, city_id, sender, staff_id, body, internal, vars) select s.case_id, c.city_id, 'staff', '${Eva.id}', 'Va lo que faltaba.', true, jsonb_build_object('respuesta_de', s.id::text) from s join support_cases c on c.id = s.case_id`);
      sql(`insert into refunds (payment_id, amount_cents, status, idem_key, initiated_by, actor_id, reason, created_at) values (${zp}, 5000, 'pending', '${zi}', 'admin', '${Eva.id}', 'Va lo que faltaba.', now() - interval '10 minutes')`);
      const antesZ = salio(z), msZ = caso(zk); await X.barrido(); await X.barrido();
      const [nz, mz] = antesZ.split('|').map(Number); ok(mz === 10000 && msZ === 'reopened:10000' && salio(z) === `${nz + 1}|15000` && caso(zk) === 'resolved:15000' && dicho(zk) === '$50', `Soporte: la parte en camino la termina el barrido, una vez, y cierra el caso; los $100 de antes ya se le habían dicho (${antesZ} → ${salio(z)}, ${msZ} → ${caso(zk)}, ${dicho(zk)})`);
    }

    console.log('13 · La Ayuda del negocio a la vez que el equipo');
    const NEG = idDe('citaAyudaResponder', 'acciones-citas'), muertas = () => { sql('select pg_stat_force_next_flush()'); return Number(sql('select deadlocks from pg_stat_database where datname = current_database()')); };
    for (const que of ['la cola', 'Soporte']) {
      const antesM = muertas(); let deNegocio = 0;
      for (let i = 0; i < 25; i++) {
        const n = con(i % 2 ? 'auto' : 'hogar', i % 4 < 2 ? [['deposit', 2500], ['estimate', 29300], ['extra', 13980]] : [['deposit', 29300], ['estimate', 13980], ['extra', 2500]]), h = enCola(n), tk = enSoporte(n);
        sql(`update help_requests set status = 'open' where id = ${h.h}`); if (que === 'Soporte') sql(`update queue_items set status = 'decided' where id = ${h.q}`);
        const r = await Promise.all([accion(Dora.p, NEG, [i % 2 ? T.id : N.id, n, 'ok', 'Tienes razón, disculpa.', '440', randomUUID()]), que === 'Soporte' ? soporte(Eva.p, tk, '440') : cola(Eva.p, h.q, '440')]), s = Number(salio(n).split('|')[1]);
        if (!r.every((z) => typeof z?.ok === 'boolean') || r.filter((z) => z.ok).length !== 1 || s !== 44000) throw new Error(`ASSERT negocio y ${que}, vuelta ${i}: ${s} ${JSON.stringify(r)}`);
        if (r[0].ok) deNegocio++;
      }
      await pc.waitForTimeout(1500); ok(muertas() === antesM, `el negocio y ${que}, 25 veces: siempre devuelve uno solo y ninguna se traba (el negocio ganó ${deNegocio})`);
    }

    console.log('6 · Un rol sin permiso');
    rolId = Luz.id; sql(`insert into staff_members (user_id, role, cities) values ('${Luz.id}', 'lectura', '{}')`); sql(`insert into staff_mfa_pruebas (phone, note) values ('+1${Luz.tel}', 'tx-devolver-queda') on conflict do nothing`);
    t = await fila(Luz.p, c); ok(t.includes(c) && (await boton(Luz.p).count()) === 0, 've la cita, sin «Devolver»'); malo(await directo(Luz.p, c, '5'), /Tu rol no devuelve dinero/, 'y la acción no pasa'); ok(salio(c) === '0|0' && auditadas(c) === 0, 'no salió nada');
    ok(!errores.length, `sin errores en el navegador ${errores.join(' | ')}`);
    console.log('OK tx-devolver-queda');
  } finally {
    if (evaId) { sql(`update staff_members set status = 'removed' where user_id = '${evaId}'`); sql(`delete from staff_mfa_pruebas where note = 'tx-devolver-queda'`); }
    if (rolId) { sql(`update staff_members set status = 'removed' where user_id = '${rolId}'`); sql(`delete from staff_mfa_pruebas where note = 'tx-devolver-queda'`); }
    for (const [t, w] of [['queue_items', "status = 'decided'"], ['support_cases', "status = 'resolved', resolved_at = now(), resolved_by = 'staff'"]]) try { sql(`update ${t} set ${w} where status not in ('decided', 'resolved', 'merged') and business_id in (select id from businesses where name in ('Negocio tdauto CN', 'Negocio tdhogar CN'))`); } catch (e) { console.log('  limpieza:', String(e.message).split('\n')[1]); }
    X.limpiar(); await br.close();
  }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
