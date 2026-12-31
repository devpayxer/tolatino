// 22 dic (Citas · dinero, subida A: D4 y D5 de docs/diseno/plan/citas-dinero-salidas.md) · El total final de una cita, un solo cierre y cómo se pagó, con el servidor real
// (las acciones del panel y de «Tu cita») sobre negocios que esta prueba publica por /publica, y la barbería de la semilla para Belleza:
//   1. Sin tarjeta: «entregado» (con extra, descuento y lo final más bajo) y «recibí» dejan su total y su impuesto finales; subtotal_cents no cambia; leer el estimado da lo mismo.
//   2. Con depósito cobrado, sin aprobar nada y sin estimado.   3. «No había nadie» no guarda total; los pasos de Belleza no cierran una cita de Auto u Hogar.
//   4. Con tarjeta: el botón dice que se cobra; dos cierres a la vez cobran y guardan una vez; la reparación en segundo plano cobra lo mismo y no mueve el total.
//   5. Belleza: «Terminada · cobrar», con «desde» y precio final.   6. Cómo se pagó: una vez, sin permiso no, los tres lados dicen lo mismo, ningún cobro ni comisión.
//   7. La migración 0582, dos veces.   8. El recibo de una disputa cuadra.
// Capturas (teléfono y computadora) en CAP_DIR: la pregunta del panel, el recibo del cliente y la 360.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { telLibre, medios, sql, tarjeta } = require('../lib/negocio-nuevo.cjs');
const { hastaD1, direccionE1 } = require('../lib/alta-hasta-d1.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const B = ENT.B, FP = ENT.rec('fotos') + '/', OUT = (process.env.CAP_DIR || ENT.S + '/cap') + '/'; fs.mkdirSync(OUT, { recursive: true });
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const idDe = (nombre, archivo) => {
  const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node;
  const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && JSON.stringify(v).includes(archivo));
  if (!e) throw new Error('acción sin id: ' + nombre); return e[0];
};
const accion = async (p, id, args) => {
  const r = await p.evaluate(async ([id, args]) => { const x = await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) }); return x.text(); }, [id, args]);
  const l = r.split('\n').find((x) => /^1:/.test(x));
  try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};
