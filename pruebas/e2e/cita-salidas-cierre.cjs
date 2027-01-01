// 23 dic (Citas · salidas, B-2; reglas 7, 12, 13 y 14 de docs/diseno/plan/citas-dinero-salidas.md) · Donde se juntan «No llegó», «No me atendieron», la rebaja acordada en la Ayuda y el cierre
// automático de las 48 horas, con el servidor real, en Auto, Hogar, Belleza, Doctores y Profesionales:
//   1. La pasada general de las 48 h, a la vez que alguien abre la cita: cierra cada una una vez y no cobra nada nuevo; no toca la que tiene un reclamo abierto ni dinero en marcha.
//   2. La rebaja acordada se aplica al cerrar, o queda cancelada si la cita no se dio.   3. «No llegó» con otro reclamo o con una rebaja: una sola devolución.   4. Si el proceso se cortó entre
//   guardar y devolver, el barrido termina.   5. «No llegó» no es una venta ni se reseña.   6. «No me atendieron» en Doctores y Profesionales.   7. El orden del candado: gana el primero, sea cual sea.
//   8. Los plazos salen de Configuración.   9. La Ayuda que ofrece «Tu cita».
const { chromium } = require('playwright');
const X = require('../lib/citas-negocio-base.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { sql, ok, bien, malo, msg, accion, idDe, cita, op, est, pago, salio, cobros, aviso, avisos, eventos, abiertas, barrido, callada, configurar, deOp, primero, B, ENT } = X;
const { Client } = require(require.resolve('pg', { paths: [ENT.RAIZ + '/apps/web'] }));
const uuid = () => require('crypto').randomUUID(), D3 = -3 * 1440, espera = (ms) => new Promise((s) => setTimeout(s, ms));

/* Dos acciones en un orden cierto: otra conexión tiene el candado del negocio, las dos esperan en fila y se suelta. Gana la que llegó primero. */
async function enFila(biz, a, b) {
  const k = new Client({ connectionString: ENT.DBURL }); await k.connect();
  const esperan = async () => Number((await k.query(`select count(*) from pg_locks where locktype = 'advisory' and not granted`)).rows[0].count);
  try {
    await k.query('begin'); await k.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [biz]);
    const pa = a(); for (let i = 0; i < 100 && (await esperan()) < 1; i++) await espera(50); if ((await esperan()) < 1) throw new Error('ASSERT la primera no esperó el candado');
    const pb = b(); for (let i = 0; i < 100 && (await esperan()) < 2; i++) await espera(50); if ((await esperan()) < 2) throw new Error('ASSERT la segunda no esperó el candado');
    await k.query('commit'); return await Promise.all([pa, pb]);
  } finally { await k.end(); }
}

