// P-3, pieza 3 (plan docs/diseno/plan/productos-p3.md) · Los puestos del mercado de agricultores contra la base de pruebas, con los archivos REALES (puestos, puestos-comun, dias-especiales,
// acceso-db…) y sin servidor. La app entra como en el servidor, con el rol tolatino_app: la RLS cuenta. Cada bloque es una fila de la tabla de comprobaciones: 16 y 26 datos,
// 19 el vendedor y su puesto, 20 la invitación, 21 sin dinero, 22 tope y carrera, 23 la fecha, 24 cerrar el día, 25 lo que caduca, 27 alcohol y tabaco, 28 lo de antes.
// Datos propios (corre dos veces seguidas; no toca la semilla). Uso: node pruebas/e2e/prd3-puestos.cjs
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { declarar } = require('../lib/acceso-firmado.cjs');
const { telNuevo } = require('../lib/telefono-libre.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RUN = crypto.randomBytes(4).toString('hex'), B = `prd3p-${RUN}`, OTRO = `prd3p-otro-${RUN}`, TIENDA = `prd3p-no-${RUN}`, PAG = `prd3p-pag-${RUN}`;
// La app, con su rol (RLS); la prueba prepara y mira con el dueño de la base.
const DUENO = ENT.DBURL; // antes de cambiarla: ENT.DBURL la lee del proceso
process.env.DATABASE_URL = `${DUENO}${DUENO.includes('?') ? '&' : '?'}options=${encodeURIComponent('-c role=tolatino_app')}`;
const D = cargar('apps/web/lib/db.ts'), app = D.db(), db = new app.constructor({ connectionString: DUENO, max: 4 });
const q = (s, v = []) => db.query(s, v), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const avisados = [];
const avisos = { avisar: async (u, t, v) => { avisados.push([t, v, u]); return true; }, avisarNegocio: async (b, t, v) => { avisados.push([t, v, b]); return true; }, avisarMuchos: async () => undefined };
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos };
const P = cargarApp('apps/web/lib/puestos.ts', S), C = cargarApp('apps/web/lib/puestos-comun.ts', S), PU = cargarApp('apps/web/lib/datos/purgar.ts', { ...S, 'apps/web/lib/medios.ts': { mediosListos: () => true, borrarObjeto: async () => undefined, leerObjeto: async () => null, existeObjeto: async () => false } });
const cuantos = (t, num) => avisados.filter(([k, v]) => k === t && v.num === num).length;
const uuid = () => crypto.randomUUID(), TODAS = { cat: true, ord: true };
const masDias = (f, n) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const persona = async (n) => { const tel = await telNuevo(q1); return { id: (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Apellido') returning id::text`, [tel, n])).id, tel }; };
const no = async (p, hint) => { try { await p; return false; } catch (e) { return hint ? e.hint === hint || e.constraint === hint || e.code === hint : true; } };
const est = async (n) => q1(`select id::text, estado, por, motivo, aviso_pendiente as aviso from puesto_apartados where numero = $1`, [n]);
// Mover el reloj de un apartado: solo la prueba, saltándose los disparadores en su propia conexión.
const mover = async (sql, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query(`set local session_replication_role = replica`); await c.query(sql, v); await c.query('commit'); } finally { c.release(); } };

(async () => {
  let gan0 = null, topes = [];
  try {
    // Esta prueba aparta muchas veces con las mismas personas: los topes del día se miran aparte (29), con su valor de fábrica.
    topes = (await q(`select key, def from config_keys where key in ('puestos_puesto_dia', 'puestos_persona_dia')`)).rows;
    await q(`update config_keys set def = max where key in ('puestos_puesto_dia', 'puestos_persona_dia')`);
    const nivel = (await app.query(`select current_user as u`)).rows[0].u;
    ok(nivel === 'tolatino_app', 'la app entra con su rol: la RLS cuenta en toda la prueba');
    for (const [b, cat, sub] of [[B, 'NEG-MERC', 'NEG-MERC-18'], [OTRO, 'NEG-MERC', 'NEG-MERC-18'], [TIENDA, 'NEG-MERC', 'NEG-MERC-01'], [PAG, 'NEG-MERC', 'NEG-MERC-01']]) {
      await q(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status) values ($1, 'hzl', $2, array[$3], $4, 'active')`, [b, cat, sub, `Mercado ${RUN}`]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
    }
    const HOY = (await q1(`select to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD') as f`)).f, D2 = masDias(HOY, 2), D9 = masDias(HOY, 9), dow = (f) => new Date(`${f}T12:00:00Z`).getUTCDay();
    const horario = async (b, dias, r = [['08:00', '13:00']]) => { for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, $3, $4::jsonb) on conflict (business_id, module, weekday) do update set open = excluded.open, ranges = excluded.ranges`, [b, d, dias.includes(d), JSON.stringify(dias.includes(d) ? r : [])]); };
    for (const b of [B, OTRO]) await horario(b, [dow(D2)]);
    const [ANA, LUZ, VEN, VEN2, DUENA, EQ] = [await persona('Ana María'), await persona('Luz'), await persona('Tomás'), await persona('Rita'), await persona('Dueña'), await persona('Equipo')];
    const MER = { negocio: B, actor: DUENA.id }, MER2 = { negocio: OTRO, actor: DUENA.id }, V = { vendedor: VEN.id }, V2 = { vendedor: VEN2.id };
    const nuevo = async (n, m = MER, dias = []) => { const r = await P.guardarPuesto(m.negocio, m.actor, null, { nombre: n, lugar: 'Puesto 4', dias }); if (!r.ok) throw new Error(r.msg.es); return r.id; };
    const S1 = await nuevo('Finca Uno'), S2 = await nuevo('Finca Dos'), S3 = await nuevo('Finca Ajena', MER2);
    const prod = async (quien, s, es, o = {}) => P.guardarProducto(quien, s, o.id ?? null, { nombre: { es, en: o.en ?? es }, detalle: o.detalle ?? { es: '', en: '' }, por: 'unidad', precio: o.precio ?? ((o.cents ?? 500) / 100).toFixed(2), confirmado: o.confirmado, foto: o.foto ?? null, tope: String(o.tope ?? ''), esta: o.esta ?? true });
    const TOM = (await prod(MER, S1, 'Tomate', { en: 'Tomato', detalle: { es: 'unas 3 lb', en: 'about 3 lb' } })).id, MIEL = (await prod(MER, S1, 'Miel', { tope: 3, cents: 1200 })).id, OTRA = (await prod(MER, S2, 'Queso', { cents: 800 })).id, AJ = (await prod(MER2, S3, 'Huevos')).id;
    const ap = (u, s, ls, o = {}) => P.apartar(u.id, { puesto: s, fecha: o.fecha ?? D2, clave: o.clave ?? uuid(), lineas: ls.map(([producto, n, visto]) => ({ producto, q: n, visto })), nota: o.nota });
    const cerrar = async (n, s = S1, m = MER) => P.pasoApartado(m, s, n, 'no_hay');

    console.log('20 · La invitación');
    ok(!(await P.guardarPuesto(TIENDA, DUENA.id, null, { nombre: 'Uno', lugar: '', dias: [] })).ok && (await no(q(`insert into mercado_puestos (business_id, city_id, nombre) values ($1, 'hzl', 'Uno')`, [TIENDA]), 'puesto_mercado')), 'un negocio que no es mercado de agricultores no tiene puestos, ni en la base');
    const cod1 = (await P.invitarVendedor(B, DUENA.id, S1, 'Tomás', VEN.tel)).codigo, cod2 = (await P.invitarVendedor(B, DUENA.id, S1, 'Tomás', VEN.tel)).codigo;
    ok(cod1 && cod2 && cod1 !== cod2 && !(await P.aceptarInvitacion(VEN.id, VEN.tel, cod1)).ok, 'invitar otra vez anula el código anterior');
    const malo = await P.aceptarInvitacion(LUZ.id, LUZ.tel, cod2), nada = await P.aceptarInvitacion(LUZ.id, LUZ.tel, 'ZZZZZZZZ');
    ok(!malo.ok && malo.msg.es === nada.msg.es, 'desde otro teléfono no sirve, y contesta igual que un código que no existe');
    const dos = await Promise.all([P.aceptarInvitacion(VEN.id, VEN.tel, cod2), P.aceptarInvitacion(VEN.id, VEN.tel, cod2)]);
    ok(dos.filter((x) => x.ok).length === 1 && !(await P.aceptarInvitacion(VEN.id, VEN.tel, cod2)).ok, 'se usa una sola vez, también con dos toques a la vez');
    const inv = (await q(`select estado, telefono, codigo, nombre from puesto_invitaciones where puesto_id = $1::bigint order by id`, [S1])).rows;
    ok(inv.length === 2 && inv[0].estado === 'anulada' && inv[1].estado === 'usada' && inv.every((x) => x.telefono === null && x.codigo === null && x.nombre === null), 'usada o anulada, no queda el teléfono');
    const cod3 = (await P.invitarVendedor(B, DUENA.id, S2, 'Rita', VEN2.tel)).codigo;
    ok(!(await P.invitarVendedor(B, DUENA.id, S1, 'Rita', VEN2.tel)).ok && (await q1(`select vence_at > now() + interval '6 days 23 hours' and vence_at <= now() + interval '7 days' as x from puesto_invitaciones where codigo = $1`, [cod3])).x, 'con vendedor no se invita a otro; la invitación dura 7 días');
    await mover(`update puesto_invitaciones set vence_at = now() - interval '1 second' where codigo = $1`, [cod3]);
    const vencida = await P.aceptarInvitacion(VEN2.id, VEN2.tel, cod3); await P.barrerPuestos();
    ok(!vencida.ok && (await q1(`select estado, telefono from puesto_invitaciones where puesto_id = $1::bigint`, [S2])).estado === 'vencida', 'vencida no se acepta, y el barrido la cierra y le quita el teléfono');
    for (let i = 0; i < 8; i++) await P.aceptarInvitacion(LUZ.id, LUZ.tel, 'YYYYYYYY');
    ok((await P.aceptarInvitacion(LUZ.id, LUZ.tel, 'YYYYYYYY')).msg.es.startsWith('Muchos intentos'), 'no se adivinan códigos: 8 por hora');
    ok((await P.aceptarInvitacion(VEN2.id, VEN2.tel, (await P.invitarVendedor(B, DUENA.id, S2, 'Rita', VEN2.tel)).codigo)).puesto === S2, 'la segunda vendedora entra a su puesto');

    console.log('19 · El vendedor, solo su puesto');
    ok((await P.miPuesto(V, S1)).nombre === 'Finca Uno' && (await P.miPuesto(V, S2)) === null && (await P.miPuesto(V, S3)) === null && (await P.misPuestos(VEN.id)).length === 1, 've el suyo y ninguno más');
    const intentos = [() => prod(V, S2, 'Papa'), () => prod(V, S1, 'Queso', { id: OTRA }), () => P.hayProducto(V, S2, OTRA, false), () => P.hayProducto(V, S1, OTRA, false), () => P.quitarProducto(V, S2, OTRA), () => P.renovarLista(V, S2), () => P.noVoy(V, S2, D2), () => P.guardarMiPuesto(V, S2, { vende: { es: 'x', en: 'x' }, foto: null, pagos: [], programas: {} }), () => P.miPuesto(V, S2), () => P.enlazarPagina(VEN.id, S2, null)];
    let pasa = 0; for (const f of intentos) { const r = await f(); if (r && r.ok !== false) pasa++; }
    ok(pasa === 0 && (await q1(`select nombre->>'es' as n, hasta::text as h, removed_at from puesto_productos where id = $1::bigint`, [OTRA])).h === D2, 'ninguna de sus acciones toca otro puesto, ni un producto ajeno por su propio puesto');
    const c = await app.connect();
    const como = async (quien, sql, v = []) => { await c.query('begin'); try { if (quien) await declarar(c, quien); return await c.query(sql, v); } finally { await c.query('rollback'); } };
    const ve = async (t, quien) => (await como(quien, `select count(*)::int as n from ${t} where business_id = any($1)`, [[B, OTRO]])).rows[0].n;
    const u = `usuario:${VEN.id}`;
    ok((await ve('mercado_puestos', u)) === 1 && (await ve('puesto_productos', u)) === 2 && (await ve('puesto_invitaciones', u)) === 0 && (await ve('puestos_ajustes', u)) === 0 && (await ve('mercado_puestos', null)) === 0 && (await ve('mercado_puestos', `usuario:${ANA.id}`)) === 0 && (await ve('mercado_puestos', `negocio:${OTRO}`)) === 1, 'en la base, igual: solo sus filas; sin decir quién pide, ninguna');
    ok((await no(como(u, `update mercado_puestos set nombre = 'Mío' where id = $1::bigint`, [S1]), 'puesto_del_mercado')) && (await no(como(u, `update mercado_puestos set status = 'hidden' where id = $1::bigint`, [S1]), 'puesto_del_mercado')) && (await como(u, `update mercado_puestos set vende = vende where id = $1::bigint`, [S2])).rowCount === 0
      && (await no(como(u, `insert into puesto_productos (puesto_id, business_id, city_id, nombre, price_cents) values ($1::bigint, $2, 'hzl', '{"es":"Papa","en":"Potato"}', 100)`, [S2, B]), '42501')) && (await no(como(u, `delete from puesto_productos where id = $1::bigint`, [TOM]))), 'la base no le deja cambiar el nombre, mostrarse, escribir en otro puesto ni borrar');
    ok(!(await P.enlazarPagina(VEN.id, S1, PAG)).ok, 'no enlaza una página que no es suya');
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Tomás')`, [PAG, VEN.id]);
    ok((await P.enlazarPagina(VEN.id, S1, PAG)).ok && (await P.mercadoPuestos(B)).puestos.find((x) => x.id === S1).pagina.id === PAG, 'la suya sí, y sale en la ficha');
    // La foto: suya, revisada y pública; si la revisión la quita, deja de salir.
    const foto = async (de, st, priv = false) => { const id = uuid(); await q(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private) values ($1, 'user', $2, $3, $6::uuid, $4, $5)`, [id, de, `/medios/n/${id}.jpg`, st, priv, de]); return id; };
    const F1 = await foto(VEN.id, 'visible'), rechaza = [await foto(VEN.id, 'removed'), await foto(VEN.id, 'visible', true), await foto(ANA.id, 'visible'), 'https://otro.com/x.jpg'];
    let entra = 0; for (const f of rechaza) if ((await prod(V, S1, 'Tomate', { id: TOM, foto: f })).ok) entra++;
    ok(entra === 0 && (await prod(V, S1, 'Tomate', { id: TOM, en: 'Tomato', detalle: { es: 'unas 3 lb', en: 'about 3 lb' }, foto: F1 })).ok, 'una foto sin revisar, privada, de otra persona o de fuera no entra; la suya sí');
    const fotoFicha = async () => (await P.mercadoPuestos(B)).puestos.find((x) => x.id === S1).semana.find((x) => x.id === TOM).foto;
    const f1 = await fotoFicha(); await q(`update media set status = 'removed' where id = $1`, [F1]);
    ok(f1 === `/medios/n/${F1}.jpg` && (await fotoFicha()) === null, 'y sale solo mientras la revisión la deje visible');

    console.log('Precio, cantidades y apartar');
    gan0 = await q1(`select (select count(*) from operations where user_id = any($1::uuid[]))::int as o, (select count(*) from payments where user_id = any($1::uuid[]))::int as p`, [[ANA.id, LUZ.id]]);
    let r = await ap(ANA, S1, [[TOM, 2, 400]]);
    ok(!r.ok && r.precio[0].cents === 500, 'con un precio que ya cambió no se aparta: contesta el de verdad');
    let mal = 0; for (const n of [0, -1, 1.5, 100, '2']) if ((await ap(ANA, S1, [[TOM, n, 500]])).ok) mal++;
    ok(mal === 0 && !(await ap(ANA, S1, [])).ok && !(await ap(ANA, S1, [[TOM, 1, 500], [TOM, 1, 500]])).ok && !(await ap(ANA, S1, [[OTRA, 1, 800]])).ok && !(await ap(ANA, S1, [[TOM, 1, 500]], { nota: 'llámame al 570-555-0142' })).ok, 'cantidades malas, repetidos, un producto de otro puesto o un teléfono en la nota: no');
    const clave = uuid(); r = await ap(ANA, S1, [[TOM, 2, 500], [MIEL, 1, 1200]], { clave, nota: 'Maduros, por favor' });
    const N1 = r.numero;
    ok(r.ok && (await ap(ANA, S1, [[TOM, 2, 500]], { clave })).numero === N1 && (await q1(`select total_cents as t from puesto_apartados where numero = $1`, [N1])).t === 2200 && avisados.filter(([t, , a]) => t === 'pst_nuevo' && a === VEN.id).length === 1, 'se aparta con el precio de la base; el mismo toque es el mismo apartado y le llega al vendedor una vez');
    ok((await no(q(`update puesto_apartados set total_cents = 1 where numero = $1`, [N1]), 'puesto_fijo')) && (await no(q(`update puesto_apartado_lineas set qty = 9 where apartado_id = (select id from puesto_apartados where numero = $1)`, [N1]), 'puesto_fijo')) && (await no(q(`delete from puesto_apartados where numero = $1`, [N1]), 'puesto_no_borrar')), 'lo apartado no se edita ni se borra');

    console.log('16 y 26 · Los datos de quien aparta');
    const mio = await P.miPuesto(V, S1), txt = JSON.stringify(mio), a1 = mio.apartados.find((x) => x.numero === N1);
    ok(a1.cliente === 'Ana' && a1.nota === 'Maduros, por favor' && !txt.includes(ANA.tel) && !txt.includes(ANA.tel.slice(2)) && !txt.includes(ANA.id) && !txt.includes('Apellido'), 'el puesto ve el nombre de pila, lo apartado y la nota; ni teléfono, ni apellido, ni cuenta');
    ok(JSON.stringify(await P.miPuesto(MER, S1, TODAS)).includes(N1) && !JSON.stringify(await P.miPuesto(MER, S1, TODAS)).includes(ANA.tel) && (await P.miApartado(LUZ.id, N1)) === null && (await P.miApartado(ANA.id, N1)).numero === N1 && (await P.misApartados(LUZ.id)).length === 0, 'el mercado, lo mismo; otra persona no lo ve');
    // Quien mira por el mercado recibe solo sus partes; sin decirlas (la vista del equipo), ni apartados ni cuántos hay.
    const sinNada = JSON.stringify([await P.miPuesto(MER, S1), await P.puestosPanel(B)]), soloCat = await P.miPuesto(MER, S1, { cat: true, ord: false }), pTodo = await P.puestosPanel(B, TODAS);
    ok(!sinNada.includes(N1) && !sinNada.includes('"Ana"') && !sinNada.includes('Maduros') && JSON.parse(sinNada)[1].apartados === 0 && soloCat.apartados.length === 0 && soloCat.productos.length > 0 && pTodo.apartados === 1, 'sin «Hoy y pedidos», o mirando desde el equipo, no sale ningún apartado del servidor');
    ok((await P.contarApartados(ANA.id)) === 1 && (await P.contarApartados(LUZ.id)) === 0 && (await P.puestosPorContestar(B)) === 1 && (await P.puestosPorContestar(OTRO)) === 0, 'cuenta en Mis pedidos de quien apartó y en lo que espera respuesta ese mercado');
    const suyo = await ap(VEN, S1, [[TOM, 1, 500]]);
    ok(!suyo.ok && suyo.msg.es.includes('lo llevas tú') && (await no(q(`insert into puesto_apartados (puesto_id, business_id, city_id, user_id, clave, nombre, puesto_nombre, fecha, abre_at, cierra_at, corte_at, responde_antes, total_cents) select puesto_id, business_id, city_id, $2::uuid, gen_random_uuid(), 'x', puesto_nombre, fecha, abre_at, cierra_at, corte_at, responde_antes, total_cents from puesto_apartados where numero = $1`, [N1, VEN.id]), 'puesto_propio')), 'quien lleva el puesto no aparta en él, ni en la base');
    const hints = [...new Set([...require('fs').readFileSync(require('path').join(ENT.RAIZ, 'packages/db/migrations/0558_puestos.sql'), 'utf8').matchAll(/hint = '(puesto_[a-z_]+)'/g)].map((x) => x[1]))], sin = hints.filter((h) => { const t = P.errorPuestos({ hint: h }); return !t?.es || !t?.en; });
    ok(hints.length > 10 && !sin.length, `los ${hints.length} rechazos de la base tienen su texto en los dos idiomas ${sin.join(', ')}`);
    const veAp = (w) => ve('puesto_apartados', w), veLin = async (w) => (await como(w, `select count(*)::int as n from puesto_apartado_lineas l where l.producto_id = any($1::bigint[])`, [[TOM, MIEL]])).rows[0].n;
    ok((await veAp(`usuario:${ANA.id}`)) === 1 && (await veAp(u)) === 1 && (await veAp(`negocio:${B}`)) === 1 && (await veAp(`usuario:${VEN2.id}`)) === 0 && (await veAp(`negocio:${OTRO}`)) === 0 && (await veAp(`equipo:${EQ.id}`)) === 0 && (await veAp(null)) === 0 && (await veLin(u)) === 2 && (await veLin(`usuario:${VEN2.id}`)) === 0 && (await veLin(`equipo:${EQ.id}`)) === 0, 'en la base: ella, ese puesto y ese mercado; el equipo, otro vendedor y otro mercado, no');
    ok((await no(como(`usuario:${ANA.id}`, `update puesto_apartados set estado = 'aceptado' where numero = $1`, [N1]), 'puesto_paso')), 'quien apartó no se acepta a sí misma, ni en la base');

    console.log('Contestar, y un solo final');
    ok((await P.pasoApartado(V2, S2, N1, 'aceptar')).ok === false && (await P.pasoApartado(V2, S1, N1, 'aceptar')).ok === false && (await P.pasoApartado(V, S1, N1, 'aceptar')).ok && cuantos('pst_ok', N1) === 1 && !(await P.pasoApartado(V, S1, N1, 'aceptar')).ok, 'lo acepta su puesto y nadie más; una vez, un aviso');
    ok(!(await P.pasoApartado(V, S1, N1, 'recogido')).ok && !(await P.pasoApartado(V, S1, N1, 'cancelar', 'porque sí')).ok, 'recogido no se marca antes del día; el motivo es de la lista');
    let bien = 0; const VUELTAS = 8;
    for (let i = 0; i < VUELTAS; i++) {
      const n = (await ap(LUZ, S1, [[TOM, 1, 500]])).numero;
      const [x, y] = await Promise.all([P.pasoApartado(V, S1, n, i % 2 ? 'aceptar' : 'no_hay'), P.cancelarMiApartado(LUZ.id, n)]), e = await est(n);
      // Aceptar y después cancelar es un orden válido; «no hay» y cancelar, no.
      if (e.estado === 'cancelado' && (i % 2 ? y.ok : x.ok !== y.ok) && e.aviso === null && cuantos('pst_cx', n) === (e.por === 'puesto' ? 1 : 0)) bien++; else console.log('    ', i, x, y, e);
    }
    ok(bien === VUELTAS, `contestar contra cancelar, ${VUELTAS} veces: un solo final y un solo aviso (${bien}/${VUELTAS})`);
    bien = 0;
    for (let i = 0; i < 6; i++) {
      const n = (await ap(LUZ, S1, [[TOM, 1, 500]])).numero; await mover(`update puesto_apartados set responde_antes = clock_timestamp() + interval '20 milliseconds' where numero = $1`, [n]); await new Promise((s) => setTimeout(s, i * 8));
      const [x] = await Promise.all([P.pasoApartado(V, S1, n, 'aceptar'), P.barrerPuestos()]); await new Promise((s) => setTimeout(s, 40)); await P.barrerPuestos(); const e = await est(n);
      if ((x.ok ? e.estado === 'aceptado' && cuantos('pst_exp', n) === 0 : e.estado === 'vencido' && cuantos('pst_exp', n) === 1 && cuantos('pst_ok', n) === 0)) bien++; else console.log('    ', i, x, e);
      if (x.ok) await P.pasoApartado(V, S1, n, 'cancelar', 'otro');
    }
    ok(bien === 6, `aceptar contra vencer, 6 veces: un solo final y un solo aviso (${bien}/6)`);

    console.log('Tope de pendientes por persona');
    const L3 = []; for (let i = 0; i < 2; i++) L3.push((await ap(LUZ, S1, [[TOM, 1, 500]])).numero);
    const par = await Promise.all([ap(LUZ, S1, [[TOM, 1, 500]]), ap(LUZ, S2, [[OTRA, 1, 800]]), ap(LUZ, S2, [[OTRA, 1, 800]])]);
    ok(par.filter((x) => x.ok).length === 1 && par.filter((x) => !x.ok)[0].msg.es.includes('sin contestar'), 'con 2 pendientes, tres toques a la vez: entra uno (3 por persona, entre todos los puestos)');
    for (const n of [...L3, ...par.filter((x) => x.ok).map((x) => x.numero)]) await P.cancelarMiApartado(LUZ.id, n);

    console.log('22 · Tope por producto y día');
    const quedan = async () => (await P.mercadoPuestos(B)).puestos.find((x) => x.id === S1).semana.find((x) => x.id === MIEL)?.quedan;
    ok((await quedan()) === 2 && (await ap(LUZ, S1, [[MIEL, 3, 1200]])).quedan === 2, 'de 3 frascos hay 1 apartado: quedan 2, y no se apartan 3');
    const car = await Promise.all([ap(ANA, S1, [[MIEL, 2, 1200]]), ap(LUZ, S1, [[MIEL, 2, 1200]])]);
    ok(car.filter((x) => x.ok).length === 1 && (await quedan()) === 0, 'dos a la vez por los últimos 2: entra uno');
    const gano = car.find((x) => x.ok).numero;
    ok(await no(q(`insert into puesto_apartado_lineas (apartado_id, producto_id, city_id, nombre, detalle, por, price_cents, qty) select id, $2::bigint, 'hzl', '{}', '{}', 'unidad', 1200, 1 from puesto_apartados where numero = $1`, [gano, MIEL])), 'la base tampoco deja pasar del tope');
    await cerrar(gano); ok((await quedan()) === 2, 'si el puesto dice que no hay, vuelve a quedar');

    console.log('23 · La fecha: el próximo día, antes del corte, con el reloj del mercado');
    r = await ap(LUZ, S1, [[TOM, 1, 500]], { fecha: D9 });
    ok(!r.ok && r.fecha === true && !(await ap(LUZ, S1, [[TOM, 1, 500]], { fecha: masDias(HOY, 1) })).ok, 'ni el siguiente al próximo, ni un día sin mercado');
    const sem = (o) => Array.from({ length: 7 }, (_, d) => ({ weekday: d, open: !!o[d], ranges: o[d] ? [o[d]] : [] })), nada0 = { esp: [], temporadas: [], cerradoHasta: null };
    const px = (H, f, h, de = nada0, o = {}) => P.proximoDia(sem(H), { ...nada0, ...de }, { fecha: f, hora: h }, o)?.fecha ?? null;
    const SAB = { 6: ['08:00', '13:00'] }, NOCHE = { 5: ['18:00', '01:00'] }; // sáb 2026-06-06, vie 2026-06-05
    ok(px(SAB, '2026-06-05', '23:59') === '2026-06-06' && px(SAB, '2026-06-06', '00:00') === '2026-06-06' && px(SAB, '2026-06-06', '12:59') === '2026-06-06' && px(SAB, '2026-06-06', '13:00') === '2026-06-13', 'a medianoche no se salta el día; al cerrar pasa al siguiente');
    ok(px(NOCHE, '2026-06-06', '00:59') === '2026-06-05' && px(NOCHE, '2026-06-06', '01:00') === '2026-06-12', 'el mercado de noche que cierra a la 1 sigue siendo el de ayer hasta la 1');
    const TEMP = { temporadas: [{ desde: '2026-05-02', hasta: '2026-10-31' }] };
    ok(px(SAB, '2026-04-20', '10:00', TEMP) === '2026-05-02' && px(SAB, '2026-10-31', '13:00', TEMP) === null && px(SAB, '2026-06-01', '10:00', { esp: [{ desde: '2026-06-06', hasta: '2026-06-06', closed: true, ranges: [] }] }) === '2026-06-13' && px({ 4: ['08:00', '12:00'], 6: ['08:00', '13:00'] }, '2026-06-01', '10:00', {}, { dias: [6], noVa: ['2026-06-06'] }) === '2026-06-13', 'temporada, día cerrado, los días del puesto y sus «No voy»');
    const R = { tz: 'America/New_York', corteH: 12, responderH: 24 }, mo = (f, z = R.tz) => P.momentos(db, { fecha: f, abre: '08:00', cierra: '13:00', cruza: false }, { ...R, tz: z });
    const m1 = await mo('2027-03-14'), m2 = await mo('2027-11-07'), m3 = await mo('2027-03-14', 'America/Phoenix');
    ok(m1.abre.toISOString() === '2027-03-14T12:00:00.000Z' && m1.corteTxt === '2027-03-13 19:00' && m2.abre.toISOString() === '2027-11-07T13:00:00.000Z' && m2.corteTxt === '2027-11-06 21:00' && m3.abre.toISOString() === '2027-03-14T15:00:00.000Z' && m3.corteTxt === '2027-03-13 20:00', 'el cambio de hora: abre a su hora de pared y el corte son 12 horas de verdad, en la zona de cada ciudad');
    await horario(B, [dow(masDias(HOY, 1))]); await P.guardarAjustes(B, DUENA.id, { apartar: true, corteH: 48, pagos: ['efectivo'], programas: {} });
    await P.hayProducto(V, S1, TOM, true); r = await ap(LUZ, S1, [[TOM, 1, 500]], { fecha: masDias(HOY, 1) });
    ok(!r.ok && r.msg.es.includes('Ya pasó la hora') && (await P.mercadoPuestos(B)).puestos.find((x) => x.id === S1).proximo.apartar === false, 'pasado el corte no se aparta, y la ficha ya no lo ofrece');
    ok(!(await P.guardarAjustes(B, DUENA.id, { apartar: true, corteH: 49, pagos: [], programas: {} })).ok && (await P.guardarAjustes(B, DUENA.id, { apartar: true, corteH: null, pagos: ['efectivo', 'robado'], programas: { snap: true } })).ok, 'el corte propio va de 1 a 48 horas');
    await horario(B, [dow(D2)]); await P.hayProducto(V, S1, TOM, true); await q(`update puesto_productos set hasta = $2::date where id = $1::bigint`, [TOM, D2]);
    r = await ap(LUZ, S1, [[TOM, 1, 500]]); await mover(`update puesto_apartados set corte_at = now() - interval '1 minute', abre_at = now() + interval '11 hours', cierra_at = now() + interval '16 hours', responde_antes = now() + interval '1 hour' where numero = $1`, [r.numero]);
    const tarde = await P.cancelarMiApartado(LUZ.id, r.numero), acep = await est(r.numero);
    ok(!tarde.ok && tarde.msg.es.includes('Ya pasó la hora') && acep.estado === 'pendiente', 'pasado el corte tampoco se cancela');
    await P.pasoApartado(V, S1, r.numero, 'aceptar');

    console.log('Recogido y no recogido');
    await mover(`update puesto_apartados set abre_at = now() - interval '6 hours', corte_at = now() - interval '18 hours', responde_antes = now() - interval '7 hours', cierra_at = now() - interval '1 minute' where numero = $1`, [r.numero]); await P.barrerPuestos();
    ok((await est(r.numero)).estado === 'no_recogido' && avisados.filter(([, v]) => v.num === r.numero).length === 2, 'al cerrar, lo que no se recogió termina solo, sin cobro y sin otro aviso');
    ok((await P.pasoApartado(V, S1, r.numero, 'recogido')).ok && !(await P.pasoApartado(V, S1, r.numero, 'no_recogido')).ok && (await est(r.numero)).estado === 'recogido', 'el puesto lo corrige a «recogido» si se le pasó');

    console.log('«Ya no traigo»');
    r = await ap(LUZ, S1, [[TOM, 1, 500], [MIEL, 1, 1200]]); const solo = (await ap(LUZ, S1, [[MIEL, 1, 1200]])).numero;
    await P.hayProducto(V, S1, MIEL, false);
    ok((await est(r.numero)).estado === 'pendiente' && cuantos('pst_falta', r.numero) === 1 && (await P.miApartado(LUZ.id, r.numero)).lineas.filter((x) => x.falta).length === 1 && (await est(solo)).estado === 'cancelado' && cuantos('pst_cx', solo) === 1, 'avisa a quien lo apartó; si no le queda nada más, su apartado se cancela');
    ok((await est(N1)).estado === 'aceptado' && cuantos('pst_falta', N1) === 1, 'también al que ya estaba aceptado');

    console.log('24 · «No voy» y «Hoy no abrimos»');
    const Q1 = (await ap(LUZ, S2, [[OTRA, 1, 800]])).numero;
    const nv = await Promise.all([P.noVoy(V, S1, D2), P.noVoy(V, S1, D2)]);
    ok(nv.every((x) => x.ok) && nv.reduce((n, x) => n + x.cancelados, 0) === 2 && cuantos('pst_cx', r.numero) === 1 && cuantos('pst_cx', N1) === 1 && (await est(Q1)).estado === 'pendiente' && (await est(N1)).motivo === 'no_viene', '«No voy», dos toques: cancela lo de ese puesto y ese día, y avisa una vez; el otro puesto sigue');
    ok((await P.mercadoPuestos(B)).puestos.find((x) => x.id === S1).proximo.fecha === D9 && !(await ap(LUZ, S1, [[TOM, 1, 500]])).ok && (await P.noVoy(V, S1, D9)).ok && !(await ap(LUZ, S1, [[TOM, 1, 500]])).ok, 'ese día ya no se aparta con él, tampoco si después dice que no va al siguiente');
    await P.siVoy(V, S1, D2); await P.siVoy(V, S1, D9);
    const ab = (await P.mercadoPuestos(B)).puestos.find((x) => x.id === S1);
    ok(ab.proximo.fecha === D2 && (await est(N1)).estado === 'cancelado', '«Siempre sí voy»: vuelve el día; lo cancelado, no');
    const Q2 = (await ap(ANA, S1, [[TOM, 1, 500]])).numero;
    const hn = await Promise.all([P.hoyNoAbrimos(B, DUENA.id, D2, 'clima'), P.hoyNoAbrimos(B, DUENA.id, D2, 'clima'), ap(ANA, S2, [[OTRA, 1, 800]])]); await P.barrerPuestos();
    const colado = hn[2].ok ? await est(hn[2].numero) : null;
    ok(hn.slice(0, 2).filter((x) => x.ok).length === 1 && cuantos('pst_cx', Q1) === 1 && cuantos('pst_cx', Q2) === 1 && (await est(Q2)).motivo === 'clima' && (!colado || colado.estado === 'cancelado') && (await q1(`select count(*)::int as n from special_hours where business_id = $1 and date_from = $2::date and closed`, [B, D2])).n === 1, '«Hoy no abrimos», dos toques y un apartado a la vez: cierra una vez, cancela todo y avisa una vez');
    ok((await P.mercadoPuestos(B)).proximo.fecha === D9 && (await P.noVoy(MER2, S1, D9)).ok === false, 'el próximo día es el siguiente');
    await q(`update special_hours set status = 'removed' where business_id = $1`, [B]);
    const Q3 = (await ap(LUZ, S1, [[TOM, 1, 500]])).numero, Q4 = (await ap(LUZ, S2, [[OTRA, 1, 800]])).numero;
    await q(`insert into special_hours (business_id, kind, date_from, date_to, closed) values ($1, 'vacation', $2::date, $2::date, true)`, [B, D2]);
    await Promise.all([P.barrerPuestos(), P.barrerPuestos()]); await P.barrerPuestos();
    ok((await est(Q3)).motivo === 'cerrado' && (await est(Q4)).estado === 'cancelado' && cuantos('pst_cx', Q3) === 1 && cuantos('pst_cx', Q4) === 1, 'cerrado desde Horarios: lo hace el barrido, y avisa una vez aunque corra varias');
    await q(`update special_hours set status = 'removed' where business_id = $1`, [B]);
    const Q5 = (await ap(LUZ, S1, [[TOM, 1, 500]])).numero, av = avisos.avisar; avisos.avisar = async () => false; P0 = await P.pasoApartado(V, S1, Q5, 'aceptar'); avisos.avisar = av;
    const pend = (await est(Q5)).aviso; await mover(`update puesto_apartados set updated_at = now() - interval '5 minutes' where numero = $1`, [Q5]); await P.barrerPuestos(); await P.barrerPuestos();
    ok(P0.ok && (pend === 'pst_ok' ? cuantos('pst_ok', Q5) === 1 : cuantos('pst_ok', Q5) === 1) && (await est(Q5)).aviso === null, 'si el aviso no salió en el momento, lo manda el barrido, una vez');

    console.log('25 · Lo que caduca solo');
    await q(`update puesto_productos set hasta = $2::date where id = any($1::bigint[])`, [[TOM, MIEL], masDias(HOY, -5)]);
    let s1 = (await P.mercadoPuestos(B)).puestos.find((x) => x.id === S1);
    ok(s1.semana.length === 0 && s1.suele.length === 2 && !(await ap(ANA, S1, [[TOM, 1, 500]])).ok, 'pasado su día, baja a «Suele traer» sin que nadie toque nada, y no se aparta');
    r = await P.renovarLista(V, S1); s1 = (await P.mercadoPuestos(B)).puestos.find((x) => x.id === S1);
    ok(r.n === 2 && s1.semana.length === 2 && !(await P.renovarLista(V, S1)).ok, '«Lo mismo que la semana pasada», con un toque');
    await P.guardarMiPuesto(V, S1, { vende: { es: 'Tomates', en: 'Tomatoes' }, foto: null, pagos: ['zelle'], programas: { wic: true } });
    const pr = async () => { const m = await P.mercadoPuestos(B); return [m.programas, m.puestos.find((x) => x.id === S1).programas]; };
    const [pm, pp] = await pr();
    ok(pm.snap && pm.confirmado === HOY && pp.wic && !pp.snap && C.programasTexto(pm, 'mercado').es.includes('Lo dice el mercado · confirmado el') && C.programasTexto(pp, 'puesto').en.includes('Ask before you pay'), 'SNAP del mercado y vales del puesto, cada uno con quién lo dice y cuándo lo confirmó');
    // La fecha de confirmación: guardar otra cosa no la mueve; cambiar un programa o confirmarlo a propósito, sí.
    const fechas = async () => [(await q1(`select programas_at::text as f from mercado_puestos where id = $1::bigint`, [S1])).f, (await q1(`select programas_at::text as f from puestos_ajustes where business_id = $1`, [B])).f], F0 = masDias(HOY, -100);
    const atras = async () => { await q(`update mercado_puestos set programas_at = $2::date where id = $1::bigint`, [S1, F0]); await q(`update puestos_ajustes set programas_at = $2::date where business_id = $1`, [B, F0]); };
    const guarda = async (g, aj, confirmar) => { await atras(); await P.guardarMiPuesto(V, S1, { vende: { es: 'Tomates y ajo', en: 'Tomatoes' }, foto: null, pagos: ['zelle'], programas: g, confirmar }); await P.guardarAjustes(B, DUENA.id, { apartar: true, corteH: null, pagos: ['efectivo'], programas: aj, confirmar }); return (await fechas()).join(); };
    const g1 = await guarda({ wic: true }, { snap: true }), g2 = await guarda({ wic: true }, { snap: true }, true), g3 = await guarda({ wic: true, snap: true }, { snap: true, wic: true }), g4 = await guarda({}, {}), g5 = await guarda({ wic: true }, { snap: true });
    ok(g1 === `${F0},${F0}` && g2 === `${HOY},${HOY}` && g3 === `${HOY},${HOY}` && g4 === ',' && g5 === `${HOY},${HOY}`, 'SNAP y vales: la fecha cambia solo si se tocan o se confirman a propósito');
    const hace = (x) => q(`update puestos_ajustes set programas_at = ((now() at time zone 'America/New_York')::date - interval '12 months' + $2::interval)::date where business_id = $1`, [B, x]);
    await hace('1 day'); const casi = (await pr())[0]; await hace('0 days'); const ya = (await pr())[0];
    ok(casi !== null && ya === null && (await P.puestosPanel(B)).ajustes.vencido === true, 'a los 12 meses sin confirmar deja de salir, y el panel lo dice');
    await q(`update puestos_ajustes set snap = false, wic = false, mayores = false, programas_at = null where business_id = $1`, [B]);

    console.log('27 · Alcohol y tabaco');
    let cuela = 0; for (const n of ['Vino de la casa', 'Cerveza artesanal', 'Hard Cider', 'Cigarros', 'Vape de menta', 'RON añejo', 'Moonshine', 'Tabacó']) if ((await prod(V, S1, n)).ok) cuela++;
    ok(cuela === 0 && !(await prod(V, S1, 'Especial', { detalle: { es: 'con tequila', en: 'x' } })).ok && !(await P.guardarMiPuesto(V, S1, { vende: { es: 'Miel y vinos', en: 'Honey' }, foto: null, pagos: [], programas: {} })).ok, 'no entran, en ningún idioma, ni por el detalle ni por «qué vende»');
    const V1 = await prod(V, S1, 'Vinagre de vino', { en: 'Wine vinegar' }), V3 = await prod(V, S1, 'Jugo de manzana', { en: 'Apple cider' }), V4 = await prod(V, S1, 'Aarón: ajo morado', { en: 'Aaron garlic' });
    ok(V1.ok && V3.ok && V4.ok, 'el vinagre de vino, la sidra de manzana sin alcohol y las palabras que solo se parecen, sí');

    console.log('Super Admin');
    const oculta = async (x, si, quien = EQ.id) => { const k = await app.connect(); try { await k.query('begin'); const z = await P.ocultarDelMercado(k, quien, B, x, si, 'Prueba'); await k.query('commit'); return z; } catch (e) { await k.query('rollback'); throw e; } finally { k.release(); } };
    await P.pasoApartado(V, S1, Q5, 'cancelar', 'otro'); const Q6 = (await ap(ANA, S2, [[OTRA, 1, 800]])).numero;
    await oculta({ producto: TOM }, true); await oculta({ puesto: S2 }, true); await P.cancelarOcultado(S2);
    const fic = (await P.mercadoPuestos(B)).puestos;
    ok(!fic.some((x) => x.id === S2) && !JSON.stringify(fic).includes('Tomate"') && (await est(Q6)).estado === 'cancelado' && cuantos('pst_cx', Q6) === 1 && !(await ap(ANA, S2, [[OTRA, 1, 800]])).ok && !(await ap(ANA, S1, [[TOM, 1, 500]])).ok, 'ocultos no salen ni se apartan, y lo que había se cancela con aviso');
    ok((await P.miPuesto(V, S1)).productos.find((x) => x.id === TOM).oculto === 'Prueba' && (await no(como(u, `update puesto_productos set status = 'live' where id = $1::bigint`, [TOM]), 'puesto_del_equipo')) && (await no(como(`negocio:${B}`, `update mercado_puestos set status = 'live' where id = $1::bigint`, [S2]), 'puesto_del_equipo')) && (await oculta({ puesto: S3 }, true)) === null && (await oculta({ producto: TOM }, false, VEN.id)).suyo === true && (await q1(`select status from puesto_productos where id = $1::bigint`, [TOM])).status === 'hidden', 'quien lo lleva ve el motivo y no lo puede volver a mostrar; de otro mercado, no');
    const adm = await P.puestosAdmin(EQ.id, B); ok(adm.length === 2 && adm.find((x) => x.id === S1).apartados30 > 0 && !JSON.stringify(adm).includes('Ana'), 'el equipo ve puestos y cuántos apartados, nunca de quién');
    await oculta({ producto: TOM }, false); await oculta({ puesto: S2 }, false); await P.hayProducto(V, S1, TOM, true);

    console.log('19 y 20 · Quitar al vendedor y borrar la cuenta');
    const antes = await P.miPuesto(V, S1); await P.quitarVendedor(B, DUENA.id, S1);
    ok(antes !== null && (await P.miPuesto(V, S1)) === null && !(await prod(V, S1, 'Papa')).ok && (await ve('mercado_puestos', u)) === 0 && (await ve('puesto_productos', u)) === 0 && (await ve('puesto_apartados', u)) === 0 && avisados.some(([t, , a]) => t === 'pst_quitado' && a === VEN.id), 'quitado, pierde el acceso en ese momento, también en la base');
    const W = (await ap(ANA, S1, [[TOM, 1, 500]])).numero;
    ok((await P.miPuesto(MER, S1, TODAS)).apartados.some((x) => x.numero === W) && avisados.some(([t, v, a]) => t === 'biz_pst_nuevo' && v.num === W && a === B) && (await P.pasoApartado(MER, S1, W, 'aceptar')).ok, 'el puesto lo lleva el mercado: le llegan los apartados y los contesta');
    ok((await P.miPuesto(V2, S2)) !== null, 'la otra vendedora sigue con el suyo');
    await q(`update users set delete_at = now() + interval '30 days' where id = $1::uuid`, [VEN2.id]);
    const S2x = await q1(`select vendedor_id, removed_at from mercado_puestos where id = $1::bigint`, [S2]);
    ok(S2x.vendedor_id === null && S2x.removed_at === null && (await P.miPuesto(V2, S2)) === null && (await P.miPuesto(MER, S2, TODAS)).nombre === 'Finca Dos', 'al pedir que se borre su cuenta deja de llevarlo; el puesto y su lista siguen, con el mercado');
    // Al fusionar dos cuentas (solo esa transacción lo enciende) el apartado pasa a la que queda; fuera de ella, no cambia de persona.
    const fus = async (si) => { const k = await db.connect(); try { await k.query('begin'); if (si) await k.query(`select set_config('tl.fusion', $1, true)`, [`${ANA.id}>${LUZ.id}`]); return (await k.query(`update puesto_apartados set user_id = $2::uuid where numero = $1`, [W, LUZ.id])).rowCount; } finally { await k.query('rollback'); k.release(); } };
    ok((await fus(true)) === 1 && (await no(fus(false), 'puesto_fijo')), 'un apartado solo cambia de persona al fusionar cuentas');
    // La cuenta que pide borrarse cancela lo que tenía apartado, también pasado el corte, y el puesto lo sabe una vez, sin el porqué.
    await P.invitarVendedor(B, DUENA.id, S2, 'Ana', ANA.tel);
    const p0 = JSON.stringify(await P.puestosPanel(B)), p1 = await P.puestosPanel(B, { cat: true, ord: false }), p0s2 = JSON.parse(p0).puestos.find((x) => x.id === S2);
    ok(p0s2.invitacion === null && p0s2.invitado && !p0.includes(ANA.tel) && p1.puestos.find((x) => x.id === S2).invitacion.tel === ANA.tel && (await q1(`select count(*)::int as n from audit_entries where action = 'puesto.invitar' and target_id = $1 and (after ? 'nombre' or after::text like '%' || $2 || '%')`, [B, ANA.tel])).n === 0, 'la invitación sale solo con «Lo que vendes»; la auditoría no guarda su nombre ni su teléfono');
    await mover(`update puesto_apartados set corte_at = now() - interval '1 minute' where numero = $1`, [W]);
    ok((await como(`usuario:${ANA.id}`, `update users set delete_at = now() + interval '30 days' where id = $1::uuid`, [ANA.id])).rowCount === 1, 'pedirlo desde su cuenta no choca con el corte');
    await q(`update users set delete_at = now() - interval '1 day' where id = $1::uuid`, [ANA.id]);
    const wb = await est(W); await mover(`update puesto_apartados set updated_at = now() - interval '5 minutes' where numero = $1`, [W]); await P.barrerPuestos(); await P.barrerPuestos();
    const avW = avisados.filter(([t, v, a]) => t === 'biz_pst_cx' && v.num === W && a === B);
    ok(wb.estado === 'cancelado' && wb.por === 'cliente' && wb.aviso === 'pst_cx_vend' && (await est(W)).aviso === null && avW.length === 1 && !/borr|cuenta/i.test(JSON.stringify(avW)) && cuantos('pst_cx_vend', W) === 0, 'al pedir que se borre la cuenta, su apartado se cancela y el puesto lo sabe una vez, sin decir por qué');
    // La purga: el apartado queda en la cuenta del puesto, sin su nombre ni su nota. La invitación a su teléfono la vacía el barrido al vencer (7 días, antes de los 30 del borrado).
    const pg = await PU.purgarCuenta(ANA.id), q9 = await q1(`select nombre, nota from puesto_apartados where numero = $1`, [N1]);
    ok(pg.ok && pg.pendientes === 0 && q9.nombre === 'Cuenta borrada' && q9.nota === null && (await q1(`select max(vence_at) <= now() + interval '7 days' as x from puesto_invitaciones where telefono = $1`, [ANA.tel])).x, `la purga de la cuenta vacía su nombre y su nota (pendientes ${pg.pendientes})`);
    await mover(`update puesto_invitaciones set vence_at = now() - interval '1 second' where telefono = $1`, [ANA.tel]); await P.barrerPuestos();
    ok((await q1(`select count(*)::int as n from puesto_invitaciones where telefono = $1 or (business_id = $2 and estado <> 'abierta' and (telefono is not null or nombre is not null))`, [ANA.tel, B])).n === 0, 'y a los 7 días el barrido le quita el teléfono y el nombre a la invitación');

    console.log('21 · Sin dinero en la app');
    const gan1 = await q1(`select (select count(*) from operations where user_id = any($1::uuid[]) or business_id = any($2))::int as o, (select count(*) from payments where user_id = any($1::uuid[]) or business_id = any($2))::int as p, (select count(*) from reviews where business_id = any($2))::int as r`, [[ANA.id, LUZ.id], [B, OTRO]]);
    const refs = (await q(`select conrelid::regclass::text as t from pg_constraint where contype = 'f' and conrelid::regclass::text like 'puesto%' and confrelid in ('operations'::regclass, 'payments'::regclass)`)).rows;
    ok(gan0.o === 0 && gan1.o === 0 && gan1.p === 0 && gan1.r === 0 && refs.length === 0 && (await q1(`select count(*)::int as n from puesto_apartados where business_id = $1`, [B])).n > 20, 'más de 20 apartados y ni un pedido, ni un cobro, ni una reseña');

    console.log('28 · Interruptor, Pro y lo de antes');
    await q(`update business_stats_cache set plan = 'free' where business_id = $1`, [B]);
    const pideAntes = (await q1(`select def from config_keys where key = 'puestos_pide_pro'`)).def;
    const conPro = async (v) => { await q(`update config_keys set def = $1 where key = 'puestos_pide_pro'`, [v]); await new Promise((s) => setTimeout(s, 20)); };
    try {
      ok(Number(pideAntes) === 0 && (await P.mercadoPuestos(B)).apartar === true && (await P.puestosPanel(B)).pidePro === false, 'de fábrica apartar es gratis: sin Pro se aparta igual');
      const gr = await ap(LUZ, S1, [[TOM, 1, 500]]); ok(gr.ok && (await P.cancelarMiApartado(LUZ.id, gr.numero)).ok, 'sin Pro, con 0, el apartado entra (y se cancela)');
      await conPro(1);
      ok((await P.mercadoPuestos(B)).apartar === false && !(await ap(LUZ, S1, [[TOM, 1, 500]])).ok && (await P.mercadoPuestos(B)).puestos.length === 2 && (await P.puestosPanel(B)).pidePro === true, 'con 1 (Configuración) pide Pro: la ficha sale igual, pero no se aparta');
    } finally { await conPro(pideAntes); }
    await q(`update business_stats_cache set plan = 'pro' where business_id = $1`, [B]);
    ok((await P.mercadoPuestos(TIENDA)) === null && (await P.puestosPanel(TIENDA)) === null && (await P.puestosPanel(B)).puestos.length === 2, 'un mercado de los de siempre no cambia');
    const Z = (await ap(LUZ, S1, [[TOM, 1, 500]])).numero, fl = await q1(`select enabled, scope, cities from feature_flags where key = 'mercados.puestos'`);
    try {
      await q(`update feature_flags set scope = 'city', cities = '{rdg}' where key = 'mercados.puestos'`);
      ok((await P.mercadoPuestos(B)) === null && !(await ap(LUZ, S1, [[TOM, 1, 500]])).ok && (await P.miApartado(LUZ.id, Z)).estado === 'pendiente' && (await P.pasoApartado(MER, S1, Z, 'aceptar')).ok && (await P.cancelarMiApartado(LUZ.id, Z)).ok, 'apagado en su ciudad deja de ofrecerse; lo apartado sigue su curso');
    } finally { await q(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'mercados.puestos'`, [fl.enabled, fl.scope, fl.cities]); }
    console.log('29 · Los topes del día y el total de lo que sí hay');
    const lee = async (precio, x = {}) => P.guardarProducto(MER, S1, TOM, { nombre: { es: 'Tomate', en: 'Tomatoes' }, detalle: { es: '', en: '' }, por: 'unidad', precio, foto: null, tope: '', esta: true, ...x }), vale = async () => (await q1(`select price_cents as c from puesto_productos where id = $1::bigint`, [TOM])).c;
    const pr1 = await lee('6,75'), vr1 = await vale(), pr2 = await lee('1.250'), pr3 = await lee('10000.01'), pr4 = await lee('1.250,50'), vr4 = await vale(), pr5 = await lee('1.250,50', { confirmado: pr4.confirma }), vr5 = await vale(), pr6 = await lee('5', { confirmado: [{ campo: 'precio', antes: 125050, ahora: 500 }] }), vr6 = await vale();
    ok(pr1.ok && vr1 === 675 && !pr2.ok && /1\.25 o 1,250/.test(pr2.msg.es) && !pr3.ok && !pr4.ok && pr4.confirma?.length === 1 && vr4 === 675 && pr5.ok && vr5 === 125050 && pr6.ok && vr6 === 500, 'el precio: «6,75» es $6.75, «1.250» se pregunta, de más se rechaza y diez veces más se confirma', [pr1, vr1, pr2, pr3, pr4, vr4, pr5, vr5, pr6, vr6]);
    const EVA = await persona('Eva'), IDA = await persona('Ida'), DOS = (await prod(MER, S1, 'Pepino', { cents: 300 })).id, t0 = (await ap(IDA, S1, [[TOM, 2, 500], [DOS, 1, 300]])).numero, ve0 = await P.miApartado(IDA.id, t0);
    await P.hayProducto(MER, S1, DOS, false);
    const ve1 = await P.miApartado(IDA.id, t0), enP = (await P.miPuesto(MER, S1, TODAS)).apartados.find((x) => x.numero === t0), enL = (await P.misApartados(IDA.id)).find((x) => x.numero === t0);
    ok(ve0.total === 1300 && ve1.total === 1000 && enP.total === 1000 && enL.total === 1000, '«Ya no traigo» baja el total en su apartado, en Mis pedidos y en el puesto', [ve0.total, ve1.total, enP.total, enL.total]);
    const XP = cargarApp('apps/web/lib/datos/exportar.ts', { ...S, 'apps/web/lib/medios.ts': { mediosListos: () => true } }), cn = (await XP.datosDeCuenta(IDA.id)).find((x) => x.nombre === 'lo_que_apartaste_en_el_mercado'), fl2 = cn ? (await q(cn.sql, cn.args)).rows : [];
    ok(fl2.length === 2 && fl2.every((x) => x.apartado === t0) && fl2.filter((x) => x.ya_no_habia).length === 1, '«Descargar mis datos» trae lo que apartó, línea por línea', fl2);
    for (const t of topes) await q(`update config_keys set def = $2 where key = $1`, [t.key, t.def]);
    await new Promise((s) => setTimeout(s, 20));
    const nn = () => avisados.filter(([k, v]) => ['pst_nuevo', 'biz_pst_nuevo'].includes(k) && v.cliente === 'Eva').length, vueltas = [];
    for (let i = 0; i < 6; i++) { const r = await ap(EVA, S1, [[TOM, 1, 500]]); vueltas.push(r); if (r.ok) await P.cancelarMiApartado(EVA.id, r.numero); }
    ok(vueltas.filter((r) => r.ok).length === 3 && nn() === 3 && /mañana/.test(vueltas[3].msg?.es ?? '') && !!vueltas[3].msg?.en, `apartar y cancelar en el mismo puesto: tres al día, y ni un aviso más (${vueltas.filter((r) => r.ok).length}, ${nn()})`, vueltas[3]);
    ok((await ap(EVA, S2, [[OTRA, 1, 800]])).ok, 'en otro puesto todavía puede');
    if (topes.length) { await q(`update config_keys set def = 5 where key = 'puestos_persona_dia'`); await new Promise((s) => setTimeout(s, 20)); }
    const m5 = await ap(EVA, S2, [[OTRA, 1, 800]]), m6 = await ap(EVA, S2, [[OTRA, 1, 800]]);
    ok(m5.ok && !m6.ok && /muchos apartados/.test(m6.msg.es), 'y entre todos los puestos, el tope del día', [m5, m6]);
    await q(`update config_keys set def = max where key in ('puestos_puesto_dia', 'puestos_persona_dia')`); await new Promise((s) => setTimeout(s, 20));
    const X1 = (await ap(LUZ, S1, [[TOM, 1, 500]])).numero; await P.quitarPuesto(B, DUENA.id, S1);
    ok((await est(X1)).estado === 'cancelado' && cuantos('pst_cx', X1) === 1 && !(await P.mercadoPuestos(B)).puestos.some((x) => x.id === S1) && (await q1(`select count(*)::int as n from mercado_puestos where id = $1::bigint`, [S1])).n === 1, 'quitar un puesto cancela lo suyo con aviso; la fila queda');
    c.release();
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally {
    for (const t of topes) await q(`update config_keys set def = $2 where key = $1`, [t.key, t.def]).catch(() => undefined);
    await q(`update businesses set status = 'suspended' where id = any($1)`, [[B, OTRO, TIENDA, PAG]]).catch(() => undefined); await db.end().catch(() => undefined); await Promise.race([app.end(), new Promise((s) => setTimeout(s, 1000))]).catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} prd3-puestos: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
let P0;