const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ESC = { viewport: { width: 1440, height: 900 } };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const visto = (l) => l.filter({ visible: true }).first();
const foto = async (p, donde, n) => { await donde.evaluate((x) => x.scrollIntoView({ block: 'center' })); await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}total-${n}.png` }); };
const negocios = [], BAR = 'barberia-el-primo';

async function publicar(br, cat, sub, nombre) {
  const ctx = await br.newContext(TEL); await medios(ctx); const p = await ctx.newPage(), tel = telLibre();
  await hastaD1(p, B, tel, cat, [sub], `${nombre} ${tel.slice(-4)}`);
  await p.locator('button, span, div').filter({ hasText: /^Seguir( · .*)?$/ }).last().click(); await p.locator('[data-screen-label^="ONB-NEG-E1"]').first().waitFor({ timeout: 20000 });
  await direccionE1(p);
  await p.waitForTimeout(500); await p.getByText('Seguir', { exact: true }).last().click(); await p.waitForTimeout(900);
  await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
  await p.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2, null, { timeout: 20000 }); await p.waitForTimeout(1200);
  await p.locator('text=/^Publicar · /').last().click(); await p.getByText('PUBLICADA').first().waitFor({ timeout: 25000 });
  const [id, uid] = sql(`select b.id || '|' || u.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`).split('|');
  ok(!!id, `${cat}: publicado por la pantalla (${id})`); negocios.push(id);
  return { id, uid, p, ctx, tel };
}
const servicio = (n, k, cents) => sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, svc_attrs) values ('${n}', 'svc', '{"es":"Servicio ${k} TF","en":"Service ${k} TF"}', ${cents}, '${k}', 60, true, '{}'::jsonb) returning id`).split('\n')[0];
let CLI; const citas = [];
const cita = (n, rubro, svc, sub, o = {}) => {
  const num = 'C-' + sql(`select nextval('operations_appt_seq')`), nom = { es: 'Servicio TF', en: 'Service TF' };
  const det = { ...(rubro ? { rubro } : {}), ...(svc ? { svcId: String(svc) } : {}), ...(o.k ? { k: o.k } : {}), svc: nom, ...(rubro === 'auto' ? { veh: { t: '2016 honda CR-V', size: 's' }, w: 'deja' } : rubro === 'hogar' ? { casa: { dir: '112 W Oak St, 18201', tenure: 'dueno' }, win: 0 } : {}), ...(o.desde ? { desde: true } : {}) };
  const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
       select '${num}', 'appointment', b.city_id, b.id, '${CLI}', (select id from business_members where business_id = b.id and kind = 'owner' limit 1), 'confirmed', '${o.paso ?? 'in'}', date_trunc('hour', now()), 60, '${JSON.stringify(det)}'::jsonb, ${sub}, ${sub}, ${o.dep ?? 0}, '${o.dep ? 'app' : 'local'}', now(), now(), gen_random_uuid(), true from businesses b where b.id = '${n}' returning id`).split('\n')[0];
  sql(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values (${op}, ${svc || 'null'}, '${JSON.stringify(nom)}'::jsonb, 1, ${sub}, ${sub}, 0, '[]'::jsonb)`);
  if (o.dep) sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ('pi_sim_tf_${op}', ${o.dep}, 0, 'acct_sim_${n}', 'succeeded', ${o.dep}, 'pm_sim_visa_4242')`);
  if (o.dep) sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
    select id, user_id, business_id, city_id, 'deposit', 'card', 'pi_sim_tf_' || id, ${o.dep}, ${o.dep}, 0, 'captured', 'visa', '4242', now(), now(), true from operations where id = ${op}`);
  citas.push(num); return num;
};
const L = (o = {}) => ({ urg: 'soon', t: 'Trabajo TF', why: 'Lo pide la revisión.', piezas: [{ n: 'Válvula', cents: 10000 }], horas: 1, foto: null, ...o }); // $100 + 1 h × $95 + 6 % de la pieza = $201 (impuesto $6)
const op = (num, que) => sql(`select ${que} from operations where number = '${num}'`);
const plata = (num) => op(num, `total_cents || '|' || tax_cents || '|' || subtotal_cents`);
const linea = (num, extra = false) => sql(`select l.id from estimate_lines l join operations o on o.id = l.operation_id join estimates e on e.id = l.estimate_id where o.number = '${num}' and l.is_extra = ${extra} and e.status <> 'superseded' order by l.id desc limit 1`);
const pagos = (num) => sql(`select count(*) || '|' || coalesce(sum(amount_cents) filter (where status = 'captured'), 0) || '|' || coalesce(sum(fee_cents), 0) from payments where operation_id = (select id from operations where number = '${num}')`);
const eventos = (num, k) => sql(`select count(*) from operation_events where kind = '${k}' and operation_id = (select id from operations where number = '${num}')`);
const fotoDe = (uid) => sql(`insert into media (owner_kind, owner_id, url, uploaded_by, status, private) values ('user', '${uid}', '/medios/n/' || gen_random_uuid() || '.jpg', '${uid}', 'visible', true) returning id`).split('\n')[0];

