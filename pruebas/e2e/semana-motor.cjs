// C-10 (LM) · Comida por semana, lo que pasa de verdad (lib/semana.ts, semana-cobro.ts, semana-panel.ts, semana-equipo.ts sobre la 1432): apuntarse, escoger, el aviso, el corte, un solo cobro, la tarjeta que no pasa, el precio que
// cambia, la cocina que no puede y lo que hace el equipo. Contra la base y el simulador de pagos. Datos propios; corre dos veces seguidas. Escribe ✓ o ✗ por comprobación (_fogon.cjs). Uso: node pruebas/e2e/semana-motor.cjs
const X = require('./_fogon.cjs')();
const { ok, db, q1, L } = X, J = JSON.stringify, crypto = require('crypto');
X.correr(async () => {
  const FL = 'comida.semana', antes = await q1(`select enabled, scope, cities from feature_flags where key = $1`, [FL]), flag = (e, s = 'all', c = []) => db.query(`update feature_flags set enabled = $2, scope = $3, cities = $4 where key = $1`, [FL, e, s, c]);
  const S = L('semana'), C = L('semana-cobro'), P = L('semana-panel'), E = L('semana-equipo'), CF = L('cobro-fuera'), PED = L('pedidos');
  // El reloj de la prueba: el corte y la recogida se mueven como dueña, sin los disparadores (en la app no se puede).
  const quieta = async (q, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(q, v); await c.query('commit'); } finally { c.release(); } };
  const barre = () => C.barrerSemanas(), avisos = async (u, t) => (await q1(`select count(*)::int as n from notifications where user_id = $1::uuid and tpl = $2`, [u, t])).n;
  const cobros = async (u) => q1(`select count(*)::int as n, coalesce(sum(p.amount_cents), 0)::int as c, coalesce(sum(p.refunded_cents), 0)::int as d from payments p join operations o on o.id = p.operation_id where o.user_id = $1::uuid`, [u]);
  const caja = async (k, s) => q1(`select x.*, x.id::text as id, o.number as numero, o.status as ost from semana_cajas x left join operations o on o.id = x.operation_id where x.cliente_id = $1::bigint and x.semana_id = $2::bigint`, [k, s]);
  const tarjeta = async (u, l4 = '4242') => { const pm = `pm_sim_visa_${l4}_${crypto.randomBytes(4).toString('hex')}`; await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, status, simulated) values ($1::uuid, $2, 'visa', $3, '12/30', not exists (select 1 from payment_methods where user_id = $1::uuid and is_default and status = 'active'), 'active', true)`, [u, pm, l4]); return pm; };
  const plato = (n, coc, al = []) => ({ id: null, nombre: { es: n, en: n }, descr: { es: 'Con arroz', en: 'With rice' }, foto: null, alergenos: al, coc });
  const PLAN = { clase: 'comida_preparada', dias3: 3900, dias5: 6000, dias7: 7700, dow: 0, desde: 720, hasta: 960, corte: 1200, antes: 3, cupo: 25, noAcepta: 'sigue' };
  const cocina = async (nombre, o = {}, neg = {}) => { const { id, du } = await X.negocio({ nombre, ...neg }), g = await P.guardarPlan(id, du, { ...PLAN, ...o }); if (!g.ok) throw new Error(J(g));
    const V = await P.semanaPanel(id); return { id, du, plan: V.plan.id, sem: V.semanas.map((s) => s.id) }; };
  const publica = async (k, s, L2 = [plato('Moro', 2), plato('Pollo', 2), plato('Sancocho', 1), plato('Bowl', 2, ['nueces'])]) => { const a = await P.guardarMenu(k.id, k.du, s, L2), b = a.ok ? await P.publicarMenu(k.id, k.du, s) : a; if (!b.ok) throw new Error(J(b)); return (await P.unaSemana(k.id, s, k.du)).lista.map((p) => p.id); };
  const apunta = async (u, k, dias, o = {}) => { const h = await S.hojaSemana(k.id, u); if (!h.ok) return h; const T = h.h.oferta.tamanos.find((t) => t.dias === dias); return S.apuntarse(u, { negocio: k.id, semana: h.h.abierta?.id ?? '0', dias, platos: null, pm: o.pm ?? await tarjeta(u, o.l4), total: T.total, acepto: true, ...o }); };
  const faltan = (s, h) => quieta(`update semanas set corte = now() + make_interval(hours => $2), recoge_de = date_trunc('hour', now()) + interval '3 days', recoge_a = date_trunc('hour', now()) + interval '3 days 4 hours' where id = $1::bigint`, [s, h]);
  const corta = (s) => quieta(`update semanas set corte = now() - interval '1 minute', recoge_de = date_trunc('hour', now()) + interval '3 days', recoge_a = date_trunc('hour', now()) + interval '3 days 4 hours' where id = $1::bigint`, [s]);
  try {
    console.log('1 · La cocina arma su oferta');
    { const { id, du } = await X.negocio({ nombre: 'Apagada' }); await flag(false); ok(!(await P.guardarPlan(id, du, PLAN)).ok, 'apagada, no se arma'); await flag(true, 'city', ['sct']); ok(!(await P.guardarPlan(id, du, PLAN)).ok, 'encendida solo en otra ciudad, tampoco'); await flag(true);
      ok(!(await P.guardarPlan(id, du, { ...PLAN, dias3: null, dias5: null, dias7: null })).ok && !(await P.guardarPlan(id, du, { ...PLAN, desde: 900, hasta: 800 })).ok && !(await P.guardarPlan(id, du, { ...PLAN, antes: 0 })).ok, 'sin precios, con las horas al revés o sin días para cocinar: no'); }
    const K = await cocina('Cocina Lila'), A = await X.persona('Ana'), Z = await X.persona('Zoe'), R = await X.persona('Rosa');
    ok(K.sem.length === 4, `quedan puestas las 4 semanas que siguen (${K.sem.length})`);
    { const d = await q1(`select extract(dow from s.recoge_on)::int as dow, to_char(s.corte at time zone 'America/New_York', 'HH24:MI') as h, s.recoge_on - (s.corte at time zone 'America/New_York')::date as n from semanas s where s.id = $1::bigint`, [K.sem[0]]); ok(d.dow === 0 && d.h === '20:00' && d.n === 3, `se recoge el domingo y se cobra 3 días antes a las 8 PM (${J(d)})`); }
    ok(!(await P.publicarMenu(K.id, K.du, K.sem[0])).ok, 'sin menú no se publica');
    await P.guardarMenu(K.id, K.du, K.sem[0], [plato('Moro', 2)]); ok(!(await P.publicarMenu(K.id, K.du, K.sem[0])).ok, 'con un menú que no alcanza para 7 platos, tampoco');
    ok((await S.hojaSemana(K.id, A)).h.abierta === null && !(await apunta(A, K, 5)).ok, 'sin una semana publicada nadie se apunta');
    ok((await S.esperar(A, K.id)).ok && (await S.hojaSemana(K.id, A)).h.espero === true, 'pero puede pedir que le avisen');
    const p0 = await publica(K, K.sem[0]); ok((await S.semanaEnFicha(K.id))?.desde === 3900, 'publicada, sale en su página desde $39');
    await barre(); ok(await avisos(A, 'sem_lugar') === 1, 'y a quien esperaba le llega su aviso'); await barre(); ok(await avisos(A, 'sem_lugar') === 1, 'una sola vez');

    console.log('2 · Apuntarse');
    ok(!(await apunta(A, K, 5, { acepto: false })).ok && !(await apunta(A, K, 5, { total: 100 })).ok && !(await apunta(A, K, 5, { pm: 'pm_sim_visa_4242' })).ok && !(await apunta(A, K, 5, { pm: await tarjeta(Z) })).ok, 'sin aceptar, con otro total, sin guardar la tarjeta o con la de otra persona: no');
    ok((await q1(`select count(*)::int as n from semana_clientes where plan_id = $1::bigint`, [K.plan])).n === 0, 'y ninguno dejó nada');
    const rA = await apunta(A, K, 5, { platos: { [p0[0]]: 3, [p0[2]]: 2 } }); ok(rA.ok, `se apunta con sus platos (${J(rA)})`); const kA = rA.id;
    ok(!(await apunta(A, K, 3)).ok, 'dos veces, no'); ok((await cobros(A)).n === 0, 'hoy no se cobra nada');
    { const a = await q1(`select * from semana_aceptos where cliente_id = $1::bigint`, [kA]); ok(a.cents === 6000 && a.total_cents > 6000 && a.texto.es.includes(`$${(a.total_cents / 100).toFixed(2)}`) && a.texto.en.includes('until I end it') && !!a.created_at, `queda lo que aceptó: texto, monto y fecha (${a.texto.es})`); }
    ok(await avisos(A, 'sem_apuntado') === 1 && await avisos(K.du, 'biz_sem_nuevo') === 1, 'los dos reciben su aviso');
    ok((await q1(`select count(*)::int as n from semana_cajas where cliente_id = $1::bigint`, [kA])).n === 4, 'y tiene su lugar en las 4 semanas');
    const rR = await apunta(R, K, 7, { alergia: { alergenos: ['nueces'], nota: '' } }); ok(rR.ok, 'Rosa se apunta con su alergia');
    const rZ = await apunta(Z, K, 3); ok(rZ.ok, 'Zoe, sin escoger'); const kR = rR.id, kZ = rZ.id;
    { const m = await S.miPlan(A, kA); ok(m.semanas[0].platos.reduce((n, p) => n + p.n, 0) === 5 && m.semanas[0].escogio && m.total !== 0, 've sus platos'); ok(await S.miPlan(Z, kA) === null, 'y nadie más ve su plan'); }
    ok((await S.miPlan(Z, kZ)).semanas[0].platos.map((p) => p.n).join() === '2,1', 'a quien no escoge le va el menú de la cocina, en orden');
    ok((await S.miPlan(R, kR)).semanas[0].falta === 'alergia', 'si el menú choca con su alergia, le falta escoger');

    console.log('3 · Un día antes');
    await barre(); ok(await avisos(R, 'sem_escoge') >= 1 && await avisos(Z, 'sem_menu') === 1, 'el menú salió: a Rosa se le dice que escoja');
    const cA = (await caja(kA, K.sem[0])).id, cZ = (await caja(kZ, K.sem[0])).id, cR = (await caja(kR, K.sem[0])).id;
    await faltan(K.sem[0], 20); await barre(); ok(await avisos(A, 'sem_aviso') === 1 && (await caja(kA, K.sem[0])).aviso_at && !(await caja(kR, K.sem[0])).aviso_at, 'a Ana, el monto y la hora; a Rosa todavía no se le puede cobrar');
    ok((await cobros(A)).n === 0, 'y nada se cobró antes del corte');
    ok(!(await S.escoger(R, cR, { [p0[0]]: 5 })).ok && !(await S.escoger(Z, cA, null)).ok, 'platos de menos, o la semana de otra persona: no');
    ok((await S.escoger(R, cR, { [p0[0]]: 4, [p0[1]]: 3 })).ok && (await caja(kR, K.sem[0])).aviso_at && await avisos(R, 'sem_aviso') === 1, 'Rosa escoge y en ese momento le llega el monto');
    ok((await S.saltar(Z, cZ)).ok && (await S.volverAPoner(Z, cZ)).ok, 'Zoe la salta y la vuelve a poner');

    console.log('4 · El corte: un solo cobro');
    await corta(K.sem[0]); const salta = S.saltar(A, cA); await Promise.all([barre(), barre(), barre(), salta.catch(() => 0)]); await barre();
    ok(!(await salta).ok, 'después del corte no se salta');
    { const a = await cobros(A), z = await cobros(Z), r = await cobros(R); ok(a.n === 1 && z.n === 1 && r.n === 1, `tres barridos a la vez: un cobro por persona (${a.n}, ${z.n}, ${r.n})`);
      const t = (await q1(`select total_cents as t from semana_aceptos where cliente_id = $1::bigint`, [kA])).t; ok(a.c === t, `por lo que aceptó: ${t}`);
      const i = await q1(`select count(*)::int as n from offsession_charges where kind = 'semana' and ref_id = $1`, [cA]); ok(i.n === 1, 'y un solo intento'); }
    const num = (await caja(kA, K.sem[0])).numero, o = await X.op(num);
    ok(o.status === 'confirmed' && o.clase === 'semana' && o.pst === 'captured' && o.subtotal_cents === 6000 && o.fee > 0, `es un pedido pagado, con fecha (${o.clase}, ${o.pst})`);
    ok(await avisos(A, 'sem_cobrada') === 1 && await avisos(K.du, 'biz_sem_lista') === 1, 'Ana sabe que está pagada y la cocina, qué cocinar: un aviso, no tres');
    { const s = await P.unaSemana(K.id, K.sem[0], K.du); ok(s.quien.length === 3 && s.lista.reduce((n, p) => n + p.van, 0) === 15 && s.quien.find((q) => q.dias === 7).alergenos.join() === 'nueces', `la cocina ve 15 platos y la alergia de Rosa (${s.lista.map((p) => p.van)})`); }
    { const c = await L('medida').codigoMedida(A, num), k = await q1(`select cliente from delivery_codes where operation_id = $1::bigint`, [o.id]); ok(c === k.cliente && await L('medida').codigoMedida(Z, num) === null, 'cada quien ve su código');
      const hint = await db.query(`update operations set status = 'done', stage = 'picked_up', done_at = now() where id = $1::bigint`, [o.id]).then(() => '', (e) => e.hint); ok(hint === 'fogon_codigo', 'y sin él no se entrega'); }

    console.log('5 · La tarjeta no pasa');
    const K2 = await cocina('Cocina Dos'), B = await X.persona('Beto'); await publica(K2, K2.sem[0]); await publica(K2, K2.sem[1]); await publica(K2, K2.sem[2]);
    const mala = await tarjeta(B, '0002'), kB = (await apunta(B, K2, 3, { pm: mala })).id; await faltan(K2.sem[0], 20); await barre(); await corta(K2.sem[0]); await barre(); await barre();
    let b = await caja(kB, K2.sem[0]); ok(b.estado === 'por_cobrar' && b.fallo_de && new Date(b.proximo_at) > new Date() && await avisos(B, 'sem_tarjeta') === 1, 'el banco dice que no: se prueba otra vez mañana y se le dice una vez');
    { const h = await q1(`select to_char($1::timestamptz at time zone 'America/New_York', 'HH24:MI') as h`, [b.proximo_at]); ok(h.h === '08:00', `a las 8 AM de su ciudad (${h.h})`); }
    ok((await S.pagarAhora(B, b.id, null)).ok === false && (await caja(kB, K2.sem[0])).estado === 'por_cobrar', 'paga ahora con la misma y tampoco pasa: no gasta la segunda vez');
    const buena = await tarjeta(B); { const [x, y] = await Promise.all([S.pagarAhora(B, b.id, buena), S.pagarAhora(B, b.id, buena)]); ok((x.ok || y.ok) && (await cobros(B)).n === 1, `con otra sí, y dos toques son un cobro (${J([x, y])})`); }
    await S.cambiarTarjeta(B, kB, mala); await faltan(K2.sem[1], 20); await barre(); await corta(K2.sem[1]); await barre(); b = await caja(kB, K2.sem[1]); ok((await S.saltar(B, b.id)).ok && (await caja(kB, K2.sem[1])).estado === 'no_paso', 'con la tarjeta rechazada también la puede saltar'); ok((await q1(`select fallos from semana_clientes where id = $1::bigint`, [kB])).fallos === 0, 'y eso no cuenta como rechazo');

    const D = await X.persona('Dora'), K3 = await cocina('Cocina Tres'); await publica(K3, K3.sem[0]); await publica(K3, K3.sem[1]); const kD = (await apunta(D, K3, 3, { l4: '0002' })).id;
    for (const i of [0, 1]) { await faltan(K3.sem[i], 20); await barre(); await corta(K3.sem[i]); await barre(); await quieta(`update semana_cajas set proximo_at = now() - interval '1 minute', updated_at = now() - interval '5 minutes' where cliente_id = $1::bigint and estado = 'por_cobrar'`, [kD]); await Promise.all([barre(), barre()]); if (!i) ok((await caja(kD, K3.sem[0])).estado === 'no_paso' && await avisos(D, 'sem_saltada') === 1, 'la segunda vez tampoco pasa: la semana se salta y no debe nada'); }
    ok((await S.miPlan(D, kD)).estado === 'detenido' && await avisos(D, 'sem_detenido') === 1 && await avisos(K3.du, 'biz_sem_detenido') === 1 && (await cobros(D)).n === 0, 'dos semanas seguidas: el plan queda en pausa y los dos lo saben');
    ok((await q1(`select count(*)::int as n from offsession_charges i join semana_cajas x on x.id::text = i.ref_id and i.kind = 'semana' where x.cliente_id = $1::bigint`, [kD])).n === 4, 'cuatro intentos en total: dos por semana');
    { const N = await X.persona('Nora'), k = (await apunta(N, K2, 3, { l4: '0002' })); if (k.ok) { const s = (await S.miPlan(N, k.id)).semanas[0].semana; await faltan(s, 20); await barre(); await corta(s); await barre(); ok((await caja(k.id, s)).fallo_de !== null, 'a Nora no le pasa la tarjeta'); await S.terminarPlan(N, k.id); await quieta(`update semana_cajas set proximo_at = now() - interval '1 minute' where cliente_id = $1::bigint and estado = 'por_cobrar'`, [k.id]); await barre(); ok((await caja(k.id, s)).motivo === 'fin' && (await q1(`select count(*)::int as n from offsession_charges i join semana_cajas x on x.id::text = i.ref_id and i.kind = 'semana' where x.cliente_id = $1::bigint`, [k.id])).n === 1, 'termina su plan y la segunda vez ya no se prueba'); } else ok(false, `Nora no se pudo apuntar (${J(k)})`); }
    ok((await S.seguir(D, kD, await tarjeta(D))).ok && (await S.miPlan(D, kD)).estado === 'activo' && (await caja(kD, K3.sem[2])).estado === 'abierta', 'con otra tarjeta sigue, desde la próxima');

    console.log('6 · Pausar, terminar y el precio');
    { const r = await S.pausar(A, kA, 2); ok(r.ok && !(await S.pausar(A, kA, 9)).ok, `pausa dos semanas (${J(r)})`); const m = await S.miPlan(A, kA); ok(m.estado === 'pausa' && m.semanas.filter((s) => s.motivo === 'pausa').length === 3 && !m.pregunta, 'nada se cobra mientras');
      await quieta(`update semana_clientes set pausa_hasta = (select min(recoge_on) from semanas where plan_id = $2::bigint and corte > now()) where id = $1::bigint`, [kA, K.plan]); const w = (await q1(`select id::text from semanas where plan_id = $1::bigint and corte > now() order by recoge_on limit 1`, [K.plan])).id;
      await db.query(`select 1`); const h = await q1(`select (select h.corte from semana_horas(p, k.pausa_hasta) h) <= now() + interval '72 hours' as ya from semana_clientes k join semana_planes p on p.id = k.plan_id where k.id = $1::bigint`, [kA]);
      if (!h.ya) await quieta(`update semana_clientes set pausa_hasta = (now() at time zone 'America/New_York')::date + 3 where id = $1::bigint`, [kA]);
      await barre(); await barre(); ok(await avisos(A, 'sem_sigue') === 1 && (await S.miPlan(A, kA)).estado === 'pausa', 'termina la pausa: pregunta una vez y no vuelve sola'); ok((await S.seguir(A, kA, null)).ok && (await caja(kA, w)).estado === 'abierta', 'dice que sí y vuelve'); }
    const K4 = await cocina('Cocina Cuatro', { noAcepta: 'termina' }), F = await X.persona('Fina'), G = await X.persona('Gina'); await publica(K4, K4.sem[0]); const kF = (await apunta(F, K4, 5)).id, kG = (await apunta(G, K4, 5)).id;
    ok(!(await P.guardarPlan(K4.id, K4.du, { ...PLAN, noAcepta: 'termina', dow: 1 })).ok && !(await P.guardarPlan(K4.id, K4.du, { ...PLAN, noAcepta: 'termina', dias5: null })).ok, 'con gente apuntada no cambia el día ni quita su tamaño');
    ok((await P.guardarPlan(K4.id, K4.du, { ...PLAN, noAcepta: 'termina', dias5: 6500 })).ok && !(await P.guardarPlan(K4.id, K4.du, { ...PLAN, noAcepta: 'termina', dias5: 6600 })).ok, 'sube el precio, una vez a la vez');
    { const d = await q1(`select p.precio_desde::text as d, (select h.corte from semana_horas(p, p.precio_desde) h) >= now() + interval '14 days' - interval '1 minute' as lejos from semana_planes p where p.id = $1::bigint`, [K4.plan]); ok(d.lejos, `rige desde una semana con 14 días o más por delante (${d.d})`); }
    await barre(); await barre(); ok(await avisos(F, 'sem_precio') === 1, 'se le pregunta una vez'); const pr = (await S.miPlan(F, kF)).precio; ok(pr?.antes === 6000 && pr.ahora === 6500 && pr.termina, `y lo ve en su plan (${J(pr)})`);
    ok((await S.aceptarMonto(F, kF, 'precio', pr.total)).ok && (await S.miPlan(F, kF)).cents === 6000 && (await S.miPlan(F, kF)).precio === null, 'Fina acepta: sigue pagando lo de antes hasta ese día');
    ok((await q1(`select cents from semana_acepto($1::bigint, $2::date)`, [kF, pr.dia])).cents === 6500 && (await q1(`select cents from semana_acepto($1::bigint, $2::date)`, [kG, pr.dia])).cents === 6000, 'a Gina, que no contestó, no se le sube nada');
    await quieta(`update semana_planes set precio_desde = current_date where id = $1::bigint`, [K4.plan]); await barre(); await barre(); { const m = await S.miPlan(G, kG); ok(m.estado === 'terminado' && m.por === 'precio' && await avisos(G, 'sem_fin') === 1 && (await S.miPlan(F, kF)).estado === 'activo', 'llega el día: su plan termina, con aviso, y el de Fina sigue'); }
    ok((await P.guardarPlan(K4.id, K4.du, { ...PLAN, noAcepta: 'termina', dias5: 5000 })).ok && (await S.miPlan(F, kF)).cents === 5000, 'un precio más bajo le baja a quien ya estaba, sin preguntar');
    { const t = await S.terminarPlan(Z, kZ); ok(t.ok && t.pagadas.length === 1 && (await S.miPlan(Z, kZ)).estado === 'terminado' && !(await S.seguir(Z, kZ, null)).ok, 'Zoe termina con un toque; lo ya pagado lo recoge igual'); }

    console.log('7 · Lo que no se cobra');
    const K5 = await cocina('Cocina Cinco', { cupo: 2 }), H = await X.persona('Hugo'), I = await X.persona('Iris'), M = await X.persona('Memo'); await publica(K5, K5.sem[0]); await publica(K5, K5.sem[1]);
    const Q = await Promise.all([H, I, M].map((u) => apunta(u, K5, 3))); ok(Q.filter((r) => r.ok).length === 2, `tres a la vez para dos lugares: entran dos (${Q.map((r) => +r.ok)})`);
    ok((await S.hojaSemana(K5.id, M)).h.abierta === null, 'llena, no ofrece esa semana');
    const g = [H, I].map((u, i) => [u, Q[i].id]).filter((x) => x[1]), [u1, k1] = g[0] ?? [];
    await quieta(`update semana_aceptos set total_cents = total_cents - 50 where cliente_id = $1::bigint`, [k1]); ok((await S.miPlan(u1, k1)).sube !== null, 'subió el impuesto: el total ya no es el que aceptó');
    await faltan(K5.sem[0], 20); await barre(); ok(await avisos(u1, 'sem_monto') === 1, 'el aviso dice el monto nuevo y pide aceptarlo'); await corta(K5.sem[0]); await barre(); { const x = await caja(k1, K5.sem[0]); ok(x.estado === 'saltada' || x.estado === 'no_paso', `sin aceptar no se cobra (${x.estado})`); ok(x.motivo === 'monto' && (await cobros(u1)).n === 0 && (await S.miPlan(u1, k1)).estado === 'activo', 'esa semana se salta y el plan sigue'); }
    ok((await S.aceptarMonto(u1, k1, 'total', (await S.miPlan(u1, k1)).sube.total)).ok && (await S.miPlan(u1, k1)).sube === null, 'lo acepta y vuelve a la normalidad');
    await quieta(`update semanas set corte = now() + interval '1 hour', recoge_de = date_trunc('hour', now()) + interval '3 days', recoge_a = date_trunc('hour', now()) + interval '3 days 4 hours' where id = $1::bigint`, [K5.sem[1]]); await barre(); await db.query(`update businesses set modules_off = modules_off || '{"semana":{"reason":"prueba"}}' where id = $1`, [K5.id]); await corta(K5.sem[1]); await barre();
    ok((await caja(k1, K5.sem[1])).motivo === 'apagada' && (await cobros(u1)).n === 0, 'pausado por el equipo: en el corte no se cobra'); const NV = await X.persona('Nieves'); ok(!(await S.hojaSemana(K5.id, NV)).ok && (await S.semanaEnFicha(K5.id)) === null && !(await S.esperar(NV, K5.id)).ok, 'y mientras, no sale en su página ni se apunta nadie'); await db.query(`update businesses set modules_off = modules_off - 'semana' where id = $1`, [K5.id]);
    await quieta(`update semanas set corte = now() + interval '5 hours' where id = $1::bigint`, [K5.sem[2]]); await barre(); ok((await q1(`select porque from semanas where id = $1::bigint`, [K5.sem[2]])).porque === 'sin_menu' && (await caja(k1, K5.sem[2])).motivo === 'sin_menu', 'sin menú un día antes: la semana se salta sola');

    console.log('8 · La cocina no puede');
    const s1 = K.sem[1]; await publica(K, s1); ok((await P.noCocina(K.id, K.du, s1, 'Esta semana descansamos')).cobrada === false && (await caja(kR, s1)).motivo === 'cocina', 'antes del corte se salta: nadie paga'); await barre(); ok(await avisos(R, 'sem_saltada') === 1, 'y se les dice');
    ok(!(await P.noCocina(K.id, K.du, K.sem[2], 'Escríbeme al 570 555 0101')).ok, 'sin teléfonos en el mensaje');
    ok(!(await P.noCocina(K.id, K.du, K.sem[0], '')).ok, 'ya cobrada, quien no lleva Cobros no la cancela');
    { const [x, y] = await Promise.all([P.noCocina(K.id, K.du, K.sem[0], '', true), P.noCocina(K.id, K.du, K.sem[0], '', true)]); ok(x.ok && y.ok && x.cobrada, 'después del corte se cancela'); await barre(); await L('cobros').barrerDevoluciones?.(); const a = await cobros(A), z = await cobros(Z); ok(a.d === a.c && z.d === z.c && a.c > 0, `y vuelve todo, una vez (${J([a, z])})`); ok((await caja(kA, K.sem[0])).ost === 'cancelled' && (await S.miPlan(A, kA)).semanas.find((s) => s.semana === K.sem[0]).devuelta, 'la persona lo ve devuelto'); }

    console.log('8b · Lo que halló la revisión');
    { const pv = await q1(`select enabled from feature_flags where key = 'operaciones.partes_vivas'`), partes = (e) => db.query(`update feature_flags set enabled = $1 where key = 'operaciones.partes_vivas'`, [e]);
      const intentos = async (c) => (await db.query(`select i.id::text, i.status, i.last_error, g.status as dev, g.plataforma, g.amount_cents = i.amount_cents as todo from offsession_charges i left join gateway_refunds g on g.subject_kind = 'offsession_charges' and g.subject_id = i.id where i.kind = 'semana' and i.ref_id = $1 order by i.id`, [c])).rows;
      const lista = async (nombre, l4) => { const k = await cocina(nombre), u = await X.persona('Rev'); await publica(k, k.sem[0]); const id = (await apunta(u, k, 3, { l4 })).id; await faltan(k.sem[0], 20); await C.avisarCorte((await caja(id, k.sem[0])).id); await corta(k.sem[0]); return { ...k, u, k: id, c: (await caja(id, k.sem[0])).id }; };
      try {
        // Cobró y el banco no contestó; antes de cerrarlo cambia la regla de cargos: el pedido ya no puede nacer con la de antes.
        const a = await lista('Cocina Regla', '0408'); await C.cobrarCaja(a.c); ok((await intentos(a.c)).length === 1 && (await cobros(a.u)).n === 0, 'el banco no contesta: queda en camino');
        await quieta(`update offsession_charges set detail = jsonb_set(detail, '{regla}', '"999999999"') where kind = 'semana' and ref_id = $1`, [a.c]); const r1 = await C.terminarCobroSemana(await CF.enCamino('semana', a.c)); let i = await intentos(a.c);
        ok(!r1 && i[0].status === 'failed' && i[0].last_error === 'devuelto' && i[0].dev === 'done' && i[0].todo && i[0].plataforma === false && (await cobros(a.u)).n === 0, `cambió la regla con el cobro en camino: vuelve entero, de la cuenta del negocio (${J(i)})`);
        for (let n = 0; n < 3; n++) { await quieta(`update semana_cajas set proximo_at = now() - interval '1 minute', updated_at = now() - interval '5 minutes' where id = $1::bigint and estado = 'por_cobrar'`, [a.c]); await C.cobrarCaja(a.c); }
        i = await intentos(a.c); ok((await caja(a.k, a.sem[0])).estado === 'cobrada' && (await cobros(a.u)).n === 1 && i.filter((x) => x.status === 'done').length === 1, 'y con la regla de hoy se cobra una vez, con su pedido');
        // Dos veces sin poder crear el pedido: no hay tercera.
        const z = await lista('Cocina Terca', '0408'); for (let n = 0; n < 3; n++) { await quieta(`update semana_cajas set proximo_at = now() - interval '1 minute', updated_at = now() - interval '5 minutes' where id = $1::bigint and estado = 'por_cobrar'`, [z.c]); await C.cobrarCaja(z.c); await quieta(`update offsession_charges set detail = jsonb_set(detail, '{regla}', '"999999999"') where kind = 'semana' and ref_id = $1 and status = 'pending'`, [z.c]); const e = await CF.enCamino('semana', z.c); if (e) await C.terminarCobroSemana(e); }
        i = await intentos(z.c); ok(i.length === 2 && i.every((x) => x.dev === 'done') && ['saltada', 'no_paso'].includes((await caja(z.k, z.sem[0])).estado), `dos devueltas y se cierra sin cobro (${i.length})`);
        await partes(true);
        const o1 = await lista('Cocina Oculta', '4242'); await db.query(`update businesses set status = 'hidden' where id = $1`, [o1.id]); await C.cobrarCaja(o1.c); ok((await intentos(o1.c)).length === 0 && (await caja(o1.k, o1.sem[0])).motivo === 'apagada', 'página oculta en el corte: no se cobra');
        const o2 = await lista('Cocina Se Oculta', '0408'); await C.cobrarCaja(o2.c); await db.query(`update businesses set status = 'hidden' where id = $1`, [o2.id]); await C.terminarCobroSemana(await CF.enCamino('semana', o2.c)); await quieta(`update semana_cajas set proximo_at = now() - interval '1 minute' where id = $1::bigint`, [o2.c]); await C.cobrarCaja(o2.c);
        i = await intentos(o2.c); ok(i.length === 1 && i[0].dev === 'done' && (await caja(o2.k, o2.sem[0])).motivo === 'apagada' && (await cobros(o2.u)).n === 0, 'se oculta con el cobro en camino: vuelve entero y la semana se cierra');
      } finally { await partes(pv.enabled); }
      // Pausado por el equipo: tampoco se avisa de un cobro que no va a salir; al volver, sale.
      const Q1 = await cocina('Cocina Pausa'), U = await X.persona('Uma'); await publica(Q1, Q1.sem[0]); await publica(Q1, Q1.sem[1]); const kU = (await apunta(U, Q1, 3)).id, pausa = (on) => db.query(on ? `update businesses set modules_off = modules_off || '{"semana":{"r":"x"}}' where id = $1` : `update businesses set modules_off = modules_off - 'semana' where id = $1`, [Q1.id]);
      await faltan(Q1.sem[0], 20); await pausa(true); const antesU = (await q1(`select count(*)::int as n from notifications where user_id = $1::uuid`, [U])).n; await barre(); ok((await q1(`select count(*)::int as n from notifications where user_id = $1::uuid`, [U])).n === antesU, 'en pausa no le llega ningún aviso'); await pausa(false); await barre(); ok(await avisos(U, 'sem_aviso') === 1, 'al volver, a tiempo, sí');
      // W13 · Un aviso a última hora no es un aviso: con menos de 12 horas esa semana no se cobra.
      await quieta(`update semana_cajas set created_at = now() - interval '5 days' where cliente_id = $1::bigint`, [kU]); await faltan(Q1.sem[1], 5); await barre(); ok(!(await caja(kU, Q1.sem[1])).aviso_at, 'con cinco horas por delante ya no se avisa'); await corta(Q1.sem[1]); await barre(); { const x = await caja(kU, Q1.sem[1]); ok(x.motivo === 'sin_aviso' && (await cobros(U)).n === 0, `y no se cobra (${x.motivo})`); }
      // La tarjeta de cada semana, siempre una guardada.
      ok(!(await S.cambiarTarjeta(U, kU, 'pm_sim_visa_4242')).ok && !(await S.cambiarTarjeta(U, kU, await tarjeta(A))).ok, 'cambiar a una tarjeta sin guardar, o de otra persona: no'); await S.pausar(U, kU, 1); ok(!(await S.seguir(U, kU, 'pm_sim_visa_4242')).ok && (await S.miPlan(U, kU)).estado === 'pausa', 'seguir con una sin guardar, tampoco');
      // Las alergias también se cambian después de apuntarse, sin tener que escoger.
      const V = await X.persona('Vera'), Q2 = await cocina('Cocina Alergia'); await publica(Q2, Q2.sem[0]); const kV = (await apunta(V, Q2, 7)).id, cV = (await caja(kV, Q2.sem[0])).id;
      ok((await S.escoger(V, cV, null, { alergenos: ['nueces'], nota: '' })).ok && (await S.miPlan(V, kV)).alergenos.join() === 'nueces' && (await S.miPlan(V, kV)).semanas[0].falta === 'alergia', 'agrega una alergia después: el menú de la cocina choca y le falta escoger');
      ok(!(await P.unaSemana(Q2.id, Q2.sem[0], Q2.du)).quien.length && (await S.escoger(V, cV, null, { alergenos: [], nota: '' })).ok && (await S.miPlan(V, kV)).semanas[0].falta === null, 'antes de cobrar la cocina no ve quién, y también se quita');
      await db.query(`insert into menu_settings (business_id, alergias) values ($1, false) on conflict (business_id) do update set alergias = false`, [Q2.id]); ok(!(await S.escoger(V, cV, null, { alergenos: ['leche'], nota: '' })).ok, 'si el negocio no las atiende por aquí, no se guarda');
      // W7 · Aceptó un precio nuevo y antes de ese día subió el impuesto: se le ofrece aceptarlo.
      const Y = await X.persona('Yara'), Q3 = await cocina('Cocina Sube'); await publica(Q3, Q3.sem[0]); const kY = (await apunta(Y, Q3, 5)).id; await P.guardarPlan(Q3.id, Q3.du, { ...PLAN, dias5: 6500 }); await S.aceptarMonto(Y, kY, 'precio', (await S.miPlan(Y, kY)).precio.total);
      await quieta(`update semana_aceptos set total_cents = total_cents - 50 where cliente_id = $1::bigint and cents = 6500`, [kY]); const sb = (await S.miPlan(Y, kY)).sube; ok(sb && sb.total > 6500 && (await S.aceptarMonto(Y, kY, 'total', sb.total)).ok && (await S.miPlan(Y, kY)).sube === null, `y lo acepta antes de que llegue (${J(sb)})`);
      ok((await S.miPlan(Y, kY)).cents === 6000, 'sin pagar más antes de ese día'); }

    console.log('9 · El equipo');
    const staff = (puede) => ({ id: '00000000-0000-4000-8000-000000000001', ciudadesRol: [], puede: (a, b) => puede.includes(`${a}.${b}`) }), jefe = await X.persona('Jefa'), T = { ...staff(['neg.retirar', 'tx.aprobar']), id: jefe };
    const v360 = await E.semana360(K2.id); ok(v360.apuntados === 1 && v360.semanas.length > 0 && !/Beto|Ana/.test(J(v360)), 've cuántos y cómo va cada semana, sin nombres'); const uno = await E.unPlanAdmin(T, kB); ok(uno.texto.es.includes('hasta que yo lo termine') && !/nueces|Moro/.test(J(uno)), 'y lo que aceptó, sin sus platos');
    ok(!(await E.devolverUna({ ...staff(['neg.retirar']), id: jefe }, { caja: (await caja(kB, K2.sem[0])).id, motivo: 'prueba' })).ok && !(await E.terminarPlanEquipo(staff([]), { plan: kB, motivo: 'prueba' })).ok && !(await E.saltarProxima(T, { plan: kB, motivo: '' })).ok && !(await E.saltarProxima({ ...T, ciudadesRol: ['sct'] }, { plan: kB, motivo: 'prueba' })).ok, 'sin permiso, sin motivo o de otra ciudad: no');
    ok(!(await E.terminarPlanEquipo({ ...T, id: B }, { plan: kB, motivo: 'prueba' })).ok && !(await E.terminarPlanEquipo({ ...T, id: K2.du }, { plan: kB, motivo: 'prueba' })).ok, 'ni lo suyo');
    ok((await E.saltarProxima(T, { plan: kB, motivo: 'La persona lo pidió' })).ok && await avisos(B, 'sem_saltada') === 1 && await avisos(K2.du, 'biz_sem_equipo') === 1, 'salta la próxima y se lo dice a los dos');
    { const x = await E.devolverUna(T, { caja: (await caja(kB, K2.sem[0])).id, motivo: 'No le entregaron' }); const c = await cobros(B); ok(x.ok && c.d === c.c && c.c > 0, `devuelve una semana (${J([x, c])})`); }
    ok((await E.terminarPlanEquipo(T, { plan: kB, motivo: 'La persona lo pidió' })).ok && (await S.miPlan(B, kB)).por === 'equipo', 'termina el plan'); await barre(); ok(await avisos(B, 'sem_fin') === 1, 'con su aviso');
    ok((await q1(`select count(*)::int as n from audit_entries where action like 'semana.%equipo' and actor_id = $1 or action = 'semana.devolver_una' and actor_id = $1`, [jefe])).n === 3, 'y las tres quedan en la auditoría con su motivo');
    ok((await P.dejarDeOfrecer(K3.id, K3.du)).ok && (await S.miPlan(D, kD)).por === 'negocio' && !(await S.hojaSemana(K3.id, D)).ok, 'la cocina deja de ofrecerlo: los planes terminan');
    await barre(); ok((await q1(`select alergenos is null and vaciado_at is not null as v from semana_datos where cliente_id = $1::bigint`, [kR])).v === false, 'las alergias de quien sigue no se tocan'); await S.terminarPlan(R, kR); await barre(); ok((await q1(`select alergenos is null and vaciado_at is not null as v from semana_datos where cliente_id = $1::bigint`, [kR])).v === true, 'las de quien terminó se vacían');
    { const W = await X.persona('Wanda'), k = await apunta(W, K4, 3); if (k.ok) { await db.query(`update users set delete_at = now() + interval '30 days' where id = $1::uuid`, [W]); await barre(); const m = await S.miPlan(W, k.id); ok(m.estado === 'terminado' && m.por === 'cuenta', `pidió borrar su cuenta: el plan termina y no se cobra nada más (${m.estado}, ${m.por})`); } else ok(false, `Wanda no se pudo apuntar (${J(k)})`); }
    ok((await q1(`select count(*)::int as n from (select x.id from semana_cajas x join offsession_charges i on i.kind = 'semana' and i.ref_id = x.id::text and i.status = 'done' group by x.id having count(*) > 1) z`)).n === 0, 'y en toda la base ninguna semana tiene dos cobros');
  } finally { await flag(antes.enabled, antes.scope, antes.cities); }
});
