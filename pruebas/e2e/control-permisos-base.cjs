// 22 dic (CA-7a, porción P; plan docs/diseno/plan/ca7a.md, comprobaciones 1, 2, 3 y 5; decisiones DG y DH) · Lo que pide permiso no sale ni se reserva sin él, en el SERVIDOR real.
//   Todo en una transacción que se deshace (pruebas/lib/ts-servidor.cjs):
//   1. cada lector y cada motor de reserva, uno por uno, con un artículo suyo de la semilla: sin licencia no sale ni se reserva; con la licencia vigente sí; lo de abogado
//      apagado no, encendido por el equipo sí; quitar la plantilla, cambiar de subcategoría o duplicar no se salta el control; la oferta ligada tampoco sale;
//   2. al pasar la fecha se oculta sin que nadie toque la licencia; una cita ya confirmada sigue;
//   3. un estado sin regla = apagado, con un negocio fuera de PA; nunca vale la regla ni la licencia de otro estado; el licor lo decide su motor;
//   5. un cambio de control en el Super Admin vale en la siguiente consulta para lo ya creado, con cat:encender, motivo y auditoría;
//   P3. con la categoría apagada el control no actúa; al encenderla, lo de antes sigue y lo nuevo lo pide; apagar y encender no exime;
//      una subcategoría en permiso no oculta lo ya publicado; lo nuevo y lo que no tiene subcategoría (con todas en permiso) sí lo piden.
//   P2. fusionar o separar subcategorías no quita el permiso, y lo dice en ES/EN; la lista de negocios en permiso, leída una vez, da lo mismo fila a fila que preguntar por cada artículo;
//   C-0a. los mismos lectores y motores con la subcategoría entera en manos de un abogado (lo demás de esa pieza: control-subcategoria);
//      los avisos a quien sigue un negocio no nombran una oferta que su control no deja salir.
// Guardián: controlEnTodoLector. La pantalla y el enlace directo: control-permisos.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/control-permisos-base.cjs (solo la base; no hace falta el servidor)
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID } = require('crypto');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const CLASE = 'certificacion_epa_608', KIND = 'pa_prueba_epa', HOG = 'plomeria-rodriguez';

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0;
  const conSp = async (f) => { const s = `cp_${++n}`; await C.query(`savepoint ${s}`); try { const r = await f(); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  const deshecho = async (f) => { const s = `cd_${++n}`; await C.query(`savepoint ${s}`); try { return await f(); } finally { await C.query(`rollback to savepoint ${s}`); } };
  const q = (t, p) => conSp(() => C.query(t, p)), v1 = async (t, p) => (await q(t, p)).rows[0], cod = async (t, p) => { try { await q(t, p); return 'pasó'; } catch (e) { return `${e.hint ?? ''}|${e.constraint ?? ''}|${e.code}`; } };
  // El servidor lanza varias consultas a la vez (Promise.all): van directas, sin punto de guardado (se cruzarían). Y abre sus propias transacciones (begin, commit, rollback): aquí son puntos de guardado de la única de la prueba.
  const conexion = () => { const P = []; return { release() {}, query: async (t, p) => { const k = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (k === 'begin') { const s = `cc_${++n}`; P.push(s); return C.query(`savepoint ${s}`); } if (k === 'commit') return C.query(`release savepoint ${P.pop()}`); if (k === 'rollback') return P.length ? C.query(`rollback to savepoint ${P.pop()}`) : { rows: [] };
    return C.query(t, p); } }; };
  const DB = { db: () => ({ query: (t, p) => C.query(t, p), connect: async () => conexion() }), tx: (f) => conSp(() => f(C)) }, st = { 'apps/web/lib/db.ts': DB }, YA = new Map(), L = (f) => { if (!YA.has(f)) YA.set(f, cargarApp(`apps/web/lib/${f}.ts`, st)); return YA.get(f); };
  try {
    await C.query('begin');
    const yo = (await v1(`select id::text from users order by users.created_at, users.id limit 1`)).id, cliente = (await v1(`select id::text from users order by users.created_at desc, users.id desc limit 1`)).id;
    // La regla de PA para una clase y dos sugeridos: uno de permiso y uno de abogado.
    await q(`insert into license_kinds (key, category_id, es, en, registry_url) select $1, 'NEG-HOGAR', 'Prueba', 'Test', registry_url from license_kinds where registry_url is not null limit 1`, [KIND]).catch(async () => {
      await q(`insert into license_kinds select (jsonb_populate_record(k, jsonb_build_object('key', $1::text, 'category_id', 'NEG-HOGAR'))).* from license_kinds k where not k.alcohol limit 1`, [KIND]); });
    ok((await v1(`select category_id as c from license_kind_categories where kind = $1`, [KIND])).c === 'NEG-HOGAR', 'una licencia nueva del catálogo queda en su categoría sola (license_kind_categories)');
    const TP = (await v1(`select id::text, subcategory_id as sub from service_templates where control = 'permiso' and license_need = $1 order by service_templates.id limit 1`, [CLASE]));
    ok(/service_templates_control_apagado/.test(await cod(`update service_templates set status = 'on', updated_by = $2 where id = $1`, [TP.id, yo])), 'sin una regla para su clase, la base no deja encender un sugerido de permiso (ni con una persona del equipo)');
    await q(`insert into license_rules (license_class, scope, kind) values ($1, 'PA', $2)`, [CLASE, KIND]);
    await q(`update service_templates set status = 'on' where id = $1`, [TP.id]);
    const TA = (await v1(`select id::text, subcategory_id as sub from service_templates where subcategory_id like 'NEG-HOGAR-%' and control = 'normal' and svc_kind = 'fijo' order by service_templates.id limit 1`));
    await q(`update service_templates set control = 'abogado', control_reason = '{"es":"Lo revisa un abogado","en":"A lawyer reviews it"}', status = 'off' where id = $1`, [TA.id]);
    ok(/service_templates_control_apagado/.test(await cod(`update service_templates set status = 'on', updated_by = null where id = $1`, [TA.id])), 'lo de abogado no lo enciende una carga: hace falta una persona del equipo');

    // La licencia del negocio (member_id nulo), en la ciudad del negocio.
    const licencia = (neg, o = {}) => q(`insert into licenses (business_id, kind, title, number, status, checked_at, city_id, expires_on)
      select b.id, $2, '{"es":"Prueba","en":"Test"}', 'P-1', $3, now(), coalesce($4, b.city_id), $5::date from businesses b where b.id = $1 returning id::text`, [neg, o.kind ?? KIND, o.st ?? 'valid', o.ciudad ?? null, o.vence ?? (o.st && o.st !== 'valid' ? null : '2031-01-01')]).then((r) => r.rows[0].id);
    const vigente = async (neg, clase = CLASE, resto = '') => (await v1(`select permiso_vigente($1, $2${resto}) as v`, [neg, clase])).v;

    /* ── Comprobación 1 · Uno por uno: el artículo sale, y con control deja de salir ── */
    const punto = async (neg) => { const c = await v1(`select c.id, st_y(c.center::geometry) as lat, st_x(c.center::geometry) as lng from businesses b join cities c on c.id = b.city_id where b.id = $1`, [neg]); return { ciudad: c.id, lat: Number(c.lat), lng: Number(c.lng), rad: 60 }; };
    const en = (r, id, es = '') => { const t = JSON.stringify(r ?? null); return t.includes(`"${id}"`) && t.includes(es); }, si = (r) => !!r;
    const LECT = [
      ['ficha de Doctores', 'NEG-SALUD', async (b, i) => en(await L('salud-publico').saludPublico(b, null), i.id, i.es)],
      ['ficha de Profesionales', 'NEG-PRO', async (b, i) => en(await L('pro-publico').proPublico(b), i.id, i.es)],
      ['ficha de Fiestas', 'NEG-FIESTA', async (b, i) => en(await L('fiestas-publico').fiestaPublico(b, null), i.id, i.es)],
      ['ficha de Transporte', 'NEG-TRANS', async (b, i) => en(await L('trans-publico').transPublico(b), i.id, i.es)],
      ['ficha de Noche', 'NEG-NOCHE', async (b, i) => en(await L('noche-publico').nochePublica(b), i.id, i.es)],
      ['ficha de Educación', 'NEG-EDU', async (b, i) => en(await L('inscripciones-publico').inscPublica(b), i.id, i.es)],
      ['ficha de Iglesias', 'NEG-FE', async (b, i) => en(await L('fe-publico').fePublica(b), i.id, i.es)],
      ['ficha de Auto', 'NEG-AUTO', async (b, i) => en(await L('oficios-publico').oficiosPublico(b, null), i.id, i.es)],
      ['ficha de Hogar', 'NEG-HOGAR', async (b, i) => en(await L('oficios-publico').oficiosPublico(b, null), i.id, i.es)],
      ['ficha de Belleza', 'NEG-BELL', async (b, i) => en(await L('citas').citasPublica(b, null), i.id, i.es)],
      ['ficha de Dealers', 'NEG-DEALER', async (b, i) => en(await L('autos-publico').autosPublica(b), i.id, i.es)],
      ['ficha de Inmuebles', 'NEG-INMUEBLE', async (b, i) => en(await L('inmuebles-publico').inmPublica(b), i.id, i.es)],
      ['menú de Comida', 'NEG-FOOD', async (b, i) => en(await L('pedir').menuPublico(b, 'es', null), i.id, i.es)],
      ['estante del mercado', 'NEG-MERC', async (b, i) => en(await L('merc-publico').mercPublico(b), i.id, i.es)],
      ['tienda', 'NEG-TIENDA', async (b, i) => en(await L('apartados').tiendaVenta(b), i.id, i.es)],
      ['rentas', null, async (b, i) => en(await L('rentas').tiendaPublica(b), i.id, i.es), 'renta'],
      ['contexto de El Compa', 'NEG-HOGAR', async (b, i) => JSON.stringify(await L('compa/contexto-negocio').contextoNegocio(b, 'es', ['menu'], null)).includes(i.es)],
      ['buscador de casas', 'NEG-INMUEBLE', async (b, i) => { const p = await punto(b), f = { recamaras: 0, max: null }; return en(await L('inventario-buscar').buscarCasas(p.ciudad, { ...f, modo: 'renta' }, null, 200), i.id, i.es) || en(await L('inventario-buscar').buscarCasas(p.ciudad, { ...f, modo: 'compra' }, null, 200), i.id, i.es); }],
      ['buscador de carros', 'NEG-DEALER', async (b, i) => en(await L('inventario-buscar').buscarCarros((await punto(b)).ciudad, { desde: null, millas: null, max: null, marca: null }, null, 200), i.id, i.es)],
      ['Buscar › Platos y servicios', 'NEG-HOGAR', async (b, i) => { const E = await L('buscar').entender(i.es); return (await L('buscar-platos').platos(E, { punto: await punto(b) })).items.some((x) => x.biz === b && x.name.es === i.es); }],
      ['Buscar › la razón de la fila', 'NEG-HOGAR', async (b, i) => { const E = await L('buscar').entender(i.es); return (await L('buscar-platos').porQue(E, { punto: await punto(b), ids: [b] })).get(b)?.name.es === i.es; }],
      ['guardar un plato', 'NEG-FOOD', async (b, i) => (await deshecho(() => L('platos-guardados').guardarPlato(cliente, i.id, i.es))).ok],
      ['elegir qué está en oferta', 'NEG-FOOD', async (b, i) => en(await L('novedades').itemsNovedad(b), i.id, i.es)],
      // Los motores de reserva: lo que responde el enlace directo.
      ['reservar en Doctores', 'NEG-SALUD', async (b, i) => si(await L('citas-salud').prepararSP(C, b, i.id, 'any'))],
      ['reservar en Profesionales', 'NEG-PRO', async (b, i) => si(await L('citas-salud').prepararSP(C, b, i.id, 'any', 'NEG-PRO'))],
      ['reservar una visita', 'NEG-HOGAR', async (b, i) => si(await L('visitas').horasVisita(b, { svc: i.id, opts: {}, adds: [], z: null, w: null, n: 1 }, 1, null))],
      ['reservar una visita con un presupuesto', 'NEG-HOGAR', async (b, i) => si(await L('visitas').horasVisita(b, { svc: i.id, opts: {}, adds: [], z: null, w: null, n: 1 }, 1, null, true))],
      ['reservar en Belleza', 'NEG-BELL', async (b, i) => si(await L('citas').preparar(C, b, { svc: i.id, opts: {}, adds: [], z: null, extras: [], con: 'any', i: 1 }))],
      ['pedir fecha en Fiestas', 'NEG-FIESTA', async (b, i) => si(await L('fiestas-reservas').bookingFiesta(b, i.id, null))],
      ['reservar mesa', 'NEG-NOCHE', async (b, i) => si(await L('noche-reservas').bookingNoche(b, i.id, null))],
      ['reservar un viaje', 'NEG-TRANS', async (b, i) => si(await L('viajes').bookingViaje(b, i.id, null))],
      ['inscribirse', 'NEG-EDU', async (b, i) => si(await L('inscripciones').bookingInsc(b, i.id, null))],
      ['visitar una propiedad', 'NEG-INMUEBLE', async (b, i) => si(await L('visitas-inm').bookingVisita(b, i.id, null))],
      ['probar un carro', 'NEG-DEALER', async (b, i) => si(await L('visitas-inm').bookingVisita(b, i.id, null))],
      ['rentar', null, async (b, i) => si(await L('rentas').opcionesRenta(b, i.id)), 'renta'],
      ['empezar un plan', 'NEG-HOGAR', async (b, i) => si(await L('planes').opcionesPlan(b, i.id)), 'svc', 'plan'],
      ['pedir una grúa', 'NEG-AUTO', async (b, i) => en(await L('solicitudes').candidatosEm(cliente, 'u:grua', await punto(b)), i.id), 'svc', 'grua'],
      ['pedir al mercado', 'NEG-MERC', async (b, i) => en(await L('mercado').opcionesMercado(b, null), i.id, i.es)],
      ['pedir un pre-estimado', 'NEG-HOGAR', async (b, i) => !/ya no está/.test((await deshecho(() => L('solicitudes').pedirPre(cliente, { clave: randomUUID(), svc: i.id, negocio: b, que: 'Prueba', nota: 'Prueba de un pre-estimado', fotos: [], cuando: 'sem', ubic: null, form: {} }))).msg?.es ?? '')],
    ];
    let probados = 0;
    for (const [que, cat, f, mod, kind] of LECT) {
      // Un artículo de la semilla que hoy sale por ese sitio.
      const cand = (await q(`select i.id::text, i.business_id as b, i.name->>'es' as es from items i join businesses b on b.id = i.business_id
         where ($1::text is null or b.category_id = $1) and ($2::text is null or i.module = $2) and ($3::text is null or i.svc_kind = $3) and i.status = 'live' and i.removed_at is null and i.sell and i.price_cents > 0
           and not i.is_extra and i.alcohol_class is null and i.age_min = 0 and b.status = 'active' order by b.id, i.sort, i.id limit 60`, [cat, mod ?? null, kind ?? null])).rows;
      let i = null; for (const x of cand) if (await f(x.b, x)) { i = x; break; }
      ok(i, `${que}: hay un artículo de la semilla que sale (${i?.es ?? `ninguno de ${cand.length}`})`);
      const v = await deshecho(async () => {
        const pon = (t) => q(`update items set template_id = $2 where id = $1`, [i.id, t]), mira = () => f(i.b, i), r = [];
        await pon(TP.id); r.push(await mira());
        const l = await licencia(i.b); r.push(await mira());
        await q(`update licenses set status = 'review' where id = $1`, [l]); r.push(await mira());
        await pon(TA.id); r.push(await mira());
        await q(`update service_templates set status = 'on', updated_by = $2 where id = $1`, [TA.id, yo]); r.push(await mira());
        return r.map((x) => (x ? 's' : 'n')).join('');
      });
      // C-0a · Su subcategoría la revisa un abogado: lo nuevo no sale ni se reserva, tampoco con cualquier licencia; lo publicado antes sigue.
      const ab = await deshecho(async () => {
        const mira = () => f(i.b, i), r = [];
        await q(`update categories set catalog_on = true where id = 'NEG-HOGAR'`); await q(`insert into subcategory_controls (subcategory_id, control, reason) values ($1, 'abogado', '{"es":"Prueba","en":"Test"}')`, [TP.sub]);
        await q(`update items set subcategory_id = $2, created_at = now() - interval '5 days' where id = $1`, [i.id, TP.sub]); r.push(await mira());
        await q(`update items set created_at = now() + interval '1 minute' where id = $1`, [i.id]); r.push(await mira());
        await licencia(i.b); r.push(await mira());
        await q(`delete from subcategory_controls where subcategory_id = $1`, [TP.sub]); r.push(await mira());
        return r.map((x) => (x ? 's' : 'n')).join('');
      });
      ok(ab === 'snns', `${que}: en una subcategoría de abogado, lo de antes sigue, lo nuevo no sale ni con licencia y al quitarla vuelve (${ab})`);
      ok(v === 'nsnns', `${que}: sin permiso no, con permiso sí, licencia en revisión no; de abogado apagado no, encendido sí (${v})`); probados++;
    }
    console.log(`  · ${probados} lectores y motores probados, uno por uno`);

    // Una oferta ligada a un artículo que no sale tampoco sale; sin control, sí.
    const of = await v1(`select p.id::text, p.business_id as b, p.item_id::text as item from business_posts p where p.item_id is not null and post_en_vivo(p) order by p.id limit 1`);
    await deshecho(async () => {
      const N = L('novedades'), sale = async () => en(await N.novedadesFicha(of.b, null), of.id), a = await sale();
      await q(`update items set template_id = $2 where id = $1`, [of.item, TP.id]);
      ok(a && !(await sale()), 'la oferta ligada a un artículo sin permiso no sale en Novedades');
    });

    // Nadie se quita el control: ni con SQL de la app, ni con la acción del panel, ni duplicando.
    await deshecho(async () => {
      const it = (await v1(`select id::text, name->>'es' as es, svc_kind as k, section_id::text as sec, price_cents as cents from items where business_id = $1 and module = 'svc' and price_cents > 0 and svc_kind = 'fijo' and removed_at is null order by items.id limit 1`, [HOG]));
      await q(`update categories set catalog_on = true where id = 'NEG-HOGAR'`);
      await C.query('set local role tolatino_app');
      const sub = (await v1(`select subcategory_ids[1] as a, subcategory_ids[2] as b from businesses where id = $1`, [HOG])), tpl = (await v1(`select id::text from service_templates where subcategory_id = $1 and control = 'normal' and svc_kind = 'fijo' and status = 'on' order by sort limit 1`, [sub.a])).id;
      ok(await cod(`update items set template_id = $2, subcategory_id = $3 where id = $1`, [it.id, tpl, sub.a]) === 'pasó', 'un servicio propio sin especialidad la recibe una vez');
      const NO = /^origen_fijo\|.*23514$/;
      ok(NO.test(await cod(`update items set template_id = null where id = $1`, [it.id])) && NO.test(await cod(`update items set subcategory_id = $2 where id = $1`, [it.id, sub.b])) && NO.test(await cod(`update items set template_id = $2 where id = $1`, [it.id, TA.id])),
        'como la app, la base no deja quitar ni cambiar la plantilla ni la subcategoría');
      const AO = cargarApp('apps/web/app/panel/acciones-oficios.ts', { ...st, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/panel.ts': { accesoPanel: async () => ({ negocio: { id: HOG, city_id: 'hzl' }, yo: { id: yo }, partes: ['all'] }) },
        'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: yo }) }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } });
      const forma = (o) => ({ name: it.es, en: '', desc: '', descEn: '', sec: it.sec, newSec: '', k: 'fijo', cents: it.cents, dur: 60, a: {}, foto: null, visible: true, ...o });
      for (const [o, que] of [[{ template_id: null }, 'quitar el sugerido'], [{ subcategory_id: null, template_id: null }, 'quitar los dos'], [{ subcategory_id: sub.b }, 'cambiar de especialidad']]) {
        const r = await AO.oficioGuardar(HOG, it.id, forma(o));
        ok(!r.ok && /no se cambia/.test(r.mensaje?.es ?? ''), `el panel no deja ${que}, y dice qué hacer (${r.mensaje?.es})`);
      }
      const r = await AO.oficioGuardar(HOG, it.id, forma({ cents: it.cents + 500 }));
      ok(r.ok && (await v1(`select template_id::text as t, subcategory_id as s, price_cents as p from items where id = $1`, [it.id])).p === it.cents + 500, 'cambiar su precio sigue funcionando y conserva el origen');
      // La copia conserva lo que le da su control.
      const p0 = (await v1(`select id::text, business_id as b from items where module = 'menu' and removed_at is null order by items.id limit 1`));
      await C.query('reset role');
      await q(`update items set template_id = $2, subcategory_id = $3, age_min = 21, in_store_only = true where id = $1`, [p0.id, TP.id, TP.sub]);
      const AM = cargarApp('apps/web/app/panel/acciones-menu.ts', { ...st, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/panel.ts': { accesoPanel: async () => ({ negocio: { id: p0.b, city_id: 'hzl' }, yo: { id: yo }, partes: ['all'] }) },
        'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: yo }) }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } });
      const d = await AM.platoDuplicar(p0.b, p0.id), x = d.id ? await v1(`select template_id::text as t, subcategory_id as s, age_min as e, in_store_only as o from items where id = $1`, [d.id]) : {};
      ok(d.ok && x.t === TP.id && x.s === TP.sub && x.e === 21 && x.o === true, 'duplicar conserva plantilla, subcategoría, edad y solo en la tienda');
      ok(!en(await L('pedir').menuPublico(p0.b, 'es', null), d.id), 'y la copia tampoco sale sin permiso');
    });

    /* ── Comprobación 2 · Al pasar la fecha se oculta sola; la cita confirmada sigue ── */
    await deshecho(async () => {
      const SAL = L('citas-salud');
      const s = (await q(`select i.id::text, i.business_id as b from items i join businesses b on b.id = i.business_id where b.category_id = 'NEG-SALUD' and i.module = 'svc' and i.sell and i.status = 'live' and i.removed_at is null and i.price_cents > 0 and not i.is_extra order by b.id, i.id limit 80`)).rows;
      let i = null, h = null;
      for (const x of s) { for (let d = 1; d < 6 && !h; d++) { const H = await SAL.horasSalud(x.b, x.id, 'any', d); const z = JSON.stringify(H).match(/"m":(\d+),"(?:l|t)?[^}]*"free":true/) ?? null, w = H?.sl?.find?.((y) => y.free) ?? null; if (w ?? z) { i = x; h = { d, m: w ? w.m : Number(z[1]) }; } } if (h) break; }
      ok(i && h, 'hay una hora libre en un consultorio de la semilla');
      await q(`update booking_policies set auto_approve = true where business_id = $1`, [i.b]);
      await q(`update items set template_id = $2 where id = $1`, [i.id, TP.id]);
      const lic = await licencia(i.b, { vence: (await v1(`select (fecha_en_ciudad(city_id, now()) + 10)::text as f from businesses where id = $1`, [i.b])).f });
      const cita = (o = {}) => SAL.enviarCitaSalud(cliente, i.b, { svc: i.id, con: 'any', i: h.d, m: h.m, seg: 'none', para: 'yo', clave: randomUUID(), ...o }, 'pruebas');
      let r = await cita();
      if (!r.ok) { await q(`update salud_settings set new_patients = true where business_id = $1`, [i.b]).catch(() => undefined); r = await cita(); }
      ok(r.ok, `con la licencia vigente, la cita se reserva (${r.numero ?? r.msg?.es})`);
      if (r.st !== 'ok') await q(`update operations set status = 'confirmed', confirmed_at = now(), respond_by = null where number = $1`, [r.numero]);
      ok(await vigente(i.b, CLASE, `, now() + interval '9 days'`) && !(await vigente(i.b, CLASE, `, now() + interval '12 days'`)), 'sin tocar nada, el mismo permiso vale el día 9 y no el 12: la fecha se compara en cada consulta');
      // El reloj no se mueve: se mira con la fecha ya pasada, sin cambiar el estado de la licencia (sigue «valid», como si ningún barrido hubiera corrido).
      await q(`update licenses set expires_on = fecha_en_ciudad(city_id, now()) - 1, checked_at = now() + interval '1 second' where id = $1`, [lic]);
      ok((await v1(`select status from licenses where id = $1`, [lic])).status === 'valid' && !en(await L('salud-publico').saludPublico(i.b, null), i.id), 'pasada la fecha, el servicio no sale aunque la licencia siga marcada «valid»');
      const r2 = await cita({ m: h.m + 60 });
      ok(!r2.ok && /no se reserva en línea/.test(r2.msg.es), `y reservarlo por el enlace directo se rechaza en el servidor (${r2.msg?.es})`);
      ok((await v1(`select status from operations where number = $1`, [r.numero])).status === 'confirmed' && (await v1(`select count(*)::int as n from operation_lines l join operations o on o.id = l.operation_id where o.number = $1 and l.item_id = $2`, [r.numero, i.id])).n === 1, 'la cita ya confirmada sigue confirmada');
      const can = await L('citas-flujo').citaCliente(cliente, r.numero, 'cancelar', undefined, 'user', 0);
      ok(can.ok && (await v1(`select status from operations where number = $1`, [r.numero])).status === 'cancelled', 'y se sigue manejando: el cliente la cancela cuando quiere');
      ok(await cod(`update licenses set expires_on = current_date + 400 where id = $1`, [lic]) !== 'pasó', 'la fecha solo entra en la escritura en que el equipo verifica');
      await q(`update licenses set number = 'P-2' where id = $1`, [lic]);
      ok((await v1(`select expires_on as f from licenses where id = $1`, [lic])).f === null, 'cambiar el número borra la fecha');
    });

    /* ── Comprobación 3 · Estado sin regla = apagado, con un negocio fuera de PA ── */
    await deshecho(async () => {
      await q(`insert into cities select (jsonb_populate_record(c, '{"id":"nj-prueba","state":"NJ","status":"on"}')).* from cities c where c.id = 'hzl'`);
      await licencia(HOG); ok(await vigente(HOG), 'en PA, con su licencia y la regla de PA: vigente');
      await q(`update businesses set city_id = 'nj-prueba' where id = $1`, [HOG]);
      ok(!(await vigente(HOG)), 'el mismo negocio en NJ, con su licencia de PA: apagado (NJ no tiene regla y la de PA no se le aplica)');
      await q(`update licenses set city_id = 'nj-prueba' where business_id = $1 and kind = $2`, [HOG, KIND]);
      ok(!(await vigente(HOG)), 'ni con una licencia de NJ: sin regla no se cumple, nunca un valor por defecto');
      const it = (await v1(`select id::text from items where business_id = $1 and module = 'svc' and sell and status = 'live' and removed_at is null and price_cents > 0 and svc_kind = 'fijo' order by items.id limit 1`, [HOG])).id;
      await q(`update items set template_id = $2 where id = $1`, [it, TP.id]);
      const sale = async () => en(await L('oficios-publico').oficiosPublico(HOG, null), it);
      ok(!(await sale()), 'y su servicio no sale en la ficha');
      await q(`insert into license_rules (license_class, scope, kind) values ($1, 'US', $2)`, [CLASE, KIND]);
      ok(await vigente(HOG) && await sale(), 'con una regla federal (US), sí');
      await q(`insert into license_rules (license_class, scope, kind, status) values ($1, 'NJ', $2, 'off')`, [CLASE, KIND]);
      ok(!(await vigente(HOG)), 'si NJ tiene la suya apagada, manda la del estado: apagado');
      await q(`update license_rules set status = 'on' where license_class = $1 and scope = 'NJ'`, [CLASE]);
      ok(await vigente(HOG) && !(await vigente(HOG, 'clase_que_no_existe')), 'encendida, vigente; una clase que nadie conoce, no');
      ok(await vigente(HOG, CLASE, `, now(), 'NY'`), 'el estado del cliente se puede preguntar aparte: en NY, sin fila suya, vale la federal');
      await q(`delete from license_rules where license_class = $1 and scope = 'US'`, [CLASE]);
      ok(!(await vigente(HOG, CLASE, `, now(), 'NY'`)), 'y en NY, sin regla, no se cumple');
      const m = (await v1(`select m.id::text from business_members m where m.business_id = $1 and m.status = 'active' limit 1`, [HOG]));
      if (m) { await q(`update licenses set member_id = $2 where business_id = $1 and kind = $3`, [HOG, m.id, KIND]); ok(!(await vigente(HOG)), 'la licencia de una persona no vale por la del negocio'); }
    });
    // El licor: la misma respuesta que su motor (alcohol_licencia_vigente), en todos los negocios de la semilla y con una licencia válida.
    await deshecho(async () => {
      const b = (await v1(`select id from businesses where category_id = 'NEG-FOOD' order by businesses.id limit 1`)).id;
      await q(`update licenses set status = 'withdrawn' where business_id = $1`, [b]); const l = await licencia(b, { kind: 'pa_plcb_food' });
      ok(!(await vigente(b, 'licor')), 'una licencia de licor «valid» sin su ficha verificada no basta: manda el motor de alcohol');
      await q(`insert into alcohol_licenses (license_id, business_id, city_id, type_key, expires_on)
        select $1, b.id, b.city_id, (select key from alcohol_license_types order by key limit 1), current_date + 200 from businesses b where b.id = $2`, [l, b]);
      await q(`update alcohol_licenses set verified_at = now(), verified_by = $2, verified_how = 'registro_plcb' where license_id = $1`, [l, (await v1(`select user_id::text as id from staff_members where status = 'active' and cardinality(cities) = 0 order by user_id limit 1`)).id]);
      const dif = (await v1(`select count(*) filter (where permiso_vigente(id, 'licor') <> (alcohol_licencia_vigente(id, now()) is not null))::int as d, count(*) filter (where permiso_vigente(id, 'licor'))::int as s from businesses`));
      ok(dif.d === 0 && dif.s >= 1, `el licor responde lo mismo que alcohol_licencia_vigente en todos los negocios (${dif.s} vigente)`);
    });

    /* ── Comprobación 5 · El control cambia en vivo ── */
    await deshecho(async () => {
      const aud = []; let permisos = ['editar'];
      const AS = cargarApp('apps/web/app/admin/acciones-catalogo-sub.ts', { ...st, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
        'apps/web/lib/admin.ts': { staff: async () => ({ id: yo, puede: (_m, a) => permisos.includes(a) }), auditar: async (_c, e) => { aud.push(e); } } });
      await q(`update categories set catalog_on = true where id = 'NEG-HOGAR'`);
      const sub = (await v1(`select subcategory_ids[1] as s from businesses where id = $1`, [HOG])).s, t = (await v1(`select id::text from service_templates where subcategory_id = $1 and control = 'normal' and svc_kind = 'fijo' and status = 'on' and id <> $2 order by sort limit 1`, [sub, TA.id])).id;
      const it = (await v1(`select id::text from items where business_id = $1 and module = 'svc' and sell and status = 'live' and removed_at is null and price_cents > 0 and svc_kind = 'fijo' order by items.id limit 1`, [HOG])).id;
      await q(`update items set template_id = $2, subcategory_id = $3 where id = $1`, [it, t, sub]);
      const sale = async () => en(await L('oficios-publico').oficiosPublico(HOG, null), it), razon = { es: 'Lo revisa un abogado', en: 'A lawyer reviews it' };
      ok(await sale(), 'un servicio ya creado con un sugerido normal sale');
      await q(`update service_templates set status = 'off' where id = $1`, [t]); ok(await sale(), 'apagar un sugerido normal no oculta lo que el negocio ya creó'); await q(`update service_templates set status = 'on' where id = $1`, [t]);
      let r = await AS.plantillaControl(t, { control: 'abogado', razon }, 'Prueba');
      ok(!r.ok && await sale() && !aud.length, `sin cat:encender nadie cambia el control (${r.mensaje})`);
      permisos = ['editar', 'encender'];
      r = await AS.plantillaControl(t, { control: 'abogado', razon }, ''); ok(!r.ok, `ni sin motivo (${r.mensaje})`);
      r = await AS.plantillaControl(t, { control: 'abogado', razon }, 'Prueba');
      ok(r.ok && !(await sale()) && (await v1(`select status from service_templates where id = $1`, [t])).status === 'off', 'pasa a abogado: queda apagado y lo ya creado deja de salir en la siguiente consulta');
      ok(aud.at(-1)?.action === 'catalogo.sub.plantilla_control' && aud.at(-1).reason === 'Prueba' && aud.at(-1).before.control === 'normal' && aud.at(-1).after.control === 'abogado', 'con su renglón de auditoría (antes, después y motivo)');
      permisos = ['editar']; r = await AS.plantillaEstado(t, true, 'Prueba'); ok(!r.ok && !(await sale()), `encender lo de abogado pide cat:encender (${r.mensaje})`);
      permisos = ['editar', 'encender']; r = await AS.plantillaEstado(t, true, 'Prueba'); ok(r.ok && await sale(), 'con él se enciende, y vuelve a salir');
      r = await AS.plantillaControl(t, { control: 'permiso', need: 'licencia_aplicador_pesticidas', razon }, 'Prueba');
      ok(r.ok && !(await sale()) && (await v1(`select status from service_templates where id = $1`, [t])).status === 'off', 'a un permiso sin regla en ningún estado: apagado y fuera');
      r = await AS.plantillaEstado(t, true, 'Prueba'); ok(!r.ok && /todavía no sabe comprobar/.test(r.mensaje), `y no se enciende (${r.mensaje})`);
      r = await AS.plantillaControl(t, { control: 'permiso', need: CLASE, razon }, 'Prueba'); ok(r.ok && !(await sale()), 'a un permiso con regla: fuera mientras el negocio no lo tenga');
      await licencia(HOG); ok(await sale(), 'con su licencia, vuelve a salir');
      r = await AS.plantillaControl(t, { control: 'inventado' }, 'Prueba'); ok(!r.ok, 'un control que no existe se rechaza');
      r = await AS.plantillaControl(t, { control: 'normal' }, 'Prueba'); ok(r.ok && (await v1(`select license_need as l, control_reason as c from service_templates where id = $1`, [t])).l === null, 'y vuelve a normal, sin permiso ni motivo');
    });

    /* ── P3 · Una subcategoría en permiso ── */
    await deshecho(async () => {
      const VP = cargar('apps/web/lib/visible-publico.ts'), subs = (await v1(`select subcategory_ids as s from businesses where id = $1`, [HOG])).s;
      await q(`insert into subcategory_profiles select (jsonb_populate_record(null::subcategory_profiles, to_jsonb(p) || jsonb_build_object('subcategory_id', u.id))).* from unnest($1::text[]) u(id) cross join lateral (select * from subcategory_profiles where subcategory_id like 'NEG-HOGAR-%' limit 1) p on conflict do nothing`, [subs]);
      const viejo = (await v1(`select id::text from items where business_id = $1 and module = 'svc' and sell and status = 'live' and removed_at is null and price_cents > 0 and svc_kind = 'fijo' order by items.id limit 1`, [HOG])).id;
      const suelto = (await v1(`select id::text from items where business_id = $1 and module = 'svc' and sell and status = 'live' and removed_at is null and price_cents > 0 and svc_kind = 'fijo' and id <> $2 order by items.id limit 1`, [HOG, viejo])).id;
      await q(`update items set subcategory_id = $2, created_at = now() - interval '30 days' where id = $1`, [viejo, subs[0]]); await q(`update items set created_at = now() - interval '30 days' where id = $1`, [suelto]);
      const nuevo = async (sub) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, subcategory_id) values ($1, 'svc', '{"es":"Nuevo","en":"New"}', 5000, 'fijo', 60, true, $2) returning id::text`, [HOG, sub])).id;
      const nSub = await nuevo(subs[0]), nLibre = await nuevo(null), ver = async (id) => (await v1(`select (${VP.SERVICIO_VIVO('i')}) as v from items i where i.id = $1`, [id])).v;
      const pone = (s) => q(`insert into subcategory_controls (subcategory_id, control, license_need) select u.id, 'permiso', $2 from unnest($1::text[]) u(id) on conflict (subcategory_id) do update set control = 'permiso', license_need = excluded.license_need, reason = null`, [s, CLASE]);
      // Con la categoría apagada (una carga la trae así) el control no actúa todavía: ni la regla ni la lista, y sin fecha.
      const enc = (v) => q(`update categories set catalog_on = $1 where id = 'NEG-HOGAR'`, [v]), en = async () => (await v1(`select coalesce(to_jsonb(control_at)#>>'{}', '') as a from subcategory_controls where subcategory_id = $1`, [subs[0]]))?.a ?? '';
      await enc(false); await pone([subs[0]]);
      ok(await ver(nSub) && await ver(viejo) && (await en()) === '' && !(await v1(`select $1 = any (subcategorias_en_permiso()) as v`, [subs[0]])).v, 'apagada la categoría: lo nuevo sale como hoy y el control todavía no tiene fecha');
      const pub = (id, min) => q(`update items set created_at = now() + make_interval(mins => $2) where id = $1`, [id, min]);
      await pub(nSub, -1); await enc(true); const a1 = await en();
      ok(a1 !== '' && await ver(nSub) && await ver(viejo), 'al encenderla por primera vez, la base pone la fecha y lo publicado antes sigue');
      await pub(nSub, 1); ok(!(await ver(nSub)), 'lo nuevo desde ese momento pide el permiso');
      // Apagar y encender no exime: la transacción de la prueba tiene un solo reloj, así que la fecha se atrasa un día (sin su disparador) para ver que no se mueve.
      await q(`alter table subcategory_controls disable trigger subcategory_controls_fecha`); await q(`update subcategory_controls set control_at = control_at - interval '1 day' where subcategory_id = $1`, [subs[0]]); await q(`alter table subcategory_controls enable trigger subcategory_controls_fecha`);
      const a2 = await en(); await pub(nSub, -60);
      ok(!(await ver(nSub)), 'publicado sin permiso con el control puesto: no sale');
      await enc(false); ok(await ver(nSub), 'apagada otra vez, sale como hoy'); await enc(true);
      ok((await en()) === a2 && a2 !== a1 && !(await ver(nSub)), 'y al volver a encenderla no queda dado por bueno: la fecha es la de la primera vez');
      await q(`update subcategory_controls set control_at = now() + interval '1 day' where subcategory_id = $1`, [subs[0]]); ok((await en()) === a2, 'nadie escribe esa fecha');
      // Moverla a una categoría encendida también la empieza.
      await enc(false); await q(`delete from subcategory_controls where subcategory_id = $1`, [subs[0]]); ok((await en()) === '', 'volver a normal la borra'); await pone([subs[0]]); await enc(true);
      await pub(nSub, 1);
      ok(await ver(viejo) && await ver(suelto), 'poner una subcategoría en permiso no oculta nada de lo ya publicado');
      ok(!(await ver(nSub)) && await ver(nLibre), 'lo nuevo de ella sí lo pide; lo que no tiene subcategoría, no mientras el negocio tenga otra sin control');
      await pone(subs);
      ok(!(await ver(nLibre)) && await ver(suelto), 'con TODAS sus subcategorías en permiso, lo nuevo sin subcategoría también lo pide; lo de antes sigue');
      await licencia(HOG); ok(await ver(nSub) && await ver(nLibre), 'con la licencia, todo sale');
      await q(`update licenses set status = 'expired' where business_id = $1 and kind = $2`, [HOG, KIND]);
      await q(`update subcategory_controls set control_grace_until = now() - interval '1 minute' where subcategory_id = any($1::text[])`, [subs]);
      ok(!(await ver(viejo)) && !(await ver(suelto)), 'pasado el plazo que se ponga, lo de antes también lo pide');
    });
    /* ── P2 · Fusionar y separar no quitan el permiso (subFusionar y subSeparar reales, y la base sola) ── */
    await deshecho(async () => {
      const [A, B] = (await q(`select s.id from subcategories s join subcategory_profiles p on p.subcategory_id = s.id where s.category_id = 'NEG-HOGAR' and s.status = 'on' order by s.sort, s.id limit 2`)).rows.map((x) => x.id);
      let lengua = 'es'; const AC = cargarApp('apps/web/app/admin/acciones-catalogo.ts', { ...st, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/idioma.ts': { idioma: async () => lengua }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: yo }) },
        'apps/web/lib/admin.ts': { staff: async () => ({ id: yo, puede: (_m, a) => a === 'editar' || a === 'ver' }), auditar: async () => undefined } });
      await q(`update categories set catalog_on = true where id = 'NEG-HOGAR'`); await q(`update subcategories set business_type = (select business_type from subcategories where id = $2) where id = $1`, [B, A]);
      const it = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, subcategory_id, created_at) values ($1, 'svc', '{"es":"Con permiso","en":"With permit"}', 5000, 'fijo', 60, true, $2, now() + interval '1 minute') returning id::text`, [HOG, A])).id;
      const VP = cargar('apps/web/lib/visible-publico.ts'), sale = async () => (await v1(`select (${VP.SERVICIO_VIVO('i')}) as v from items i where i.id = $1`, [it])).v, en = async () => (await v1(`select subcategory_id as s from items where id = $1`, [it])).s;
      const pon = (s, need) => (need ? q(`insert into subcategory_controls (subcategory_id, control, license_need) select u.id, 'permiso', $2 from unnest($1::text[]) u(id) on conflict (subcategory_id) do update set control = 'permiso', license_need = excluded.license_need, reason = null`, [[s], need]) : q(`delete from subcategory_controls where subcategory_id = $1`, [s]));
      const atrasa = async (s, dias) => { await q(`alter table subcategory_controls disable trigger subcategory_controls_fecha`); await q(`update subcategory_controls set control_at = now() - make_interval(days => $2) where subcategory_id = $1`, [s, dias]); await q(`alter table subcategory_controls enable trigger subcategory_controls_fecha`); };
      await pon(A, CLASE); ok(!(await sale()), 'en su subcategoría, sin licencia, no sale');
      let r = await AC.subFusionar(A, B, 'Prueba'); ok(!r.ok && /No se fusiona: .* pide un permiso y .* no pide el mismo/.test(r.mensaje) && (await en()) === A && !(await sale()), `fusionarla en una normal se rechaza y nada se mueve (${r.mensaje})`);
      lengua = 'en'; r = await AC.subFusionar(A, B, 'Prueba'); ok(!r.ok && /^They can’t be merged: .* needs a permit/.test(r.mensaje), `y en inglés (${r.mensaje})`); lengua = 'es';
      ok(/subcategory_merges_control\|23514/.test(await cod(`select catalogo_fusionar($1, $2, $3::uuid, 'Prueba')`, [A, B, yo])), 'la rechaza la base, no solo la pantalla');
      await pon(B, 'pesticida_prueba'); r = await AC.subFusionar(A, B, 'Prueba'); ok(!r.ok && /no pide el mismo/.test(r.mensaje), 'con otro permiso, tampoco');
      await q(`update categories set catalog_on = false where id = 'NEG-HOGAR'`); await pon(B, null); r = await AC.subFusionar(A, B, 'Prueba'); ok(!r.ok && /no pide el mismo/.test(r.mensaje), 'con la categoría apagada tampoco: el permiso volvería a faltar al encenderla'); await q(`update categories set catalog_on = true where id = 'NEG-HOGAR'`);
      await pon(B, CLASE); await atrasa(A, 2); r = await AC.subFusionar(A, B, 'Prueba'); ok(!r.ok && /desde antes o con menos plazo/.test(r.mensaje), `en una que lo pide desde después, tampoco: daría por bueno lo publicado entre medias (${r.mensaje})`);
      await atrasa(B, 2); await q(`update subcategory_controls set control_grace_until = now() + interval '1 day' where subcategory_id = $1`, [A]); r = await AC.subFusionar(A, B, 'Prueba'); ok(!r.ok && /desde antes o con menos plazo/.test(r.mensaje), 'ni en una con más plazo');
      await q(`update subcategory_controls set control_grace_until = null where subcategory_id = $1`, [A]); r = await AC.subFusionar(A, B, 'Prueba'); ok(r.ok && (await en()) === B && !(await sale()), 'en una con el mismo permiso sí, y sigue sin salir');
      r = await AC.subSeparar(A, 'Prueba'); ok(r.ok && (await en()) === A && !(await sale()), 'y separarla la deja igual');
      // Separar: la que lo recibió pasó a pedir permiso después de fusionar.
      await pon(A, null); await pon(B, null); r = await AC.subFusionar(A, B, 'Prueba'); ok(r.ok && await sale(), 'dos normales se fusionan como siempre');
      await pon(B, CLASE); await atrasa(B, 2); ok(!(await sale()), 'el permiso puesto después alcanza lo fusionado');
      r = await AC.subSeparar(A, 'Prueba'); ok(!r.ok && /No se separa: .* después de fusionarlas/.test(r.mensaje) && (await en()) === B && !(await sale()), `separar no lo quita (${r.mensaje})`);
      await pon(A, CLASE); await atrasa(A, 2); r = await AC.subSeparar(A, 'Prueba'); ok(r.ok && !(await sale()), 'con el mismo permiso en la otra, se separa y sigue sin salir');
      // Una normal que se fusionó en otra que YA lo pedía: separar solo deshace.
      await pon(A, null); r = await AC.subFusionar(A, B, 'Prueba'); ok(r.ok && !(await sale()), 'una normal fusionada en una con permiso lo pide'); r = await AC.subSeparar(A, 'Prueba'); ok(r.ok && await sale(), 'y separarla la deja como estaba');
      ok(/no se mueve de categor/.test(await conSp(() => C.query(`update subcategories set category_id = 'NEG-AUTO' where id = $1`, [B])).then(() => 'pasó', (e) => e.message)), 'una subcategoría con perfil (y su permiso) no se mueve a otra categoría');
    });

    /* ── Los negocios en permiso, una vez por consulta: el mismo resultado, fila a fila ── */
    await deshecho(async () => {
      const VP = cargar('apps/web/lib/visible-publico.ts'), nuevo = VP.CONTROL_OK('i'), viejo = nuevo.replace("i.business_id <> all ((select negocios_en_permiso())::text[])", 'not negocio_en_permiso(i.business_id)');
      ok(nuevo !== viejo, 'la regla de antes, para comparar');
      const compara = async () => v1(`select count(*)::int as n, count(*) filter (where (${nuevo}) is distinct from (${viejo}))::int as distintos, count(*) filter (where not (${nuevo}))::int as fuera from items i`);
      const lista = async () => v1(`select count(*) filter (where negocio_en_permiso(b.id))::int as n, count(*) filter (where negocio_en_permiso(b.id) is distinct from (b.id = any (negocios_en_permiso())))::int as distintos from businesses b`);
      const a = await compara(); ok(a.distintos === 0, `sin subcategorías en permiso: ${a.n} artículos, 0 distintos`);
      // La mitad de las subcategorías con perfil de dos categorías, y negocios con todas, algunas o ninguna en permiso; lo suyo sin subcategoría, nuevo.
      await q(`update categories set catalog_on = true where id in ('NEG-HOGAR', 'NEG-AUTO')`);
      const S = (await q(`select p.subcategory_id as s from subcategory_profiles p join subcategories s on s.id = p.subcategory_id where s.category_id in ('NEG-HOGAR', 'NEG-AUTO') order by 1`)).rows.map((x) => x.s), P = S.filter((_, k) => k % 2 === 0), N = S.filter((_, k) => k % 2 === 1);
      await q(`insert into subcategory_controls (subcategory_id, control, license_need) select u.id, 'permiso', $2 from unnest($1::text[]) u(id) on conflict (subcategory_id) do update set control = 'permiso', license_need = excluded.license_need, reason = null`, [P, CLASE]);
      await q(`update subcategory_controls set control = 'abogado', license_need = null, reason = '{"es":"Prueba","en":"Test"}' where subcategory_id = $1`, [P[1]]); // C-0a: también con una que revisa un abogado
      await q(`with b as (select id, row_number() over (order by id) as k from businesses) update businesses x set subcategory_ids = case b.k % 4 when 0 then array[$1, $2] when 1 then array[$1, $3] when 2 then array[$3] else '{}' end from b where b.id = x.id`, [P[0], P[1], N[0]]);
      await q(`update items set created_at = now() + interval '1 minute' where id % 2 = 0`);
      const l = await lista(), c = await compara(); ok(l.n > 0 && l.distintos === 0, `la lista son los mismos ${l.n} negocios`); ok(c.distintos === 0 && c.fuera > 0, `${c.n} artículos, ${c.fuera} fuera, 0 distintos`);
      const plan = (await q(`explain select i.id from items i where ${nuevo}`)).rows.map((x) => x['QUERY PLAN']).join('\n');
      ok(!/negocio_en_permiso\(/.test(plan) && (plan.match(/InitPlan/g) ?? []).length >= 3, 'y las tres listas se leen una vez por consulta');
    });

    /* ── Los avisos a quien sigue el negocio ── */
    await deshecho(async () => {
      const mandados = [], AV = { avisarMuchos: async (ids, tpl, v, o) => { mandados.push({ n: ids.length, tpl, t: v.es.titulo, id: o.ref[1] }); } }, ST2 = { 'apps/web/lib/db.ts': { ...DB, txAuditada: (al, f) => conSp(async () => { const r = await f(C); if (r.ok && al) await al(C, r); return r; }) } }, NV = cargarApp('apps/web/lib/novedades.ts', { ...ST2, 'apps/web/lib/avisos.ts': AV }), HY = cargarApp('apps/web/lib/hoy.ts', { ...ST2, 'apps/web/lib/avisos.ts': AV });
      const p = await v1(`select p.id::text, p.business_id as b, p.item_id::text as item from business_posts p where p.item_id is not null and post_en_vivo(p) order by p.id limit 1`);
      await q(`update business_posts set hoy_avisado_at = now()`); await q(`update business_posts set hoy_avisado_at = null, hoy_off_at = null, followers_notified_at = null, publish_at = now() - interval '1 hour', ends_at = now() + interval '1 day' where id = $1`, [p.id]);
      await q(`insert into follows (follower_user_id, target_kind, target_id) select $1::uuid, 'business', $2 where not exists (select 1 from follows where follower_user_id = $1::uuid and target_kind = 'business' and target_id = $2 and ended_at is null)`, [cliente, p.b]);
      ok((await v1(`select post_en_hoy(p) as v from business_posts p where id = $1`, [p.id])).v, 'una oferta ligada a un artículo, en Hoy');
      await q(`update items set template_id = $2 where id = $1`, [p.item, TP.id]);
      await HY.avisarHoyGuardados(); const r = await NV.avisarSeguidores(p.b, p.id, yo);
      ok(mandados.length === 0 && !r.ok && /ya está en vivo/.test(r.msg.es), `sin su permiso, ni «Hoy» ni el aviso del dueño la nombran (${r.msg?.es})`);
      await q(`update notifications set created_at = now() - interval '2 days' where tpl in ('sal_oferta', 'del_oferta', 'nov_oferta_seguidores') and created_at > now() - interval '2 days'`); await q(`update business_posts set followers_notified_at = null where business_id = $1`, [p.b]); // lo que otra prueba avisó hoy (una oferta al día por persona) no decide esta; todo se deshace
      await licencia(p.b); await HY.avisarHoyGuardados(); const s = await NV.avisarSeguidores(p.b, p.id, yo);
      ok(s.ok && mandados.length === 2 && mandados.every((x) => x.id === p.id && x.n >= 1), 'con su licencia, los dos salen una vez');
    });
    console.log('CONTROL-PERMISOS-BASE en verde');
  } finally { await C.query('rollback').catch(() => undefined); await C.end(); }
})().catch((e) => { console.error(e); process.exit(1); });