(async () => {
  const br = await chromium.launch(), volver = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), c = Ana.p;
    volver.push(configurar('ayuda_tope_dia', 50));
    const N = { auto: X.negocio('NEG-AUTO', 'zauto', Dora), hogar: X.negocio('NEG-HOGAR', 'zhogar', Dora), bell: X.negocio('NEG-BELL', 'zbell', Dora), salud: X.negocio('NEG-SALUD', 'zsalud', Dora), pro: X.negocio('NEG-PRO', 'zpro', Dora) };
    await Dora.p.goto(B + `/panel/${N.auto.id}/hoy`); await c.goto(B + '/');
    const PASO = idDe('citaResponder', 'acciones-citas'), CX = idDe('citaCancelar', 'acciones-citas'), NEG = idDe('citaAyudaResponder', 'acciones-citas'), QUE = idDe('citaAccion', 'cita/[num]/acciones'), PEDIR = idDe('ayudaCitaPedir', 'ayuda/acciones');
    const paso = (n, num, p) => accion(Dora.p, PASO, [n.id, num, p, null, null]), cx = (n, num) => accion(Dora.p, CX, [n.id, num, 'No podemos atenderte']), yo = (num, que) => accion(c, QUE, [num, que, null, 999999]);
    const pide = (num, reason = 'noatendio', o = {}) => accion(c, PEDIR, [num, { reason, wants: 'rev', body: 'Llegué a mi hora y nadie me atendió en el local.', amount: null, fotos: [], ...o }]), contesta = (n, num, dec, monto = null) => accion(Dora.p, NEG, [n.id, num, dec, 'Tienes razón, disculpa.', monto, uuid(), primero(sql(`select extract(epoch from updated_at)::text from help_requests where operation_id = (select id from operations where number = '${num}')`))]);
    const reclamo = (num, reason, extra = {}) => { const k = Object.keys(extra), id = primero(sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status${k.length ? ', ' + k.join(', ') : ''}) select 'H-' || nextval('help_request_number_seq'), id, business_id, city_id, user_id, '${reason}', 'devolver', 'Prueba del cierre.', ${extra.agreed_cents ? `'answered'` : `'open'`}${k.map((x) => ', ' + extra[x]).join('')} from operations where number = '${num}' returning id`)); return id; };
    const acuerdo = (cents) => ({ agreed_cents: cents, agreed_state: `'agreed'`, agreed_at: 'now()', decision: `'ok'`, reply: `'Sí'`, reply_at: 'now()' }), ay = (num, que) => sql(`select ${que} from help_requests where operation_id = ${deOp(num)}`);
    const CS = cargarApp('apps/web/lib/citas-salidas.ts'), CF = cargarApp('apps/web/lib/citas-flujo.ts'), DS = cargarApp('apps/web/lib/devolucion-sola.ts'), pasada = async () => { await cargarApp('apps/web/lib/citas-salidas.ts').barrerSalidas(CF.AVISOS); await DS.barrerDeudas(); }; void CS;
    let r, rs;

    console.log('1 · La pasada general de las 48 horas');
    const casos = [];
    for (const [k, rubro, dom] of [['auto', 'auto', true], ['auto', 'auto', false], ['hogar', 'hogar', false], ['bell', '', false]]) {
      const n = N[k].id, a = callada(cita(n, Ana, rubro, D3, { dep: 2000, dom })), b = callada(cita(n, Ana, rubro, D3, { dep: 2000, pago: 'held', dom })); casos.push([k, a, b]);
    }
    const viva = cita(N.bell.id, Ana, '', D3, { dep: 1000, total: 4000, paso: 'live' }), salud = cita(N.salud.id, Ana, 'salud', D3, { total: 5000, paso: 'live' }), joven = cita(N.bell.id, Ana, '', -47 * 60, {});
    const rec = callada(cita(N.bell.id, Ana, '', D3, { dep: 1000 })), dev = callada(cita(N.bell.id, Ana, '', D3, { dep: 1000 })), ret = callada(cita(N.auto.id, Ana, 'auto', D3, { dep: 1000 })), taller = cita(N.auto.id, Ana, 'auto', D3, { dep: 1000, paso: 'work' });
    reclamo(rec, 'noatendio'); sql(`insert into refunds (payment_id, amount_cents, status, idem_key, reason, initiated_by) select id, 300, 'pending', 'prueba-${dev}', 'prueba', 'policy' from payments where operation_id = ${deOp(dev)}`);
    sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, seq) select id, user_id, business_id, city_id, 'estimate', 'card', 'pi_sim_ret_' || id, 5000, 5000, 0, 'held', 'visa', '4242', now(), true, 1 from operations where number = '${ret}'`);
    const sinTocar = [joven, rec, dev, ret, taller], antes = sinTocar.map(est).join(' '), plata = () => [...casos.flatMap(([, a]) => a), viva].map(cobros).join(' '), p0 = plata();
    await Promise.all([pasada(), pasada(), ...casos.slice(0, 2).map(([, a]) => c.request.get(B + `/cita/${a}`)), c.request.get(B + `/cita/${viva}`)]);
    for (const [k, a, b] of casos) ok(est(a) === 'expired|sinmarcar|' && pago(a) === 'refunded|2000' && salio(a) === '1|2000' && eventos(a, 'expired') === 1 && avisos(a, 'cita_sinmarcar') === 1 && est(b) === 'expired|sinmarcar|' && pago(b) === 'released|0', `${k}: se cierra una vez; lo cobrado vuelve una vez y lo retenido se suelta`);
    ok(op(viva, `status || '|' || total_cents || '|' || (local_paid is null)`) === 'done|4000|true' && eventos(viva, 'done') === 1 && op(salud, 'status') === 'done' && plata() === p0, 'en atención (Belleza y Doctores): se cierra con su total, y nadie cobra nada nuevo');
    ok(sinTocar.map(est).join(' ') === antes, 'con «No me atendieron» abierto, una devolución en camino, trabajo con su retención (lo decide el equipo), en el taller o antes de su plazo: no se toca');
    sql(`update refunds set status = 'failed' where idem_key = 'prueba-${dev}'`); sql(`update payments set status = 'released' where operation_id = ${deOp(ret)} and kind = 'estimate'`);
    await pasada(); ok(est(dev) === 'expired|sinmarcar|' && est(ret) === 'confirmed||' && avisos(ret, 'cita_equipo') === 1 && est(rec) === 'confirmed||', 'cuando esa devolución termina, sí se cierra; la del equipo y la del reclamo siguen esperando');

    console.log('2 · La rebaja acordada');
    // Solo se acuerda con el trabajo de Auto o de Hogar a medias, y esas no las cierra sola la app como hechas: si nadie marcó nada, el dinero queda como está y el caso pasa al equipo.
    const w1 = cita(N.auto.id, Ana, 'auto', D3, { dep: 2000, paso: 'road', dom: true }), w2 = cita(N.hogar.id, Ana, 'hogar', D3, { dep: 2000, paso: 'road' }), w3 = cita(N.bell.id, Ana, '', -30, { dep: 1000, paso: 'live' }), w4 = cita(N.hogar.id, Ana, 'hogar', D3, { dep: 2000, paso: 'ready' });
    for (const x of [w1, w2]) callada(x); for (const x of [w1, w2, w4]) reclamo(x, 'medias', acuerdo(500)); await Promise.all([pasada(), pasada()]);
    ok([w1, w2].every((x) => est(x) === 'expired|sinmarcar|' && ay(x, 'agreed_state') === 'cancelled' && pago(x) === 'captured|0' && salio(x) === '0|0'), 'si nadie marcó que se dio, no se mueve dinero solo');
    ok([w1, w2].every((x) => ay(x, `status || '|' || escalated_by`) === 'escalated|system' && sql(`select count(*) from queue_items where subject_kind = 'help_request' and status = 'open' and subject_id = '${ay(x, 'id')}'`) === '1' && eventos(x, 'rebate_review') === 1 && /rebaja/.test(aviso(x, 'cita_sinmarcar'))), 'y la rebaja que el negocio aceptó la revisa el equipo, una vez, dicho al cliente'); ok(est(w4) === 'confirmed|ready|' && ay(w4, 'agreed_state') === 'agreed', 'con el trabajo listo no se cierra sola: la rebaja sigue acordada');
    r = await pide(w3, 'medias', { amount: '5' }); ok(r?.ok === false && ay(w3, 'count(*)') === '0', `en Belleza no se acuerda a media cita (${msg(r)})`);

    console.log('3 · «No llegó» con otro reclamo');
    const j1 = cita(N.hogar.id, Ana, 'hogar', -260, { dep: 2000 }), j2 = cita(N.hogar.id, Ana, 'hogar', -260, { dep: 2000, paso: 'road' }), j3 = cita(N.auto.id, Ana, 'auto', -260, { dep: 2000, dom: true }), hid = reclamo(j3, 'noatendio');
    sql(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('sop', 'help_request', '${hid}', '${N.auto.id}', 'hzl', 'alta')`); reclamo(j2, 'win', acuerdo(700)); reclamo(j1, 'noatendio');
    rs = await Promise.all([yo(j1, 'nollego'), contesta(N.hogar, j1, 'ok')]); ok(/^cancelled\|\|(no_llego|no_atendio)$/.test(est(j1)) && salio(j1) === '1|2000' && /^(answered|resolved)$/.test(ay(j1, 'status')), `a la vez con «No me atendieron»: una cancela (${est(j1)}), y los $20 vuelven una vez`);
    bien(await yo(j3, 'nollego'), 'no llegó'); r = await contesta(N.auto, j3, 'ok'); ok(r?.ok === false && est(j3) === 'cancelled||no_llego' && salio(j3) === '1|2000' && /No llegó|no llegó/.test(ay(j3, 'resolution')) && sql(`select count(*) from queue_items where subject_kind = 'help_request' and subject_id = '${hid}' and status = 'open'`) === '0', `el otro reclamo se cierra con su motivo y sale de la cola del equipo («${ay(j3, 'resolution')}»)`);
    bien(await yo(j2, 'nollego'), 'no llegó con rebaja'); ok(est(j2) === 'cancelled|road|no_llego' && ay(j2, 'agreed_state') === 'cancelled' && salio(j2) === '1|2000', 'con una rebaja acordada: vuelve todo una vez y la rebaja queda cancelada'); await barrido('ayudaRebajas', 'citasNoAtendidas'); ok(salio(j2) === '1|2000' && salio(j1) === '1|2000', 'y el barrido no devuelve otra vez');

    console.log('4 · Se cortó entre guardar y devolver');
    for (const [k, rubro, razon, por] of [['hogar', 'hogar', 'no_llego', 'user'], ['auto', 'auto', 'negocio', 'business'], ['bell', '', 'negocio', 'business']]) {
      const x = cita(N[k].id, Ana, rubro, k === 'hogar' ? -300 : 600, { dep: 1800, dom: k === 'auto' }), pronto = cita(N[k].id, Ana, rubro, 600, { dep: 1800 }), corta = (y, min) => sql(`update operations set status = 'cancelled', cancel_reason = '${razon}', cancelled_by = '${por}', cancelled_at = now() - interval '${min} minutes' where number = '${y}'`); corta(x, 6); corta(pronto, 1);
      await Promise.all([pasada(), pasada(), c.request.get(B + `/cita/${x}`)]); await pasada();
      ok(pago(x) === 'refunded|1800' && salio(x) === '1|1800' && salio(pronto) === '0|0', `${k} (${razon}): el barrido devuelve los $18 una vez, y espera a la que acaba de pasar`);
      ok(avisos(x, 'dev_sola') === 1 && avisos(x, 'biz_dev_sola') === 1, `${k} (${razon}): y manda el aviso que faltó a cada parte, una vez`);
    }

    console.log('5 · No es una venta ni se reseña');
    const RS = cargarApp('apps/web/lib/resenas.ts'), DB = cargarApp('apps/web/lib/db.ts').db();
    const hecha = cita(N.hogar.id, Ana, 'hogar', -400, { status: 'done', paso: 'done' }); sql(`update operations set done_at = now() where number = '${hecha}'`);
    ok((await RS.opParaResena(DB, N.hogar.id, Ana.id, hecha))?.numero === hecha, 'una cita terminada se puede reseñar'); for (const x of [j1, j2]) if ((await RS.opParaResena(DB, N.hogar.id, Ana.id, x)) !== null) throw new Error('ASSERT reseña');
    ok(sql(`select count(*) from operations where number in ('${j1}', '${j2}', '${j3}') and (status = 'done' or done_at is not null or local_paid is not null)`) === '0' && sql(`select count(*) from notifications where ref_id in ('${j1}', '${j2}', '${j3}') and tpl like '%resena%'`) === '0', 'las de «No llegó» no cuentan como terminadas ni piden reseña');

    console.log('6 · «No me atendieron» en Doctores y Profesionales');
    for (const [k, tpl] of [['salud', 'sal_cita_noatendio'], ['pro', 'cita_noatendio']]) {
      const a = cita(N[k].id, Ana, k, -20, { dep: 1500 }), b = cita(N[k].id, Ana, k, -60, { dep: 1500 }); malo(await pide(a), /30 minutos/, `${k}: a los 20 minutos no`); bien(await pide(b), 'pedir'); ok(est(b) === 'confirmed||' && salio(b) === '0|0', `${k}: no se devuelve solo`);
      rs = await Promise.all([contesta(N[k], b, 'ok'), contesta(N[k], b, 'ok')]); ok(rs.filter((y) => y?.ok).length === 1 && est(b) === 'cancelled||no_atendio' && salio(b) === '1|1500' && avisos(b, tpl) === 1, `${k}: aceptado, vuelven los $15 una vez, con su aviso`);
    }

    console.log('7 · En fila: gana el primero');
    for (const [k, rubro, p] of [['hogar', 'hogar', 'llegue'], ['auto', 'auto', 'recibido'], ['bell', '', 'llego']]) {
      const a = cita(N[k].id, Ana, rubro, 20, { dep: 1000 }), b = cita(N[k].id, Ana, rubro, 20, { dep: 1000 });
      rs = await enFila(N[k].id, () => cx(N[k], a), () => paso(N[k], a, p)); ok(rs[0]?.ok && rs[1]?.ok === false && est(a) === 'cancelled||negocio' && salio(a) === '1|1000', `${k}: primero la cancelación, y «${p}» ya no entra`);
      rs = await enFila(N[k].id, () => paso(N[k], b, p), () => cx(N[k], b)); // 24 dic · En la casa y sin nada aprobado, el negocio todavía la cancela (vuelve todo); en el taller y en el local, no.
      if (k === 'hogar') ok(rs[0]?.ok && rs[1]?.ok && est(b) === 'cancelled|in|negocio' && salio(b) === '1|1000', 'hogar: primero «Llegué», y todavía se cancela: vuelve todo, una vez');
      else ok(rs[0]?.ok && rs[1]?.ok === false && /^confirmed\|(in|live)\|$/.test(est(b)) && salio(b) === '0|0', `${k}: primero «${p}», y ya no se cancela`);
    }
    const f1 = cita(N.bell.id, Ana, '', -60, { dep: 1000 }), f2 = cita(N.bell.id, Ana, '', -60, { dep: 1000 }), f3 = cita(N.hogar.id, Ana, 'hogar', -260, { dep: 1000 }); bien(await pide(f1), 'pedir'); bien(await pide(f2), 'pedir');
    rs = await enFila(N.bell.id, () => contesta(N.bell, f1, 'ok'), () => paso(N.bell, f1, 'llego')); ok(rs[0]?.ok && rs[1]?.ok === false && est(f1) === 'cancelled||no_atendio' && salio(f1) === '1|1000', '«No me atendieron» aceptado primero: queda cancelada y no se empieza');
    rs = await enFila(N.bell.id, () => cx(N.bell, f2), () => contesta(N.bell, f2, 'ok')); ok(rs[0]?.ok && est(f2) === 'cancelled||negocio' && salio(f2) === '1|1000' && ay(f2, 'status') === 'resolved', 'el negocio la cancela con el reclamo abierto: una devolución, y el reclamo se cierra');
    rs = await enFila(N.hogar.id, () => yo(f3, 'nollego'), () => paso(N.hogar, f3, 'llegue')); ok(rs[0]?.ok && rs[1]?.ok === false && est(f3) === 'cancelled||no_llego' && salio(f3) === '1|1000', '«No llegó» primero: «Llegué» ya no entra');

    // Lo que el cliente ya dijo no se le voltea: con su reclamo abierto el negocio no marca «No llegó», y pasado el tiempo de «No llegó» el negocio no marca «No había nadie».
    const f4 = cita(N.bell.id, Ana, '', -60, { dep: 1000 }), f5 = cita(N.hogar.id, Ana, 'hogar', -260, { dep: 1000, paso: 'in' }), f6 = cita(N.hogar.id, Ana, 'hogar', -30, { dep: 1000 }); bien(await pide(f4), 'pedir');
    malo(await paso(N.hogar, f6, 'nadie'), /Primero marca «Llegué»/, 'sin «Llegué», «No había nadie» no'); bien(await paso(N.hogar, f6, 'llegue'), 'llegué'); malo(await paso(N.hogar, f6, 'nadie'), /Espera hasta/, 'recién llegado, tampoco'); sql(`set session_replication_role = replica; update operation_events set at = at - interval '15 minutes' where kind = 'arrived' and operation_id = (select id from operations where number = '${f6}')`);
    malo(await paso(N.bell, f4, 'nollego'), /Contéstale en la Ayuda/, 'con «No me atendieron» abierto, «No llegó» no entra'); malo(await paso(N.hogar, f5, 'nadie'), /antes de las? /, 'pasada la franja y su espera, «No había nadie» ya no'); bien(await paso(N.hogar, f6, 'nadie'), 'nadie');
    ok(est(f4) === 'confirmed||' && est(f5) === 'confirmed|in|' && est(f6) === 'done|noshow|', 'a tiempo, sí');

    console.log('8 · Los plazos, desde Configuración');
    const S = await (await br.newContext(X.TEL)).newPage(); await X.entrar(S, '5705550199'); await S.goto(B + '/admin'); const CFG = idDe('configCambiar', 'acciones-config'), pon = async (k, v) => { volver.push(configurar(k, Number(sql(`select cfg_int('${k}')`)))); bien(await accion(S, CFG, [k, String(v), 'prueba']), k); };
    const g1 = cita(N.hogar.id, Ana, 'hogar', -155, { dep: 1000 }), g2 = cita(N.bell.id, Ana, '', -50, { dep: 1000 }), g3 = cita(N.bell.id, Ana, '', -30 * 60, { dep: 1000 });
    malo(await yo(g1, 'nollego'), /Todavía no/, '35 minutos después de la franja, no'); await pon('cita_nollego_min', 30); bien(await yo(g1, 'nollego'), 'con 30'); ok(salio(g1) === '1|1000', 'con el plazo en 30, sí');
    await pon('cita_noatendio_min', 60); malo(await pide(g2), /60 minutos|1 hora/, '«No me atendieron», con 60, a los 50 no'); await pon('cita_sinmarcar_h', 24); { const h = Number(sql(`select extract(hour from now() at time zone '${X.TZ}')`)); if (h >= 9 && h < 21) { await pasada(); ok(Math.round(Number(op(g3, `extract(epoch from (details #>> '{sm,hasta}')::timestamptz - now()) / 3600`))) <= 36 && avisos(g3, 'cita_sehizo') === 1, 'con 24 horas, el plazo que se le dice es el corto'); } else { await pasada(); ok(avisos(g3, 'cita_sehizo') === 0, 'de noche no se pregunta'); } } callada(g3); await pasada(); ok(est(g3) === 'expired|sinmarcar|', 'y se cierra al cumplirse');
    for (const k of ['cita_nollego_min', 'cita_noatendio_min', 'cita_sinmarcar_h']) { r = await accion(S, CFG, [k, '99999', 'prueba']); if (r?.ok !== false) throw new Error('ASSERT límites de ' + k); } ok(sql(`select count(*) from audit_entries where action = 'config.cambiar' and target_id = 'cita_nollego_min'`) !== '0', 'con sus límites y en la auditoría');
    while (volver.length > 1) volver.pop()();

    console.log('9 · La Ayuda que ofrece «Tu cita»');
    const ayuda = async (num) => { await c.goto(B + `/cita/${num}`); return /pedirAyuda\\?":(\{[^}]*\})/.exec(await c.content())?.[1].replace(/\\/g, '') ?? 'no está'; };
    const h1 = cita(N.hogar.id, Ana, 'hogar', -10, { paso: 'work' }), h2 = cita(N.bell.id, Ana, '', -40), h3 = cita(N.bell.id, Ana, '', 60), h4 = cita(N.hogar.id, Ana, 'hogar', 60);
    ok(/"puede":true,"momento":"media"/.test(await ayuda(h1)) && /"puede":true,"momento":"noatendio"/.test(await ayuda(h2)), 'con el trabajo empezado, y cuando no te atendieron');
    r = await ayuda(h3); ok(/"puede":false,"momento":null,"desde":"\d/.test(r) && /"puede":false,"momento":null,"desde":null/.test(await ayuda(h4)), `antes, la hora en que se abre; en la casa, nada (${r})`); bien(await pide(h2), 'pedir'); ok(/"puede":false/.test(await ayuda(h2)), 'ya pedida, no se ofrece otra vez');
    ok(abiertas(h2) === '0', 'y no queda nada más abierto');
  } finally { while (volver.length) volver.pop()(); X.limpiar(); await br.close(); }
  console.log('cita-salidas-cierre ✓'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
