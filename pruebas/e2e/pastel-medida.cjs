// C-7c (LK) · Pasteles a la medida: pedir precio, ponerlo, pagarlo una vez y al monto que la persona vio; quién ve la idea, la alergia y la foto; lo que se vence, se retira y se cierra (1431 + lib/medida.ts, medida-panel.ts, medida-equipo.ts).
// Contra la base y el simulador de pagos. Datos propios; corre dos veces seguidas. Escribe ✓ o ✗ por comprobación (_fogon.cjs). Uso: node pruebas/e2e/pastel-medida.cjs
const X = require('./_fogon.cjs')();
const { ok, db, q1, DA, L } = X;
const crypto = require('crypto'), FL = 'comida.pastel_medida', uuid = () => crypto.randomUUID();
const J = JSON.stringify;
X.correr(async () => {
  const antes = await q1(`select enabled, scope, cities from feature_flags where key = $1`, [FL]), flag = (e, s = 'all', c = []) => db.query(`update feature_flags set enabled = $2, scope = $3, cities = $4 where key = $1`, [FL, e, s, c]);
  const M = L('medida'), P = L('medida-panel'), E = L('medida-equipo'), PED = L('pedidos');
  const quieta = async (q, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(q, v); await c.query('commit'); } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
  const pista = async (q, v = []) => db.query(q, v).then(() => '', (e) => e.hint ?? e.message);
  // Como la app, con quien pregunta declarado: su RLS de verdad.
  const como = async (de, q, v = []) => { const { txAcceso } = L('acceso-db'); return txAcceso(de, async (c) => (await c.query(q, v)).rows); };
  const cobrosDe = async (u) => (await q1(`select count(*)::int as n from payments p join operations o on o.id = p.operation_id where o.user_id = $1::uuid`, [u])).n;
  try {
    await flag(true);
    const { id: B, du: DU } = await X.negocio({ nombre: 'Dulce Prueba' }), { id: B2, du: DU2 } = await X.negocio({ nombre: 'Otra Prueba' }), A = await X.persona('Ana'), Z = await X.persona('Zoe');
    for (const b of [B, B2]) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["09:00","18:00"]]'::jsonb from generate_series(0, 6) d`, [b]);
    const base = { nombre: { es: 'Pastel de cumpleaños', en: 'Birthday cake' }, desde: 4500, clase: 'comida_preparada', sabores: ['Vainilla', 'Chocolate'], rellenos: ['Fresa'], min: 10, max: 60, lead: 2, cap: 1, fotos: [], activo: true };

    console.log('1 · Lo que ofrece el negocio');
    const g = await P.guardarPastel(B, DU, null, base); ok(g.ok, `se guarda (${J(g)})`); const PA = g.id;
    ok(!(await P.guardarPastel(B, DU, null, { ...base, min: 20, max: 10 })).ok && !(await P.guardarPastel(B, DU, null, { ...base, sabores: ['Coco', 'coco'] })).ok && !(await P.guardarPastel(B, DU, null, { ...base, clase: 'x' })).ok, 'porciones al revés, sabores repetidos o una clase que no es: no');
    ok(!(await P.guardarPastel(B2, DU2, PA, base)).ok, 'otro negocio no lo cambia');
    ok((await M.pastelesDe(B)).length === 1 && (await M.hayOtras(B)) === false, 'sale en su menú; sin otra repostería, no se ofrecen otras');
    await P.guardarPastel(B2, DU2, null, base); ok(await M.hayOtras(B), 'con otra en la ciudad, sí');
    await flag(false); ok((await M.pastelesDe(B)).length === 0 && !(await M.hojaPastel(PA)).ok && !(await P.guardarPastel(B, DU, null, base)).ok, 'apagado: no se ve, no se pide y no se arma'); await flag(true, 'city', ['sct']); ok((await M.pastelesDe(B)).length === 0, 'encendido solo en otra ciudad: tampoco'); await flag(true);

    await db.query(`with f as (insert into media (owner_kind, owner_id, url) values ('item', 'pastel:' || $1::text, '/paginas/x.webp') returning id) insert into medida_pastel_fotos (pastel_id, media_id, quitada_at) select $1::bigint, id, now() from f`, [PA]);
    ok(/nada se borra/.test(await db.query(`delete from medida_pastel_fotos where pastel_id = $1::bigint`, [PA]).then(() => '', (e) => e.message)), 'una foto de un pastel se quita, no se borra');

    console.log('2 · Pedir precio');
    const H = (await M.hojaPastel(PA)).h, dias = H.dias.pickup.filter((d) => !d.lleno && d.horas.length); ok(dias.length > 5, `hay días para escoger (${dias.length})`);
    ok(dias[0].fecha >= (await q1(`select ((now() at time zone 'America/New_York')::date + 2)::text as d`)).d, 'el primero respeta los días de anticipación');
    let nd = 1; const pide = (o = {}) => ({ pastel: PA, clave: uuid(), porciones: 30, sabor: 0, relleno: 0, idea: 'De Encanto, con mariposas amarillas', fotos: [], modo: 'pickup', fecha: dias[o.dia ?? nd].fecha, hora: dias[o.dia ?? nd].horas[2], ...o });
    const i1 = pide({ alergia: { alergenos: ['nueces'], nota: 'Es para una niña' } });
    const [r1, r2] = await Promise.all([M.pedirPrecio(A, i1), M.pedirPrecio(A, i1)]);
    ok(r1.ok && r2.ok && r1.id === r2.id && (await q1(`select count(*)::int as n from medidas where user_id = $1::uuid`, [A])).n === 1, `dos toques, un solo pedido de precio (${J([r1, r2])})`);
    ok((await q1(`select count(*)::int as n from notifications where user_id = $1::uuid and tpl = 'biz_med_pide'`, [DU])).n === 1, 'al negocio le llega un aviso, no dos');
    const m1 = r1.id; ok(await cobrosDe(A) === 0 && (await q1(`select medidas_del_dia($1::bigint, $2::date) as n`, [PA, i1.fecha])).n === 0, 'preguntar no cobra ni aparta el día');
    for (const [o, t] of [[{ porciones: 61 }, 'porciones de más'], [{ sabor: 7 }, 'un sabor que no hay'], [{ sabor: null }, 'sin sabor'], [{ idea: '  ' }, 'sin idea'], [{ fecha: '2020-01-01' }, 'una fecha pasada'], [{ fotos: [uuid()] }, 'una foto que no es suya'], [{ modo: 'delivery' }, 'a domicilio, si no lo lleva']]) ok(!(await M.pedirPrecio(A, pide(o))).ok, `no pasa: ${t}`);
    ok((await q1(`select count(*)::int as n from medidas where user_id = $1::uuid`, [A])).n === 1, 'y ninguno dejó nada guardado');

    console.log('3 · Quién ve qué');
    ok((await M.medidaVista(Z, m1)) === null && !(await M.retirar(Z, m1)).ok && !(await M.pagoMedida(Z, m1)).ok, 'otra persona no lo ve, no lo retira y no lo paga');
    ok((await P.medidaPanel(B2, m1)) === null && !(await P.ponerPrecio(B2, DU2, m1, { version: 1, cents: 5000 })).ok && !(await P.noPuedo(B2, m1, { version: 1, motivo: 'dia' })).ok && !(await P.preguntar(B2, m1)).ok, 'otro negocio no lo ve, no le pone precio y no contesta');
    const vp = await P.medidaPanel(B, m1); ok(vp?.idea?.includes('Encanto') && vp.alergenos.join() === 'nueces' && vp.alergiaNota === 'Es para una niña', 'el negocio lee la idea y la alergia antes de poner precio');
    const lee = async (de) => [(await como(de, `select 1 from medida_datos where medida_id = $1::uuid`, [m1])).length, (await como(de, `select 1 from medidas where id = $1::uuid`, [m1])).length].join('/');
    ok(await lee({ usuario: A }) === '1/1' && await lee({ negocio: B }) === '1/1' && await lee({ usuario: Z }) === '0/0' && await lee({ negocio: B2 }) === '0/0', `en la base: la persona y su negocio sí; los demás no (${await lee({ usuario: Z })}, ${await lee({ negocio: B2 })})`);
    ok(await lee({ equipo: A }) === '0/1', `el equipo ve que hay un pedido, nunca lo que cuenta (${await lee({ equipo: A })})`);
    ok((await DA.db().query(`select 1 from medida_datos where medida_id = $1::uuid`, [m1])).rowCount === 0, 'sin decir quién pregunta, nada');
    const a360 = J((await E.medida360(B)).pedidos); ok(a360.includes(m1) && !/Encanto|nueces|Ana|niña/.test(a360), 'el Super Admin ve el pastel y cómo va; no la idea, la alergia ni quién es');

    console.log('4 · La foto privada');
    const foto = async (u) => { const id = uuid(); await db.query(`insert into media (id, owner_kind, owner_id, url, uploaded_by, private, status, w, h) values ($1::text::uuid, 'user', $2::text, '/api/medios/privada/' || $1::text, $2::text::uuid, true, 'visible', 800, 600)`, [id, u]); return id; };
    const f1 = await foto(Z).catch((e) => String(e)), FP = L('fotos-privadas'), permiso = async (f, u) => { const c = await DA.db().connect(); try { return (await FP.permisoFotoPrivada(c, f, { userId: u })).ok; } finally { c.release(); } };
    ok(!(await M.pedirPrecio(A, pide({ fotos: [f1] }))).ok, 'con la foto de otra persona no se puede');
    const f2 = await foto(A), rf = await M.pedirPrecio(A, pide({ fotos: [f2] })); ok(rf.ok, `con la suya, sí (${J(rf)})`);
    const ver = async () => (await Promise.all([permiso(f2, A), permiso(f2, DU), permiso(f2, Z), permiso(f2, DU2)])).map(Number).join('');
    ok(await ver() === '1100', `la ven quien la puso y ese negocio; nadie más (${await ver()})`);
    ok(await pista(`update media set owner_kind = 'user', owner_id = $2 where id = $1::uuid`, [f2, Z]) === 'foto_puesta', 'no se le puede cambiar el dueño');
    await M.retirar(A, rf.id); ok(await ver() === '1000', `retirado el pedido, el negocio deja de verla (${await ver()})`);

    { const [li, en, aj, si] = await Promise.all(['lista', 'entrada', 'ajustes', 'sin'].map((k) => P.medidasPanel(B, k))); ok(li.esperan.length > 0 && en.esperan.length === li.esperan.length && [aj, si].every((x) => x.pasteles.length > 0 && !x.esperan.length && !x.mandados.length && !x.pagados.length), 'los ajustes no traen ningún pedido de precio'); }
    console.log('5 · El precio');
    ok(!(await P.ponerPrecio(B, DU, m1, { version: 1, cents: 50 })).ok && !(await P.ponerPrecio(B, DU, m1, { version: 9, cents: 5000 })).ok, 'un precio de 50 centavos, o para otra versión: no');
    const p1 = await P.ponerPrecio(B, DU, m1, { version: 1, cents: 8500, incluye: 'Dos pisos, relleno de fresa' }); ok(p1.ok, `se pone (${J(p1)})`);
    let v = await M.medidaVista(A, m1); ok(v.estado === 'precio' && v.precio.cents === 8500 && v.incluye?.includes('Dos pisos'), 'la persona ve el precio y qué incluye');
    ok((await q1(`select count(*)::int as n from notifications where user_id = $1::uuid and tpl = 'med_precio'`, [A])).n === 1, 'y le llega su aviso');
    const vieja = v.precio.clave; await P.ponerPrecio(B, DU, m1, { version: 1, cents: 9000, incluye: 'Dos pisos, relleno de fresa' }); v = await M.medidaVista(A, m1); ok(v.precio.cents === 9000 && v.precio.clave !== vieja, 'el negocio lo corrige: vale el último');
    ok(await pista(`update medida_precios set cents = 1 where medida_id = $1::uuid`, [m1]) !== '' && await pista(`update medidas set estado = 'pagada' where id = $1::uuid`, [m1]) !== '', 'en la base, un precio no se edita y nadie marca «pagada» a mano');

    console.log('6 · Pagar');
    const cuenta = async (u, id, x = {}) => { const q = await M.pagoMedida(u, id, x); if (!q.ok) throw new Error(J(q)); return q; }, paga = async (u, id, o = {}) => { const q = await cuenta(u, id, o), K = q.cuenta; return M.pagarMedida(u, { ...o, id, clave: o.clave ?? q.v.precio.clave, pm: o.pm ?? 'pm_sim_visa_4242', regla: K.regla, visto: o.visto ?? { envio: K.envio, propina: K.propina, total: K.total } }, 'pruebas'); };
    const K = (await cuenta(A, m1)).cuenta; ok(K.sub === 9000 && K.tax === 540 && K.total === K.sub + K.tax + K.envio + K.propina + K.cargos.servicio + K.cargos.pequeno, `la cuenta suma: $90 + 6 % (${J(K)})`);
    ok(!(await paga(A, m1, { clave: vieja })).ok, 'el precio viejo no se puede pagar'); ok(!(await paga(Z, m1).catch(() => ({ ok: false }))).ok, 'otra persona no lo paga');
    const otro = await paga(A, m1, { visto: { envio: 0, propina: 0, total: 1000 } }); ok(!otro.ok && otro.precio?.total === K.total, 'un total que no es el que vio: no se cobra y se dice el nuevo'); ok(await cobrosDe(A) === 0, 'y hasta aquí no se cobró nada');
    const T = await Promise.all([paga(A, m1), paga(A, m1), paga(A, m1)]); const pg = T.find((t) => t.ok); ok(T.every((t) => t.ok && t.numero === pg.numero) && await cobrosDe(A) === 1, `tres toques a la vez: un pedido y un cobro (${J(T)})`);
    const o = await X.op(pg.numero); ok(o.status === 'confirmed' && o.clase === 'encargo' && o.cobrado === K.total && o.subtotal_cents === 9000 && o.pst === 'captured', `queda pedido y cobrado por lo que vio (${o.status} ${o.pst} ${o.cobrado})`);
    const com = await L('cobros').comision(db, 'ped', 9000); ok(com > 0 && o.fee === com + o.serv && o.serv === K.cargos.servicio + K.cargos.pequeno, `la comisión es la de cualquier pedido, sobre el precio, y aparte el cargo de la app (${o.fee} = ${com} + ${o.serv})`);
    const cam = (await db.query(`select campo, texto from operation_line_encargo where operation_id = $1::bigint order by campo`, [o.id])).rows, al = await q1(`select alergenos, respuesta from operation_allergies where operation_id = $1::bigint`, [o.id]); ok(cam.map((c) => c.campo).join() === 'idea,incluye' && al?.respuesta === 'aceptada' && al.alergenos.join() === 'nueces', `la idea, qué incluye y la alergia pasan al pedido (${J(cam)}, ${J(al)})`);
    { const e = await L('acceso-db').txAcceso({ usuario: A }, (c) => c.query(`insert into operation_allergies (operation_id, city_id, user_id, nota, respuesta, answered_by, answered_at) values ($1::bigint, 'hzl', $2::uuid, 'otra', 'aceptada', $3::uuid, now())`, [o.id, A, DU])).then(() => '', (x) => x.message);
      ok(/no nace aceptado/.test(e), `fuera de pagar, una petición de alergia no nace contestada (${e})`); }
    ok((await q1(`select idea, alergenos, incluye, vaciado_at is not null as si from medida_datos where medida_id = $1::uuid`, [m1])).si, 'y se vacían de donde estaban');
    ok(!(await M.retirar(A, m1)).ok && !(await P.ponerPrecio(B, DU, m1, { version: 1, cents: 100000 })).ok, 'pagado: ni se retira ni cambia de precio');

    console.log('7 · El cupo del día');
    const lleno = await M.pedirPrecio(Z, pide({ fecha: i1.fecha, hora: i1.hora })); ok(!lleno.ok && lleno.lleno, 'con uno por día y ya pagado, ese día sale lleno');
    const uno = async (u, dia) => { const r = await M.pedirPrecio(u, pide({ dia })); if (!r.ok) throw new Error(J(r)); const q = await P.ponerPrecio(B, DU, r.id, { version: 1, cents: 7000 }); if (!q.ok) throw new Error(J(q)); return r.id; };
    const c1 = await uno(A, 3), c2 = await uno(Z, 3), dos = await Promise.all([paga(A, c1), paga(Z, c2)]); ok(dos.filter((d) => d.ok).length === 1, `dos personas pagan el último a la vez: una sola queda (${J(dos)})`);
    const [quien, perd] = dos[0].ok ? [Z, c2] : [A, c1], nc = await cobrosDe(quien); ok(dos.find((d) => !d.ok).lleno && nc === (quien === A ? 1 : 0), 'a la otra se le dice que se llenó y no se le cobra');
    const w = await M.medidaVista(quien, perd); ok(w.lleno && w.precio.cents === 7000, 'su precio sigue');
    const of = await M.otraFecha(quien, perd, dias[4].fecha, dias[4].horas[0]); ok(of.ok, `escoge otra fecha con el mismo precio (${J(of)})`); ok(!(await M.otraFecha(quien, perd, dias[5].fecha, dias[5].horas[0])).ok, 'pero si su día no está lleno, cambiarla es pedir precio otra vez');
    const pf = await paga(quien, perd); ok(pf.ok, `y lo paga (${J(pf)})`);

    console.log('8 · La tarjeta dice que no, y el proceso que se cae');
    const t1 = await uno(Z, 6);
    const mala = await paga(Z, t1, { pm: 'pm_sim_visa_0002' }).catch((e) => ({ ok: false, e: String(e) })); ok(!mala.ok && (mala.msg || mala.e) && (await M.medidaVista(Z, t1)).precio, `rechazada: no hay pedido y el precio sigue (${J(mala)})`);
    const s3 = await paga(Z, t1, { pm: 'pm_sim_visa_3184' }); ok(!s3.ok && (await M.medidaVista(Z, t1)).precio, 'si el banco pide verificar, tampoco nace el pedido');
    { const llave = (await M.medidaVista(Z, t1)).precio.clave, viva = async () => (await q1(`select count(*)::int as n from operations where client_key = $1::uuid`, [llave])).n; ok(await viva() === 0, 'y no quedó ningún pedido a medias'); }
    ok((await paga(Z, t1)).ok, 'con otra tarjeta, sí');

    console.log('9 · «No puedo hacerlo», lo que se vence y pedirlo otra vez');
    const n1 = (await M.pedirPrecio(Z, pide({ dia: 7 }))).id; ok(!(await P.noPuedo(B, n1, { version: 1, motivo: 'porque si' })).ok, 'el motivo sale de la lista');
    ok((await P.noPuedo(B, n1, { version: 1, motivo: 'diseno', mensaje: 'No hago figuras de azúcar' })).ok, 'dice que no puede'); v = await M.medidaVista(Z, n1); ok(v.estado === 'no_puede' && v.motivo === 'diseno' && v.mensaje?.includes('figuras'), 'la persona ve por qué');
    ok(!(await P.ponerPrecio(B, DU, n1, { version: 1, cents: 5000 })).ok, 'después ya no le pone precio'); const rr = await M.repetir(Z, n1); v = await M.medidaVista(Z, n1); ok(rr.ok && v.estado === 'pidiendo' && v.idea.includes('Encanto'), `lo pide otra vez con lo mismo (${J(rr)})`);
    ok(!(await P.ponerPrecio(B, DU, n1, { version: 1, cents: 5000 })).ok, 'un precio para lo de antes no entra'); ok((await P.ponerPrecio(B, DU, n1, { version: 2, cents: 5000 })).ok, 'para lo de ahora, sí');
    await quieta(`update medida_precios set vale_hasta = now() - interval '1 minute' where medida_id = $1::uuid`, [n1]); v = await M.medidaVista(Z, n1); ok(v.estado === 'vencida' && !v.precio, 'pasado su plazo se dice vencido aunque el barrido no haya pasado');
    const kv = (await q1(`select clave::text as k from medida_precios where medida_id = $1::uuid order by id desc limit 1`, [n1])).k; ok(!(await M.pagarMedida(Z, { id: n1, clave: kv, pm: 'pm_sim_visa_4242', regla: null, visto: { envio: 0, propina: 0, total: 5300 } }, 'pruebas')).ok, 'y no se puede pagar');
    const n2 = (await M.pedirPrecio(Z, pide({ dia: 8 }))).id; await quieta(`update medidas set respond_by = now() - interval '1 minute' where id = $1::uuid`, [n2]); ok(!(await P.ponerPrecio(B, DU, n2, { version: 1, cents: 5000 })).ok, 'pasado el plazo del negocio, ya no contesta');
    await Promise.all([M.barrerMedidas(), M.barrerMedidas()]); const st = async (id) => (await q1(`select estado from medidas where id = $1::uuid`, [id])).estado; ok(await st(n1) === 'vencida' && await st(n2) === 'sin_respuesta', `el barrido los cierra (${await st(n1)}, ${await st(n2)})`);
    const av = async (u, t) => (await q1(`select count(*)::int as n from notifications where user_id = $1::uuid and tpl = $2`, [u, t])).n; ok(await av(Z, 'med_vence') === 1 && await av(Z, 'med_sin') === 1 && await av(DU, 'biz_med_vence') === 1, 'dos barridos a la vez: cada quien recibe su aviso una vez');

    console.log('9b · Lo que el negocio cambia después, su mínimo y las veces por día');
    { const U1 = await X.persona('Dia'), d1 = await uno(U1, 10), f1 = (await M.medidaVista(U1, d1)).fecha; await db.query(`update business_hours set open = false where business_id = $1 and weekday = extract(dow from $2::date)`, [B, f1]);
      const xx = await paga(U1, d1); ok(!xx.ok && /horario/.test(xx.msg.es) && await cobrosDe(U1) === 0, `el negocio ya no abre ese día: no se cobra (${J(xx)})`); await db.query(`update business_hours set open = true where business_id = $1`, [B]);
      const g1 = await paga(U1, d1); ok(g1.ok, `si vuelve a abrir, sí (${J(g1)})`);
      const op1 = (await X.op(g1.numero)).id, k1 = `biz_med_pago:${d1}`; ok((await q1(`select count(*)::int as n from notif_once where key like $1 || '%'`, [k1])).n >= 1, 'el negocio se entera de que pagaron'); ok(await M.medidaDe(op1) === d1, 'y el aviso sale del ciclo del encargo, no de la pantalla'); }
    { const U2 = await X.persona('Dias'), max = (await q1(`select cfg_int('medida_dia_max') as n`)).n; let n = 0, r; const p0 = pide({ dia: 11 }); r = await M.pedirPrecio(U2, p0); const id = r.id; while (r.ok && n < max + 3) { n++; await P.noPuedo(B, id, { version: n, motivo: 'diseno' }); r = await M.repetir(U2, id); } ok(!r.ok && n === max && /muchas veces/.test(r.msg.es), `pedirlo una y otra vez tiene tope al día (${n} de ${max}: ${J(r)})`); }
    { const U3 = await X.persona('Reabre'), v0 = (await M.pedirPrecio(U3, pide({ dia: 11 }))).id; await P.noPuedo(B, v0, { version: 1, motivo: 'dia' }); const mx = (await q1(`select cfg_int('medida_abiertas_max') as n`)).n; for (let i = 0; i < mx; i++) { const z = await M.pedirPrecio(U3, pide({ dia: 11 })); if (!z.ok) throw new Error(J(z)); } ok(!(await M.repetir(U3, v0)).ok, 'reabrir uno cerrado también cuenta para el tope de abiertos');
      const m3 = (await db.query(`select id::text from medidas where user_id = $1::uuid and estado = 'pidiendo' limit 1`, [U3])).rows[0].id; await quieta(`update medidas set modo = 'delivery' where id = $1::uuid`, [m3]); await db.query(`update delivery_settings set min_order_cents = 3000 where business_id = $1`, [B]); const base3 = await P.ponerPrecio(B, DU, m3, { version: 1, cents: 2000 }), hay = await q1(`select min_order_cents as m from delivery_settings where business_id = $1`, [B]); if (hay) ok(!base3.ok && /domicilio/.test(base3.msg.es) && (await P.ponerPrecio(B, DU, m3, { version: 1, cents: 3000 })).ok, `a domicilio, por debajo de su mínimo no (${J(base3)})`); else ok(false, 'sin ajustes de entrega no se prueba el mínimo'); }

    console.log('10 · El tope, el Super Admin y la limpieza (retener_medida_dias: 30)');
    const T5 = await X.persona('Tope'), tope = (await q1(`select cfg_int('medida_abiertas_max') as n`)).n; const m5 = await Promise.all(Array.from({ length: tope + 2 }, () => M.pedirPrecio(T5, pide({ dia: 9 })))); ok(m5.filter((x) => x.ok).length === tope, `a la vez, no pasa del tope de abiertos (${m5.filter((x) => x.ok).length} de ${tope})`);
    const jefa = await X.persona('Jefa'), S = { id: jefa, puede: (a, b) => a === 'neg' && b === 'retirar', ciudadesRol: [] }, cl = m5.find((x) => x.ok).id;
    ok(!(await E.cerrarMedida({ ...S, puede: () => false }, { id: cl, motivo: 'Lo pidió la persona' })).ok && !(await E.cerrarMedida({ ...S, ciudadesRol: ['sct'] }, { id: cl, motivo: 'Lo pidió la persona' })).ok && !(await E.cerrarMedida(S, { id: cl, motivo: ' ' })).ok && !(await E.cerrarMedida({ ...S, id: DU }, { id: cl, motivo: 'Es mío' })).ok, 'sin permiso, de otra ciudad, sin motivo o de su propio negocio: no se cierra');
    ok((await E.cerrarMedida(S, { id: cl, motivo: 'Lo pidió la persona' })).ok && await st(cl) === 'cerrada' && await av(T5, 'med_cerrada') === 1 && await av(DU, 'biz_med_cerrada') === 1, 'con su motivo se cierra y se avisa a los dos');
    ok((await q1(`select count(*)::int as n from audit_entries where action = 'medida.cerrar_equipo' and target_id = $1 and actor_id = $2`, [cl, jefa])).n === 1 && !(await E.cerrarMedida(S, { id: m1, motivo: 'Ya pagado' })).ok, 'queda en el registro; uno pagado no se cierra por aquí');
    await quieta(`update medidas set cerrada_at = now() - interval '31 days' where id = any($1::uuid[])`, [[cl, rf.id]]); await M.vaciarMedidas(); const vz = await q1(`select idea, vaciado_at is not null as si from medida_datos where medida_id = $1::uuid`, [cl]); ok(vz.si && vz.idea === null && (await q1(`select quitada_at is not null as si from medida_fotos where medida_id = $1::uuid`, [rf.id])).si, 'a los 30 días de cerrado se borran la idea y las fotos');
    ok((await q1(`select idea from medida_datos where medida_id = $1::uuid`, [m5.filter((x) => x.ok)[1].id])).idea !== null, 'lo que sigue abierto no se toca');

    console.log('11 · Entregarlo con su código');
    const cod = (await q1(`select cliente from delivery_codes where operation_id = $1::bigint`, [o.id])).cliente; ok(await M.codigoMedida(A, o.number) === cod && await M.codigoMedida(Z, o.number) === null, 'solo quien pagó ve su código');
    const ep = await P.entregaMedida(o.id); ok(ep && !ep.agotado && !J(ep).includes(cod), 'al panel nunca le llega el código');
    ok(!(await PED.cambiarPaso(B, o.number, 'entregado', DU, undefined, { recoge: { codigo: cod } })).ok, 'antes de su día no se entrega, ni con el código');
    await quieta(`update operation_encargos set fecha = (now() at time zone 'America/New_York')::date, prep_from = now() - interval '3 hours', cancel_until = now() - interval '4 hours' where operation_id = $1::bigint`, [o.id]); await quieta(`update operations set scheduled_at = now() - interval '10 minutes' where id = $1::bigint`, [o.id]);
    const listo = await PED.cambiarPaso(B, o.number, 'listo', DU, undefined, {}); const sin = await PED.cambiarPaso(B, o.number, 'entregado', DU, undefined, {}), mal = await PED.cambiarPaso(B, o.number, 'entregado', DU, undefined, { recoge: { codigo: cod === '0000' ? '1111' : '0000' } }); ok(!sin.ok && !mal.ok, `sin código o con otro no se entrega (${J(listo)}; ${J(sin)})`);
    const bien = await PED.cambiarPaso(B, o.number, 'entregado', DU, undefined, { recoge: { codigo: cod } }); ok(bien.ok && (await X.op(o.number)).status === 'done', `con el suyo, sí (${J(bien)})`);
    await flag(false); const ap = await M.medidaVista(T5, m5.filter((x) => x.ok)[1].id); ok(ap && !(await P.ponerPrecio(B, DU, ap.id, { version: 1, cents: 5000 })).ok, 'apagado: lo que se pidió se sigue viendo, pero no se le pone precio'); ok(!!(await M.codigoMedida(quien, pf.numero)), 'y lo ya pagado sigue su curso');
  } finally { await db.query(`update medida_pasteles set activo = false where business_id like 'fgn-%' and activo`); await flag(antes.enabled, antes.scope, antes.cities); }
});
