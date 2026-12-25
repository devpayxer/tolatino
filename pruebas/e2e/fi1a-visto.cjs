// 23 dic (Fiestas · FI-1a; Seguridad · S-46, S-48 y S-59) · Lo que se pide, se acepta y se cobra es lo que hay, con el servidor real:
//   1. El monto: si subió o la pantalla no lo dijo, no se retiene nada; si bajó, se guarda el menor.   2. Los días en que se vende un paquete: el servidor y el calendario.
//   3. Un paquete que ya no está publicado no se acepta, ni por el negocio ni por el cliente; lo confirmado sigue; y a la vez.   4. Pantallas: Atrás vuelve un paso; «Tu fiesta» se pone al día aunque falle.
const { chromium } = require('playwright');
const X = require('../lib/citas-negocio-base.cjs');
const { tarjeta } = require('../lib/negocio-nuevo.cjs');
const { ENT: E0 } = X, { exec } = require('child_process');
/* sql() para el proceso mientras corre; esto no: la petición y el cambio salen a la vez. */
const aparte = (q) => new Promise((s, n) => exec(`docker exec ${E0.DB} psql -U tolatino -d tolatino -c "${q}"`, (e) => (e ? n(e) : s())));
const { sql, ok, bien, accion, idDe, op, pago, B, ENT } = X, CAP = ENT.S + '/cap/';

