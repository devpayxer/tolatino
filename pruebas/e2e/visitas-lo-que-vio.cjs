// 24 dic (Va-1e; revisión de Autos: AUT-45, 48, 49, 50 y 51) · Lo que se pide es lo que la pantalla dijo, por las funciones REALES (lib/visitas-inm.ts) contra la base:
//   1. Un carro que no va por la calle no tiene prueba de manejo, ni en el lote ni en casa: se ve en el lote, sin licencia. Una prueba pedida antes ya no se confirma ni se acepta.
//   2. Si el precio o las condiciones cambian con la hoja abierta, no se guarda nada; con lo nuevo a la vista, sí, y la copia es la que se vio.
//   3. El teléfono de la persona sale solo en una llamada (precalificación u oferta) y solo confirmada: ni antes, ni después, ni en una prueba, ni a otro negocio; y queda auditado.
//   4. Un servicio con precio no dice «Gratis».
//   5. Buscar › Carros dice el título y si el total va sin placas.
//   Comprobaciones: ✓ / ✗.
// Precondiciones propias (corre dos veces seguidas). Uso: node pruebas/e2e/visitas-lo-que-vio.cjs
const { randomUUID } = require('crypto');
const { arnes } = require('../lib/sq2-comun.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
(async () => {
  const H = arnes(), { P, q1, db, ok, igual, noMsg } = H;
  const V = P.accion('lib/visitas-inm'), A = P.accion('app/panel/acciones-autos'), { vistoDe, QUE } = P.accion('lib/visitas-inm-comun'), B0 = P.accion('lib/inventario-buscar'), C = cargar('apps/web/lib/autos-comun.ts');
  const LET = 'ABCDEFGHJKLMNPRSTVWXY123456789';
  const vin = (anio) => { const serie = String(Math.floor(Math.random() * 1e6)).padStart(6, '0'), base = `1HGCM8260${LET[(anio - 1980) % 30]}A${serie}`;
    for (const d of '0123456789X') { const v = base.slice(0, 8) + d + base.slice(9); if (C.vinValido(v) && C.anioCoincide(v, anio)) return v; } throw new Error('no armé un VIN válido'); };
  const v1 = vin(2015), v2 = vin(2016);
  const carro = (v, o = {}) => ({ vin: v, year: 2015, make: 'Honda', model: 'Civic', trim: 'LX', body: 'carro', miles: 82000, hours: null, trans: 'automatica', fuel: 'gasolina', drive: 'fwd', title: 'limpio', history: false, historySrc: '',
    inspeccion: false, warranty: 'como_esta', wMonths: null, wMiles: null, street: true, cdl: false, price: 1500000, desc: { es: '', en: '' }, fotos: [], ...o });
  try {
    const dueno = await H.persona('Duena'), otro = await H.persona('Otro');
    for (const u of [dueno, otro]) await db.query(`update users set phone_verified_at = now() where id = $1`, [u]);
    const cliente = async () => { const u = await H.persona('Cliente'); await db.query(`update users set phone_verified_at = now() where id = $1`, [u]); return u; };
    const B = (await H.negocio('NEG-DEALER', dueno, null, 'pro')).id, B2 = (await H.negocio('NEG-DEALER', otro, null, 'pro')).id;
    for (let d = 0; d < 7; d++) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["08:00","20:00"]]'::jsonb)`, [B, d]);
    for (const x of [B, B2]) await db.query(`insert into licenses (business_id, city_id, kind, title, status, source, expires_on, checked_at, verified_at) values ($1, 'hzl', 'pa_dealer', '{"es":"Dealer","en":"Dealer"}', 'valid', 'panel', current_date + 365, clock_timestamp(), now())`, [x]); // S-58 · sin su licencia al día, sus carros no salen
    await P.sesion(dueno);
    const c1 = (await A.autosGuardar(B, 'new', carro(v1))).id, c2 = (await A.autosGuardar(B, 'new', carro(v2, { year: 2016, title: 'salvage', street: false }))).id;
    ok((await A.autosHerramienta(B, { casa: true })).ok, 'el dealer ofrece la prueba en casa');
    await db.query(`insert into class_groups (business_id, city_id, item_id, label, starts_on, start_min, seats_total, purpose) select $1, 'hzl', null, '{"es":"Hora","en":"Time"}', (now() at time zone 'America/New_York')::date + d, 617, 9, 'prueba' from generate_series(3, 8) d`, [B]);
    const libro = (it, u = null) => V.bookingVisita(B, it, u);
    const pide = async (u, it, b, o = {}) => V.pedirVisita(u, B, { item: it, hora: b.horas[0].id, que: b.item.que, visto: vistoDe(b.item.copia), licencia: b.item.que === 'prueba' ? true : undefined, clave: randomUUID(), ...o }, 'pruebas');
    const op = async (n) => q1(`select status, details as d from operations where number = $1`, [n]);
    const cuenta = async (u) => Number((await q1(`select count(*)::int as n from operations where user_id = $1`, [u])).n);

    console.log('1 · Un carro que no va por la calle se ve en el lote, sin moverlo (AUT-45)');
    const bs = await libro(c2), casa = { calle: '100 W Broad St', zip: '18201' };
    igual([bs.item.que, bs.casa, bs.horas.length > 0], ['lote', false, true], 'el salvage ofrece «Verlo en el lote», sin prueba en casa y con las horas del lote');
    igual([(await libro(c1)).item.que, (await libro(c1)).casa], ['prueba', true], 'el que va por la calle, su prueba de manejo');
    const u1 = await cliente();
    noMsg(await pide(u1, c2, bs, { que: 'prueba', licencia: true }), 'el servidor rechaza la prueba de manejo'); noMsg(await pide(u1, c2, bs, { que: 'prueba', licencia: true, casa }), 'y en casa'); noMsg(await pide(u1, c2, bs, { casa }), 'tampoco «verlo» en casa');
    igual(await cuenta(u1), 0, 'y nada se guardó');
    const r1 = await pide(u1, c2, bs); ok(r1.ok, 'verlo en el lote sí se pide, sin marcar licencia'); const d1 = (await op(r1.numero)).d; igual([d1.what, d1.at_home, d1.has_license], ['lote', false, null], 'y se guarda como lo que es');
    igual(Object.entries(QUE).map(([k, x]) => `${k}: ${x.n.es} · ${x.n.en}`), ['visita: visita · visit', 'prueba: prueba de manejo · test drive', 'lote: visita al lote · lot visit', 'cita: cita · appointment', 'precal: precalificación · pre-qualification', 'oferta: oferta en efectivo · cash offer'], 'cada una tiene su nombre para una frase («Tu visita al lote»)');
    for (const f of ['VisEstado.tsx', 'cambiar/CambiarHora.tsx']) { const t = require('fs').readFileSync(require('path').join(__dirname, '../../apps/web/app/(app)/vis/[num]', f), 'utf8'); ok(!/Q\.t\)\.toLowerCase/.test(t) && /nm\(Q\.n\)/.test(t), `${f}: en una frase usa ese nombre, no el del menú`); }
    await db.query(`delete from notifications where tpl = 'biz_vis' and ref_id = $1`, [r1.numero]); await V.avisarVisitaNueva(r1.numero); const av = (await db.query(`select body from notifications where tpl = 'biz_vis' and ref_id = $1`, [r1.numero])).rows;
    ok(av.length > 0 && av.every((x) => /pide visita al lote el |requests lot visit on /.test(x.body)), 'y el aviso al dealer también', av);
    ok((await V.responderVisita(B, r1.numero, 'confirmar', dueno)).ok, 'el dealer la confirma');
    const u2 = await cliente(), u3 = await cliente(), bl = await libro(c1), a1 = await pide(u2, c1, bl), a2 = await pide(u3, c1, bl);
    ok(a1.ok && a2.ok, 'dos pruebas de un carro limpio'); const otras = (await V.visDetalle(B, a2.numero, dueno)).otras; ok((await V.responderVisita(B, a2.numero, 'otra', dueno, otras[0].id)).ok, 'a una le proponen otra hora');
    ok((await A.autosGuardar(B, c1, carro(v1, { street: false }))).ok, 'el dealer dice que ya no va por la calle');
    noMsg(await V.responderVisita(B, a1.numero, 'confirmar', dueno), 'esa prueba ya no se confirma'); noMsg(await V.decidirOtraHora(u3, a2.numero, true), 'ni la otra hora se acepta');
    igual([(await op(a1.numero)).status, (await op(a2.numero)).status], ['pending', 'change_proposed'], 'siguen como estaban, y se pueden cancelar'); ok((await V.cancelarVisita({ userId: u2 }, a1.numero)).ok && (await V.cancelarVisita({ userId: u3 }, a2.numero)).ok, 'gratis');
    ok((await A.autosGuardar(B, c1, carro(v1))).ok, 'y vuelve a ir por la calle');
    const u9 = await cliente(), b9 = await libro(c1), r9 = await pide(u9, c1, { ...b9, item: { ...b9.item, que: 'lote' } }); noMsg(r9, 'si la pantalla decía «Verlo en el lote» y ya se maneja, no pide una licencia que no se ve'); igual([r9.precio, await cuenta(u9)], [true, 0], 'se le enseña lo nuevo');

    console.log('2 · Se guarda lo que la persona vio, o no se guarda (AUT-49)');
    const u4 = await cliente(), b4 = await libro(c1);
    ok((await A.autosHerramienta(B, { precio: { item: c1, cents: 1600000 } })).ok, 'el dealer sube el precio con la hoja abierta');
    const r4 = await pide(u4, c1, b4); noMsg(r4, 'no se guarda con el precio nuevo'); ok(r4.precio === true && (await cuenta(u4)) === 0, 'la pantalla enseña lo nuevo y nada quedó guardado');
    noMsg(await pide(u4, c1, await libro(c1), { visto: undefined }), 'sin decir qué vio, tampoco');
    const n4 = await libro(c1), s4 = await pide(u4, c1, n4); ok(s4.ok, 'con lo nuevo a la vista, sí'); igual((await op(s4.numero)).d.otd_cents, n4.item.copia.puerta.otd, 'y la copia es la que vio');
    const u5 = await cliente(), b5 = await libro(c1); ok((await A.autosHerramienta(B, { precio: { item: c1, cents: 1590000 } })).ok, 'también si baja'); noMsg(await pide(u5, c1, b5), 'se le enseña primero');
    ok(!(await V.visDetalle(B, s4.numero, dueno)).tel && (await V.responderVisita(B, s4.numero, 'confirmar', dueno)).ok && (await V.visDetalle(B, s4.numero, dueno)).tel === null, 'una prueba de manejo no enseña el teléfono, ni confirmada');

    console.log('3 · Una llamada enseña el teléfono solo confirmada (AUT-48) y un servicio con precio no dice «Gratis» (AUT-50)');
    await db.query(`update dealer_settings set kind_override = 'fin' where business_id = $1`, [B]);
    const svc = async (n, cents, gratis) => (await q1(`insert into items (business_id, module, name, price_cents, is_free, sell, status) values ($1, 'svc', $2::jsonb, $3, $4, true, 'live') returning id::text`, [B, JSON.stringify({ es: n, en: n }), cents, gratis])).id;
    const gap = await svc('GAP', 49500, false), pre = await svc('Precalificación', 0, true), sin = await svc('Asesoría', 0, false);
    const g = await libro(gap), p = await libro(pre), s = await libro(sin);
    igual([g.item.que, g.item.sub.es, p.item.sub.es, s.item.sub.es], ['precal', 'Precio total $495', 'Gratis', 'Pregunta el precio'], 'cada servicio dice su precio; «Gratis», solo si lo marcó gratis');
    await db.query(`update dealer_settings set kind_override = 'cash' where business_id = $1`, [B]);
    const grua = await svc('Grúa', 0, false), ofe = await svc('Oferta por tu carro', 0, false);
    igual([(await libro(grua)).item.que, (await libro(ofe)).item.que], ['cita', 'oferta'], 'en compra de carros, «Pedir oferta» es de la oferta; la grúa se pide como cita');
    const uG = await cliente(), rG = await pide(uG, grua, await libro(grua)), casaB = await q1(`select works_from_home as w, address as a from businesses where id = $1`, [B]); ok(rG.ok, 'pide la grúa'); // sin local, «DÓNDE» no dice el nombre del negocio: se acuerda
    await db.query(`update businesses set works_from_home = true where id = $1`, [B]); ok((await V.visVista(uG, rG.numero)).sinLocal === true && (await V.responderVisita(B, rG.numero, 'confirmar', dueno)).ok, 'sin local a la calle, la grúa se confirma'); const vG = await V.visVista(uG, rG.numero); ok(vG.sinLocal && vG.direccion === null, 'y su pantalla pide acordar el lugar');
    await db.query(`update businesses set works_from_home = false, address = '100 W Broad St, Hazleton PA' where id = $1`, [B]); const vL = await V.visVista(uG, rG.numero); ok(!vL.sinLocal && !!vL.direccion, 'con local, dice su dirección'); await db.query(`update businesses set works_from_home = $2, address = $3 where id = $1`, [B, casaB.w, casaB.a]);
    await db.query(`update dealer_settings set kind_override = 'fin' where business_id = $1`, [B]);
    const u6 = await cliente(), tel6 = (await q1(`select phone from users where id = $1`, [u6])).phone, r6 = await pide(u6, gap, g); ok(r6.ok, 'pide la llamada');
    const aud = async () => Number((await q1(`select count(*)::int as n from audit_entries where action = 'vis.ver_telefono' and target_id = $1`, [r6.numero])).n);
    igual([(await V.visDetalle(B, r6.numero, dueno)).tel, await aud()], [null, 0], 'sin confirmar, el negocio no lo ve');
    ok((await V.responderVisita(B, r6.numero, 'confirmar', dueno)).ok, 'la confirma'); igual((await V.visDetalle(B, r6.numero, dueno)).tel, tel6, 'y ya puede llamar'); igual(await aud(), 1, 'cada vista queda auditada');
    igual(await V.visDetalle(B2, r6.numero, otro), null, 'otro negocio no abre la solicitud');
    await db.query(`update items set status = 'hidden' where id = $1::bigint`, [gap]); igual((await V.visDetalle(B, r6.numero, dueno)).tel, null, 'en espera, no sale'); await db.query(`update items set status = 'live' where id = $1::bigint`, [gap]);
    ok((await V.cancelarVisita({ userId: u6 }, r6.numero)).ok, 'la persona cancela'); igual((await V.visDetalle(B, r6.numero, dueno)).tel, null, 'y el teléfono deja de salir');
    await db.query(`update dealer_settings set kind_override = null where business_id = $1`, [B]);

    console.log('4 · Buscar › Carros dice el título y las placas (AUT-52)');
    const busca = async (id) => { let cur = null; for (let k = 0; k < 40; k++) { const r = await B0.buscarCarros('hzl', { desde: null, millas: null, max: null, marca: 'honda civic' }, cur); const x = r.filas.find((z) => z.id === id); if (x) return x.d; if (!r.mas) return null; cur = r.mas; } return null; };
    const x1 = await busca(c1), x2 = await busca(c2); igual([x1?.titulo, x1?.aparte, x2?.titulo], ['limpio', true, 'salvage'], 'el salvage se marca, y el total sin placas se dice');
  } catch (e) { H.cae(e); }
  await H.fin();
})();
