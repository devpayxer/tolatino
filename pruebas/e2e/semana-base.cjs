// C-10 (LM) · Comida por semana, la base sola (1432), saltándose la app: quién ve y quién escribe qué, lo que no se mueve después del corte, la clave de un solo cobro y las horas con el cambio de hora. Datos propios; corre dos veces seguidas.
// Escribe ✓ o ✗ por comprobación (_fogon.cjs). Uso: node pruebas/e2e/semana-base.cjs · Lo que pasa con la app encima: semana-motor.cjs
const X = require('./_fogon.cjs')();
const { ok, db, q1, L } = X, J = JSON.stringify;
X.correr(async () => {
  const { txAcceso } = L('acceso-db'), SIS = { sistema: 'semana' }, NADIE = '00000000-0000-4000-8000-000000000001';
  const como = (de, q, v = []) => txAcceso(de, async (c) => (await c.query(q, v)).rows), pista = (p) => p.then(() => '', (e) => e.hint ?? e.message);
  const quieta = async (q, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(q, v); await c.query('commit'); } finally { c.release(); } };
  const { id: B, du } = await X.negocio({ nombre: 'Cocina Base' }), { id: B2 } = await X.negocio({ nombre: 'Otra Cocina' }), A = await X.persona('Ana'), Z = await X.persona('Zoe');
  const PL = `insert into semana_planes (business_id, city_id, tax_class, dias3_cents, dias5_cents, recoge_dow, recoge_desde, recoge_hasta, corte_min, antes_dias, cupo) values ($1, 'hzl', 'exento', 3000, 4500, 0, 600, 840, 1200, 3, 2) returning id::text`;
  const plan = (await como({ negocio: B }, PL, [B]))[0].id, abre = () => como(SIS, `select semana_abrir($1::bigint)`, [plan]);
  await abre(); const S = (await db.query(`select id::text, recoge_on::text as dia from semanas where plan_id = $1::bigint order by recoge_on`, [plan])).rows; ok(S.length === 4, `cuatro semanas puestas (${S.length})`);
  const publica = async (s) => { for (const [n, coc] of [['Moro', 3], ['Pastelón', 2], ['Sancocho', 0]]) await como({ negocio: B }, `insert into semana_platos (semana_id, city_id, nombre, alergenos, coc, sort) values ($1::bigint, 'hzl', $2::jsonb, $3::text[], $4::int, $4::int)`, [s, J({ es: n, en: n }), n === 'Moro' ? ['nueces'] : null, coc]);
    await como({ negocio: B }, `update semanas set estado = 'publicada', publicada_por = $2::uuid where id = $1::bigint`, [s, du]); return (await db.query(`select id::text from semana_platos where semana_id = $1::bigint order by sort desc`, [s])).rows.map((r) => r.id); };
  const P0 = await publica(S[0].id); await publica(S[1].id);
  const TX = J({ es: 'Acepto que se cobre cada semana hasta que yo lo termine.', en: 'I agree to be charged each week until I end it.' });
  const apunta = (u, de = { usuario: u }, o = {}) => txAcceso(de, async (c) => { const k = (await c.query(`insert into semana_clientes (plan_id, business_id, city_id, user_id, dias, pm) values ($1::bigint, $2, 'hzl', $3::uuid, $4, 'pm_sim_visa_4242') returning id::text`, [plan, B, u, o.dias ?? 3])).rows[0].id;
    await c.query(`insert into semana_aceptos (cliente_id, city_id, cents, total_cents, desde, texto) values ($1::bigint, 'hzl', $2, $3, '2000-01-01', $4::jsonb)`, [k, o.cents ?? 3000, o.total ?? 3400, TX]); return k; });
  const caja = async (k, s) => q1(`select *, id::text as id from semana_cajas where cliente_id = $1::bigint and semana_id = $2::bigint`, [k, s]);
  const mueve = (de, c, set) => como(de, `update semana_cajas set ${set} where id = $1::bigint returning 1`, [c.id]);
  const corta = (s) => quieta(`update semanas set corte = now() - interval '1 minute', recoge_de = date_trunc('hour', now()) + interval '3 days', recoge_a = date_trunc('hour', now()) + interval '3 days 4 hours' where id = $1::bigint`, [s]);
  const tomar = (c) => como(SIS, `select clave::text, cents, tope, falta from semana_tomar($1::bigint)`, [c.id]);

  console.log('1 · Apuntarse');
  ok(await pista(apunta(A, { negocio: B })) !== '' && await pista(apunta(A, { usuario: Z })) !== '', 'nadie apunta a otra persona');
  ok(await pista(apunta(A, undefined, { dias: 7 })) === 'semana_plan' && await pista(apunta(A, undefined, { cents: 100 })) === 'semana_precio', 'ni un tamaño que no se ofrece, ni un precio que no es el de la cocina');
  const kA = await apunta(A), kZ = await apunta(Z); ok(await pista(apunta(A)) !== '', 'dos veces en la misma oferta, no'); await abre(); await abre();
  ok((await q1(`select count(*)::int as n from semana_cajas where cliente_id = any ($1::bigint[])`, [[kA, kZ]])).n === 8, 'una caja por persona y semana, aunque se abran dos veces');
  ok((await q1(`select desde::text = (now() at time zone 'America/New_York')::date::text as d from semana_aceptos where cliente_id = $1::bigint`, [kA])).d === true, 'lo aceptado lleva la fecha de la base, no la que se manda');
  ok(await pista(db.query(`update semana_aceptos set total_cents = 99999 where cliente_id = $1::bigint`, [kA])) !== '' && await pista(db.query(`delete from semana_aceptos where cliente_id = $1::bigint`, [kA])) !== '', 'y no cambia ni se borra');
  ok(await pista(como(SIS, `insert into semana_aceptos (cliente_id, city_id, cents, total_cents, desde, texto) values ($1::bigint, 'hzl', 3000, 9000, current_date, $2::jsonb)`, [kA, TX])) === 'semana_persona', 'ni el sistema acepta un total mayor por la persona');

  console.log('2 · Antes del corte');
  const a0 = await caja(kA, S[0].id), z0 = await caja(kZ, S[0].id);
  ok(await pista(mueve({ usuario: A }, a0, 'cents = 100')) === 'semana_precio' && await pista(mueve({ usuario: A }, a0, `estado = 'por_cobrar'`)) === 'semana_paso' && await pista(mueve(SIS, a0, `estado = 'por_cobrar'`)) === 'semana_paso' && await pista(mueve(SIS, a0, 'aviso_at = now()')) === 'semana_paso', 'nadie le cambia el precio, la pasa a cobrar ni la da por avisada a mano');
  ok((await mueve({ negocio: B }, a0, `estado = 'saltada', motivo = 'persona'`).catch(() => [])).length === 0 && (await mueve({ usuario: Z }, a0, `estado = 'saltada', motivo = 'persona'`)).length === 0, 'ni el negocio ni otra persona tocan su semana');
  const pon = (u, c, p, n) => como({ usuario: u }, `insert into semana_caja_platos (caja_id, plato_id, cantidad) values ($1::bigint, $2::bigint, $3) on conflict (caja_id, plato_id) do update set cantidad = excluded.cantidad`, [c.id, p, n]);
  const dos = await Promise.all([pista(pon(A, a0, P0[0], 2)), pista(pon(A, a0, P0[1], 2))]); ok(dos.sort().join() === ',semana_platos', `dos teléfonos a la vez no pasan de su tamaño (${J(dos)})`);
  ok(await pista(pon(Z, a0, P0[2], 1)) !== '', 'ni otra persona le pone un plato');
  ok(await pista(como({ negocio: B }, `update semana_platos set nombre = '{"es":"Otro","en":"Other"}' where id = $1::bigint`, [P0[0]])) === 'semana_plato_escogido', 'lo publicado que alguien cuenta con comer no cambia');
  ok(await pista(como({ negocio: B }, `update semana_planes set recoge_dow = 2 where id = $1::bigint`, [plan])) === 'semana_dia_fijo', 'con gente apuntada el día no se mueve');
  ok((await tomar(a0)).length === 0, 'antes del corte no se aparta para cobrar');

  console.log('3 · La clave de un solo cobro');
  await corta(S[0].id); ok((await tomar(a0))[0].falta === 'sin_aviso', 'sin el aviso con el monto, no se cobra'); await quieta(`update semana_cajas set aviso_at = now() where semana_id = $1::bigint`, [S[0].id]);
  ok(await pista(mueve({ usuario: A }, a0, `estado = 'saltada', motivo = 'persona'`)) === 'semana_tarde' && await pista(pon(A, a0, P0[2], 1)) === 'semana_tarde', 'después del corte ni se salta ni se cambia');
  for (const f of ['semana_tomar($1::bigint)', `semana_cerrar($1::bigint, 'persona')`, `semana_fallo($1::bigint, 1, null)`, `semana_avisada($1::bigint)`]) ok(await pista(como({ usuario: A }, `select ${f}`, [a0.id])) !== '' && await pista(como({ negocio: B }, `select ${f}`, [a0.id])) !== '', `solo el sistema llama a ${f.split('(')[0]}`);
  const T = await Promise.all([tomar(a0), tomar(a0), tomar(a0)]); ok(T.every((t) => t.length === 1 && t[0].clave === a0.clave && t[0].cents === 3000 && t[0].tope === 3400 && !t[0].falta), 'tres barridos a la vez: la misma clave, el mismo precio y el mismo tope');
  const manda = (n, k = a0.clave) => pista(como(SIS, `select semana_mandada($1::bigint, $2::uuid, $3)`, [a0.id, k, n])); ok(await manda(3401) === 'semana_monto' && await manda(3300, NADIE) === 'semana_paso' && await manda(3300, null) === 'semana_paso' && await manda(3300) === '', 'no se manda a cobrar más de lo que aceptó, ni con otra clave');
  const ped = async (c, o = {}) => { const id = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test, details) values (nextval('operations_order_seq')::text, 'order', 'hzl', $1, $2::uuid, 'confirmed', 'accepted', 'pickup', date_trunc('hour', now()) + interval '3 days', $3, 0, $4, 'app', $5::uuid, true, '{}') returning id::text`, [B, o.u ?? A, o.sub ?? 3000, o.total ?? 3300, a0.clave])).rows[0].id;
    await c.query(`insert into operation_encargos (operation_id, clase, business_id, city_id, fecha, prep_from, cancel_until, modo, cobro_pct) select $1::bigint, 'semana', $2, 'hzl', s.recoge_on, s.corte, s.corte, 'pickup', 100 from semanas s where s.id = $3::bigint`, [id, B, S[0].id]); return id; };
  const cierra = (o = {}) => txAcceso(SIS, async (c) => { const id = await ped(c, o), r = (await c.query(`select semana_cobrada($1::bigint, $2::uuid, $3::bigint) as r`, [a0.id, o.clave ?? a0.clave, id])).rows[0].r; if (!r) throw new Error('ya estaba'); return id; });
  const mal = [await pista(cierra({ clave: NADIE })), await pista(cierra({ total: 3200 })), await pista(cierra({ sub: 2900 })), await pista(cierra({ u: Z }))]; ok(mal[0] === 'semana_clave' && mal.slice(1).every((m) => m && m !== 'ya estaba'), `con otra clave, otro monto o el pedido de otra persona no se cierra (${J(mal)})`);
  const R = await Promise.allSettled([cierra(), cierra(), cierra()]); ok(R.filter((r) => r.status === 'fulfilled').length === 1, `tres cierres a la vez, un pedido (${R.map((r) => r.status === 'fulfilled' ? 'sí' : String(r.reason.message).slice(0, 60))})`);
  ok((await caja(kA, S[0].id)).estado === 'cobrada' && (await q1(`select count(*)::int as n from operations where client_key = $1::uuid`, [a0.clave])).n === 1, 'y ninguno de más quedó guardado');
  ok((await tomar(a0)).length === 0 && await pista(db.query(`update semana_cajas set estado = 'saltada', motivo = 'persona', operation_id = null where id = $1::bigint`, [a0.id])) === 'semana_paso', 'cobrada, no se vuelve a apartar ni a mover');
  await tomar(z0); await como({ negocio: B }, `update semanas set estado = 'cancelada', porque = 'cocina' where id = $1::bigint`, [S[0].id]); ok((await tomar(z0)).length === 0, 'cancelada la semana, nada nuevo se cobra');
  ok(await pista(como({ negocio: B }, `update semanas set estado = 'publicada' where id = $1::bigint`, [S[0].id])) === 'semana_paso', 'y no se vuelve atrás');

  console.log('4 · El corte, a la hora de su ciudad');
  for (const [d, h] of [['2027-03-14', '2027-03-12 01:00'], ['2027-03-17', '2027-03-15 00:00'], ['2027-11-07', '2027-11-05 00:00'], ['2027-11-10', '2027-11-08 01:00']]) { const c = (await q1(`select to_char(h.corte at time zone 'UTC', 'YYYY-MM-DD HH24:MI') as u, to_char(h.corte at time zone 'America/New_York', 'HH24:MI') as l from semana_planes p cross join lateral semana_horas(p, $2::date) h where p.id = $1::bigint`, [plan, d])); ok(c.l === '20:00' && c.u === h, `recoger el ${d}: 8:00 PM de allá (${c.u} UTC)`); }

  console.log('5 · Quién ve qué');
  await como({ usuario: A }, `insert into semana_datos (cliente_id, city_id, alergenos) values ($1::bigint, 'hzl', '{nueces}')`, [kA]);
  { const D = () => q1(`select alergia_v as v, respuesta as r, contesto_por::text as por from semana_datos where cliente_id = $1::bigint`, [kA]), pon = (de, set) => como(de, `update semana_datos set ${set} where cliente_id = $1::bigint returning 1`, [kA]).then((x) => x.length, (e) => e.hint ?? 'x'), con = (de, v, por, si = true) => pista(como(de, `select semana_contesta($1::bigint, $2::int, $3::uuid, $4::boolean)`, [kA, v, por, si]));
    const dueno = (await q1(`select user_id::text as u from business_members where business_id = $1 and kind = 'owner' and status = 'active' limit 1`, [B])).u, si = `respuesta = 'aceptada', contesto_at = now(), contesto_por = '${dueno}'`;
    ok(await pon({ usuario: A }, si) === 'semana_peticion_permiso' && await pon(SIS, si) === 'semana_peticion_permiso' && await pon({ negocio: B }, si) === 0, 'ni la persona, ni el sistema, ni el negocio a mano dan por aceptada una alergia');
    ok(await con({ negocio: B2 }, 1, dueno) === 'semana_peticion_ya' && await con({ usuario: A }, 1, dueno) === 'semana_peticion_ya' && await con({ negocio: B }, 1, A) === 'semana_peticion_permiso' && await con({ negocio: B }, 2, dueno) === 'semana_peticion_ya' && (await D()).r === 'pendiente', 'contesta su cocina, alguien que atiende pedidos, y a la versión que leyó');
    ok(await con({ negocio: B }, 1, dueno) === '' && (await D()).r === 'aceptada' && (await D()).por === dueno && await con({ negocio: B }, 1, dueno, false) === 'semana_peticion_ya', 'se contesta una vez');
    await pon({ usuario: A }, `alergia_nota = 'Tampoco leche'`); { const d = await D(); ok(d.r === 'pendiente' && d.v === 2 && d.por === null, 'cambiar la nota pide otra respuesta'); } }
  const lee = async (de) => (await Promise.all([[`semana_clientes where id = $1::bigint`], [`semana_cajas where cliente_id = $1::bigint`], [`semana_aceptos where cliente_id = $1::bigint`], [`semana_datos where cliente_id = $1::bigint`], [`semana_caja_platos p join semana_cajas c on c.id = p.caja_id where c.cliente_id = $1::bigint and p.cantidad > 0`]].map(async ([t]) => ((await como(de, `select 1 from ${t}`, [kA])).length ? 1 : 0)))).join('');
  const V = await Promise.all([lee({ usuario: A }), lee({ negocio: B }), lee({ usuario: Z }), lee({ negocio: B2 }), lee({ equipo: Z })]); ok(V[0] === '11111' && V[1] === '11111' && V[2] === '00000' && V[3] === '00000' && V[4][3] === '0', `la persona y su cocina; nadie más, y el equipo nunca sus alergias (${V})`);
  ok((await como({ negocio: B2 }, `update semana_planes set activo = false where id = $1::bigint returning 1`, [plan])).length === 0 && (await como({ negocio: B }, `update semana_clientes set estado = 'terminado' where id = $1::bigint returning 1`, [kA])).length === 0, 'otra cocina no toca la oferta, y la suya no le termina el plan a nadie');
  ok(await pista(como(SIS, `update semana_clientes set pm = 'pm_sim_visa_1111' where id = $1::bigint`, [kA])) === 'semana_persona', 'la tarjeta la cambia solo la persona');
  await como({ usuario: A }, `update semana_clientes set estado = 'terminado', terminado_por = 'persona' where id = $1::bigint`, [kA]); ok((await caja(kA, S[1].id)).motivo === 'fin' && await pista(como({ usuario: A }, `update semana_clientes set estado = 'activo' where id = $1::bigint`, [kA])) === 'semana_paso', 'terminado: lo que falta se salta y no revive');
  for (const t of ['semana_planes', 'semanas', 'semana_platos', 'semana_clientes', 'semana_cajas', 'semana_caja_platos']) ok(await pista(db.query(`delete from ${t} where ctid = (select ctid from ${t} limit 1)`)) !== '', `${t}: nada se borra`);
  ok((await q1(`select enabled from feature_flags where key = 'comida.semana'`)) !== undefined, 'tiene su interruptor');
});