(async () => {
  const br = await chromium.launch(), hechas = []; let n = '';
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), c = Ana.p, d = Dora.p, pm = tarjeta(Ana.tel); c.setDefaultTimeout(12000);
    n = X.negocio('NEG-FIESTA', 'zfvisto', Dora).id; const svc = X.servicio(n, 'pack', 90000), sab = X.servicio(n, 'pack', 80000);
    sql(`insert into fiesta_settings (business_id, deposit_cents, events_per_day) values ('${n}', 20000, 9) on conflict (business_id) do update set deposit_cents = 20000, events_per_day = 9; update items set svc_attrs = '{"dias":[6]}', name = '{"es":"Paquete de sábado","en":"Saturday package"}' where id = ${sab}`);
    const PEDIR = idDe('pedirFechaAccion', 'fiesta/acciones'), CX = idDe('fiestaAccion', 'fiesta/[num]/acciones'), RESP = idDe('fiestaResponder', 'acciones-fiesta');
    await d.goto(B + `/panel/${n}/hoy`); await c.goto(B + '/');
    const dow = (w, mas = 20) => sql(`select x::date::text from generate_series((now() at time zone '${X.TZ}')::date + ${mas}, (now() at time zone '${X.TZ}')::date + ${mas + 6}, interval '1 day') x where extract(dow from x) = ${w}`);
    const pide = (s, day, visto) => accion(c, PEDIR, [n, { svc: s, day, m: 1080, e: 'quince', g: 40, visto, pm, clave: require('crypto').randomUUID() }]);
    const V = { total: 90000, deposito: 20000 }, cuantas = () => sql(`select count(*) from operations where business_id = '${n}'`), nota = (r) => { bien(r, 'pedir'); hechas.push(r.numero); return r.numero; };
    const publica = (s, st) => sql(`update items set status = '${st}' where id = ${s}`), est = (f) => op(f, 'status');
    let r, f, a, b;

    console.log('1 · El monto que vio');
    for (const [v, m] of [[undefined, 'sin decir el monto'], [{ total: 89999, deposito: 20000 }, 'el total subió un centavo'], [{ total: 90000, deposito: 19999 }, 'el depósito subió un centavo'], [{ total: '90000', deposito: 20000 }, 'un texto no es un monto']]) {
      r = await pide(svc, dow(3), v); ok(r?.ok === false && /\$900\.00/.test(X.msg(r)) && /\$200\.00/.test(X.msg(r)) && cuantas() === '0', `${m}: no se envía y dice los dos montos`); }
    f = nota(await pide(svc, dow(3), V)); ok(pago(f) === 'held|0', 'lo mismo que vio: pasa y retiene el depósito');
    r = await pide(svc, dow(4), { total: 95000, deposito: 25000 }); f = nota(r); ok(r.bajo === true && op(f, 'total_cents') === '90000', 'bajó: se guarda el menor y lo dice');

    // El banco verifica un depósito y, antes de guardar, el depósito cambia: la verificación vieja se suelta y no se anota un monto que no es el retenido.
    const pm3 = tarjeta(Ana.tel, '3184', { predeterminada: false }), clave = require('crypto').randomUUID(), conBanco = (deposito) => accion(c, PEDIR, [n, { svc, day: dow(3, 60), m: 1080, e: 'quince', g: 40, visto: { total: 90000, deposito }, pm: pm3, clave }]), banco = (pi) => sql(`update sim_intents set status = 'requires_capture' where id = '${pi}'; update payment_actions set status = 'verificada' where pi = '${pi}'`);
    r = await conBanco(20000); const pi1 = r?.verificar?.pi; ok(r?.ok === false && !!pi1, 'el banco pide confirmar'); banco(pi1); sql(`update fiesta_settings set deposit_cents = 30000 where business_id = '${n}'`);
    r = await conBanco(20000); ok(r?.ok === false && /\$300\.00/.test(X.msg(r)), 'el depósito subió: lo ve primero'); r = await conBanco(30000); const pi2 = r?.verificar?.pi;
    ok(!!pi2 && pi2 !== pi1 && sql(`select a.status || '|' || s.status from payment_actions a join sim_intents s on s.id = a.pi where a.pi = '${pi1}'`) === 'soltada|canceled', 'la verificación de $200 se soltó y el banco confirma la de $300');
    banco(pi2); f = nota(await conBanco(30000)); ok(sql(`select p.amount_cents || '|' || s.amount_cents from payments p join sim_intents s on s.id = p.stripe_payment_intent where p.operation_id = ${X.deOp(f)}`) === '30000|30000', 'lo anotado es lo retenido');
    const mismo = await Promise.all([conBanco(30000), conBanco(30000)]); ok(mismo.every((z) => z?.ok && z.numero === f), 'el mismo toque otra vez: la misma solicitud'); bien(await accion(d, RESP, [n, f, 'nopuedo']), 'no puedo'); sql(`update fiesta_settings set deposit_cents = 20000 where business_id = '${n}'`);

    console.log('2 · Los días en que se vende');
    a = cuantas(); for (const w of [0, 1, 2, 3, 4, 5]) { r = await pide(sab, dow(w), { total: 80000, deposito: 20000 }); if (r?.ok !== false || !/solo los sábados/.test(X.msg(r))) throw new Error(`ASSERT día ${w}: ${JSON.stringify(r)}`); }
    ok(cuantas() === a, 'los otros seis días: no, y no queda nada'); const enSab = nota(await pide(sab, dow(6), { total: 80000, deposito: 20000 })); ok(est(enSab) === 'pending', 'el sábado: sí');

    console.log('3 · Lo que ya no está publicado');
    publica(sab, 'hidden'); r = await accion(d, RESP, [n, enSab, 'confirmar']); ok(r?.ok === false && /ya no está publicado/.test(X.msg(r)) && est(enSab) === 'pending' && pago(enSab) === 'held|0', 'el negocio no lo confirma y no se cobra');
    r = await accion(d, RESP, [n, enSab, 'otra', 1200]); ok(r?.ok === false && est(enSab) === 'pending', 'ni propone otra hora'); bien(await accion(d, RESP, [n, enSab, 'nopuedo']), 'no puedo'); ok(est(enSab) === 'declined', '«No puedo» sí: el cliente se entera');
    publica(sab, 'live'); f = nota(await pide(sab, dow(6, 30), { total: 80000, deposito: 20000 })); bien(await accion(d, RESP, [n, f, 'otra', 1200]), 'otra hora'); publica(sab, 'hidden');
    r = await accion(c, CX, [f, 'aceptar']); ok(r?.ok === false && est(f) === 'change_proposed' && pago(f) === 'held|0', 'el cliente no acepta la otra hora de un paquete que ya no está'); bien(await accion(c, CX, [f, 'nogracias']), 'no me sirve'); ok(est(f) === 'cancelled', '«No me sirve» sí');
    f = nota(await pide(svc, dow(2, 40), V)); bien(await accion(d, RESP, [n, f, 'confirmar']), 'confirmar'); publica(svc, 'hidden'); ok(est(f) === 'confirmed', 'lo ya confirmado sigue'); publica(svc, 'live');
    for (let i = 0; i < 2; i++) { // A la vez: si gana ocultar, no se confirma; si gana confirmar, se cumple. Nunca un error.
      f = nota(await pide(svc, dow(i, 50), V)); [a] = await Promise.all([new Promise((z) => setTimeout(z, i * 260)).then(() => accion(d, RESP, [n, f, 'confirmar'])), aparte(`update items set status = 'hidden' where id = ${svc}`)]); ok(typeof a?.ok === 'boolean' && est(f) === (a.ok ? 'confirmed' : 'pending'), `a la vez: ${a.ok ? 'ganó confirmar' : 'ganó ocultar'}`); publica(svc, 'live'); if (!a.ok) bien(await accion(d, RESP, [n, f, 'nopuedo']), 'no puedo'); }

    console.log('4 · Las pantallas'); sql(`update operations set status = 'declined' where business_id = '${n}' and status = 'pending'`);
    for (const [nom, vp] of [['m', { width: 393, height: 852 }], ['d', { width: 1360, height: 900 }]]) {
      await c.setViewportSize(vp); await c.goto(B + `/n/${n}/fiesta?s=${sab}`); publica(sab, 'live'); await c.goto(B + `/n/${n}/fiesta?s=${sab}`);
      const T = c.locator('textarea:visible').first(); await c.getByRole('button', { name: 'Quinceañera' }).first().click(); await T.fill('Con mariachi a las ocho'); await c.screenshot({ path: CAP + `fi1a-p1-${nom}.png` }); if (nom === 'm') await c.getByRole('button', { name: 'Continuar' }).first().click(); // en computadora los tres pasos son una página
      await c.locator('input[aria-label="Otra fecha"]:visible').waitFor(); await c.locator('input[aria-label="Otra fecha"]:visible').fill(dow(3)); await c.locator('text=/Este paquete se vende solo los sábados/ >> visible=true').first().waitFor(); await c.screenshot({ path: CAP + `fi1a-dias-${nom}.png` });
      ok(!(await c.getByRole('button', { name: nom === 'm' ? 'Continuar' : /^(Pedir la fecha|Enviar|Agregar tarjeta|Elegir tarjeta)/ }).last().isEnabled()), `${nom}: dice qué días se vende y no deja seguir con otro`);
      if (nom === 'd') continue;
      await c.goBack(); await T.waitFor(); ok(await T.inputValue() === 'Con mariachi a las ocho' && /\/fiesta\?s=/.test(c.url()), `${nom}: Atrás vuelve un paso y no borra lo escrito`);
    }
    f = nota(await pide(svc, dow(5, 40), V)); await c.setViewportSize({ width: 393, height: 852 }); await c.goto(B + `/fiesta/${f}`); await c.getByRole('button', { name: /Cancelar/ }).first().click();
    bien(await accion(d, RESP, [n, f, 'nopuedo']), 'no puedo'); await c.getByRole('button', { name: /^Sí, cancelar/ }).click(); await c.getByText(/No pudieron|no pudo|no pueden/i).first().waitFor(); ok(true, '«Tu fiesta» se pone al día aunque la acción ya no se pueda'); await c.screenshot({ path: CAP + 'fi1a-aldia-m.png' });
    // El dueño marca los días: el editor avisa cuando el nombre dice un día y no está marcado, y lo guardado es lo que rige.
    sql(`insert into item_sections (business_id, module, name, sort) values ('${n}', 'svc', '{"es":"Salón","en":"Hall"}', 0)`); sql(`update items set svc_attrs = '{}', section_id = (select max(id) from item_sections where business_id = '${n}') where id = ${sab}`);
    for (const [nom, vp] of [['d', { width: 1360, height: 900 }], ['m', { width: 393, height: 852 }]]) { // el segundo repaso guarda
      await d.setViewportSize(vp); await d.goto(B + `/panel/${n}/vendes/servicios?det=svc:${sab}`); const aviso = d.locator('text=/EL NOMBRE DICE UN DÍA/ >> visible=true').first(); 
      // Safari no manda el ancho: el panel llega angosto y al medir se vuelve a pintar; si la línea se cambia justo al ir a ella, se busca otra vez.
      for (let i = 0; ; i++) { await aviso.waitFor(); try { await aviso.scrollIntoViewIfNeeded({ timeout: 10000 }); break; } catch (e) { if (i > 3 || !/not attached/.test(e.message)) throw e; } }
      await d.screenshot({ path: CAP + `fi1a-editor-${nom}.png` });
      await d.getByRole('button', { name: 'Sábado', exact: true }).first().click(); await d.locator('text=/SE PIDE SOLO PARA LOS SÁBADOS/ >> visible=true').first().waitFor(); if (nom === 'm') { await d.getByRole('button', { name: /^Guardar/ }).last().click(); }
    }
    for (let i = 0; i < 40 && sql(`select svc_attrs->'dias' from items where id = ${sab}`) !== '[6]'; i++) await new Promise((z) => setTimeout(z, 250));
    ok(sql(`select svc_attrs->'dias' from items where id = ${sab}`) === '[6]', 'el dueño marca sábado y queda guardado');
  } finally {
    if (hechas.length) { const L = hechas.map((x) => `'${x}'`).join(','); sql(`update operations set status = 'cancelled' where number in (${L}) and status in ('pending', 'change_proposed'); update party_days set removed_at = now() where operation_id in (select id from operations where number in (${L})) and removed_at is null`); }
    X.limpiar(); await br.close();
  }
  console.log('✓ fi1a-visto');
})().catch((e) => { console.error(e); process.exit(1); });
