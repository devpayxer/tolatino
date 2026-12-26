// 24 dic (Seguridad · S-91) · Cada servicio dice de qué especialidad es, en un negocio con alguna especialidad con control. Con el SERVIDOR real y el rol de la app en la base:
//   A. La base, en una transacción que se deshace, en Belleza, Hogar, Doctores y Profesionales:
//      1. nuevo, vuelto a mostrar y recuperado sin especialidad: guardado sin salir; escogida, sale (con control, si su licencia vale); la de su plantilla y la única se ponen solas;
//      2. lo ya publicado: su plazo (un segundo antes y justo vencido), el de Configuración, un aviso por negocio, lo reservado sigue; con todas en permiso, sin plazo nuevo;
//      3. el negocio deja una especialidad: mismo plazo, y quitar y volver a poner no lo reinicia; la puesta no se cambia;
//      4. el alta no le escoge la especialidad a lo que el dueño escribe; platos, productos y anuncios siguen igual.
//   B. La pantalla, teléfono y computadora: guardar pregunta, escoger publica, «Lo que falta», dos pestañas a la vez y la ficha del equipo.
// Guardián: especialidadAntesDePublicar. Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/especialidad-publicar.cjs (con el servidor; SOLO=base, sin él)
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
let bien = 0; const ok = (c, m, d) => { if (!c) throw new Error(`ASSERT ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)}`); bien++; console.log('  ✓', m); };
const RUN = randomBytes(3).toString('hex');

