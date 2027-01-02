// 2 ene (docs/diseno/plan/comida-conectar-panel.md, parte B; 1524) · El permiso «Clientes» y el de Cobros en el cierre. Acciones reales con sesiones reales, archivos reales y la base con el rol de la app; sin servidor.
//   «Hoy y pedidos» no abre clientes ni notas (acción, lib y base); quitarla, otro negocio y el cambio de dueño; sin Cobros no hay cierre ni informes; dónde se ofrece y qué no borra guardar;
//   un solo nombre; y un negocio en otro estado y otra zona: su día es el de su ciudad.
// Datos propios (vale dos veces seguidas). Uso: node pruebas/e2e/clientes-permiso.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 700)}`); } };
(async () => {
  const K = await require('../lib/comida-local.cjs')('cliper', 'Cocina con permiso', ['comida.cierre', 'comida.informes', 'comida.clientes']), { B, DU, q, q1, persona, flag, pide, mueve } = K;
  const P = require('../lib/panel-acciones.cjs').panelAcciones(), AC = P.accion('app/panel/acciones-comida'), EQ = P.equipo, EP = P.accion('lib/equipo-partes'), PN = P.accion('lib/panel');
  const C = K.L('cierre-dia'), CL = K.L('clientes-comida'), PED = K.L('pedidos'), NC = K.L('negocio-cambios'), DBL = K.L('db'), ACC = K.L('acceso-db'), CIU = 'cliper-den', TZ = 'America/Denver';
  const miembro = async (neg, u, partes) => (await q1(`insert into business_members (business_id, user_id, kind, status, display_name, panel_access, panel_said_at) values ($1, $2, 'staff', 'active', 'Del equipo', $3::text[], now()) returning id::text`, [neg, u, partes])).id;
  const partes = async (m) => (await q1(`select array_to_string(array(select unnest(panel_access) order by 1), ',') as p from business_members where id = $1::uuid`, [m])).p;
  const accion = async (u, neg, cli, t) => { await P.sesion(u); return AC.notaCliente(neg, cli, t); }, permisos = async (u, neg, m, L) => { await P.sesion(u); return EQ.equipoPermisos(neg, m, L); };
  const guarda = (neg, u, cli, t) => ACC.txAcceso({ negocio: neg }, (c) => CL.guardarNotaCliente(c, neg, u, cli, t));
  const base = async (quien, neg) => (await ACC.qAcceso(quien, `select nota from cliente_notas where business_id = $1`, [neg])).rowCount;
  const escribe = (quien, neg, por, cli) => ACC.qAcceso(quien, `insert into cliente_notas (business_id, user_id, city_id, nota, escrita_por) select id, $2::uuid, city_id, 'directo', $3::uuid from businesses where id = $1`, [neg, cli, por]).then(() => 'entró', (e) => e.hint ?? e.code);
  const cambiaBase = async (u, neg) => (await ACC.qAcceso({ usuario: u }, `update cliente_notas set nota = 'cambiada', escrita_por = $2::uuid where business_id = $1`, [neg, u])).rowCount;
  // Nada de clientes para esta persona: la lista, la ficha, la nota por la lib y por la acción, y la base leyendo y escribiendo.
  const nada = async (u, neg, cli, m) => { const a = await accion(u, neg, cli, 'no debe entrar'), r = { lista: await CL.clientesDe(neg, u, {}), ficha: await CL.clienteDe(neg, u, cli), lib: (await guarda(neg, u, cli, 'no debe entrar')).ok, accion: a.ok, lee: await base({ usuario: u }, neg), cambia: await cambiaBase(u, neg), mete: await escribe({ usuario: u }, neg, u, cli) };
    ok(r.lista === null && r.ficha === null && !r.lib && !r.accion && r.lee === 0 && r.cambia === 0 && r.mete !== 'entró', m, r); };
  try {
    const T = await K.plato('Taco', 'Taco', 1000), ana = await persona('Ana'), una = await persona('Shakira'); await q(`update users set last_name = null where id = $1::uuid`, [una]); await q(`update users set first_name = ' María ', last_name = 'García López' where id = $1::uuid`, [ana]);
    await q(`delete from stripe_accounts where business_id = $1`, [B]); await q(`update businesses set owner_user_id = $2::uuid where id = $1`, [B, DU]); await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]); // con su dueño puesto desde antes de su cuenta de cobro: no es un cambio
    const cierra = async (u, quien = DU) => { const r = await pide(u, [{ item: T, ch: {}, q: 1 }], { pago: { tipo: 'efectivo' } }); if (!r.ok) throw new Error(JSON.stringify(r)); const a = await PED.cambiarPaso(B, r.numero, 'aceptar', quien); if (!a.ok) throw new Error(a.msg.es); const x = (await q1(`select id::text from operations where number = $1`, [r.numero])).id; await mueve(x, `update operations set status = 'done', done_at = now() where id = $1::bigint`); return x; };
    const op = await cierra(ana); await cierra(una);
    const u = {}; for (const k of ['ord', 'cli', 'pay', 'todo', 'fuera', 'jefa']) u[k] = await persona(k);
    const m = { ord: await miembro(B, u.ord, ['ord']), cli: await miembro(B, u.cli, ['ord']), pay: await miembro(B, u.pay, ['pay']), todo: await miembro(B, u.todo, ['all']), jefa: await miembro(B, u.jefa, ['ord', 'team']) };
    // El negocio de otro estado y otra zona, con su gente.
    await q(`insert into cities select (jsonb_populate_record(c, jsonb_build_object('id', $1::text, 'name', 'Ciudad de prueba', 'state', 'TX', 'status', 'on', 'timezone', $2::text, 'zips', '{}'::text[]))).* from cities c where c.id = 'hzl' on conflict (id) do nothing`, [CIU, TZ]);
    const B2 = `${B}-den`, D2 = await persona('Dueno'); await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo, address, owner_user_id) values ($1, $2, 'NEG-FOOD', 'Cocina del oeste', 'active', '{menu,pedidos}', st_geogfromtext('POINT(-106.48 31.76)'), '1 Main St', $3::uuid)`, [B2, CIU, D2]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [B2]); await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueño')`, [B2, D2]); await miembro(B2, u.fuera, ['cli', 'ord', 'pay']);

    console.log('Apagado: nada cambia');
    const datos = async (quien, neg) => { await P.sesion(quien); return PN.datosPanel(await PN.accesoPanel(neg), 'es'); }, E2 = (a) => a, ofrece = (cat, cli) => EP.partesDelNegocio({ cat, evt: true, dlv: true, reservado: false, cli }, E2).some((x) => x.k === 'cli');
    await flag('comida.clientes', []); ok((await CL.clientesDe(B, DU, {})) === null && !(await datos(DU, B)).hayClientes, 'ni la lista ni la parte en Equipo');
    let r = await permisos(DU, B, m.cli, ['ord', 'cli']); ok(!r.ok && (await partes(m.cli)) === 'ord', 'no se puede dar', r);
    await q(`update business_members set panel_access = '{cli,ord}' where id = $1::uuid`, [m.cli]); r = await permisos(DU, B, m.cli, ['ord', 'msg']); ok(r.ok && (await partes(m.cli)) === 'cli,msg,ord', 'guardar otros permisos no borra la que ya tenía', await partes(m.cli));
    const aviso = JSON.stringify(await q1(`select body from notifications where user_id = $1 and tpl = 'equipo_permisos' order by id desc limit 1`, [u.cli])); ok(/Mensajes/.test(aviso) && !/Clientes/.test(aviso), 'el aviso no la nombra', aviso);
    r = await permisos(DU, B, m.cli, []); ok(r.ok && (await partes(m.cli)) === '', '«Sin panel» sí lo quita todo'); await permisos(DU, B, m.cli, ['ord']);

    console.log('Prendido: dónde se ofrece y quién la da');
    await flag('comida.clientes', ['hzl', CIU]); await flag('comida.cierre', ['hzl', CIU]); await flag('comida.informes', ['hzl', CIU]);
    ok((await datos(DU, B)).hayClientes && ofrece('NEG-FOOD', true) && !ofrece('NEG-FOOD', false), 'sale en Equipo'); const tienda = await P.negocio('NEG-TIENDA', DU, 'Tienda'); ok(!(await datos(DU, tienda.id)).hayClientes, 'en otra categoría, no');
    const MT = await miembro(tienda.id, u.ord, ['ord']); r = await permisos(DU, tienda.id, MT, ['ord', 'cli']); ok(!r.ok && (await partes(MT)) === 'ord', 'ni se da ahí a mano', r);
    ok(['NEG-FOOD', 'NEG-MERC', 'NEG-BELL', 'NEG-SALUD'].every((cat) => EP.puestos({ cat, evt: true, dlv: true, reservado: false, cli: true }, E2).every((p) => !p.partes.includes('cli'))), 'ningún puesto la trae');
    r = await permisos(u.jefa, B, m.cli, ['ord', 'cli']); ok(!r.ok && (await partes(m.cli)) === 'ord', 'quien maneja el equipo y no la tiene, no la da', r);
    ok((await guarda(B, DU, ana, 'Sin cilantro')).ok && (await accion(DU, B, ana, 'Sin cebolla')).ok && (await CL.clienteDe(B, DU, ana)).nota === 'Sin cebolla' && (await base({ usuario: DU }, B)) === 1, 'el dueño la tiene siempre');
    ok((await CL.clientesDe(B, u.todo, {})).filas.length === 2 && (await accion(u.todo, B, ana, 'Sin cebolla ni ajo')).ok, 'quien abre todo el panel, también');

    console.log('Quién no entra');
    await nada(u.ord, B, ana, '«Hoy y pedidos» sin «Clientes»'); await nada(u.pay, B, ana, 'Cobros tampoco'); await nada(u.fuera, B, ana, '«Clientes» de otro negocio');
    ok((await base({ negocio: B }, B)) === 0 && (await escribe({ negocio: B }, B, DU, una)) === '42501', 'declarar solo el negocio no enseña ni guarda notas'); ok((await escribe({ sistema: 'prueba' }, B, u.ord, una)) === 'nota_quien', 'la nota no se firma con quien no lleva Clientes');
    r = await permisos(DU, B, m.cli, ['ord', 'cli']); let l = await CL.clientesDe(B, u.cli, {}); ok(r.ok && l.filas.length === 2 && l.duenoNuevo === null, 'el dueño se la da y entra', { r, l });
    ok(l.filas.find((x) => x.id === ana).conNota && (await accion(u.cli, B, ana, 'Mesa junto a la ventana')).ok && (await CL.clienteDe(B, u.cli, ana)).nota === 'Mesa junto a la ventana', 'lee y escribe la nota'); ok((await q1(`select count(*)::int as n from audit_entries where action = 'clientes.nota' and target_id = $1 and (before::text || after::text) ~ 'ventana|cebolla'`, [B])).n === 0, 'la auditoría no lleva el texto');
    ok(l.filas.find((x) => x.id === ana).quien === 'María G.' && l.filas.find((x) => x.id === una).quien === 'Shakira', '«María G.», y un solo nombre tal cual', l.filas.map((x) => x.quien)); ok((await CL.clientesDe(B, u.cli, { q: 'maría g.' })).filas.length === 1 && (await CL.clientesDe(B, u.cli, { q: 'garcía' })).filas.length === 0, 'se busca por lo que se ve, no por el apellido');
    r = await permisos(DU, B, m.cli, ['ord']); ok(r.ok, 'se la quita'); await nada(u.cli, B, ana, 'a quien se la quitaron, nada'); await permisos(DU, B, m.cli, ['ord', 'cli']);

    console.log('Cobros');
    for (const k of ['ord', 'cli', 'fuera']) ok((await C.cierreDe(B, u[k], null)) === null && (await C.informeDe(B, u[k], {})) === null, `sin Cobros aquí (${k}) no hay cierre ni informes`); ok((await C.cierreDe(B, 'x', null)) === null, 'ni sin persona');
    const k0 = await C.cierreDe(B, u.pay, null); ok(k0.on && k0.cierre.pedidos === 2 && k0.duenoNuevo === null && (await C.informeDe(B, u.pay, {})).informe.total.pedidos === 2 && (await C.cierreDe(B, DU, null)).on, 'con Cobros, y el dueño, sí', k0);

    console.log('«Escribirle»: la conversación que ya existe');
    const H = (await q1(`insert into chat_threads (user_id, business_id, city_id) values ($1::uuid, $2, 'hzl') returning id::text`, [ana, B])).id, hilo = async (quien, lib = CL) => { const f = await lib.clienteDe(B, quien, ana); return f ? f.hilo : 'sin ficha'; };
    const dice = async (de = 'now()') => { await q(`insert into chat_messages (thread_id, sender, sender_user_id, body, created_at) values ($1::bigint, 'user', $2::uuid, 'Hola', ${de})`, [H, ana]); await q(`update chat_threads set last_text = 'Hola', last_from = 'user', last_at = ${de} where id = $1::bigint`, [H]); };
    ok((await hilo(DU)) === null, 'sin mensajes, no sale'); await dice(); ok((await hilo(DU)) === H && (await hilo(u.todo)) === H, 'con mensajes, el dueño y quien abre todo el panel la tienen', [await hilo(DU), await hilo(u.todo)]);
    ok((await hilo(u.cli)) === null, 'con «Clientes» y sin «Mensajes»: la ficha sin la conversación', await hilo(u.cli)); await permisos(DU, B, m.cli, ['ord', 'cli', 'msg']); ok((await hilo(u.cli)) === H, 'con la parte «Mensajes», sí', await hilo(u.cli)); await permisos(DU, B, m.cli, ['ord', 'cli']);
    await q(`update chat_threads set blocked_at = now() where id = $1::bigint`, [H]); ok((await hilo(DU)) === null, 'bloqueada, no'); await q(`update chat_threads set blocked_at = null where id = $1::bigint`, [H]);
    const MIRA = require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/clientes-comida.ts', { 'apps/web/lib/db.ts': DBL, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => true } }); ok((await hilo(DU, MIRA)) === null, 'con el equipo mirando (solo lectura), no', await hilo(DU, MIRA));
    await mueve(op, `update operations set done_at = now() - interval '8 days' where id = $1::bigint`); ok((await hilo(DU)) === null, 'pasados 7 días de su último pedido, no', await hilo(DU));
    const enCurso = await pide(ana, [{ item: T, ch: {}, q: 1 }], { pago: { tipo: 'efectivo' } }); if (!enCurso.ok) throw new Error(JSON.stringify(enCurso)); ok((await hilo(DU)) === H, 'con otro pedido en curso, sí', await hilo(DU));
    await mueve(enCurso.numero, `update operations set status = 'cancelled', cancelled_at = now() where number = $1`); await mueve(op, `update operations set done_at = now() where id = $1::bigint`); ok((await q1(`select count(*)::int as n from chat_threads where business_id = $1`, [B])).n === 1, 'mirar fichas no abre conversaciones');

    console.log('Otro dueño');
    await q(`update business_members set panel_access = '{cli,ord,pay}' where id = $1::uuid`, [m.cli]); const NU = await persona('Nueva'); await DBL.tx((c) => NC.ponerDueno(c, B, NU, 'claim', null));
    await nada(u.cli, B, ana, 'el equipo de antes ya no entra'); await nada(DU, B, ana, 'ni el dueño de antes'); ok((await C.cierreDe(B, u.cli, null)) === null && (await C.cierreDe(B, DU, null)) === null, 'ni al cierre');
    l = await CL.clientesDe(B, NU, {}); const k1 = await C.cierreDe(B, NU, null), hoy = (await q1(`select to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD') as d`)).d; // la zona de la ciudad de ESE negocio
    ok(l.filas.length === 0 && (await CL.clienteDe(B, NU, ana)) === null && !(await guarda(B, NU, ana, 'hola')).ok && k1.cierre.pedidos === 0, 'el nuevo no ve lo de antes', { l, k1 }); ok(l.duenoNuevo === hoy && k1.duenoNuevo === k1.dia && k1.antes === null, 'y se dice desde cuándo es suyo', { l, d: k1.duenoNuevo });

    // La misma regla que Mensajes (HILO_DE_ANTES, 1519): lo contestado antes y sin nada con quien está hoy, no; con un pedido suyo se abre, con el mismo corte que Mensajes (MSJ_DE_ANTES, 1520): sin lo contestado antes, y lo dice.
    const MSJ = K.L('mensajes'), enMensajes = async () => (await MSJ.hilosNegocio(B)).hilos.some((x) => x.id === H) && !!(await MSJ.conversacionNegocio(B, H)), contesta = () => q(`update chat_threads set last_text = 'Ya está', last_from = 'business', last_at = now() - interval '1 hour', biz_unread = 0 where id = $1::bigint`, [H]),
      lee = async (h) => { const x = h ? await MSJ.conversacionNegocio(B, h) : null; return x && { t: x.msjs.map((m) => m.t).join('|'), deAntes: x.deAntes }; };
    await q(`insert into chat_messages (thread_id, sender, body, created_at) values ($1::bigint, 'business', 'Ya está', now() - interval '1 hour')`, [H]); await contesta(); ok(!(await enMensajes()) && (await CL.clienteDe(B, NU, ana)) === null, 'contestada por el dueño de antes y sin nada con el de hoy: ni en Mensajes ni en Clientes', await enMensajes());
    const suyo = await cierra(ana, NU), fn = await CL.clienteDe(B, NU, ana); ok(fn?.hilo === H && (await enMensajes()), 'con un pedido del dueño de hoy sale, igual que en Mensajes', { hilo: fn?.hilo, m: await enMensajes() }); { const x = await lee(fn?.hilo); ok(x?.t === '' && x.deAntes === true, '«Escribirle» la abre con el corte de Mensajes: sin lo de antes, y lo dice', x); } ok(fn?.ultimos.length === 1 && fn.pedidos === 1 && fn.nota === null && !!suyo, 'y sus últimos pedidos y la nota, solo los del dueño de hoy', fn);
    await DBL.tx((c) => NC.ponerDueno(c, B, DU, 'claim', null)); ok(((await hilo(DU)) === H) === (await enMensajes()), 'quien vendió y volvió: lo mismo que en Mensajes', { h: await hilo(DU), m: await enMensajes() }); { const h = await hilo(DU), x = await lee(h); ok(h === H && x.t === 'Hola|Ya está' && !x.deAntes, 'y lee lo que atendió', { h, x }); }

    console.log('Otro estado y otra zona');
    const pon = async (ms) => { const num = `P-cp${K.crypto.randomBytes(5).toString('hex')}`; await mueve(op, `insert into operations overriding system value select (jsonb_populate_record(o, jsonb_build_object('id', nextval(pg_get_serial_sequence('operations', 'id')), 'number', $2::text, 'business_id', $3::text, 'city_id', $4::text, 'client_key', gen_random_uuid(), 'done_at', $5::timestamp at time zone $6, 'sent_at', $5::timestamp at time zone $6, 'answered_at', $5::timestamp at time zone $6, 'confirmed_at', $5::timestamp at time zone $6))).* from operations o where o.id = $1::bigint`, [num, B2, CIU, ms, TZ]); return num; };
    const h2 = (await q1(`select to_char((now() at time zone $1) - interval '4 hours', 'YYYY-MM-DD') as d`, [TZ])).d, mas = (d, n) => { const y = new Date(`${d}T12:00:00Z`); y.setUTCDate(y.getUTCDate() + n); return y.toISOString().slice(0, 10); }, d1 = mas(h2, -5), d2 = mas(d1, 1);
    await pon(`${d2} 03:30`); await pon(`${d2} 04:30`); // 3:30 AM de allá es la noche de d1; en la hora del este ya serían las 5:30
    const a = await C.cierreDe(B2, D2, d1), b = await C.cierreDe(B2, D2, d2), i = (await C.informeDe(B2, D2, { desde: d1, hasta: d2 })).informe; ok((await C.cierreDe(B2, D2, null)).dia === h2, 'hoy es el de su ciudad', { h2 }); ok(a.cierre.pedidos === 1 && b.cierre.pedidos === 1, 'el corte de las 4 AM es a su hora', { a: a.cierre.pedidos, b: b.cierre.pedidos });
    ok(i.porDia.map((x) => x.pedidos).join() === '1,1' && i.porHora[3].pedidos === 1 && i.porHora[4].pedidos === 1, 'los informes, igual', i.porHora.filter((x) => x.pedidos)); l = await CL.clientesDe(B2, D2, {}); ok(l.filas.length === 1 && l.filas[0].pedidos === 2 && (await accion(u.fuera, B2, ana, 'Del oeste')).ok && (await base({ usuario: u.fuera }, B)) === 0, 'sus clientes y su nota, aparte de los del otro negocio', l);
    const fer = (await datos(D2, B2)).feriados, hh = (await q1(`select to_char(now() at time zone $1, 'YYYY-MM-DD') as d`, [TZ])).d; ok(fer.every((x) => x.dia >= hh), 'los feriados, desde hoy en su ciudad', fer.slice(0, 2));
    const N2 = await persona('Otro'); await DBL.tx((c) => NC.ponerDueno(c, B2, N2, 'claim', null)); await mueve(B2, `update business_owner_changes set at = $2::timestamp at time zone $3 where business_id = $1`, [`${d2} 01:30`, TZ]); await mueve(B2, `update stripe_accounts_past set until_at = $2::timestamp at time zone $3 where business_id = $1`, [`${d2} 01:30`, TZ]);
    ok((await CL.clientesDe(B2, N2, {})).duenoNuevo === d2 && (await C.cierreDe(B2, N2, null)).duenoNuevo === d1, 'desde cuándo es suyo, en su zona: el cierre cuenta esa madrugada en la noche anterior', { c: (await CL.clientesDe(B2, N2, {})).duenoNuevo, k: (await C.cierreDe(B2, N2, null)).duenoNuevo, d1, d2 });
    await q(`update businesses set status = 'suspended' where id = any($1::text[])`, [[B2, tienda.id]]); await q(`update cities set status = 'off' where id = $1`, [CIU]);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await P.cerrarSesiones().catch(() => undefined); await K.fin(); await P.db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} clientes-permiso: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
