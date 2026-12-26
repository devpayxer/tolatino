// PR-1 de Profesionales (23 dic; docs/diseno/plan/profesionales-1.md) · Las cuentas y las salidas de una consulta, con dinero, permisos y carreras. Por las acciones REALES del servidor, y las pantallas del
// cliente y del panel en teléfono y computadora, ES y EN. En orden: 1. la cuenta del total. 2. un cambio de precio con el caso contratado. 3. carreras. 4. cerrar (cliente y oficina). 5. sin total: aviso y
// cierre. 6. vence, avisa antes y se renueva. 7. «Sí pasó» y «No llegó» / «Sí estuve». 8. quién puede. 9. la oficina escribe primero. 10. la Ayuda desde la consulta. 11. lo que no es de Profesionales, igual.
const { chromium } = require('playwright');
const X = require('../lib/citas-negocio-base.cjs'); // su ok() escribe cada ✓
const { detalleOPagina } = require('../lib/detalle.cjs');
const { sql, ok, bien, malo, accion, idDe, cita, op, est, aviso, avisos, eventos, barrido, configurar, deOp, primero, cobros, B, ENT } = X;
const { Client } = require(require.resolve('pg', { paths: [ENT.RAIZ + '/apps/web'] }));
const pausa = (ms) => new Promise((s) => setTimeout(s, ms)), CAP = ENT.S + '/cap/';
/* Dos acciones en un orden cierto: otra conexión tiene el candado del negocio, las dos esperan en fila y se suelta. Gana la que llegó primero. */
async function enFila(biz, a, b) {
  const k = new Client({ connectionString: ENT.DBURL }); await k.connect();
  const esperan = async () => Number((await k.query(`select count(*) from pg_locks where locktype = 'advisory' and not granted`)).rows[0].count);
  try {
    await k.query('begin'); await k.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [biz]);
    const pa = a(); for (let i = 0; i < 100 && (await esperan()) < 1; i++) await pausa(50); if ((await esperan()) < 1) throw new Error('ASSERT la primera no esperó el candado');
    const pb = b(); for (let i = 0; i < 100 && (await esperan()) < 2; i++) await pausa(50); if ((await esperan()) < 2) throw new Error('ASSERT la segunda no esperó el candado');
    await k.query('commit'); return await Promise.all([pa, pb]);
  } finally { await k.end(); }
}
// Seguridad · S-99 · «Abrir con motivo», fila por fila y con los botones de verdad, hasta que `listo` diga que ya está.
const conMotivo = async (p, listo, max = 20) => {
  const bot = () => p.getByRole('button', { name: 'Abrir con motivo' }).filter({ visible: true }), si = p.getByRole('button', { name: 'Abrir', exact: true }).filter({ visible: true });
  for (let i = 0; i < max && !(await listo()); i++) {
    const k = await bot().count(); if (!k) break;
    await bot().first().click(); await p.getByText('La persona pidió ayuda y hay que revisar su caso.').filter({ visible: true }).first().click(); await si.first().click();
    let ya = false; for (let j = 0; j < 80 && !ya; j++) { ya = !(await si.count()) && (await bot().count()) === k - 1; if (!ya) await new Promise((r) => setTimeout(r, 250)); }
    if (!ya) throw new Error('ASSERT abrir con motivo no abrió la fila');
  }
  for (let j = 0; j < 40 && !(await listo()); j++) await new Promise((r) => setTimeout(r, 250)); // la última tarda en volver a pintarse
  return listo();
};
(async () => {
  const br = await chromium.launch(), volver = [], err = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Beto = await X.persona(br, 'Beto'), Dora = await X.persona(br, 'Dora'), Otra = await X.persona(br, 'Olga'), Mira = await X.persona(br, 'Mira'), Citas = await X.persona(br, 'Caro');
    for (const p of [Ana.p, Dora.p]) p.on('pageerror', (e) => err.push(e.message));
    volver.push(configurar('ayuda_tope_dia', 50));
    const N = X.negocio('NEG-PRO', 'zpro', Dora), N2 = X.negocio('NEG-PRO', 'zpro2', Otra);
    X.miembro(N.id, 'Mira Sola', { uid: Mira.id, acc: 'cat' }); X.miembro(N.id, 'Caro Citas', { uid: Citas.id, acc: 'ord' });
    await Promise.all([Ana.p.goto(B + '/'), Beto.p.goto(B + '/'), Dora.p.goto(B + `/panel/${N.id}/hoy`), Otra.p.goto(B + `/panel/${N2.id}/hoy`), Mira.p.goto(B + '/'), Citas.p.goto(B + `/panel/${N.id}/hoy`)]);
    const PASO = idDe('proPaso', 'acciones-total'), TOT = idDe('totalMandar', 'acciones-total'), DEC = idDe('totalDecidir', 'cita/[num]/acciones'), CASO = idDe('casoAccion', 'cita/[num]/acciones'), FLU = idDe('citaResponder', 'acciones-citas'), QUE = idDe('citaAccion', 'cita/[num]/acciones'),
      MSJ = idDe('mensajeResponder', 'acciones-mensajes'), PEDIR = idDe('ayudaCitaPedir', 'ayuda/acciones');
    const paso = (num, q, x, p = Dora.p, n = N) => accion(p, PASO, [n.id, num, q, ...(x ? [x] : [])]), total = (num, f, p = Dora.p, n = N) => accion(p, TOT, [n.id, num, { fee: 50000, gov: 46500, hours: null, extras: [], ...f }]),
      dec = (num, si, v, xs = [], p = Ana.p) => accion(p, DEC, [num, si, v, xs]), caso = (num, q, x, p = Ana.p) => accion(p, CASO, [num, q, ...(x ? [x] : [])]), flujo = (num, q, p = Dora.p, n = N) => accion(p, FLU, [n.id, num, q, null, null]);
    const DET = { modo: 'oficina', k: 'cons', cred: true, honorario: 7500, gov: 0, legal: true, svc: { es: 'Consulta de inmigración', en: 'Immigration consultation' }, precio: { es: '$75 · SE DESCUENTA SI LO CONTRATAS', en: '$75 · CREDITED IF YOU HIRE' } };
    const pro = (at, o = {}) => cita(N.id, Ana, 'pro', at, { total: 7500, ...o, det: { ...DET, ...(o.det ?? {}) } });
    const evento = (num, kind, dias) => sql(`insert into operation_events (operation_id, kind, actor, at) values (${deOp(num)}, '${kind}', 'system', now() - interval '${dias} days')`);
    const wt = (num, que = `string_agg(version || ':' || status, ',' order by version)`) => sql(`select ${que} from written_totals where operation_id = ${deOp(num)}`);
    const vence = (num, cuando) => sql(`update written_totals set valid_until = ${cuando} where operation_id = ${deOp(num)} and status = 'sent'`);
    const consultada = async (at = -60) => { const n = pro(at); bien(await paso(n, 'consulta'), 'pasó la consulta'); return n; };
    const contratada = async (f = {}, xs = []) => { const n = await consultada(); bien(await total(n, f), 'total'); bien(await dec(n, true, 1, xs), 'acepta'); return n; };

    console.log('── 1 · La cuenta');
    const a = await consultada();
    bien(await total(a), 'manda'); ok(wt(a, `fee_cents || '|' || credit_cents || '|' || gov_cents || '|' || total_cents`) === '50000|7500|46500|89000', '$500 − $75 + $465 = $890 en la base');
    ok(/\$890/.test(aviso(a, 'pro_total')), 'el aviso al cliente dice $890');
    await Ana.p.goto(B + `/cita/${a}`); await Ana.p.getByText('Te mandaron el total: $890').first().waitFor(); ok(true, 'y su pantalla también');
    const futura = pro(120); malo(await paso(futura, 'consulta'), /Todavía no es la hora/, '«Pasó la consulta» antes de su hora: no');
    malo(await flujo(pro(-40), 'llego'), /./, 'Profesionales no usa «Llegó»');
    malo(await total(futura), /después de la consulta/, 'sin consulta no hay total');

    console.log('── 2 · Cambio de precio con el caso contratado');
    const k = await contratada({ extras: [{ es: 'Traducción certificada', cents: 6000 }, { es: 'Mensajería', cents: 2000 }] }, [0]);
    ok(op(k, `status_detail || '|' || total_cents`) === 'hired|48500', 'contratado: a la oficina $500 − $75 + $60 = $485');
    malo(await total(k, { fee: 60000 }), /por qué cambia/, 'sin motivo no se manda');
    malo(await total(k, { fee: 60000, motivo: 'porque si' }), /por qué cambia/, 'con un motivo fuera de la lista, tampoco');
    malo(await total(k, { motivo: 'alcance' }), /mismo total/, 'el mismo total no es un cambio');
    malo(await total(k, { fee: 60000, motivo: 'baja' }), /no baja/, '«sale en menos» y sube: no');
    bien(await total(k, { fee: 60000, motivo: 'alcance' }), 'cambio'); ok(wt(k) === '1:accepted,2:sent' && op(k, `status_detail || '|' || total_cents`) === 'hired|48500', 'el cambio espera: vale el aceptado y el caso sigue igual');
    ok(wt(k, `max(kept) || '|' || (array_agg(extras->0->'name'->>'es' order by version desc))[1]`) === '1|Traducción certificada', 'lo que ya aceptó va escrito en la versión nueva');
    ok(/\$1,050/.test(aviso(k, 'pro_cambio')), 'el aviso dice el total nuevo con lo aceptado: $1,050');
    malo(await paso(k, 'terminado'), /cambio de precio sin contestar/, '«Terminó» con un cambio abierto: no');
    malo(await dec(k, true, 1), /versión nueva/, 'aceptar la versión vieja: no');
    bien(await dec(k, false, 2), 'dice que no'); ok(wt(k) === '1:accepted,2:declined' && est(k) === 'confirmed|hired|', 'su «no» deja el caso como estaba'); ok(avisos(k, 'biz_pro_cambio_no') > 0, 'y la oficina lo sabe');
    bien(await total(k, { fee: 60000, motivo: 'alcance' }), 'otro'); bien(await paso(k, 'retirar'), 'retira'); ok(wt(k) === '1:accepted,2:declined,3:superseded' && est(k) === 'confirmed|hired|', 'la oficina lo retira');
    malo(await dec(k, true, 3), /ya no está vigente/, 'y ya no se puede aceptar');
    bien(await total(k, { fee: 60000, motivo: 'gobierno' }), 'otro más'); vence(k, `now() - interval '1 minute'`);
    malo(await dec(k, true, 4), /venció/, 'vencido no se acepta'); await barrido('totales'); await barrido('totales');
    ok(wt(k).endsWith('4:expired') && est(k) === 'confirmed|hired|', 'un cambio que vence no cierra el caso'); ok(avisos(k, 'pro_cambio_fin') === 2 && avisos(k, 'biz_pro_cambio_fin') >= 1, 'y se avisa una sola vez (más la del retirado)');
    bien(await total(k, { fee: 60000, motivo: 'alcance', extras: [{ es: 'Copias', cents: 1000 }] }), 'el bueno'); bien(await dec(k, true, 5, []), 'acepta el cambio');
    ok(op(k, `status_detail || '|' || total_cents`) === 'hired|58500' && wt(k, `(array_agg(array_to_string(accepted_extras, ',') order by version desc))[1]`) === '0', 'aceptado: $600 − $75 + $60 = $585; el extra nuevo que no marcó no se suma');
    ok(wt(k, `count(*) filter (where status = 'accepted' and version = 1 and total_cents = 89000)`) === '1', 'el acuerdo anterior queda intacto en la base');
    let fijo = false; try { sql(`update written_totals set change_reason = 'baja' where operation_id = ${deOp(k)} and version = 5`); } catch { fijo = true; } ok(fijo, 'y el aceptado no se puede tocar');
    bien(await paso(k, 'terminado'), 'terminó'); ok(est(k) === 'done|done|', 'sin cambio abierto, termina');
    ok(cobros(k) === '0|0', 'nada se cobró en la app');

    console.log('── 3 · Carreras');
    let q = await consultada(); bien(await total(q), 'v1');
    let [r1, r2] = await enFila(N.id, () => dec(q, true, 1), () => total(q, { fee: 90000 })); ok(r1.ok && !r2.ok && wt(q) === '1:accepted', 'acepta primero: la versión que llega después no entra sin motivo');
    q = await consultada(); bien(await total(q), 'v1'); [r1, r2] = await enFila(N.id, () => total(q, { fee: 90000 }), () => dec(q, true, 1)); ok(r1.ok && !r2.ok && wt(q) === '1:superseded,2:sent', 'manda otra primero: aceptar la vieja no entra');
    q = await contratada(); bien(await total(q, { fee: 60000, motivo: 'alcance' }), 'cambio'); [r1, r2] = await enFila(N.id, () => dec(q, true, 2), () => paso(q, 'retirar')); ok(r1.ok && !r2.ok && wt(q) === '1:accepted,2:accepted', 'aceptar y retirar: gana uno');
    q = await contratada(); [r1, r2] = await enFila(N.id, () => caso(q, 'cerrar', { m: 'yano' }), () => paso(q, 'terminado')); ok(r1.ok && !r2.ok && est(q) === 'done|sinterminar|', 'cerrar y terminar: gana uno');

    console.log('── 4 · Cerrar');
    q = await consultada(); bien(await caso(q, 'cerrar'), 'cierra'); ok(est(q) === 'done|nohire|' && op(q, `details->'cierre'->>'por'`) === 'cliente', 'el cliente cierra mientras espera el total');
    q = await consultada(); bien(await total(q), 't'); bien(await caso(q, 'cerrar'), 'cierra'); ok(wt(q) === '1:declined', 'con el total en la mano, el total queda rechazado'); malo(await total(q), /después de la consulta/, 'y como él cerró, la oficina no lo reabre');
    q = await contratada(); bien(await total(q, { fee: 60000, motivo: 'alcance' }), 'cambio'); malo(await caso(q, 'cerrar'), /motivo/, 'contratado, pide el motivo'); malo(await caso(q, 'cerrar', { m: 'zzz' }), /motivo/, 'de la lista');
    bien(await caso(q, 'cerrar', { m: 'otra', copia: true }), 'cierra'); ok(est(q) === 'done|sinterminar|' && wt(q) === '1:accepted,2:superseded' && op(q, `details->'cierre'->>'copia'`) === 'true', 'cierra su trámite, pide copia y el cambio abierto se retira');
    ok(!/otra/.test(op(q, `(details->'cierre')::text`)) && sql(`select close_code from op_private where operation_id = ${deOp(q)}`) === 'otra', 'el motivo va a lo privado, no a la cita');
    const cierreCliente = q;
    const hoy = sql(`select (now() at time zone 'America/New_York')::date`), en = (d) => sql(`select (now() at time zone 'America/New_York')::date + ${d}`);
    q = await contratada(); malo(await paso(q, 'nopuedo'), /motivo/, 'la oficina: sin motivo, no'); malo(await paso(q, 'nopuedo', { m: 'constructor', cerca: false }), /motivo/, 'ni uno que no es de la lista'); malo(await paso(q, 'nopuedo', { m: 'tiempo', cerca: true, fecha: en(3) }), /habla primero/, 'con una fecha cerca y sin hablar con el cliente: no');
    malo(await paso(q, 'nopuedo', { m: 'tiempo', cerca: true, fecha: en(9), hable: true }), /próximos 7 días/, 'fecha fuera de los 7 días: no'); void hoy;
    bien(await paso(q, 'nopuedo', { m: 'notomar', cerca: true, fecha: en(3), hable: true }), 'no puede seguir'); ok(est(q) === 'done|sinterminar|' && avisos(q, 'pro_nosigue') === 1, 'queda cerrado sin terminar y el cliente lo sabe');
    ok(sql(`select (near_enc is not null)::text from op_private where operation_id = ${deOp(q)}`) === 'true' && !op(q, 'details::text').includes(en(3)), 'la fecha se guarda cifrada');
    ok(!/cerca|near/.test(op(q, 'details::text') + sql(`select string_agg(note::text, ' ') from operation_events where operation_id = ${deOp(q)}`)), 'ni la cita ni su historial dicen que hay una fecha cerca');
    const viejo = await contratada(); bien(await paso(viejo, 'nopuedo', { m: 'tiempo', cerca: true, fecha: en(2), hable: true }), 'cierra otro'); sql(`update operations set done_at = now() - interval '400 days' where number = '${viejo}'`);
    ok(sql(`select (reason is null)::text from op_private where operation_id = ${deOp(viejo)}`) === 'true', 'sin situación marcada');
    const dejado = q; await Ana.p.goto(B + `/cita/${q}`); await Ana.p.getByText('La oficina no puede seguir').first().waitFor(); const T = await Ana.p.locator('body').innerText(), [, m3, d3] = en(3).split('-').map(Number);
    ok(T.includes(`hay una fecha el ${d3}/${m3}`) && !/No puedo tomarlo/i.test(T), 'el cliente ve la fecha y no «No puedo tomarlo»');
    ok(!(await Ana.p.content()).includes('notomar'), 'ni viene escondido en la página');
    malo(await paso(await consultada(), 'nopuedo', { m: 'tiempo', cerca: false }), /ya cambió/, '«No puedo seguir» es solo de un caso contratado'); malo(await paso(await consultada(), 'terminado'), /Primero el cliente acepta/, '«Terminó» sin contrato: no');
    q = await consultada(); bien(await total(q), 't'); bien(await paso(q, 'sintotal'), 'cierra sin total'); ok(est(q) === 'done|sintotal|' && wt(q) === '1:superseded' && avisos(q, 'pro_sintotal') === 1, 'la oficina cierra sin total y se retira el mandado');

    console.log('── 5 · Falta el total: aviso a los 7 días, cierre a los 30');
    const f6 = pro(-6 * 1440, { paso: 'consulted' }), f8 = pro(-8 * 1440, { paso: 'consulted' }), f31 = pro(-31 * 1440, { paso: 'consulted' }), hv = await contratada();
    evento(f6, 'consulted', 6); evento(f8, 'consulted', 8); evento(f31, 'consulted', 31); evento(hv, 'consulted', 90); sql(`update operations set updated_at = now() - interval '90 days' where number = '${hv}'`);
    await barrido('totales'); await barrido('totales');
    ok(avisos(f6, 'biz_pro_falta') === 0 && avisos(f8, 'biz_pro_falta') === 2 && est(f8) === 'confirmed|consulted|', 'a los 6 días nada; a los 8, avisa a la oficina');
    ok(sql(`select string_agg(user_id::text, ',' order by user_id) from notifications where tpl = 'biz_pro_falta' and ref_id = '${f8}'`) === [Dora.id, Citas.id].sort().join(','), 'uno a la dueña y uno a quien lleva «Hoy», una sola vez cada uno; a quien lleva otra parte, no');
    // El borrado de lo privado corre a lo sumo una vez por minuto: se espera (hasta 80 s) a que pase, con vueltas reales del barrido.
    const borrado = () => sql(`select (near_enc is null and close_code is null and purge_at is not null)::text from op_private where operation_id = ${deOp(viejo)}`) === 'true';
    for (let i = 0; i < 40 && !borrado(); i++) { await Ana.p.goto(B + `/cita/${viejo}`); await pausa(2000); }
    ok(borrado(), 'cumplido su plazo, el motivo y la fecha se borran aunque no hubiera situación marcada');
    ok(est(f31) === 'done|sintotal|' && avisos(f31, 'pro_sintotal') === 1 && avisos(f31, 'biz_pro_sintotal') >= 1 && avisos(f31, 'pro_terminado') === 0, 'a los 31 se cierra sin total, con aviso a los dos y sin decir «terminado»');
    ok(est(hv) !== 'done|sintotal|', 'un caso contratado no se cierra nunca solo');

    console.log('── 6 · Vence, avisa antes y se renueva');
    const v1 = await consultada(); bien(await total(v1), 't'); await barrido('totales'); ok(avisos(v1, 'pro_total_vence') === 0, 'con tiempo de sobra no se avisa');
    vence(v1, `now() + interval '2 days'`); await barrido('totales'); await barrido('totales'); ok(avisos(v1, 'pro_total_vence') === 1, 'a 2 días de vencer, un solo aviso');
    vence(v1, `now() - interval '1 hour'`); await barrido('totales'); ok(est(v1) === 'done|nohire|' && op(v1, `details->'cierre'->>'por'`) === 'vencio' && avisos(v1, 'pro_total_fin') === 1 && avisos(v1, 'biz_pro_total_fin') >= 1, 'vence: se cierra y lo saben los dos');
    sql(`update written_totals set valid_until = now() - interval '29 days' where operation_id = ${deOp(v1)}`); sql(`update operations set free_quota_month = null where number = '${v1}'`);
    bien(await total(v1, { fee: 40000 }), 'día 29'); ok(est(v1) === 'confirmed|quote|' && op(v1, `(done_at is null and details->'cierre' is null)::text`) === 'true' && wt(v1) === '1:expired,2:sent' && op(v1, `coalesce(free_quota_month::text, 'no')`) === 'no', 'el día 29 otro total reabre la misma consulta y no gasta el tope');
    const v2 = await consultada(); bien(await total(v2), 't'); vence(v2, `now() - interval '31 days'`); await barrido('totales'); malo(await total(v2), /después de la consulta/, 'el día 31 ya no');

    console.log('── 7 · «Sí pasó», «No llegó» y «Sí estuve»');
    const sm = (dias, o = {}) => { const n = pro(-(dias + 2) * 1440, { status: 'expired', paso: 'sinmarcar', ...o }); evento(n, 'expired', dias); return n; };
    // Otra reserva posterior con la oficina impide «Sí pasó»: cada una va con un cliente sin más citas después.
    const deBeto = (dias) => { const n = cita(N.id, Beto, 'pro', -(dias + 2) * 1440, { total: 7500, status: 'expired', paso: 'sinmarcar', det: DET }); evento(n, 'expired', dias); return n; };
    const s8 = deBeto(8); malo(await paso(s8, 'sipaso'), /Ya no se puede/, 'día 8: no'); const s6 = deBeto(6); bien(await paso(s6, 'sipaso'), 'día 6'); ok(est(s6) === 'confirmed|consulted|' && avisos(s6, 'pro_reabre') === 1, 'día 6: vuelve a esperar el total, con aviso al cliente');
    const otraDespues = sm(3); pro(300); malo(await paso(otraDespues, 'sipaso'), /Ya no se puede/, 'si ya reservó otra, no');
    const cx = pro(-60, { status: 'cancelled' }); malo(await paso(cx, 'sipaso'), /Ya no se puede/, 'una cancelada, tampoco');
    const n29 = pro(-29), n31 = pro(-32); sql(`update operations set free_quota_month = to_char(now(), 'YYYY-MM') where number = '${n31}'`); const cuota = op(n31, 'free_quota_month');
    sql(`update operations set scheduled_at = now() - interval '29 minutes' where number = '${n29}'`); // la hora exacta: la de la base de pruebas va recortada al minuto y a :59 ya eran 30
    malo(await flujo(n29, 'nollego'), /./, '«No llegó» a los 29 min: no'); bien(await flujo(n31, 'nollego'), 'a los 31'); ok(est(n31) === 'done|noshow|' && avisos(n31, 'pro_nollego') === 1 && op(n31, `(free_quota_month is null)::text`) === 'true', 'a los 32 sí: el cliente lo sabe y no gasta el tope del mes');
    ok(!/\{\w+\}/.test(aviso(n31, 'pro_nollego')), `el aviso va completo: «${aviso(n31, 'pro_nollego')}»`);
    await Ana.p.goto(B + `/cita/${n31}`); await Ana.p.getByRole('button', { name: 'Sí estuve' }).first().waitFor(); ok(!(await Ana.p.getByText('¿Cómo te atendieron?').count()), 'puede decir «Sí estuve» y no se le pide reseña'); await Ana.p.screenshot({ path: CAP + 'pro1-nollego-m.png', fullPage: true });
    bien(await caso(n31, 'siestuve'), 'sí estuve'); ok(est(n31) === 'confirmed|consulted|' && op(n31, `details->>'disputa'`) === 'true' && op(n31, 'free_quota_month') === cuota && avisos(n31, 'biz_pro_siestuve') >= 1, 'se reabre, queda escrito que no coinciden y la cuota vuelve');
    const RES = (num) => { const f = require('fs').readFileSync(ENT.RAIZ + '/apps/web/lib/resenas.ts', 'utf8').match(/and (not \(o\.details->>'disputa'.*?t\.operation_id = o\.id\)\))/)[1]; return sql(`select (${f})::text from operations o where o.number = '${num}'`); };
    bien(await caso(n31, 'cerrar'), 'cierra'); ok(est(n31) === 'done|nohire|' && RES(n31) === 'false', 'negar el «No llegó» y cerrar no da una reseña verificada'); ok(RES(k) === 'true', 'una consulta normal, sí');
    await Ana.p.goto(B + `/cita/${n31}`); await Ana.p.getByText('No contrataste').first().waitFor(); ok(!(await Ana.p.getByText('¿Cómo te atendieron?').count()), 'ni se le ofrece');
    const n8 = pro(-9 * 1440, { status: 'done', paso: 'noshow' }); sql(`update operations set done_at = now() - interval '8 days' where number = '${n8}'`); malo(await caso(n8, 'siestuve'), /Pasó el tiempo/, 'a los 8 días ya no');
    malo(await accion(Ana.p, QUE, [pro(-20), 'cancelar', 0]), /./, 'pasada la hora el cliente ya no la cancela');

    console.log('── 8 · Quién puede');
    const p1 = await consultada(); for (const [quien, p, n] of [['otra oficina', Otra.p, N2], ['otra oficina con el negocio ajeno', Otra.p, N], ['alguien del equipo sin «Citas»', Mira.p, N], ['el propio cliente', Ana.p, N]]) for (const s of ['sintotal', 'nopuedo', 'retirar', 'terminado']) { const r = await paso(p1, s, { m: 'tiempo', cerca: false }, p, n); if (r?.ok !== false) throw new Error(`ASSERT ${quien} pudo ${s}`); }
    ok(est(p1) === 'confirmed|consulted|', 'otra oficina, un miembro sin permiso y el cliente: ninguna acción de la oficina'); for (const p of [Otra.p, Mira.p]) { const r = await total(p1, {}, p); if (r?.ok !== false) throw new Error('ASSERT mandó un total ajeno'); } ok(wt(p1) === '', 'ni mandan totales');
    bien(await total(p1, {}, Citas.p), 'quien lleva las citas, sí'); for (const r of [await dec(p1, true, 1, [], Beto.p), await caso(p1, 'cerrar', null, Beto.p), await caso(p1, 'siestuve', null, Beto.p)]) if (r?.ok !== false) throw new Error('ASSERT otro cliente decidió'); ok(est(p1) === 'confirmed|quote|', 'otro cliente no decide ni cierra');
    const auto = cita(N.id, Ana, 'auto', -60); malo(await paso(auto, 'consulta'), /no existe/, 'una cita que no es de Profesionales no entra por aquí');

    console.log('── 9 · La oficina escribe primero');
    const hilos = () => sql(`select count(*) from chat_threads where business_id = '${N.id}' and user_id = '${Ana.id}'`);
    const m1 = await accion(Dora.p, MSJ, [N.id, p1, 'Hola, trae tu pasaporte a la oficina.', null]); bien(m1, 'escribe'); ok(hilos() === '1' && sql(`select count(*) from chat_messages m join chat_threads t on t.id = m.thread_id where t.business_id = '${N.id}'`) === '1', 'con una consulta viva abre la conversación');
    for (const [quien, r] of [['sin permiso de Mensajes', await accion(Citas.p, MSJ, [N.id, p1, 'Hola', null])], ['otra oficina', await accion(Otra.p, MSJ, [N2.id, p1, 'Hola', null])], ['con una cancelada', await accion(Dora.p, MSJ, [N.id, cx, 'Hola', null])], ['con una cerrada hace 8 días', await accion(Dora.p, MSJ, [N.id, n8, 'Hola', null])]]) malo(r, /./, quien + ': no');
    sql(`update businesses set status = 'suspended' where id = '${N2.id}'`); { const y = cita(N2.id, Beto, 'pro', 60, { det: DET }); malo(await accion(Otra.p, MSJ, [N2.id, y, 'Hola', null]), /./, 'una oficina suspendida: no'); } sql(`update businesses set status = 'active' where id = '${N2.id}'`);
    ok(hilos() === '1' && sql(`select count(*) from chat_threads where business_id = '${N2.id}'`) === '0', 'y no queda ninguna conversación de más');

    console.log('── 10 · La Ayuda, desde la consulta');
    const h = await consultada(), pide = (num, reason) => accion(Ana.p, PEDIR, [num, { reason, wants: 'rev', body: 'Me cobraron otra cosa en la oficina.', amount: null, fotos: [] }]);
    malo(await pide(h, 'nohizo'), /Elige qué pasó/, 'sin contrato no hay «no hicieron el trámite»'); bien(await pide(h, 'contesta'), 'no contestan'); ok(est(h) === 'confirmed|consulted|', 'pide ayuda y la consulta no cambia'); bien(await total(h), 'la oficina todavía puede mandar el total');
    const hn = pro(-60); bien(await pide(hn, 'noatendio'), 'no me atendieron'); malo(await paso(hn, 'consulta'), /no lo atendieron/, 'con «No me atendieron» sin contestar, «Pasó la consulta» se rechaza'); malo(await flujo(hn, 'nollego'), /./, 'y «No llegó» también');

    console.log('── 11 · Lo que no es de Profesionales, igual que antes');
    const env = cita(N.id, Beto, 'envio', -60, { paso: 'quote' }); sql(`insert into written_totals (operation_id, business_id, city_id, version, fee_cents, total_cents, valid_until) select id, business_id, city_id, 1, 10000, 10000, now() - interval '1 hour' from operations where number = '${env}'`);
    await barrido('totales'); ok(est(env) === 'done|nohire|' && wt(env) === '1:expired' && avisos(env, 'pro_total_fin') === 0 && op(env, `(details->'cierre' is null)::text`) === 'true', 'un envío con el total vencido se cierra como siempre, sin los avisos de aquí');

    console.log('── 12 · Las pantallas');
    const scr = await contratada({ extras: [{ es: 'Traducción certificada', en: 'Certified translation', cents: 6000 }] }, [0]); bien(await total(scr, { fee: 60000, motivo: 'alcance' }), 'cambio');
    const falta = await consultada(), esc = await br.newContext({ viewport: { width: 1360, height: 900 }, storageState: await Dora.p.context().storageState() }), dsk = await esc.newPage(); dsk.on('pageerror', (e) => err.push(e.message));
    const anaD = await (await br.newContext({ viewport: { width: 1360, height: 900 }, storageState: await Ana.p.context().storageState() })).newPage(); anaD.on('pageerror', (e) => err.push(e.message));
    const idioma = async (p, l) => p.context().addCookies([{ name: 'tl_lang', value: l, url: B }]);
    for (const l of ['es', 'en']) {
      const t = (a, b) => (l === 'es' ? a : b); for (const p of [Ana.p, Dora.p, dsk, anaD]) await idioma(p, l);
      for (const [p, z] of [[Ana.p, 'm'], [anaD, 'd']]) {
        await p.goto(B + `/cita/${scr}`); await p.getByText(t('Te proponen otro total', 'They propose a new total')).first().waitFor(); const W = await p.locator('body').innerText();
        if (!W.includes('$950') || !W.includes('$1,050')) throw new Error('ASSERT los dos totales a la vista: ' + W.replace(/\s+/g, ' ').slice(0, 900)); await pausa(700); await p.screenshot({ path: `${CAP}pro1-cambio-${z}-${l}.png`, fullPage: true });
        const cad = sql(`select to_char(valid_until at time zone 'America/New_York', '${l === 'es' ? 'FMDD/FMMM' : 'FMMM/FMDD'}/YYYY') from written_totals where operation_id = ${deOp(scr)} and status = 'sent'`); if (!W.toUpperCase().includes(cad)) throw new Error(`ASSERT la fecha del total en ${l}: ${cad}`);
        await p.goto(B + `/cita/${dejado}`); await p.getByText(t('La oficina no puede seguir', 'The office cannot continue')).first().waitFor(); await pausa(700); await p.screenshot({ path: `${CAP}pro1-nosigue-${z}-${l}.png`, fullPage: true });
        await p.goto(B + `/cita/${falta}`); await p.getByRole('button', { name: t('Cerrar mi consulta', 'Close my consultation') }).first().click(); await p.getByRole('button', { name: t('Sí, cerrar', 'Yes, close it') }).first().waitFor(); await pausa(700); await p.screenshot({ path: `${CAP}pro1-cerrar-${z}-${l}.png`, fullPage: true });
      }
      for (const [p, z] of [[Dora.p, 'm'], [dsk, 'd']]) {
        await p.goto(B + `/panel/${N.id}/hoy?det=cita:${scr}`); await detalleOPagina(p).getByRole('button', { name: t('Retirar el cambio', 'Withdraw the change') }).first().waitFor(); await pausa(700); await p.screenshot({ path: `${CAP}pro1-panel-cambio-${z}-${l}.png`, fullPage: true });
        await detalleOPagina(p).getByRole('button', { name: t('No puedo seguir', 'I cannot continue') }).first().click(); await detalleOPagina(p).getByText(t('¿POR QUÉ?', 'WHY?'), { exact: true }).first().waitFor(); await pausa(700); await p.screenshot({ path: `${CAP}pro1-panel-nopuedo-${z}-${l}.png`, fullPage: true });
        await p.goto(B + `/panel/${N.id}/hoy?det=cita:${falta}`); await detalleOPagina(p).getByLabel(t('TU HONORARIO', 'YOUR FEE'), { exact: true }).first().fill('500'); await detalleOPagina(p).getByLabel(t('TARIFA DEL GOBIERNO · APARTE · OPCIONAL', 'GOVERNMENT FEE · SEPARATE · OPTIONAL'), { exact: true }).first().fill('465');
        await detalleOPagina(p).getByText(/: \$890 \(/).first().waitFor(); await pausa(700); await p.screenshot({ path: `${CAP}pro1-panel-total-${z}-${l}.png`, fullPage: true });
        await p.goto(B + `/panel/${N.id}/hoy?det=cita:${cierreCliente}`); await detalleOPagina(p).getByText(t('LA CERRÓ', 'CLOSED BY'), { exact: true }).first().waitFor(); await pausa(700); await p.screenshot({ path: `${CAP}pro1-panel-cerrada-${z}-${l}.png`, fullPage: true });
      }
    }
    const Adm = await (await br.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); await X.entrar(Adm, '5705550199');
    // S-99 · Primero reservadas: el negocio y su dinero, sin número, persona, paso ni total por escrito. Una se abre con los botones; las demás, con la misma fila que deja abrir (break_glass).
    const dice = () => Adm.locator('body').innerText(); await Adm.goto(B + `/admin/transacciones?tab=pro&q=${N.id}`); await Adm.getByText(/ · Reservado · (Cobro \d+|Sin cobro en la app)$/).first().waitFor();
    { const A = await dice(); ok(!/cerrada sin total|total por escrito|\$950|C-\d{3,}|notomar|No puedo tomarlo/i.test(A) && !A.includes('Ana P'), 'Super Admin: las filas salen reservadas, sin su paso, su total, su número ni la persona'); }
    ok(await conMotivo(Adm, async () => /C-\d{3,}/.test(await dice()), 1), 'con motivo se abre la fila');
    sql(`insert into break_glass (staff_id, target_kind, target_id, city_id, reason, expires_at) select (select id from users where phone = '+15705550199'), 'operation', id::text, city_id, 'Prueba pro-salidas', now() + interval '10 minutes' from operations where business_id = '${N.id}'`);
    for (const l of ['es', 'en']) for (const [z, vp] of [['d', { width: 1360, height: 900 }], ['m', { width: 390, height: 844 }]]) { await idioma(Adm, l); await Adm.setViewportSize(vp); await Adm.goto(B + '/admin/transacciones?tab=pro'); await Adm.getByText(l === 'es' ? /cerrada sin total/ : /closed with no total/).first().waitFor(); await Adm.getByText(l === 'es' ? /cerrada sin total/ : /closed with no total/).first().scrollIntoViewIfNeeded(); await pausa(700); await Adm.screenshot({ path: `${CAP}pro1-admin-${z}-${l}.png` });
      const A = await Adm.locator('body').innerText(); if (/· ·/.test(A) || /notomar|No puedo tomarlo|I cannot take it/i.test(A)) throw new Error('ASSERT el Super Admin: un paso sin nombre o un motivo privado'); if (l === 'es' && !/\$950/.test(A)) throw new Error('ASSERT el Super Admin dice la misma cifra ($950) que el cliente y la oficina'); }
    ok(true, 'Super Admin: cada salida con su nombre, la misma cifra que ven el cliente y la oficina, y ningún motivo');
    ok(true, 'cambio, «no puede seguir», cerrar, y el panel: teléfono y computadora, ES y EN; la vista previa del panel también dice $890');
    ok(!err.length, 'sin errores en el navegador' + (err.length ? ': ' + [...new Set(err)].join(' | ').slice(0, 400) : ''));
    console.log('OK pro-salidas');
  } finally { volver.reverse().forEach((f) => f()); X.limpiar(); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