async function base() {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0;
  const conSp = async (f) => { const s = `ep_${++n}`; await C.query(`savepoint ${s}`); try { const r = await f(); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  const deshecho = async (f) => { const s = `ez_${++n}`; await C.query(`savepoint ${s}`); try { return await f(); } finally { await C.query(`rollback to savepoint ${s}`); } };
  const q = (t, p) => conSp(() => C.query(t, p)), v1 = async (t, p) => (await q(t, p)).rows[0];
  // El servidor escribe como tolatino_app (sin ser dueño de las tablas): la base exige de verdad.
  const app = (f) => conSp(async () => { await C.query('set local session authorization tolatino_app'); try { return await f(); } finally { await C.query('reset session authorization').catch(() => undefined); } });
  const conexion = () => { const P = []; return { release() {}, query: async (t, p) => { const k = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (k === 'begin') { const s = `ec_${++n}`; P.push(s); return C.query(`savepoint ${s}`); } if (k === 'commit') return C.query(`release savepoint ${P.pop()}`); if (k === 'rollback') return P.length ? C.query(`rollback to savepoint ${P.pop()}`) : { rows: [] };
    return C.query(t, p); } }; };
  const DB = { db: () => ({ query: (t, p) => C.query(t, p), connect: async () => conexion() }), tx: (f) => conSp(() => f(C)), txAuditada: (al, f) => conSp(async () => { const r = await f(C); if (r.ok && al) await al(C, r); return r; }) };
  let NEG = '', CAT = ''; const avisos = [];
  const st = { 'apps/web/lib/db.ts': DB, 'next/cache': { revalidatePath() {}, revalidateTag() {} } }, YA = new Map();
  const L = (f) => { if (!YA.has(f)) YA.set(f, cargarApp(`apps/web/lib/${f}.ts`, st)); return YA.get(f); };
  try {
    await C.query('begin');
    const [yo, cliente] = (await q(`select id::text from users order by users.created_at, users.id limit 2`)).rows.map((x) => x.id);
    const com = { ...st, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: yo }), usuarioActual: async () => ({ id: yo }) },
      'apps/web/lib/panel.ts': { accesoPanel: async () => ({ negocio: { id: NEG, city_id: 'hzl', category_id: CAT }, yo: { id: yo }, partes: ['all'] }) },
      'apps/web/lib/avisos.ts': { avisar: async () => true, avisarNegocio: async (b, k, v, o) => { avisos.push({ b, k, v, o }); return true; } } };
    const AS = cargarApp('apps/web/app/panel/acciones-servicios.ts', com), AO = cargarApp('apps/web/app/panel/acciones-oficios.ts', com), ES = cargarApp('apps/web/lib/especialidad-servicio.ts', com);
    const CO = L('visible-publico').CONTROL_OK('i');
    const K = await v1(`select r.license_class as clase, r.kind from license_rules r join license_kinds k on k.key = r.kind where r.status = 'on' and not k.alcohol and not k.local_issuer and not r.persona_basta and r.scope = 'PA' and r.license_class <> 'licor' order by 1, 2 limit 1`);
    ok(!!K, `hay un permiso de Pennsylvania para la prueba (${K?.clase})`);
    /* Un negocio nuevo con tres especialidades de su categoría: la primera pide permiso. */
    const arma = async (cat, control = 1) => {
      CAT = cat; NEG = `esp-${RUN}-${++n}`;
      await q(`update categories set catalog_on = true where id = $1`, [cat]);
      const S = (await q(`select s.id from subcategorias_vivas s left join subcategory_profiles p on p.subcategory_id = s.id where s.category_id = $1 order by p.subcategory_id is null, s.sort, s.id limit 3`, [cat])).rows.map((x) => x.id);
      await q(`delete from subcategory_controls where subcategory_id = any ($1::text[])`, [S]);
      for (const s of S.slice(0, control)) await q(`insert into subcategory_controls (subcategory_id, control, license_need) values ($1, 'permiso', $2)`, [s, K.clase]);
      await q(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, origin, operation, address, geo, filter_values, modules_on, category_attrs, is_demo, owner_user_id, svc_model)
        select $1, 'hzl', $4, $2, 'Especialidad Prueba', 'active', 'self', 'local', address, geo, '{}', array['svc','citas','staff'], '{}'::jsonb, false, $3, 'emp' from businesses where city_id = 'hzl' and address is not null and geo is not null order by businesses.id limit 1`, [NEG, S, yo, cat]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do nothing`, [NEG]);
      await q(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["08:00","20:00"]]'::jsonb from generate_series(0, 6) d`, [NEG]);
      await q(`insert into business_members (business_id, user_id, kind, display_name, status, show_on_page, takes_bookings, panel_access, sort, same_as_business_hours) values ($1, $2, 'owner', 'Rosa Prueba', 'active', true, true, '{all}', 0, true)`, [NEG, yo]);
      const sec = (await v1(`insert into item_sections (business_id, module, name, sort) values ($1, 'svc', '{"es":"Prueba","en":"Test"}', 0) returning id::text`, [NEG])).id;
      return { S, sec, kinds: Object.fromEntries((await q(`select subcategory_id as s, kinds from subcategory_profiles where subcategory_id = any ($1::text[])`, [S])).rows.map((x) => [x.s, x.kinds])) };
    };
    const oficio = () => CAT === 'NEG-HOGAR', forma = () => (CAT === 'NEG-SALUD' ? { k: 'proc', a: {} } : CAT === 'NEG-PRO' ? { k: 'fijo', a: {} } : {});
    const guarda = (T, id = 'new', o = {}) => app(() => oficio()
      ? AO.oficioGuardar(NEG, id, { name: 'Servicio a mano', en: '', desc: '', descEn: '', sec: T.sec, newSec: '', k: 'fijo', cents: 5000, dur: 60, a: {}, foto: null, visible: true, subcategory_id: null, template_id: null, ...o })
      : AS.servicioGuardar(NEG, id, { name: 'Servicio a mano', en: '', desc: '', descEn: '', sec: T.sec, newSec: '', price: 50, desde: false, dur: 60, buf: 0, foto: null, visible: true, extra: false, hacen: {}, opts: [], ...forma(), ...o }));
    const fila = (id) => v1(`select sell, subcategory_id as sub, falta_especialidad_at as falta, falta_especialidad as pend, i.sell and ${CO} as sale from items i where i.id = $1::bigint`, [id]);
    const escoge = (id, sub, pub = false) => app(() => AS.servicioEspecialidad(NEG, id, sub, pub));
    // Lo que ya estaba publicado cuando llegó la regla: lo escribe el dueño de la base.
    const viejo = async (sub = null, o = {}) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, subcategory_id, created_at, section_id) values ($1, $2, '{"es":"De antes","en":"Before"}', 5000, $3, 60, true, $4, now() + interval '1 second', $5) returning id::text`, [NEG, o.mod ?? 'svc', o.k ?? 'fijo', sub, o.sec ?? null])).id;
    const desde = (id, t) => q(`update items set falta_especialidad = true, falta_especialidad_at = now() - make_interval(days => $2) + make_interval(secs => $3) where id = $1::bigint`, [id, t.dias, t.seg ?? 0]);
    const subs = (L2) => app(() => C.query(`update businesses set subcategory_ids = $2 where id = $1`, [NEG, L2]));
    const licencia = async (vence) => (await q(`update licenses set status = 'withdrawn' where business_id = $1 and kind = $2`, [NEG, K.kind]), await v1(`insert into licenses (business_id, city_id, kind, title, status, source, number, expires_on, checked_at, verified_at, next_review)
      values ($1, 'hzl', $2, '{"es":"L","en":"L"}', 'valid', 'panel', 'X-91', fecha_en_ciudad('hzl', now()) + $3::int, now(), now(), current_date + 80) returning id::text`, [NEG, K.kind, vence])).id;

    for (const cat of ['NEG-BELL', 'NEG-HOGAR', 'NEG-SALUD', 'NEG-PRO']) await deshecho(async () => {
      console.log(`A · ${cat}`);
      const T = await arma(cat), [CTL, N1, N2] = T.S;
      ok((await v1(`select current_user as u`)).u !== 'tolatino_app' && (await app(async () => (await C.query(`select current_user as u`)).rows[0].u)) === 'tolatino_app', 'las acciones escriben con el rol de la app');
      let r = await guarda(T); const a = r.id; let f = await fila(a);
      ok(r.ok && r.escoger === a && /falta su especialidad/.test(r.aviso.es) && !f.sell && !f.sub, '1 · uno nuevo sin especialidad queda guardado sin salir y se pide escogerla', [r, f]);
      r = await app(() => AS.servicioVisible(NEG, a, true)); ok(r.ok && r.escoger === a && !(await fila(a)).sell, '1 · «mostrar» tampoco lo publica: la pide');
      r = await guarda(T, a); ok(r.escoger === a && !(await fila(a)).sell, '1 · ni guardarlo otra vez como visible');
      r = await escoge(a, 'NEG-AUTO-01'); ok(!r.ok && !(await fila(a)).sub, '1 · una que no es del negocio no entra', r);
      r = await escoge(a, N1, true); f = await fila(a); ok(r.ok && f.sell && f.sub === N1 && f.sale, '1 · escogida una sin control, sale', [r, f]);
      r = await escoge(a, N2); ok(!r.ok && /ya tiene su especialidad/.test(r.mensaje.es) && (await fila(a)).sub === N1, '3 · la puesta no se cambia mientras sea del negocio');
      const b = (await guarda(T)).id; r = await escoge(b, CTL, true); f = await fila(b); ok(r.ok && f.sell && !f.sale, '1 · escogida una con control y sin licencia: no sale (manda permiso_vigente)', [r, f]);
      const lic = await licencia(5); ok((await fila(b)).sale, '1 · con su licencia vigente, sale');
      await q(`update licenses set expires_on = fecha_en_ciudad('hzl', now()) - 1, checked_at = now() + interval '1 second' where id = $1::bigint`, [lic]); ok(!(await fila(b)).sale, '1 · con la licencia vencida, deja de salir');
      await app(() => AS.servicioQuitar(NEG, a)); await q(`update items set subcategory_id = null where id = $1::bigint`, [a]); await app(() => C.query(`update items set removed_at = null where id = $1::bigint`, [a])); ok(!(await fila(a)).sell, '1 · recuperado sin especialidad, no sale');
      const copia = await app(async () => (await C.query(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell) select business_id, module, name, price_cents, svc_kind, duration_min, true from items where id = $1::bigint returning id::text`, [a])).rows[0].id); ok(!(await fila(copia)).sell, '4 · ni copiado directo en la base');
      const tpl = await v1(`select id::text, subcategory_id as s from service_templates where subcategory_id = $1 and module = 'svc' and status = 'on' order by sort, service_templates.id limit 1`, [N1]);
      if (tpl) { const t = await app(async () => (await C.query(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, template_id) values ($1, 'svc', '{"es":"De plantilla","en":"Template"}', 5000, 'fijo', 60, true, $2) returning id::text`, [NEG, tpl.id])).rows[0].id); f = await fila(t); ok(f.sell && f.sub === N1, '1 · el que sale de una plantilla trae la suya: no se pregunta', f); }
      else console.log('  · sin plantilla en', N1);
      await deshecho(async () => { await subs([CTL]); const u = (await guarda(T)).id; f = await fila(u); ok(f.sell && f.sub === CTL, '1 · con una sola especialidad se pone sola', f); });
      await deshecho(async () => { await q(`delete from subcategory_controls where subcategory_id = $1`, [CTL]); r = await guarda(T); f = await fila(r.id); ok(!r.escoger && f.sell && !f.sub, '1 · sin ninguna especialidad con control, nada cambia'); });
      const todas = cat === 'NEG-PRO'; // en Profesionales basta una con control para que lo escrito a mano pida el permiso
      await deshecho(async () => {
        const v = await viejo(); avisos.length = 0; await app(() => ES.barrerEspecialidades()); f = await fila(v);
        if (todas) { ok(!f.falta && !f.sale && !avisos.some((x) => x.b === NEG), '2 · Profesionales: lo publicado sin especialidad sigue pidiendo el permiso, sin plazo ni aviso nuevos', f);
          await licencia(5); ok((await fila(v)).sale, '2 · y con su licencia sale'); return; }
        const w = await viejo(); await app(() => ES.barrerEspecialidades()); await app(() => ES.barrerEspecialidades());
        const mios = avisos.filter((x) => x.b === NEG); ok(f.falta && f.sale && mios.length === 2 && mios[0].k === 'biz_especialidad' && /^1 servicio$/.test(mios[0].v.cuantos.es), '2 · lo ya publicado sigue saliendo, empieza su plazo y se avisa una vez por lo que haya pendiente', mios);
        const P = await app(() => ES.especialidadPanel(NEG, C)); ok(P.faltan.some((x) => x.id === v && x.vence && !x.oculto) && P.opciones.map((x) => x.id).join() === T.S.join() && P.opciones[0].permiso && !P.opciones[1].permiso, '2 · el panel lo cuenta con su fecha y ofrece las suyas');
        ok((await app(() => ES.especialidadAdmin(NEG)))?.n >= 2, '2 · el equipo lo ve en su ficha');
        await desde(v, { dias: 30, seg: 1 }); ok((await fila(v)).sale, '2 · un segundo antes de terminar el plazo, sale');
        const o = await v1(`insert into operations (number, kind, status, user_id, business_id, city_id, total_cents, pay_mode, client_key, service_fee_cents, small_order_fee_cents, details, scheduled_at) values ($1, 'appointment', 'confirmed', $2, $3, 'hzl', 5000, 'none', gen_random_uuid(), 0, 0, jsonb_build_object('svcId', $4::text), now() + interval '2 days') returning id::text`, [`C-${RUN}${n}`, cliente, NEG, v]);
        await desde(v, { dias: 30 }); ok(!(await fila(v)).sale && (await fila(v)).sell, '2 · justo vencido deja de salir (sin apagarlo)');
        await app(() => ES.barrerEspecialidades()); const DLO = L('visible-publico').DE_LA_OPERACION('i', '$2'); ok((await v1(`select status from operations where id = $1::bigint`, [o.id])).status === 'confirmed' && !!(await v1(`select 1 as x from items i where i.id = $1::bigint and ${DLO}`, [v, o.id])), '2 · lo ya reservado sigue confirmado y su servicio se puede leer');
        ok(!(await app(async () => (await C.query(`select novedad_permitida($1::bigint) as x`, [v])).rows[0].x)), '2 · su oferta tampoco sale');
        await deshecho(async () => { await q(`insert into platform_config (key, value) values ('especialidad_plazo_dias', '45') on conflict (key) do update set value = excluded.value`); ok((await fila(v)).sale, '2 · con 45 días en Configuración, todavía sale'); });
        r = await guarda(T, v); ok(!(await fila(v)).sale, '2 · guardarlo vencido no lo devuelve a la página');
        r = await escoge(v, N1); f = await fila(v); ok(r.ok && f.sale && !f.pend && f.falta, '2 · al escogerla vuelve a salir sin más pasos, y buscarlo ya no pregunta por su plazo', [r, f]);
        await deshecho(async () => { for (const s of [N1, N2]) await q(`insert into subcategory_controls (subcategory_id, control, license_need) values ($1, 'permiso', $2)`, [s, K.clase]); await desde(w, { dias: 90 });
          ok(!(await fila(w)).sale, '2 · con todas en permiso y sin licencia: lo de siempre, no sale'); await licencia(5); ok((await fila(w)).sale, '2 · y con su licencia sale, sin plazo'); ok(!(await app(() => ES.especialidadAdmin(NEG))), '2 · y no cuenta como pendiente con plazo'); });
      });
      await deshecho(async () => { // la que tenía pide permiso y el negocio ya no la tiene: no se pasa a otra, ni a mano ni sola
        const v = await viejo(CTL), t = tpl ? await viejo(CTL, { k: 'fijo' }) : null; await subs([N1, N2]);
        await q(`insert into subcategory_controls (subcategory_id, control, license_need) values ($1, 'permiso', $2)`, [N2, K.clase]);
        r = await escoge(v, N1, true); f = await fila(v); ok(!r.ok && /no se pasa a otra/.test(r.mensaje.es) && f.sub === CTL && !f.sale, '3 · la que pide permiso, sin él, no se cambia por una sin control', [r, f]);
        const directo = await app(() => C.query(`update items set subcategory_id = $2 where id = $1::bigint`, [v, N1])).then(() => 'pasó', (e) => e.hint); ok(directo === 'origen_fijo', '3 · tampoco directo en la base', directo);
        const P = (await app(() => ES.especialidadPanel(NEG, C))).faltan.find((x) => x.id === v); ok(P?.fija?.es && !P.vence, '3 · el panel dice de cuál era', P);
        if (t) { await q(`update items set template_id = $2 where id = $1::bigint`, [t, tpl.id]); await app(() => AS.servicioVisible(NEG, t, false)); r = await app(() => AS.servicioVisible(NEG, t, true)); f = await fila(t); ok(r.escoger === t && f.sub === CTL && !f.sell, '3 · ni sola por su plantilla', [r, f]); }
        await deshecho(async () => { await subs([N2]); await app(() => AS.servicioVisible(NEG, v, false)); await app(() => AS.servicioVisible(NEG, v, true)); f = await fila(v); ok(f.sub === CTL && !f.sale, '3 · ni sola cuando queda una', f); });
        await deshecho(async () => { await q(`update subcategory_controls set control = 'abogado', license_need = null, reason = jsonb_build_object('es', 'Prueba', 'en', 'Test') where subcategory_id = $1`, [CTL]); const w = await viejo(CTL); r = await escoge(w, N1, true); const R = (await app(() => ES.especialidadPanel(NEG, C))).faltan.find((x) => x.id === w);
          ok(!r.ok && (await fila(w)).sub === CTL && /en revisión/.test(r.mensaje.es) && /ninguna licencia/.test(r.mensaje.es) && !/verificado/.test(r.mensaje.es) && R.revision && !R.pide, '3 · ni la que está en revisión, y no le promete que una licencia la abra', [r, R]); });
        r = await escoge(v, N1); ok(/Con ese permiso verificado/.test(r.mensaje.es) && !P.revision && P.pide?.es, '3 · le dice qué permiso le abre la puerta', [r, P]);
        await licencia(5); r = await escoge(v, N1, true); f = await fila(v); ok(r.ok && f.sub === N1 && f.sale, '3 · con el permiso vigente, sí', [r, f]);
      });
      await deshecho(async () => { // un servicio de otro negocio no se pregunta ni se contesta
        const mio = NEG, x = (await guarda(T)).id; ok(await ES.faltaEscoger(C, mio, x) && !(await ES.faltaEscoger(C, 'barberia-el-primo', x)), '1 · faltaEscoger solo mira los del negocio');
        NEG = 'barberia-el-primo'; try { const z = await app(() => AS.servicioVisible(NEG, x, true)); ok(!z.escoger && !(await fila(x)).sell, '1 · «mostrar» con el id de otro negocio no lo toca ni pide nada de él', z); } finally { NEG = mio; }
      });
      await deshecho(async () => { // Fusionar especialidades no cambia el destino ni le quita el control a lo que el negocio ya no tiene
        const E = (await v1(`select s.id from subcategorias_vivas s where s.category_id = $1 and s.id <> all ($2::text[]) order by s.sort desc, s.id limit 1`, [cat, T.S])).id; await q(`delete from subcategory_controls where subcategory_id = $1`, [E]);
        const funde = (a1, b1) => app(() => C.query(`select catalogo_fusionar($1, $2, $3::uuid, 'Prueba')`, [a1, b1, yo])).then(() => 'pasó', (e) => e.constraint);
        await deshecho(async () => { const v = await viejo(E); await subs([CTL]); await licencia(5); const x = await funde(E, N2); f = await fila(v); ok(x === 'pasó' && f.sub === N2, '3 · fusionar deja el servicio en la especialidad que lo recibe, no en la única del negocio', [x, f]); });
        await deshecho(async () => { const v = await viejo(CTL); await subs([N1]); await q(`insert into subcategory_controls (subcategory_id, control, license_need) values ($1, 'permiso', $2)`, [N1, K.clase]); const x = await funde(CTL, E); f = await fila(v); ok(x === 'subcategory_merges_control' && f.sub === CTL && !f.sale, '3 · fusionar la que pide permiso en una que no lo pide se rechaza', [x, f]); });
        await deshecho(async () => { const v = await viejo(CTL); await subs([N1, N2]); for (const z of [N1, E]) await q(`insert into subcategory_controls (subcategory_id, control, license_need) values ($1, 'permiso', $2)`, [z, K.clase]); const x = await funde(CTL, E); f = await fila(v);
          ok(x === 'pasó' && f.sub === E && !f.sale, '3 · y en otra que pide lo mismo, sigue pidiéndolo', [x, f]); r = await escoge(v, N2, true); ok(!r.ok && !(await fila(v)).sale, '3 · y tampoco se pasa a una sin control después', r); });
      });
      if (todas) await deshecho(async () => { // sin plazo: la que el negocio dejó se oculta al momento, y el dueño se entera
        const v = await viejo(N1); ok((await fila(v)).sale, '2 · Profesionales: con su especialidad sin control, sale'); await subs([CTL, N2]); f = await fila(v); ok(!f.sale && f.sell, '2 · Profesionales: el negocio la deja y se oculta en el acto', f);
        avisos.length = 0; await app(() => ES.barrerEspecialidades()); await app(() => ES.barrerEspecialidades()); const mios = avisos.filter((x) => x.b === NEG); ok(mios.length === 1 && mios[0].k === 'biz_especialidad_fuera', '2 · Profesionales: un aviso, el de «ya no sale»', mios);
        const X = (await app(() => ES.especialidadPanel(NEG, C))).faltan.find((x) => x.id === v), D = await app(() => ES.especialidadAdmin(NEG)); ok(X.pasada && !X.vence && !X.fija && D?.fuera >= 1 && D.fuera === D.n && D.vence === null, '2 · Profesionales: el panel y el equipo lo cuentan como fuera', [X, D]);
        r = await escoge(v, N2); ok(r.ok && (await fila(v)).sale, '2 · Profesionales: escogida otra, vuelve a salir', r);
      });
      if (!todas) await deshecho(async () => { // sin dueño: no se da por avisado
        await q(`update business_members set status = 'removed' where business_id = $1`, [NEG]); const v = await viejo(); avisos.length = 0; await app(() => ES.barrerEspecialidades());
        const x = await v1(`select falta_especialidad_at as d, falta_especialidad_aviso_at as a from items where id = $1::bigint`, [v]); ok(x.d && !x.a && !avisos.some((y) => y.b === NEG), '2 · sin dueño empieza el plazo y no se da por avisado', x);
        await q(`update business_members set status = 'active' where business_id = $1`, [NEG]); await app(() => ES.barrerEspecialidades()); ok(avisos.filter((y) => y.b === NEG).length === 1, '2 · cuando lo tiene, se le avisa');
        await q(`delete from subcategory_controls where subcategory_id = $1`, [CTL]); await app(() => ES.barrerEspecialidades()); ok(!(await fila(v)).pend, '2 · si el control se quita, el barrido lo deja de contar');
      });
      if (!todas) await deshecho(async () => {
        const v = await viejo(N1); await subs([CTL, N2]); f = await fila(v); ok(f.falta && f.sale && f.sub === N1, '3 · el negocio deja esa especialidad: el servicio sigue saliendo y empieza su plazo', f);
        await desde(v, { dias: 29 }); const d0 = String((await fila(v)).falta);
        await subs([CTL, N1, N2]); ok((await fila(v)).sale, '3 · vuelve a ponerla: la suya vuelve a valer'); await subs([CTL, N2]); ok(String((await fila(v)).falta) === d0, '3 · quitarla otra vez no reinicia el plazo');
        await desde(v, { dias: 30 }); ok(!(await fila(v)).sale, '3 · vencido, no sale'); r = await escoge(v, N2); f = await fila(v); ok(r.ok && f.sub === N2 && f.sale, '3 · y se escoge otra de las suyas', [r, f]);
        const c = await viejo(CTL); await subs([N1, N2]); ok(!(await fila(c)).sale, '3 · dejar la especialidad con control no le quita su control');
      });
      await deshecho(async () => {
        for (const [mod, k] of [['menu', null], ['shop', null], ['svc', 'renta'], ['svc', 'venta']]) { const x = await app(async () => (await C.query(`insert into items (business_id, module, name, price_cents, svc_kind, sell) values ($1, $2, '{"es":"Otro","en":"Other"}', 5000, $3, true) returning id::text`, [NEG, mod, k])).rows[0].id); ok((await fila(x)).sell, `4 · ${k ?? mod} sigue igual`); }
      });
      await deshecho(async () => {
        const AC = L('onb/alta-catalogo'), antes = (await q(`select id from items where business_id = $1`, [NEG])).rows.length; const ty = await v1(`select id::text from service_templates where subcategory_id = $1 and module = 'svc' and status = 'on' order by sort, service_templates.id limit 1`, [N1]);
        await app(() => AC.altaCatalogo(C, { cat, negocio: NEG, ciudad: 'hzl', actor: yo, op: 'local', tpls: ty ? [ty.id] : [], cust: [{ n: 'Algo que escribí' }] })).catch((e) => { throw new Error(`alta: ${e.es ?? e.message}`); });
        const x = await v1(`select id::text, sell, subcategory_id as s, section_id as sec from items where business_id = $1 and name->>'es' = 'Algo que escribí'`, [NEG]); ok(!x || (!x.sell && !x.s && x.sec), `4 · el alta no le escoge la especialidad a lo que él escribe (${antes} antes)`, x);
        await subs([CTL]); await app(() => AC.altaCatalogo(C, { cat, negocio: NEG, ciudad: 'hzl', actor: yo, op: 'local', tpls: [], cust: [{ n: 'Otra cosa mía' }] })); const y = await v1(`select sell, subcategory_id as s from items where business_id = $1 and name->>'es' = 'Otra cosa mía'`, [NEG]); ok(!y || (y.s === CTL && !y.sell), '4 · con una sola, es esa', y);
      });
    });
    // El barrido busca por conjunto: su plan y su tiempo, con toda la base de prueba.
    const plan = (await q(`explain (analyze, costs off) select id from especialidades_pendientes(300) id`)).rows.map((x) => x['QUERY PLAN']), ms = Number(/Execution Time: ([\d.]+)/.exec(plan.join('\n'))[1]); ok(ms < 500, `la consulta del barrido tarda ${ms} ms`);
  } finally { await C.query('rollback').catch(() => undefined); await C.end(); }
}

async function pantalla() {
  console.log('B · La pantalla');
  const { chromium } = require('playwright'); const { entrarComo, telLibre, medios, sql } = require('../lib/negocio-nuevo.cjs');
  const B = ENT.B, OUT = process.env.CAP_DIR ? process.env.CAP_DIR + '/' : ENT.S + '/cap/', TEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, ESC = { viewport: { width: 1440, height: 900 } };
  const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' '), espera = async (p, t, ms = 20000) => { const f = Date.now() + ms; while (Date.now() < f) { if ((await texto(p)).includes(t)) return true; await p.waitForTimeout(250); } return false; };
  const quieto = async (f, v) => { let x; for (let i = 0; i < 60; i++) { x = f(); if (x === v) return x; await new Promise((r) => setTimeout(r, 250)); } return x; };
  const antes = sql(`select catalog_on from categories where id = 'NEG-BELL'`), id = `esp-${RUN}`, tel = telLibre(), br = await chromium.launch(), CTL = 'NEG-BELL-35';
  const [N1, N2] = sql(`select string_agg(id, ',') from (select s.id from subcategorias_vivas s where s.category_id = 'NEG-BELL' and not exists (select 1 from subcategory_controls k where k.subcategory_id = s.id) order by s.sort, s.id limit 2) z`).split(','), nom = (s) => sql(`select name->>'es' from subcategories where id = '${s}'`);
  try {
    sql(`update categories set catalog_on = true where id = 'NEG-BELL'`);
    const c1 = await br.newContext(TEL); await medios(c1); const p = await c1.newPage(); p.setDefaultTimeout(20000); await entrarComo(p, tel, { nombre: 'Rosa', apellido: 'Prueba' });
    const u = sql(`select id from users where phone = '+1${tel}'`);
    sql(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, origin, operation, address, geo, filter_values, modules_on, category_attrs, is_demo, owner_user_id, svc_model) select '${id}', 'hzl', 'NEG-BELL', array['${CTL}','${N1}','${N2}'], 'Salon Especialidad', 'active', 'self', 'local', address, geo, '{}', array['svc','citas','staff'], '{}'::jsonb, false, '${u}', 'emp' from businesses where id = 'barberia-el-primo'`);
    sql(`insert into business_stats_cache (business_id, plan) values ('${id}', 'pro') on conflict (business_id) do nothing`);
    sql(`insert into business_members (business_id, user_id, kind, display_name, status, show_on_page, takes_bookings, panel_access, sort, same_as_business_hours) values ('${id}', '${u}', 'owner', 'Rosa Prueba', 'active', true, true, '{all}', 0, true)`);
    const sec = sql(`insert into item_sections (business_id, module, name, sort) values ('${id}', 'svc', '{"es":"Servicios","en":"Services"}', 0) returning id`).split('\n')[0];
    const pon = (es, vende) => sql(`insert into items (business_id, module, section_id, name, price_cents, svc_kind, duration_min, sell) values ('${id}', 'svc', ${sec}, '{"es":"${es}","en":"${es} en"}', 4000, 'fijo', 30, ${vende}) returning id`).split('\n')[0];
    const viejo = pon('Peinado de antes', true); pon('Lavado de antes', true); sql(`select especialidad_marcar('${id}')`);
    // «Lo que falta» en Hoy
    await p.goto(`${B}/panel/${id}/hoy`); ok(await espera(p, 'Escoge la especialidad de 2 servicios'), '2 · «Lo que falta» lleva un solo punto para los dos'); await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}s91-lo-que-falta-tel.png`, fullPage: true });
    // Guardar uno nuevo pregunta en ese momento
    await p.goto(`${B}/panel/${id}/vendes/servicios?det=svc:new`); await p.getByText('Se ve en tu página').first().waitFor();
    await p.locator('input[type=text], input:not([type])').first().fill('Corte nuevo'); await p.locator('input[inputmode="decimal"], input[inputmode="numeric"]').first().fill('35');
    const chip = p.getByText('Servicios', { exact: true }); if (await chip.count()) await chip.last().click().catch(() => undefined);
    await p.waitForTimeout(300); await p.getByText('Agregar', { exact: true }).last().click();
    ok(await espera(p, '¿De qué especialidad es «Corte nuevo»?'), '1 · al guardar uno nuevo se pregunta su especialidad ahí mismo');
    const nuevo = sql(`select id || '|' || sell from items where business_id = '${id}' and name->>'es' = 'Corte nuevo'`); ok(nuevo.endsWith('|false'), '1 · mientras, está guardado y no sale'); const idN = nuevo.split('|')[0];
    await p.waitForTimeout(2800); await p.screenshot({ path: `${OUT}s91-pregunta-tel.png`, fullPage: true });
    await p.getByText(nom(N1), { exact: true }).last().click(); ok(await quieto(() => sql(`select sell || '|' || coalesce(subcategory_id, '') from items where id = ${idN}`), `true|${N1}`) === `true|${N1}`, '1 · escogida, sale en su página');
    // Una que pide permiso y no tiene: se dice antes y se confirma; volver atrás no cambia nada
    await p.goto(`${B}/panel/${id}/vendes/servicios?det=esp:${viejo}`); await p.getByText(nom(CTL), { exact: true }).last().click();
    ok(await espera(p, 'deja de salir en tu página ahora mismo') && sql(`select coalesce(subcategory_id, '-') from items where id = ${viejo}`) === '-', '2 · un toque no lo saca de la página: lo dice y pide confirmar'); await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}s91-confirmar-tel.png`, fullPage: true });
    await p.getByText('Escoger otra', { exact: true }).last().click(); ok(await espera(p, '¿De qué especialidad es «Peinado de antes»?'), '2 · y se puede escoger otra');
    // Dos pestañas a la vez, cada una con otra especialidad
    const c2 = await br.newContext({ ...ESC, storageState: await c1.storageState() }); await medios(c2); const [x, y] = [await c2.newPage(), await c2.newPage()];
    for (const z of [x, y]) { await z.goto(`${B}/panel/${id}/vendes/servicios?det=esp:${viejo}`); ok(await espera(z, '¿De qué especialidad es «Peinado de antes»?'), 'la pregunta abierta en su pestaña'); }
    await x.waitForTimeout(600); await x.screenshot({ path: `${OUT}s91-pregunta-esc.png` });
    await Promise.all([x.getByText(nom(N1), { exact: true }).last().click(), y.getByText(nom(N2), { exact: true }).last().click()]); await x.waitForTimeout(2500);
    const q = sql(`select subcategory_id from items where id = ${viejo}`), cuantas = sql(`select count(*) from audit_entries where action = 'servicio.especialidad' and target_id = '${id}' and after->>'servicio' = '${viejo}'`); ok([N1, N2].includes(q) && cuantas === '1', `3 · dos pestañas a la vez: gana una sola (${q}) y queda una sola en la auditoría (${cuantas})`);
    await x.goto(`${B}/panel/${id}/hoy`); ok(await espera(x, 'Escoge la especialidad de 1 servicio'), '2 · y «Lo que falta» baja a uno'); await x.waitForTimeout(600); await x.screenshot({ path: `${OUT}s91-lo-que-falta-esc.png` });
    await x.goto(`${B}/panel/${id}/vendes/servicios`); ok(await espera(x, 'SIN ESPECIALIDAD · SALE HASTA EL'), '2 · en Servicios dice hasta cuándo sale'); await x.screenshot({ path: `${OUT}s91-servicios-esc.png` });
    // Todo en permiso: la fila dice las dos cosas; lo de una especialidad que ya no tiene, «ya no sale» en Lo que falta
    const foto = async (n, sufijo = '') => { for (const [z, q2] of [[p, 'tel'], [x, 'esc']]) { if (z !== p) await z.goto(p.url()); await z.waitForTimeout(1200); await z.screenshot({ path: `${OUT}s91-${n}-${q2}${sufijo}.png`, fullPage: q2 === 'tel' }); } };
    sql(`update businesses set subcategory_ids = array['${CTL}'] where id = '${id}'`); await p.goto(`${B}/panel/${id}/vendes/servicios`);
    ok(await espera(p, 'SIN ESPECIALIDAD · FALTA TU PERMISO · NO SALE EN TU PÁGINA') && (await p.getByText('Ver el permiso que falta').count()) > 0, '2 · todo en permiso: dice que falta la especialidad y el permiso, y lleva a Tus licencias'); await foto('todo-en-permiso');
    await p.goto(`${B}/panel/${id}/hoy`); ok(await espera(p, 'Escoge la especialidad de 2 servicios') && await espera(p, 'Ya no salen en tu página hasta que la escojas') && !(await texto(p)).includes('Tienes hasta el'), '2 · «Lo que falta» dice «ya no salen», sin plazo'); await foto('ya-no-sale');
    // La que tenía pide permiso, o está en revisión, y el negocio ya no la tiene: la hoja dice lo que de verdad puede hacer
    const REV = 'NEG-BELL-36', conSub = (es, s) => { const i = pon(es, true); sql(`update items set subcategory_id = '${s}' where id = ${i}`); return i; }, iP = conSub('Cejas de antes', CTL), iR = conSub('Otro de antes', REV);
    sql(`update businesses set subcategory_ids = array['${N1}','NEG-BELL-31'] where id = '${id}'`);
    await p.goto(`${B}/panel/${id}/vendes/servicios?det=esp:${iP}`); ok(await espera(p, '«Cejas de antes» no sale en tu página') && await espera(p, 'Con ese permiso verificado podrás escogerle otra') && await espera(p, 'Tus licencias'), '3 · la hoja de «no se pasa a otra» dice el permiso y lleva a Tus licencias'); await foto('no-se-pasa');
    await p.goto(`${B}/panel/${id}/vendes/servicios?det=esp:${iR}`); ok(await espera(p, 'ninguna licencia lo cambia') && !(await texto(p)).includes('Con ese permiso verificado'), '3 · en revisión, no le promete que una licencia la abra'); await foto('en-revision');
    await p.goto(`${B}/panel/${id}/vendes/servicios`); ok(await espera(p, 'EN REVISIÓN · NO SALE EN TU PÁGINA') && await espera(p, 'QUE PIDE PERMISO · NO SALE EN TU PÁGINA'), '3 · y cada fila dice su caso');
    sql(`update businesses set subcategory_ids = array['${CTL}','${N1}','${N2}'] where id = '${id}'`);
    const c3 = await br.newContext(ESC); await medios(c3); const e = await c3.newPage(); await entrarComo(e, '5705550199', { nombre: 'Ana', apellido: 'Prueba' }); await e.goto(`${B}/admin/negocios/${id}?tab=vende`); ok(await espera(e, 'Servicios publicados sin especialidad: 1'), '2 · el equipo lo ve en la ficha del negocio');
  } finally {
    sql(`update categories set catalog_on = ${antes === 't'} where id = 'NEG-BELL'`); sql(`update businesses set status = 'hidden' where id = '${id}'`); await br.close();
  }
}
(async () => { if (process.env.SOLO !== 'pantalla') await base(); if (process.env.SOLO !== 'base') await pantalla(); console.log(`\n${bien} comprobaciones: la especialidad de cada servicio`); })().catch((e) => { console.error(e); process.exit(1); });