(async () => {
  const br = await chromium.launch(); let restaurar = null;
  try {
    const cc = await br.newContext(TEL); await medios(cc); const c = await cc.newPage(), telC = telLibre();
    await c.goto(B + '/entrar'); await entrar(c, telC);
    CLI = sql(`select id from users where phone = '+1${telC}'`); if (!CLI) CLI = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${telC}', now(), 'Ana', 'Prueba', 'hzl', true) returning id`).split('\n')[0];
    sql(`update users set first_name = coalesce(nullif(first_name, ''), 'Ana'), last_name = coalesce(nullif(last_name, ''), 'Prueba') where id = '${CLI}'`);
    const pm = tarjeta(telC);
    const MANDAR = idDe('estimadoMandar', 'acciones-estimado'), EXTRA = idDe('extraPedir', 'acciones-estimado'), FINAL = idDe('finalAjustar', 'acciones-estimado'), DECIDIR = idDe('estimadoDecidir', 'cita/[num]/acciones'), XDEC = idDe('extraDecidir', 'cita/[num]/acciones');
    const PASO = idDe('citaResponder', 'acciones-citas'), PAGO = idDe('citaPagoMarcar', 'acciones-citas'), CLIENTE = idDe('citaAccion', 'cita/[num]/acciones');
    const H = await publicar(br, 'Hogar', 'Plomería', 'Plomeria TF'), A = await publicar(br, 'Auto', 'Mecánico general', 'Taller TF');
    for (const n of [H, A]) await n.p.goto(B + `/panel/${n.id}/hoy`);
    const paso = (n, num, p, cierre) => accion(n.p, PASO, [n.id, num, p, null, cierre ?? null]);
    const bien = (r, m) => { if (r?.ok !== true) throw new Error(`${m}: ${JSON.stringify(r)}`); };
    const aprobar = async (n, num, tarj = null) => { bien(await accion(n.p, MANDAR, [n.id, num, [L()]]), 'mandar'); bien(await accion(c, DECIDIR, [num, [linea(num)], tarj]), 'aprobar'); };
    const extra = async (n, num, tarj = null) => { bien(await accion(n.p, EXTRA, [n.id, num, L({ t: 'Extra TF', piezas: [{ n: 'Manguera', cents: 5000 }], horas: 0, foto: fotoDe(n.uid) })]), 'extra'); bien(await accion(c, XDEC, [num, true, tarj]), 'extra sí'); }; // $50 + 6 % = $53
    const vis = servicio(H.id, 'visita', 8900), dia = servicio(A.id, 'diag', 8900), fijo = servicio(A.id, 'fijo', 10000);

    console.log('1 · Sin tarjeta');
    const h1 = cita(H.id, 'hogar', vis, 8900, { k: 'visita', desde: true }); await aprobar(H, h1); await extra(H, h1);
    for (const v of [null, '', -100, 'x']) if ((await accion(H.p, FINAL, [H.id, h1, { [linea(h1)]: v }]))?.ok !== false) throw new Error(`ASSERT lo final vacío o que no vale no se guarda: ${v}`); // 24 dic · vacío no es $0
    bien(await accion(H.p, FINAL, [H.id, h1, { [linea(h1)]: 15075 }]), 'lo final'); bien(await paso(H, h1, 'listo'), 'listo');
    ok(plata(h1) === '8900|0|8900', 'antes de cerrar, el total es el de la reserva');
    await c.goto(B + `/cita/${h1}`); await c.getByText('Al terminar').first().waitFor({ timeout: 20000 }); let t = await texto(c);
    ok(/Todo bien/.test(t) && !/Todo bien · /.test(t) && !/· pagar/.test(t) && /Los \$203\.75 se los pagas a/.test(t), 'sin tarjeta: el botón no dice «pagar»; $203.75 se le pagan al negocio');
    const pd = await br.newContext(ESC); await medios(pd); const D = await pd.newPage(); await entrar(D, H.tel);
    for (const [p, n] of [[H.p, 'panel-pregunta-telefono'], [D, 'panel-pregunta-computadora']]) {
      await p.goto(B + `/panel/${H.id}/hoy?det=cita:${h1}`); const q = visto(p.getByText('¿CÓMO TE PAGÓ?')); await q.waitFor({ timeout: 20000 });
      await visto(p.getByText('Efectivo', { exact: true })).click(); await foto(p, q, n);
    }
    ok(/\$203\.75/.test(await texto(D)) && await D.getByText(/se cobran/).count() === 0, 'el panel pregunta cómo pagó los $203.75, y no dice que se cobren solos');
    await visto(D.getByRole('button', { name: 'Cerrar la visita', exact: true })).click(); await visto(D.getByText('CÓMO TE PAGÓ', { exact: true })).waitFor({ timeout: 20000 });
    ok(plata(h1) === '20375|750|8900', '«entregado»: $150.75 (lo final) + $53 (extra), la visita descontada; impuesto $4.50 + $3; el subtotal no cambia');
    ok(op(h1, `details->>'desde'`) === 'false' && op(h1, 'local_paid') === 'cash' && eventos(h1, 'local_paid') === '1', 'se quitó «Desde» y quedó anotado: en efectivo');
    ok(sql(`select actor || '|' || actor_id from operation_events where kind = 'local_paid' and operation_id = (select id from operations where number = '${h1}')`) === `member|${H.uid}`, 'queda quién lo marcó');
    const a1 = cita(A.id, 'auto', dia, 8900, { k: 'diag' }); await aprobar(A, a1); bien(await paso(A, a1, 'listo'), 'listo'); bien(await accion(c, CLIENTE, [a1, 'recibi']), 'recibí');
    ok(plata(a1) === '20100|600|8900' && op(a1, `status || '|' || (local_paid is null)`) === 'done|true', '«recibí»: el mismo total final; cómo pagó queda por decir');
    const antes = plata(a1); await A.p.goto(B + `/panel/${A.id}/hoy?det=cita:${a1}`); await visto(A.p.getByText('¿CÓMO TE PAGÓ?')).waitFor({ timeout: 20000 }); await c.goto(B + `/cita/${a1}`); await c.getByText('Tu dinero').first().waitFor({ timeout: 20000 });
    ok(/PAGASTE EN TOTAL \$0 POR PAGAR \$201/.test(await texto(c)) && /todavía no anotó cómo pagaste/.test(await texto(c)) && !/PAGADO/.test(await texto(c)) && plata(a1) === antes, 'leer el estimado después da lo mismo, y nadie dice «pagado» sin que el negocio lo diga');

    console.log('2 · Depósito, sin aprobar y sin estimado');
    const a2 = cita(A.id, 'auto', fijo, 10000, { k: 'fijo', dep: 2000, paso: 'work' }); await extra(A, a2); bien(await paso(A, a2, 'listo'), 'listo'); bien(await paso(A, a2, 'entregado', { pago: 'card' }), 'entregado');
    ok(plata(a2) === '15300|300|10000' && sql(`select cita_en_persona(id) from operations where number = '${a2}'`) === '13300' && pagos(a2) === '1|2000|0', 'con depósito: total $153, y en persona quedan $133');
    const a3 = cita(A.id, 'auto', dia, 8900, { k: 'diag' }); bien(await accion(A.p, MANDAR, [A.id, a3, [L()]]), 'mandar'); bien(await accion(c, DECIDIR, [a3, [], null]), 'nada'); await paso(A, a3, 'listo'); bien(await paso(A, a3, 'entregado'), 'entregado');
    ok(plata(a3) === '8900|0|8900', 'sin aprobar nada: el diagnóstico');
    const a4 = cita(A.id, 'auto', fijo, 10000, { k: 'fijo' }); await paso(A, a4, 'listo'); bien(await paso(A, a4, 'entregado'), 'entregado');
    ok(plata(a4) === '10000|0|10000', 'sin estimado: lo reservado');

    // 23 dic (DS) · En Auto y Hogar el depósito ya no es el piso: el total es lo aprobado y lo que sobra vuelve (deposito-sobra.cjs). Y la auditoría dice lo que quedó.
    const auditado = (num) => sql(`select after::text from audit_entries where action in ('cita.entregado', 'cita.terminada') and after->>'cita' = '${num}' order by id desc limit 1`);
    const cot = servicio(A.id, 'cotiza', 0), a6 = cita(A.id, 'auto', cot, 0, { k: 'cotiza', dep: 2000 }); bien(await accion(A.p, MANDAR, [A.id, a6, [L()]]), 'mandar'); bien(await accion(c, DECIDIR, [a6, [], null]), 'nada'); await paso(A, a6, 'listo'); bien(await paso(A, a6, 'entregado', { pago: 'cash' }), 'entregado');
    ok(plata(a6) === '0|0|0' && sql(`select cita_en_persona(id) from operations where number = '${a6}'`) === '0' && op(a6, 'local_paid is null') === 't' && sql(`select sum(refunded_cents) from payments where operation_id = (select id from operations where number = '${a6}')`) === '2000', 'nada aprobado y depósito de $20: el total es $0, vuelven los $20 y no falta pagar nada');
    ok(/"total_cents": ?0\b/.test(auditado(a6)) && !/pago/.test(auditado(a6)), 'la auditoría no dice «Efectivo»: no había nada por pagar en persona');
    const a7 = cita(A.id, 'auto', cot, 0, { k: 'cotiza', dep: 5000 }); bien(await accion(A.p, MANDAR, [A.id, a7, [L({ piezas: [{ n: 'Tapón', cents: 3000 }], horas: 0 })]]), 'mandar'); bien(await accion(c, DECIDIR, [a7, [linea(a7)], null]), 'aprobar'); await paso(A, a7, 'listo'); bien(await paso(A, a7, 'entregado'), 'entregado');
    ok(plata(a7) === '3180|180|0' && op(a7, 'surplus_cents') === '1820', 'aprobado ($31.80) menor que el depósito ($50): el total es lo aprobado y sobran $18.20');
    // Una devolución hecha en Stripe antes de cerrar sube payments.refunded_cents y no deja fila en refunds; la de después del cierre no sube lo que falta.
    const a8 = cita(A.id, 'auto', fijo, 10000, { k: 'fijo', dep: 5000 }), dev8 = (n) => sql(`update payments set refunded_cents = ${n}, status = '${n >= 5000 ? 'refunded' : 'partially_refunded'}' where kind = 'deposit' and operation_id = (select id from operations where number = '${a8}')`), falta8 = () => sql(`select cita_en_persona(id) from operations where number = '${a8}'`);
    dev8(2000); await paso(A, a8, 'listo'); bien(await paso(A, a8, 'entregado'), 'entregado'); const f8 = falta8(); dev8(5000);
    ok(f8 === '7000' && falta8() === '7000' && plata(a8) === '10000|0|10000', 'depósito de $50 con $20 devueltos antes: faltan $70, y una devolución de después no lo cambia');

    console.log('3 · Un solo cierre');
    const h2 = cita(H.id, 'hogar', vis, 8900, { k: 'visita', paso: 'road' }), a5 = cita(A.id, 'auto', dia, 8900, { k: 'diag' });
    for (const [n, num] of [[H, h2], [A, a5]]) for (const p of ['llego', 'nollego', 'terminada']) { const s = op(num, `status || status_detail`), r = await paso(n, num, p), dice = n === A && p === 'nollego' ? /^Esta cita ya cambió/ : /se cierra cuando la entregas/; if (r?.ok !== false || !dice.test(r.mensaje?.es) || op(num, `status || status_detail`) !== s) throw new Error(`${p}: ${JSON.stringify(r)}`); }
    // AUT-19 · «No llegó» sí existe en el taller, pero solo antes de recibir el carro: aquí ya está recibido y contesta que la cita cambió.
    ok(true, '«llegó», «no llegó» y «terminada» de Belleza se rechazan en Auto y Hogar, y nada cambia');
    sql(`update operations set scheduled_at = now() - interval '90 minutes' where number = '${h2}'`); bien(await paso(H, h2, 'llegue'), 'llegué'); sql(`set session_replication_role = replica; update operation_events set at = at - interval '15 minutes' where kind = 'arrived' and operation_id = (select id from operations where number = '${h2}')`); let r = await paso(H, h2, 'nadie'); bien(r, 'nadie');
    ok(op(h2, 'status_detail') === 'noshow' && plata(h2) === '8900|0|8900' && (await accion(H.p, PAGO, [H.id, h2, 'cash']))?.ok === false, '«No había nadie» no guarda total ni cómo se pagó');

    console.log('4 · Con tarjeta');
    sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ('${H.id}', 'acct_sim_${H.id}', 'enabled', true, true, '[]'::jsonb, '7788', true) on conflict (business_id) do nothing`);
    sql(`insert into delivery_settings (business_id, pay_card) values ('${H.id}', true) on conflict (business_id) do update set pay_card = true`);
    const h3 = cita(H.id, 'hogar', vis, 8900, { k: 'visita' }); await aprobar(H, h3, pm); await extra(H, h3, pm); bien(await accion(H.p, FINAL, [H.id, h3, { [linea(h3)]: 15075 }]), 'lo final'); await paso(H, h3, 'listo');
    ok(sql(`select count(*) from payments where status = 'held' and operation_id = (select id from operations where number = '${h3}')`) === '2', 'lo aprobado y el extra, retenidos');
    await c.goto(B + `/cita/${h3}`); await visto(c.getByRole('button', { name: 'Todo bien · se cobran $203.75' })).waitFor({ timeout: 20000 });
    await D.goto(B + `/panel/${H.id}/hoy?det=cita:${h3}`); await visto(D.getByRole('button', { name: 'Cerrar la visita · se cobran $203.75' })).waitFor({ timeout: 20000 });
    ok(await D.getByText('¿CÓMO TE PAGÓ?').count() === 0, 'los dos botones dicen que se cobran $203.75, y no se pregunta cómo pagó');
    const dos = await Promise.all([paso(H, h3, 'entregado', { pago: 'cash' }), accion(c, CLIENTE, [h3, 'recibi'])]);
    ok(dos.filter((x) => x?.ok).length === 1 && eventos(h3, 'done') === '1' && eventos(h3, 'settled') === '1', 'dos cierres a la vez: uno cierra');
    ok(plata(h3) === '20375|750|8900' && pagos(h3).startsWith('2|20375|') && op(h3, 'local_paid is null') === 't' && !/Efectivo/.test(auditado(h3)), 'se cobró una vez y el total es lo cobrado; no se anota nada en persona');
    // La reparación en segundo plano: la captura había fallado (la retención sigue viva con su monto) y el panel la reintenta.
    const cobrado = pagos(h3);
    sql(`update payments set status = 'held', captured_at = null, amount_cents = held_cents where kind = 'estimate' and operation_id = (select id from operations where number = '${h3}')`);
    sql(`update sim_intents set status = 'requires_capture', captured_cents = 0 where id = (select stripe_payment_intent from payments where kind = 'estimate' and operation_id = (select id from operations where number = '${h3}'))`);
    ok(sql(`select cita_en_persona(id) from operations where number = '${h3}'`) === '0', 'mientras se cobra, nadie dice que falte pagar en persona');
    await D.goto(B + `/panel/${H.id}/hoy`); for (let i = 0; i < 40 && pagos(h3) !== cobrado; i++) await D.waitForTimeout(250);
    ok(pagos(h3) === cobrado && plata(h3) === '20375|750|8900', `la reparación cobra lo mismo (${pagos(h3)}) y el total no se mueve`);

    console.log('5 · Belleza');
    const modo = sql(`select coalesce(modules_on::text, '') || '' from businesses where id = '${BAR}'`); if (!/citas/.test(modo)) { sql(`update businesses set modules_on = array_append(modules_on, 'citas') where id = '${BAR}'`); restaurar = () => sql(`update businesses set modules_on = array_remove(modules_on, 'citas') where id = '${BAR}'`); }
    const Z = { id: BAR, p: await (await br.newContext(ESC)).newPage() }; await entrar(Z.p, '5705550166'); await Z.p.goto(B + `/panel/${BAR}/hoy`);
    const b1 = cita(BAR, '', null, 4000, { dep: 1000, paso: 'live', desde: true });
    r = await paso(Z, b1, 'terminada', { final: 500 }); ok(r?.ok === false && op(b1, 'status') === 'confirmed', `el precio final no baja del depósito (${r?.mensaje?.es})`);
    await Z.p.goto(B + `/panel/${BAR}/hoy?det=cita:${b1}`); const pf = visto(Z.p.getByLabel('PRECIO FINAL')); await pf.waitFor({ timeout: 20000 });
    ok(/Cobras en el local desde \$30 /.test(await texto(Z.p)), 'sin tocar el precio final, el aviso dice «desde $30»');
    await pf.fill('10'); await visto(Z.p.getByText('no hay nada más que cobrar')).waitFor({ timeout: 5000 }); await pf.fill('55'); await visto(Z.p.getByText(/Cobras en el local \$45 \(el depósito de \$10/)).waitFor({ timeout: 5000 });
    ok(!/Cobras en el local desde|antes de empezar/.test(await texto(Z.p)), 'con el precio final escrito, el aviso dice los $45 que faltan, como la pregunta');
    await visto(Z.p.getByText('Otra forma', { exact: true })).click(); await foto(Z.p, pf, 'panel-belleza-computadora');
    await visto(Z.p.getByRole('button', { name: 'Terminada · cobrar' })).click(); await visto(Z.p.getByText('CÓMO TE PAGÓ', { exact: true })).waitFor({ timeout: 20000 });
    ok(plata(b1) === '5500|0|4000' && op(b1, `(details->>'desde') || '|' || local_paid`) === 'false|other' && pagos(b1) === '1|1000|0', '«Terminada · cobrar» con «desde»: total $55, los $45 de otra forma, y el depósito igual');
    await c.goto(B + `/cita/${b1}`); const rb = visto(c.getByText(/según Barbería El Primo/i)); await rb.waitFor({ timeout: 20000 }); ok(/\$45/.test(await texto(c)) && !/Desde \$/.test(await texto(c)) && /puso el precio final: \$55/.test(await texto(c)), 'la clienta lo ve en su cita, sin «Desde», y dice que el precio final lo puso el negocio'); await foto(c, rb, 'cliente-belleza-telefono'); await foto(Z.p, visto(Z.p.getByText('CÓMO TE PAGÓ', { exact: true })), 'panel-belleza-cerrada-computadora');
    const b2 = cita(BAR, '', null, 3000, { paso: 'live' }); bien(await paso(Z, b2, 'terminada', { final: 9900, pago: 'cash' }), 'terminada');
    ok(plata(b2) === '3000|0|3000' && op(b2, 'local_paid') === 'cash' && /"total_cents": ?3000/.test(auditado(b2)) && /Efectivo/.test(auditado(b2)) && !/9900/.test(auditado(b2)), 'con precio fijo, el total es el reservado aunque manden otro');

    console.log('6 · Cómo se pagó');
    r = await accion(c, PAGO, [A.id, a1, 'cash']); ok(r?.ok === false && op(a1, 'local_paid is null') === 't', 'la clienta no lo puede marcar');
    r = await accion(H.p, PAGO, [A.id, a1, 'cash']); const r2 = await accion(H.p, PAGO, [H.id, a1, 'cash']); ok(r?.ok === false && r2?.ok === false && op(a1, 'local_paid is null') === 't', 'otro negocio tampoco');
    // Alguien del taller sin «Pedidos y citas» en su acceso.
    const cs = await br.newContext(TEL), S0 = await cs.newPage(), telS = telLibre(); await entrar(S0, telS); let uS = sql(`select id from users where phone = '+1${telS}'`);
    if (!uS) uS = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${telS}', now(), 'Leo', 'Prueba', 'hzl', true) returning id`).split('\n')[0];
    sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ('${A.id}', '${uS}', 'staff', 'Leo Prueba', array['svc'], 'active')`); await S0.goto(B + '/');
    r = await accion(S0, PAGO, [A.id, a1, 'cash']); ok(r?.ok === false && op(a1, 'local_paid is null') === 't', 'alguien del equipo sin el permiso de citas tampoco');
    bien(await accion(A.p, PAGO, [A.id, a1, 'unpaid']), 'todavía no'); r = await accion(A.p, PAGO, [A.id, a1, 'unpaid']);
    ok(op(a1, 'local_paid') === 'unpaid' && r?.ok === false, '«todavía no me pagó», una vez');
    await c.goto(B + `/cita/${a1}`); await c.getByText('Tu dinero').first().waitFor({ timeout: 20000 }); ok(/según Taller TF/i.test(await texto(c)) && !/PAGADO/.test(await texto(c)), 'la clienta lo ve: según el negocio, falta pagar');
    const par = await Promise.all([accion(A.p, PAGO, [A.id, a1, 'card']), accion(A.p, PAGO, [A.id, a1, 'cash'])]);
    ok(par.filter((x) => x?.ok).length === 1 && eventos(a1, 'local_paid') === '2', 'después lo cambia a pagado; dos a la vez, una');
    const como = op(a1, 'local_paid'); r = await accion(A.p, PAGO, [A.id, a1, 'unpaid']); ok(r?.ok === false && op(a1, 'local_paid') === como, 'pagado ya no se cambia');
    ok(pagos(a1) === '0|0|0' && pagos(h1) === '0|0|0', 'ningún pago ni comisión de To\'Latino');
    // Los tres lados, con la cita que se pagó en efectivo.
    const cg = await br.newContext(ESC); await medios(cg); const C2 = await cg.newPage(); await entrar(C2, telC);
    for (const [p, n] of [[c, 'cliente-recibo-telefono'], [C2, 'cliente-recibo-computadora']]) { await p.goto(B + `/cita/${h1}`); const x = visto(p.getByText(/según Plomeria TF/i)); await x.waitFor({ timeout: 20000 }); await foto(p, x, n); }
    ok(/efectivo/i.test(await texto(c)) && /\$203\.75/.test(await texto(c)), 'la clienta: $203.75 en efectivo, según el negocio');
    await D.goto(B + `/panel/${H.id}/hoy?det=cita:${h1}`); await visto(D.getByText('CÓMO TE PAGÓ', { exact: true })).waitFor({ timeout: 20000 }); ok(/Efectivo/.test(await texto(D)) && /\$203\.75/.test(await texto(D)), 'el panel: $203.75, en efectivo');
    for (const [v, n] of [[ESC, 'computadora'], [TEL, 'telefono']]) {
      const S = await (await br.newContext(v)).newPage(); await entrar(S, '5705550199');
      await S.goto(B + `/admin/transacciones?q=${h1}`); await visto(S.getByText(new RegExp(h1))).waitFor({ timeout: 20000 }); const x = await texto(S);
      if (n === 'computadora') ok(/\$203\.75/.test(x) && /efectivo/i.test(x) && !/\$407\.50/.test(x), 'Transacciones: $203.75, en efectivo');
      sql(`insert into booking_policies (business_id, expires_h) values ('${H.id}', 4) on conflict (business_id) do update set expires_h = 4`);
      await S.goto(B + `/admin/negocios/${H.id}?tab=oper`); const y = visto(S.getByText(new RegExp(`${h1}.*203\\.75`))); await y.waitFor({ timeout: 20000 });
      if (n === 'computadora') ok(/efectivo/i.test(await texto(S)), 'la 360: lo mismo');
      ok(/Plazo para contestar una cita: 4 h con el local abierto/.test(await texto(S)), `la 360: el plazo que eligió el negocio para contestar una cita (${n})`); // 23 dic (H-1b)
      await foto(S, y, `360-${n}`);
    }

    console.log('7 · La migración 0582');
    // Todo en una transacción que se deshace: la 0582 vuelve a poner la cuenta de antes y toca TODAS las cerradas (también las de otras pruebas). ctid cambia si la segunda vuelta escribe.
    const SQL = fs.readFileSync(path.join(ENT.RAIZ, 'packages/db/migrations/0582_cita_total_final.sql'), 'utf8').replace(/^\s*(begin|commit);\s*$/gm, ''), L4 = [h1, a1, a2, h3].map((n) => `'${n}'`).join(',');
    ok(!/^\s*(begin|commit)\b/m.test(SQL), 'la migración corre dentro de la transacción de la prueba');
    const lee4 = `select 'LEE ' || string_agg(total_cents || '|' || tax_cents || '|' || subtotal_cents, ' ' order by array_position(array[${L4}], number::text)) || ' # ' || string_agg(ctid::text, ' ' order by number) from operations where number in (${L4});`;
    const sale = execSync(`docker exec -i ${ENT.DB} psql -qAt -v ON_ERROR_STOP=1 -U tolatino -d tolatino`, { input: `begin; set constraints all immediate; update operations set total_cents = subtotal_cents, tax_cents = 0 where number in (${L4});\n${SQL}\n${lee4}\n${SQL}\n${lee4}\nrollback;`, stdio: ['pipe', 'pipe', 'pipe'] }).toString().split('\n').filter((x) => x.startsWith('LEE '));
    ok(sale.length === 2 && sale[0].startsWith('LEE 20375|750|8900 20100|600|8900 15300|300|10000 20375|750|8900 #') && sale[1] === sale[0], `corrige las ya cerradas con la misma cuenta, y repetirla no cambia nada (${sale.join(' / ')})`);
    ok(plata(h2) === '8900|0|8900' && plata(b1) === '5500|0|4000' && plata(a5) === '8900|0|8900', '«no había nadie», Belleza y las que siguen abiertas quedan igual');

    console.log('8 · El recibo de una disputa');
    const disp = sql(`insert into disputes (stripe_dispute_id, operation_id, city_id, amount_cents, reason, status, simulated) select 'dp_sim_tf_' || id, id, city_id, 20375, 'general', 'needs_response', true from operations where number = '${h3}' returning id`).split('\n')[0];
    let recibo = null; const DI = cargarApp('apps/web/lib/disputas.ts', { 'apps/web/lib/pdf-simple.ts': { pdfTexto: (_t, l) => { recibo ??= l; return Buffer.from(l.join('\n')); } } });
    await DI.archivosEvidencia(disp); sql(`update disputes set status = 'won' where id = ${disp}`);
    const cents = (s) => { const m = /(-?)\$([\d,]+(?:\.\d\d)?)$/.exec(s); return m ? Math.round(Number(m[2].replace(/,/g, '')) * 100) * (m[1] ? -1 : 1) : null; };
    const iS = recibo.findIndex((x) => /^Subtotal/.test(x)), filas = recibo.slice(3, iS - 1).map(cents), sub = cents(recibo[iS]), tot = cents(recibo.find((x) => /^Total/.test(x)));
    console.log('    ' + recibo.slice(3).join('\n    '));
    ok(tot === 20375 && sub === 19625 && filas.length === 4 && filas.reduce((n, x) => n + x, 0) === sub && !/Adjustment/.test(recibo.join(' ')), 'las líneas (reserva, trabajo, extra y descuento) suman el subtotal, y con el impuesto dan $203.75');
  } finally {
    if (citas.length) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number in (${citas.map((x) => `'${x}'`).join(',')}) and status in ('pending', 'confirmed')`);
    for (const n of negocios) sql(`update businesses set status = 'closed' where id = '${n}'`);
    if (restaurar) restaurar();
    await br.close();
  }
  console.log('cita-total-final ✓'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
