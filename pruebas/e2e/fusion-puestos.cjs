// 24 dic (Productos) · El puesto de mercado al unir dos cuentas, contra la base de pruebas, con los archivos REALES (fusionar, puestos, exportar, purgar) y sin servidor. La app entra
// con su rol (tolatino_app): la RLS cuenta. Cada bloque es una línea del encargo: 1 pasa con lo suyo, 2 dos en el mismo mercado, 3 no sube permisos, 4 gana la expulsión, 5 lo que ya había
// apartado y su propio mercado, 6 repetir, cortar, la carrera y la cadena, 7 lo que queda anotado, la exportación y la purga. Fila por fila en la fusión entera: fusion9b.cjs.
// Datos propios (corre dos veces seguidas; no toca la semilla). Uso: node pruebas/e2e/fusion-puestos.cjs · Guardián puestoAlUnirCuentas.
const ENT = require('../lib/entorno.cjs');
const { cargarApp, cargar } = require('../lib/ts-servidor.cjs');
const { declarar } = require('../lib/acceso-firmado.cjs');
const { telNuevo } = require('../lib/telefono-libre.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m, x) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${x === undefined ? '' : ` · ${JSON.stringify(x)}`}`); } };
const RUN = crypto.randomBytes(4).toString('hex'), B = `fupu-${RUN}`, PROPIO = `fupu-suyo-${RUN}`;
const DUENO = ENT.DBURL; // la prueba prepara y mira con el dueño de la base; la app, con su rol
process.env.DATABASE_URL = `${DUENO}${DUENO.includes('?') ? '&' : '?'}options=${encodeURIComponent('-c role=tolatino_app')}`;
const D = cargar('apps/web/lib/db.ts'), app = D.db(), db = new app.constructor({ connectionString: DUENO, max: 4 });
const q = (s, v = []) => db.query(s, v), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const avisados = [];
const avisos = { avisar: async (u, t, v) => { avisados.push([t, v, u]); return true; }, avisarNegocio: async (b, t, v) => { avisados.push([t, v, b]); return true; }, avisarMuchos: async () => undefined };
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos }, MEDIOS = { mediosListos: () => true, borrarObjeto: async () => undefined, leerObjeto: async () => null, existeObjeto: async () => false };
const P = cargarApp('apps/web/lib/puestos.ts', S), F = cargarApp('apps/web/lib/datos/fusionar.ts', S);
const PU = cargarApp('apps/web/lib/datos/purgar.ts', { ...S, 'apps/web/lib/medios.ts': MEDIOS }), XP = cargarApp('apps/web/lib/datos/exportar.ts', { ...S, 'apps/web/lib/medios.ts': MEDIOS });
const PAGINAS = [], uuid = () => crypto.randomUUID(), TODAS = { cat: true, ord: true };
const persona = async (n) => { const tel = await telNuevo(q1); return { id: (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Apellido') returning id::text`, [tel, n])).id, tel }; };
const lleva = async (s) => (await q1(`select vendedor_id::text as v from mercado_puestos where id = $1::bigint`, [s])).v;
const no = async (p, hint) => { try { await p; return false; } catch (e) { return e.hint === hint; } };

(async () => {
  try {
    const [PIDE, APRUEBA, DUENA, ANA] = [await persona('Pide'), await persona('Aprueba'), await persona('Dueña'), await persona('Ana')];
    for (const b of [B, PROPIO]) {
      await q(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status) values ($1, 'hzl', 'NEG-MERC', array['NEG-MERC-18'], $2, 'active')`, [b, `Mercado ${RUN}`]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
    }
    const D2 = (await q1(`select to_char((now() at time zone 'America/New_York')::date + 2, 'YYYY-MM-DD') as f`)).f, dow = new Date(`${D2}T12:00:00Z`).getUTCDay();
    for (const b of [B, PROPIO]) for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, $3, $4::jsonb) on conflict (business_id, module, weekday) do update set open = excluded.open, ranges = excluded.ranges`, [b, d, d === dow, JSON.stringify(d === dow ? [['08:00', '13:00']] : [])]);
    const puesto = async (n, quien, b = B) => {
      const r = await P.guardarPuesto(b, DUENA.id, null, { nombre: n, lugar: '', dias: [] }); if (!r.ok) throw new Error(r.msg.es);
      if (quien) { const i = await P.invitarVendedor(b, DUENA.id, r.id, 'Vendedor', quien.tel), a = await P.aceptarInvitacion(quien.id, quien.tel, i.codigo); if (!a.ok) throw new Error(a.msg.es); }
      return r.id;
    };
    const producto = async (u, s) => { const r = await P.guardarProducto({ vendedor: u.id }, s, null, { nombre: { es: 'Tomate', en: 'Tomato' }, detalle: { es: '', en: '' }, por: 'unidad', precio: '5.00', foto: null, tope: '', esta: true }); if (!r.ok) throw new Error(r.msg.es); return r.id; };
    const aparta = (u, s, p) => P.apartar(u.id, { puesto: s, fecha: D2, clave: uuid(), lineas: [{ producto: p, q: 1, visto: 500 }] });
    // Como decidirCambio: la fusión entera en una transacción de la app. `antes` corre sin confirmar; `cortar`, la deshace.
    const unir = async (de, a, o = {}) => {
      const c = await app.connect();
      try { await c.query('begin'); const r = await F.fusionar(c, { desde: de.id, hacia: a.id, pidio: PIDE.id, aprobo: APRUEBA.id, motivo: `Prueba ${RUN}`, cambio: null }); if (o.antes) await o.antes(); await c.query(o.cortar ? 'rollback' : 'commit'); return r; }
      catch (e) { await c.query('rollback').catch(() => undefined); throw e; } finally { c.release(); }
    };

    console.log('1 · El puesto pasa, con su lista y sus apartados');
    const D1 = await persona('Tomás'), H1 = await persona('Tomás'), S1 = await puesto('Finca Uno', D1), T1 = await producto(D1, S1), N1 = (await aparta(ANA, S1, T1)).numero, desde = (await q1(`select vendedor_at as x from mercado_puestos where id = $1::bigint`, [S1])).x;
    const corte = await unir(D1, H1, { cortar: true });
    ok(corte.ok && (await lleva(S1)) === D1.id && (await P.misPuestos(D1.id)).length === 1 && (await P.misPuestos(H1.id)).length === 0, 'cortada a la mitad, el puesto sigue donde estaba');
    const u1 = await unir(D1, H1), mis = await P.misPuestos(H1.id), mio = await P.miPuesto({ vendedor: H1.id }, S1);
    ok(u1.ok && mis.length === 1 && mis[0].id === S1 && mis[0].pendientes === 1, 'lo ve en su cuenta, con lo que falta contestar', [u1, mis]);
    ok(mio?.productos.some((x) => x.id === T1) && mio.apartados.some((x) => x.numero === N1 && x.estado === 'pendiente'), 'con sus productos y sus apartados');
    ok((await P.pasoApartado({ vendedor: H1.id }, S1, N1, 'aceptar')).ok && avisados.some(([t, v, u]) => t === 'pst_ok' && v.num === N1 && u === ANA.id), 'contesta el apartado, y a quien apartó le llega el aviso');
    const N2 = (await aparta(ANA, S1, T1)).numero;
    ok(avisados.some(([t, v, u]) => t === 'pst_nuevo' && v.num === N2 && u === H1.id) && (await P.guardarProducto({ vendedor: H1.id }, S1, T1, { nombre: { es: 'Tomate', en: 'Tomato' }, detalle: { es: '', en: '' }, por: 'unidad', precio: '5.50', foto: null, tope: '', esta: true })).ok, 'el siguiente apartado le avisa a ella, y puede cambiar su lista');
    ok((await P.misPuestos(D1.id)).length === 0 && (await P.miPuesto({ vendedor: D1.id }, S1)) === null && String((await q1(`select vendedor_at as x from mercado_puestos where id = $1::bigint`, [S1])).x) === String(desde), 'la fusionada ya no lo lleva; la fecha desde la que lo lleva no cambia');

    console.log('2 · Dos puestos en el mismo mercado');
    const Da = await persona('Rita'), Ha = await persona('Rita'), Sa = await puesto('Quesos', Da), Sb = await puesto('Panes', Ha), Sc = await puesto('Flores', Ha);
    ok((await P.misPuestos(Ha.id)).length === 2, 'hoy una persona ya puede llevar dos puestos en un mercado');
    ok((await unir(Da, Ha)).ok && (await P.misPuestos(Ha.id)).map((x) => x.id).sort().join() === [Sa, Sb, Sc].sort().join() && (await q1(`select count(*)::int as n from mercado_puestos where business_id = $1 and removed_at is null`, [B])).n === 4, 'pasan todos y no se junta ninguno');

    console.log('3 · No sube permisos');
    const roles = await q1(`select (select count(*) from business_members where user_id = $1::uuid)::int + (select count(*) from staff_members where user_id = $1::uuid)::int + (select count(*) from door_staff where user_id = $1::uuid)::int + (select count(*) from delivery_drivers where user_id = $1::uuid)::int + (select count(*) from businesses where owner_user_id = $1::uuid)::int as n`, [H1.id]);
    const como = async (sql, v) => { const c = await app.connect(); try { await c.query('begin'); await declarar(c, `usuario:${H1.id}`); return await c.query(sql, v); } finally { await c.query('rollback').catch(() => undefined); c.release(); } };
    const ve = await Promise.all(['mercado_puestos', 'puesto_invitaciones', 'puestos_ajustes'].map(async (t) => (await como(`select count(*)::int as n from ${t}`)).rows[0].n));
    ok(roles.n === 0 && ve.join() === '1,0,0' && (await P.miPuesto({ vendedor: H1.id }, Sb)) === null, 'nada del equipo ni del panel: en la base ve su puesto, y ni otro, ni invitaciones, ni ajustes', [roles, ve]);
    ok((await no(como(`update mercado_puestos set nombre = 'Otro' where id = $1::bigint`, [S1]), 'puesto_del_mercado')) && (await no(como(`update mercado_puestos set vendedor_id = $2::uuid where id = $1::bigint`, [S1, ANA.id]), 'puesto_fijo')), 'el nombre lo sigue poniendo el mercado, y no se lo pasa a otra persona');
    const directo = (par) => (async () => { const c = await db.connect(); try { await c.query('begin'); if (par) await c.query(`select set_config('tl.fusion', $1, true)`, [par]); return await c.query(`update mercado_puestos set vendedor_id = $2::uuid where id = $1::bigint`, [S1, ANA.id]); } finally { await c.query('rollback'); c.release(); } })();
    ok((await no(directo(null), 'puesto_fijo')) && (await no(directo(`${D1.id}>${ANA.id}`), 'puesto_fijo')) && (await directo(`${H1.id}>${ANA.id}`)).rowCount === 1, 'fuera de la fusión un puesto no cambia de persona, ni con la de otras dos cuentas');

    console.log('4 · Gana la expulsión');
    const Dq = await persona('Luis'), Hq = await persona('Luis'), Sq = await puesto('Miel', Dq), Sh = await puesto('Huevos', Hq), Sv = await puesto('Maíz', Dq);
    await P.quitarVendedor(B, DUENA.id, Sq); await P.quitarVendedor(B, DUENA.id, Sh);
    const inv = (await P.invitarVendedor(B, DUENA.id, Sq, 'Luis', Dq.tel)).codigo;
    await q(`update mercado_puestos set status = 'hidden', hidden_reason = 'Prueba', hidden_by = $2::uuid where id = $1::bigint`, [Sv, APRUEBA.id]);
    ok((await unir(Dq, Hq)).ok && (await lleva(Sq)) === null && (await lleva(Sh)) === null && (await P.misPuestos(Hq.id)).map((x) => x.id).join() === Sv, 'lo que el mercado ya le había quitado no vuelve, de ninguna de las dos');
    ok(!(await P.aceptarInvitacion(Hq.id, Hq.tel, inv)).ok && !(await P.aceptarInvitacion(Dq.id, Dq.tel, inv)).ok && (await lleva(Sq)) === null, 'una invitación pendiente al otro teléfono no pasa: el mercado invita de nuevo');
    ok((await P.miPuesto({ vendedor: Hq.id }, Sv)).oculto === 'Prueba' && !(await P.mercadoPuestos(B)).puestos.some((x) => x.id === Sv), 'el que ocultó To’Latino sigue oculto');
    const Db = await persona('Eva'), Hb = await persona('Eva'), Se = await puesto('Uvas', Db);
    await q(`update users set status = 'banned' where id = $1::uuid`, [Db.id]);
    ok((await lleva(Se)) === null && !(await unir(Db, Hb)).ok && (await lleva(Se)) === null, 'una cuenta expulsada de la app ya soltó su puesto, y no se une');

    console.log('5 · Lo que ya había apartado, y su propio mercado');
    const Dc = await persona('Mara'), Hc = await persona('Mara'), Sm = await puesto('Papas', Dc), Tm = await producto(Dc, Sm), Nc = (await aparta(Hc, Sm, Tm)).numero;
    ok((await unir(Dc, Hc)).ok && (await P.miApartado(Hc.id, Nc)).estado === 'pendiente' && (await P.miPuesto({ vendedor: Hc.id }, Sm)).apartados.some((x) => x.numero === Nc), 'su apartado de antes sigue: lo ve como quien apartó y como el puesto');
    const otra = await aparta(Hc, Sm, Tm);
    ok(!otra.ok && (await P.cancelarMiApartado(Hc.id, Nc)).ok, 'apartar de nuevo en su puesto ya no se puede; el de antes lo cancela', otra);
    const Dp = await persona('Sol'), Hp = await persona('Sol'), Sp = await puesto('Nopales', Dp, PROPIO); await q(`update businesses set owner_user_id = $2::uuid where id = $1`, [PROPIO, Hp.id]);
    ok((await unir(Dp, Hp)).ok && (await lleva(Sp)) === Hp.id, 'si queda la dueña del mercado, lleva el puesto, como al aceptar una invitación suya');

    // «Ver su página»: el negocio se transfiere antes de unir; la página sigue solo si quedó en manos de la cuenta que queda.
    const [De, He, Dt, Ht] = [await persona('Ada'), await persona('Ada'), await persona('Inés'), await persona('Inés')], pag = async (n, u) => { const id = `fupu-${n}-${RUN}`; await q(`insert into businesses (id, city_id, category_id, name, status, owner_user_id) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', $3::uuid)`, [id, `Página ${n} ${RUN}`, u]); PAGINAS.push(id); return id; };
    const [Spa, Spb] = [await puesto('Tamales', De), await puesto('Atole', Dt)], [Pa, Pb] = [await pag('suya', De.id), await pag('otra', Dt.id)];
    for (const [s, p, nuevo] of [[Spa, Pa, He.id], [Spb, Pb, ANA.id]]) { await q(`update mercado_puestos set pagina_id = $2 where id = $1::bigint`, [s, p]); await q(`update businesses set owner_user_id = $2::uuid where id = $1`, [p, nuevo]); }
    const pagina = async (s) => (await q1(`select pagina_id as p from mercado_puestos where id = $1::bigint`, [s])).p;
    ok((await unir(De, He)).ok && (await lleva(Spa)) === He.id && (await pagina(Spa)) === Pa, 'la página enlazada sigue si la cuenta que queda es la dueña de ese negocio');
    ok((await unir(Dt, Ht)).ok && (await lleva(Spb)) === Ht.id && (await pagina(Spb)) === null, 'si el negocio pasó a otra persona, el puesto pasa sin la página');

    console.log('6 · Repetir, la carrera y la cadena');
    const foto = async () => JSON.stringify((await q(`select id, vendedor_id, vendedor_at, removed_at from mercado_puestos where business_id = any($1) order by id`, [[B, PROPIO]])).rows), f0 = await foto(), rep = await unir(D1, H1);
    ok(!rep.ok && f0 === (await foto()) && (await q1(`select count(*)::int as n from account_merges where from_user_id = $1::uuid`, [D1.id])).n === 1, 'repetida, no duplica ni pierde');
    const [E3, D3, C3] = [await persona('Iris'), await persona('Iris'), await persona('Iris')], S3 = await puesto('Calabazas', E3);
    ok((await unir(E3, D3)).ok && (await lleva(S3)) === D3.id && (await unir(D3, C3)).ok && (await lleva(S3)) === C3.id, 'en cadena llega a la última');
    // El mercado lo quita a la vez, en los dos órdenes: la segunda tiene que llegar a esperar la fila del puesto (si no, no hubo carrera).
    const enFila = async () => { for (let i = 0; i < 100; i++) { if ((await q1(`select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock' and query ilike '%mercado_puestos%'`)).n) return true; await new Promise((s) => setTimeout(s, 50)); } return false; };
    const Dr = await persona('Noé'), Hr = await persona('Noé'), Sr = await puesto('Ajos', Dr); let quita, f1 = false, f2 = false;
    const ur = await unir(Dr, Hr, { antes: async () => { quita = P.quitarVendedor(B, DUENA.id, Sr); f1 = await enFila(); } }), qr = await quita;
    const Dw = await persona('Paz'), Hw = await persona('Paz'), Sw = await puesto('Chiles', Dw), k = await db.connect(); let uw;
    try { await k.query('begin'); await k.query(`update mercado_puestos set vendedor_id = null, vendedor_at = null where id = $1::bigint`, [Sw]); const pw = unir(Dw, Hw); f2 = await enFila(); await k.query('commit'); uw = await pw; } finally { k.release(); }
    ok(f1 && f2, 'las dos carreras se cruzaron de verdad: la segunda esperó la fila', [f1, f2]);
    ok(ur.ok && qr.ok && (await lleva(Sr)) === null && avisados.some(([t, , u]) => t === 'pst_quitado' && u === Hr.id) && uw.ok && (await lleva(Sw)) === null, 'si el mercado lo quita mientras se unen, gana el mercado, llegue antes o después', [ur.ok, qr, uw]);

    console.log('7 · Lo anotado, la exportación y la purga');
    const am = await q1(`select tables, stayed from account_merges where from_user_id = $1::uuid`, [Da.id]), am2 = await q1(`select tables from account_merges where from_user_id = $1::uuid`, [Dw.id]);
    ok(am.tables['mercado_puestos.vendedor_id'] === 1 && am.stayed['mercado_puestos.vendedor_id'] === undefined && am2.tables['mercado_puestos.vendedor_id'] === undefined, 'account_merges anota el puesto que pasó, y nada si no pasó ninguno', [am, am2]);
    const exporta = async (u) => { const x = (await XP.datosDeCuenta(u.id)).find((y) => y.nombre === 'puestos_que_llevas'); return x ? (await q(x.sql, x.args)).rows.length : 0; };
    ok((await exporta(Ha)) === 3 && (await exporta(Da)) === 0, '«Descargar mis datos» trae sus puestos en la cuenta que queda');
    await q(`update users set delete_at = now() - interval '1 day' where id = $1::uuid`, [Ha.id]);
    const pg = await PU.purgarCuenta(Ha.id);
    ok(pg.ok && pg.pendientes === 0 && (await lleva(Sa)) === null && (await q1(`select count(*)::int as n from mercado_puestos where vendedor_id = any($1::uuid[])`, [[Da.id, Ha.id]])).n === 0 && (await q1(`select removed_at from mercado_puestos where id = $1::bigint`, [Sa])).removed_at === null, 'al borrar la cuenta, los puestos vuelven al mercado y no queda nada suyo', pg);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally {
    await q(`update businesses set status = 'suspended' where id = any($1)`, [[B, PROPIO, ...PAGINAS]]).catch(() => undefined);
    await db.end().catch(() => undefined); await Promise.race([app.end(), new Promise((s) => setTimeout(s, 1000))]).catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} fusion-puestos: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
