// 22 dic (CA-7a, porción C, pieza C-0a; plan docs/diseno/plan/ca7a-c.md, regla 1; P2 y P3 de ca7a.md) · El control de una subcategoría entera (subcategory_controls, 0570), con el
// SERVIDOR real y todo en una transacción que se deshace:
//   1. Belleza nace con sus cinco de abogado y la 35 en permiso, con motivo ES/EN, y apagada no cambia nada;
//   2. una de abogado no la agrega nadie, ni sus sugeridos: el alta, «Sugeridos para tu negocio», guardar un servicio y el equipo;
//   3. ponerla y quitarla: cat:encender, motivo y auditoría, tenga perfil o no; la ficha del Catálogo lo dice; pasar de permiso a abogado no da por bueno lo de en medio;
//   4. fusionar y separar no la quitan, y lo dicen en ES/EN;
//   5. una cita de Belleza por su motor: lo publicado antes se sigue reservando y lo nuevo no; la cita ya hecha se confirma, se cobra, cambia de hora, termina y se cancela;
//   6. un encargo ya hecho se acepta, se cobra, se entrega y se cancela; uno nuevo no entra;
//   7. la autoridad de corredor de carga (federal): vale en dos estados y no se ofrece a quien no la necesita.
// Cada lector y cada motor, uno por uno: control-permisos-base. Guardián: controlEnTodoLector.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/control-subcategoria.cjs (solo la base; no hace falta el servidor)
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID } = require('crypto');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m, d) => { if (!c) throw new Error(`ASSERT ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)}`); console.log('  ✓', m); };
const RAZON = { es: 'Lo revisa un abogado (prueba).', en: 'A lawyer reviews it (test).' };

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0;
  const conSp = async (f) => { const s = `cs_${++n}`; await C.query(`savepoint ${s}`); try { const r = await f(); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  const deshecho = async (f) => { const s = `cz_${++n}`; await C.query(`savepoint ${s}`); try { return await f(); } finally { await C.query(`rollback to savepoint ${s}`); } };
  const q = (t, p) => conSp(() => C.query(t, p)), v1 = async (t, p) => (await q(t, p)).rows[0], cod = async (t, p) => { try { await q(t, p); return 'pasó'; } catch (e) { return e.constraint || e.code; } };
  const conexion = () => { const P = []; return { release() {}, query: async (t, p) => { const k = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (k === 'begin') { const s = `cc_${++n}`; P.push(s); return C.query(`savepoint ${s}`); } if (k === 'commit') return C.query(`release savepoint ${P.pop()}`); if (k === 'rollback') return P.length ? C.query(`rollback to savepoint ${P.pop()}`) : { rows: [] };
    return C.query(t, p); } }; };
  const DB = { db: () => ({ query: (t, p) => C.query(t, p), connect: async () => conexion() }), tx: (f) => conSp(() => f(C)), txAuditada: (al, f) => conSp(async () => { const r = await f(C); if (r.ok && al) await al(C, r); return r; }) };
  const st = { 'apps/web/lib/db.ts': DB, 'next/cache': { revalidatePath() {} } }, YA = new Map(), L = (f) => { if (!YA.has(f)) YA.set(f, cargarApp(`apps/web/lib/${f}.ts`, st)); return YA.get(f); };
  try {
    await C.query('begin');
    const us = (await q(`select id::text from users order by users.created_at, users.id limit 2`)).rows.map((x) => x.id), [yo, cliente] = us;
    let lengua = 'es', permisos = ['ver', 'editar', 'encender']; const aud = [];
    const comun = { ...st, 'apps/web/lib/idioma.ts': { idioma: async () => lengua }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: yo }) },
      'apps/web/lib/admin.ts': { staff: async () => ({ id: yo, puede: (_m, a) => permisos.includes(a) }), auditar: async (_c, e) => { aud.push(e); } } };
    const AD = cargarApp('apps/web/app/admin/acciones-permisos.ts', comun), AC = cargarApp('apps/web/app/admin/acciones-catalogo.ts', comun);
    const enciende = (cat, v = true) => q(`update categories set catalog_on = $2 where id = $1`, [cat, v]), control = async (s) => v1(`select control, license_need as need, reason, control_at as at from subcategory_controls where subcategory_id = $1`, [s]);
    const abogado = (s) => AD.subControl(s, { control: 'abogado', razon: RAZON }, 'Prueba'), normal = (s) => AD.subControl(s, { control: 'normal' }, 'Prueba');
    console.log('1 · Belleza, como nace');
    // Otra prueba pudo encender Belleza antes (queda la fecha): se apaga y sus filas se vuelven a poner, tal cual, sin fecha; la pone la base si toca.
    await enciende('NEG-BELL', false); const bell = (await q(`select subcategory_id as s, control as c, license_need as l, reason as r from subcategory_controls where subcategory_id like 'NEG-BELL-%'`)).rows;
    await q(`delete from subcategory_controls where subcategory_id like 'NEG-BELL-%'`); for (const x of bell) await q(`insert into subcategory_controls (subcategory_id, control, license_need, reason) values ($1, $2, $3, $4::jsonb)`, [x.s, x.c, x.l, x.r && JSON.stringify(x.r)]);
    const B = (await q(`select k.*, exists (select 1 from subcategory_profiles p where p.subcategory_id = k.subcategory_id) as perfil from subcategory_controls k where subcategory_id like 'NEG-BELL-%' order by 1`)).rows, AB = B.filter((x) => x.control === 'abogado');
    ok(AB.map((x) => x.subcategory_id.slice(-2)).join() === '22,31,33,36,40' && B.length === 6 && B.find((x) => x.subcategory_id === 'NEG-BELL-35').license_need === 'permiso_arte_corporal', '22, 31, 33, 36 y 40 las revisa un abogado; la 35 pide su permiso');
    const ESTADOS = (await q(`select distinct name as n from (values ('Pennsylvania'), ('Pensilvania'), ('New York'), ('Nueva York'), ('New Jersey'), ('Nueva Jersey'), ('Florida'), ('Texas'), ('California')) v(name)`)).rows.map((x) => x.n);
    ok(AB.every((x) => x.reason.es.length > 20 && x.reason.en.length > 20 && x.reason.es !== x.reason.en && !ESTADOS.some((e) => `${x.reason.es} ${x.reason.en}`.includes(e))), 'cada una con su motivo en los dos idiomas y sin nombrar un estado');
    ok(B.every((x) => x.control_at === null) && !(await v1(`select catalog_on as o from categories where id = 'NEG-BELL'`)).o && (await q(`select 1 from subcategorias_controladas where subcategory_id like 'NEG-BELL-%'`)).rowCount === 0, 'con Belleza apagada no actúan ni tienen fecha');
    ok((await q(`select 1 from subcategory_profiles p left join subcategory_controls k using (subcategory_id) where p.control = 'permiso' and (k.control is distinct from 'permiso' or k.license_need is distinct from p.license_need)`)).rowCount === 0, 'lo que ya pedía permiso se copió entero');
    ok(await cod(`update subcategory_profiles set control = 'permiso', license_need = 'x_prueba' where subcategory_id = 'NEG-BELL-01'`) === 'subcategory_profiles_sin_control', 'en su sitio de antes ya no se escribe');
    for (const [v, c] of [[`('NEG-BELL-01', 'abogado', null, null)`, 'subcategory_controls_motivo'], [`('NEG-BELL-01', 'abogado', null, '{"es":"Solo español"}')`, 'subcategory_controls_motivo'], [`('NEG-BELL-01', 'permiso', null, null)`, 'subcategory_controls_clase'], [`('NEG-BELL-01', 'abogado', 'x_prueba', '{"es":"a","en":"b"}')`, 'subcategory_controls_clase']])
      ok(await cod(`insert into subcategory_controls (subcategory_id, control, license_need, reason) values ${v}`) === c, `la base no guarda ${v}`);

    console.log('2 · Nadie la agrega');
    const BAR = 'barberia-el-primo', [S1, S6] = (await q(`select t.subcategory_id as s from service_templates t join subcategory_profiles p using (subcategory_id) where t.subcategory_id like 'NEG-BELL-%' and t.control = 'normal' and t.status = 'on' and t.svc_kind = 'fijo' and p.min_age = 0 and p.ask->>'fotos' is distinct from 'req' group by 1 order by 1 limit 2`)).rows.map((x) => x.s);
    const tplDe = async (s) => (await v1(`select id::text from service_templates where subcategory_id = $1 and control = 'normal' and status = 'on' and svc_kind = 'fijo' order by sort, service_templates.id limit 1`, [s])).id, T1 = await tplDe(S1), T6 = await tplDe(S6);
    await deshecho(async () => {
      await q(`update businesses set subcategory_ids = $2 where id = $1`, [BAR, [S1, S6]]);
      const alta = async () => { const d = await L('onb/alta-catalogo').datosAltaCat('NEG-BELL'), t = JSON.stringify(d ?? {}); return `${t.includes(`"${S6}"`)}/${(d?.tpl ?? []).some((x) => x.id === T6)}/${(d?.tpl ?? []).some((x) => x.id === T1)}`; };
      const panel = async () => { const p = await L('onb/alta-catalogo').sugeridosPanel(BAR, 'svc', C); return `${p.sug.some((x) => x.id === T6)}/${p.sug.some((x) => x.id === T1)}`; };
      ok((await abogado(S6)).ok, 'puesta con Belleza apagada'); ok(await alta() === 'false/false/false', 'apagada, el alta sigue con su lista de siempre');
      await enciende('NEG-BELL');
      ok(await alta() === 'false/false/true' && await panel() === 'false/true', 'encendida: ni el alta ni «Sugeridos para tu negocio» traen la de abogado; las demás sí');
      const AG = L('onb/alta-catalogo'), hay = async (t) => (await v1(`select count(*)::int as n from items where business_id = $1 and template_id = $2`, [BAR, t])).n;
      const r6 = await AG.agregarSugerido(C, BAR, 'svc', T6), r1 = await AG.agregarSugerido(C, BAR, 'svc', T1); ok(!r6.ok && r6.en && r1.ok && await hay(T6) === 0 && await hay(T1) === 1, 'pedirlo directo tampoco: ese no se crea, el de al lado sí');
      await deshecho(async () => { await q(`delete from items where business_id = $1 and template_id = $2`, [BAR, T1]);
        const x = await AG.altaCatalogo(C, { cat: 'NEG-BELL', negocio: BAR, ciudad: 'hzl', actor: yo, op: 'local', tpls: { [S1]: [T1], [S6]: [T6] }, cust: [] }).catch((e) => e.message); ok(await hay(T6) === 0, `ni marcándolo al publicar (${x})`); });
      const VP = L('catalogo-sub'), opciones = async () => (await q(`select id from subcategorias_vivas v where category_id = 'NEG-BELL' and ${VP.SIN_ABOGADO('v.id')}`)).rows.map((x) => x.id);
      const O = await opciones(); ok(!O.includes(S6) && !O.includes('NEG-BELL-22') && O.includes(S1) && O.includes('NEG-BELL-35'), 'Publica no la ofrece ni la guarda; la que pide permiso, sí');
      const AE = L('admin-especialidades'), v = (ids, tiene) => AE.validarEspecialidades(C, 'NEG-BELL', ids, tiene);
      const a = await v([S1, S6], [S1]), b = await v([S1, S6], [S6]); ok(!a.ok && /la revisa un abogado/.test(a.es) && /legal review/.test(a.en) && b.ok, `el equipo no se la pone a un negocio; la que ya tenía se queda (${a.es})`);
      const op = async () => (await AE.opcionesEspecialidades(BAR, 'NEG-BELL')).opciones.map((x) => x.id); await q(`update businesses set subcategory_ids = $2 where id = $1`, [BAR, [S1]]);
      ok(!(await op()).includes(S6) && (await op()).includes(S1), 'ni la ve en la lista para elegir');
      ok((await normal(S6)).ok && await alta() === 'true/true/true', 'al quitarle el control vuelve a ofrecerse');
    });
    await deshecho(async () => { // Auto y Hogar: su propio editor
      const HOG = 'plomeria-rodriguez', sub = (await v1(`select s.id from subcategories s join subcategory_profiles p on p.subcategory_id = s.id where s.category_id = 'NEG-HOGAR' and s.status = 'on' and exists (select 1 from service_templates t where t.subcategory_id = s.id and t.status = 'on' and t.svc_kind = 'fijo' and t.control = 'normal') order by s.sort, s.id limit 1`)).id, tpl = await tplDe(sub);
      await enciende('NEG-HOGAR'); await q(`update businesses set subcategory_ids = $2 where id = $1`, [HOG, [sub]]);
      const AO = cargarApp('apps/web/app/panel/acciones-oficios.ts', { ...comun, 'apps/web/lib/panel.ts': { accesoPanel: async () => ({ negocio: { id: HOG, city_id: 'hzl' }, yo: { id: yo }, partes: ['all'] }) } });
      const sec = (await v1(`select id::text from item_sections where business_id = $1 and module = 'svc' and removed_at is null order by sort, item_sections.id limit 1`, [HOG])).id;
      const forma = (o) => ({ name: 'Servicio de prueba', en: '', desc: '', descEn: '', sec, newSec: '', k: 'fijo', cents: 5000, dur: 60, a: {}, foto: null, visible: true, subcategory_id: sub, template_id: null, ...o }), sug = async () => (await L('oficios').oficiosPanel(HOG, 'NEG-HOGAR')).sug.some((x) => x.sub === sub);
      const r0 = await AO.oficioGuardar(HOG, 'new', forma({})); ok(r0.ok && await sug(), 'sin control se crea y se sugiere', r0);
      const it = (await v1(`select id::text from items where business_id = $1 and subcategory_id = $2 order by items.id desc limit 1`, [HOG, sub])).id;
      ok((await abogado(sub)).ok && !(await sug()), 'de abogado: el panel de Hogar deja de sugerirla');
      const r = [await AO.oficioGuardar(HOG, 'new', forma({})), await AO.oficioGuardar(HOG, 'new', forma({ template_id: tpl }))];
      ok(r.every((x) => !x.ok && /está en revisión/.test(x.mensaje.es) && /under review/.test(x.mensaje.en)), `ni a mano ni con un sugerido (${r[0].mensaje?.es})`);
      const e = await AO.oficioGuardar(HOG, it, forma({ name: 'Servicio de prueba, corregido' })); ok(e.ok, 'lo que ya estaba publicado ahí se sigue editando', e);
    });

    console.log('3 · Ponerla y quitarla');
    await deshecho(async () => {
      const S = 'NEG-BELL-22', a0 = aud.length;
      permisos = ['ver', 'editar']; ok(!(await normal(S)).ok && (await control(S)).control === 'abogado', 'editar el catálogo no basta para quitarla: hace falta cat:encender');
      permisos = ['ver', 'editar', 'encender']; ok(!(await AD.subControl(S, { control: 'normal' }, '  ')).ok && (await control(S)) && aud.length === a0, 'ni sin motivo; nada queda en la auditoría');
      const A = L('admin-catalogo'), f = await A.subExperiencia(S); ok(f.control.control === 'abogado' && f.control.motivo.en === B.find((x) => x.subcategory_id === S).reason.en, 'la ficha del Catálogo la enseña con su motivo, también sin experiencia propia');
      const P = (await A.categoriaAdmin('NEG-BELL')).piden; ok(P.length === 6 && P.filter((x) => x.control === 'abogado').length === 5 && P.every((x) => x.control !== 'abogado' || (x.motivo?.es && x.permiso === null)), 'y la categoría, en su lista de subcategorías con control');
      let r = await normal(S); ok(r.ok && !(await control(S)) && aud.at(-1).action === 'catalogo.sub.control' && aud.at(-1).reason === 'Prueba' && aud.at(-1).before.control === 'abogado' && aud.at(-1).after.control === 'normal', `quitada con motivo y auditoría (${r.mensaje})`);
      ok(!(await AD.subControl(S, { control: 'abogado', razon: { es: 'Solo en español' } }, 'Prueba')).ok, 'ponerla sin su motivo en inglés, no'); r = await abogado(S); ok(r.ok && (await control(S)).reason.en === RAZON.en && !(await abogado(S)).ok, 'ponerla con los dos, sí; igual que estaba, no hay nada que guardar');
      // De permiso a abogado: la fecha es la primera, así que lo publicado entre medias sin permiso no queda dado por bueno.
      await enciende('NEG-BELL'); const X = 'NEG-BELL-35', pasa = async (cuando) => (await v1(`select articulo_permitido($1, null, $2, ${cuando}) as v`, [BAR, X])).v;
      await q(`alter table subcategory_controls disable trigger subcategory_controls_fecha`); await q(`update subcategory_controls set control_at = now() - interval '9 days' where subcategory_id = $1`, [X]); await q(`alter table subcategory_controls enable trigger subcategory_controls_fecha`);
      const f0 = String((await control(X)).at); ok((await abogado(X)).ok && String((await control(X)).at) === f0 && !(await pasa(`now() - interval '3 days'`)) && await pasa(`now() - interval '10 days'`), 'pasar de permiso a abogado no mueve la fecha: lo de en medio sigue sin salir y lo de antes sigue');
      ok((await q(`select 1 from subcategorias_piden_permiso where subcategory_id = $1`, [X])).rowCount === 0, 'y ya no se le pide una licencia a nadie por ella');
      const VP = cargar('apps/web/lib/visible-publico.ts'), suelto = async (subs) => { await q(`update businesses set subcategory_ids = $2 where id = $1`, [BAR, subs]); const i = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, created_at) values ($1, 'svc', '{"es":"A mano","en":"By hand"}', 5000, 'fijo', 60, true, now() + interval '1 minute') returning id::text`, [BAR])).id; return (await v1(`select (${VP.SERVICIO_BELLEZA('i')}) as v from items i where i.id = $1`, [i])).v; };
      ok(await suelto([S1, X]) && !(await suelto([X, S])), 'lo escrito a mano, sin subcategoría, solo se detiene si TODAS las del negocio tienen control');
      await enciende('NEG-BELL', false); ok(await suelto([X, S]) && await pasa(`now() + interval '1 minute'`), 'con la categoría apagada, nada cambia');
    });

    await deshecho(async () => {
      const S = 'NEG-BELL-22', vence = async () => (await v1(`select control_grace_until::text as g from subcategory_controls where subcategory_id = $1`, [S])).g, gracia = await v1(`select to_char((now() at time zone 'America/New_York')::date - 3, 'MM/DD/YYYY') as v, to_char((now() at time zone 'America/New_York')::date - 4, 'MM/DD/YYYY') as x`);
      await q(`update subcategory_controls set control_grace_until = (((now() at time zone 'America/New_York')::date - 2)::timestamp at time zone 'America/New_York') - interval '1 second' where subcategory_id = $1`, [S]); const g0 = await vence();
      let r = await AD.subControl(S, { control: 'abogado', gracia: gracia.v, razon: { es: 'Motivo corregido', en: 'Corrected reason' } }, 'Prueba'); ok(r.ok && (await control(S)).reason.es === 'Motivo corregido' && await vence() === g0, 'con el plazo vencido se corrige el motivo y el plazo no se mueve', r);
      r = await AD.subControl(S, { control: 'permiso', need: 'permiso_arte_corporal', gracia: gracia.v }, 'Prueba'); ok(r.ok && (await control(S)).control === 'permiso' && await vence() === g0, 'y también la clase', r);
      r = await AD.subControl(S, { control: 'permiso', need: 'permiso_arte_corporal', gracia: gracia.x }, 'Prueba'); ok(!r.ok && /de hoy a dos años/.test(r.mensaje) && await vence() === g0, 'otra fecha pasada sigue sin entrar', r);
    });

    console.log('4 · Fusionar y separar');
    await deshecho(async () => {
      const [A, D] = (await q(`select s.id from subcategories s join subcategory_profiles p on p.subcategory_id = s.id where s.category_id = 'NEG-HOGAR' and s.status = 'on' order by s.sort, s.id limit 2`)).rows.map((x) => x.id);
      await q(`update subcategories set business_type = (select business_type from subcategories where id = $2) where id = $1`, [D, A]);
      const it = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, subcategory_id) values ('plomeria-rodriguez', 'svc', '{"es":"Prueba","en":"Test"}', 5000, 'fijo', 60, true, $1) returning id::text`, [A])).id, en = async () => (await v1(`select subcategory_id as s from items where id = $1`, [it])).s;
      await abogado(A); let r = await AC.subFusionar(A, D, 'Prueba'); ok(!r.ok && /No se fusiona: .* la revisa un abogado y .* no/.test(r.mensaje) && await en() === A, `en una normal, apagada la categoría, no (${r.mensaje})`);
      lengua = 'en'; r = await AC.subFusionar(A, D, 'Prueba'); ok(!r.ok && /^They can’t be merged: .* is under legal review/.test(r.mensaje), `y en inglés (${r.mensaje})`); lengua = 'es';
      await enciende('NEG-HOGAR'); await AD.subControl(D, { control: 'permiso', need: 'certificacion_epa_608' }, 'Prueba'); r = await AC.subFusionar(A, D, 'Prueba'); ok(!r.ok && /la revisa un abogado/.test(r.mensaje), 'en una que solo pide permiso, tampoco');
      ok(await cod(`select catalogo_fusionar($1, $2, $3::uuid, 'Prueba')`, [A, D, yo]) === 'subcategory_merges_control', 'lo rechaza la base, no solo la pantalla');
      r = await AC.subFusionar(D, A, 'Prueba'); ok(!r.ok && /pide un permiso/.test(r.mensaje), 'ni la que pide permiso en la de abogado: no es el mismo control');
      await abogado(D); await q(`update subcategory_controls set control_grace_until = now() + interval '1 day' where subcategory_id = $1`, [A]);
      r = await AC.subFusionar(A, D, 'Prueba'); ok(!r.ok && /desde antes o con menos plazo/.test(r.mensaje), `en otra de abogado con más plazo, tampoco (${r.mensaje})`);
      await q(`update subcategory_controls set control_grace_until = null where subcategory_id = $1`, [A]); r = await AC.subFusionar(A, D, 'Prueba'); ok(r.ok && await en() === D, 'en otra de abogado, igual o más estricta, sí', r); r = await AC.subSeparar(A, 'Prueba'); ok(r.ok && await en() === A && (await control(A)).control === 'abogado', 'y al separarla conserva su control');
      await normal(A); await normal(D); await AC.subFusionar(A, D, 'Prueba'); await abogado(D); r = await AC.subSeparar(A, 'Prueba'); ok(!r.ok && /No se separa: .* quedó en revisión de un abogado/.test(r.mensaje) && await en() === D, `separar no la quita (${r.mensaje})`);
      await abogado(A); ok((await AC.subSeparar(A, 'Prueba')).ok, 'con el mismo control en la otra, se separa');
    });

    console.log('5 · Una cita de Belleza');
    await deshecho(async () => {
      const NEG = 'csub-bell', CI = L('citas'), F = L('citas-flujo');
      await q(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, origin, operation, address, geo, filter_values, modules_on, category_attrs, is_demo, owner_user_id, svc_model)
        select $1, city_id, category_id, $2, 'Salón Control', 'active', 'self', 'local', address, geo, '{}', array['svc','citas','staff'], '{}'::jsonb, false, $3, 'emp' from businesses where id = 'barberia-el-primo'`, [NEG, [S1, S6], yo]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do nothing`, [NEG]); await q(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["08:00","20:00"]]'::jsonb from generate_series(0, 6) d`, [NEG]);
      await q(`insert into business_members (business_id, user_id, kind, display_name, status, show_on_page, takes_bookings, panel_access, sort, same_as_business_hours) values ($1, $2, 'owner', 'Rosa Prueba', 'active', true, true, '{all}', 0, true)`, [NEG, yo]);
      await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_csub', 'enabled', true, true, true)`, [NEG]); await q(`insert into booking_policies (business_id, deposit_cents, auto_approve) values ($1, 1000, false) on conflict (business_id) do update set deposit_cents = 1000, auto_approve = false`, [NEG]);
      const svc = async (es, cuando) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, subcategory_id, created_at) values ($1, 'svc', jsonb_build_object('es', $2::text, 'en', $2::text), 5000, 'fijo', 60, true, $3, ${cuando}) returning id::text`, [NEG, es, S6])).id;
      const VIEJO = await svc('De antes', `now() - interval '20 days'`), NUEVO = await svc('De despues', `now() + interval '1 minute'`), hora = { m: 540 };
      const cita = async (s, o = {}, quien = cliente) => { const r = await CI.enviarCita(quien, NEG, { svc: s, opts: {}, adds: [], con: 'any', i: 3, m: hora.m, para: 'me', clave: randomUUID(), pm: 'pm_sim_visa_4242', ...o }, 'pruebas'); if (r.ok && !o.cambiar) hora.m += 60; return r; };
      const op = async (num) => v1(`select o.id::text, o.status, o.status_detail as d, o.scheduled_at::text as t, o.total_cents as c, (select p.status from payments p where p.operation_id = o.id order by p.id desc limit 1) as pago from operations o where number = $1`, [num]), sale = async (s, o = null) => !!(await CI.citasPublica(NEG, cliente, o))?.servicios.some((x) => x.id === s);
      await enciende('NEG-BELL'); await q(`update items set created_at = now() - interval '20 days' where id = $1`, [NUEVO]); const c1 = await cita(VIEJO), c2 = await cita(NUEVO), c3 = await cita(NUEVO, {}, yo /* otra persona: cada una tiene hasta 2 sin contestar en el mismo negocio */); ok(c1.ok && c2.ok && c3.ok, 'tres citas antes del control', [c1, c2, c3]); await q(`update items set created_at = now() + interval '1 minute' where id = $1`, [NUEVO]);
      ok((await abogado(S6)).ok && await sale(VIEJO) && !(await sale(NUEVO)), 'con el control: lo publicado antes sigue en la ficha y lo nuevo no');
      await q(`update operations set status = 'confirmed' where number = $1`, [c1.numero]); const c4 = await cita(VIEJO), no = await cita(NUEVO); ok(c4.ok && (await op(c4.numero)).pago === 'held' && !no.ok && /ya no está disponible/.test(no.msg.es), 'lo publicado antes se sigue reservando por su motor, con su depósito; lo nuevo no', [c4, no]);
      // Ya hechas, de un servicio que HOY no sale.
      const o2 = await op(c2.numero); ok(!(await sale(NUEVO)) && await sale(NUEVO, o2.id) && !!(await CI.horasCita(NEG, { svc: NUEVO, opts: {}, adds: [], con: 'any', i: 4 }, o2.id)) && !(await CI.horasCita(NEG, { svc: NUEVO, opts: {}, adds: [], con: 'any', i: 4 }, null)), 'cambiar de hora: su pantalla y sus horas salen solo para esa cita');
      const m = await cita(NUEVO, { cambiar: c2.numero, i: 5, m: 660 }), d2 = await op(c2.numero); ok(m.ok && d2.t !== o2.t && d2.c === o2.c, 'pendiente, cambia de hora y su total no se toca', m);
      const otro = await cita(NUEVO, { cambiar: c4.numero, i: 6, m: 600 }); ok(!otro.ok, 'con una cita de otro servicio no se cuela este');
      let r = await F.citaPaso(NEG, c2.numero, 'confirmar', yo); let x = await op(c2.numero); ok(r.ok && x.status === 'confirmed' && x.pago === 'captured', 'se confirma y se cobra su depósito', [r, x]);
      const p = await cita(NUEVO, { cambiar: c2.numero, i: 6, m: 720 }), ac = await F.citaCambio(NEG, c2.numero, 'aceptar', yo); ok(p.ok && p.cambio === 'pend' && ac.ok && (await op(c2.numero)).t !== x.t, 'confirmada, la clienta pide otra hora y el negocio la acepta', [p, ac]);
      await q(`update operations set scheduled_at = now() where number = $1`, [c2.numero]); // S-70 · llega a su hora, no días antes
      ok((await F.citaPaso(NEG, c2.numero, 'llego', yo)).ok && (await F.citaPaso(NEG, c2.numero, 'terminada', yo)).ok && (await op(c2.numero)).status === 'done', 'llega y termina');
      r = await F.citaCliente(yo, c3.numero, 'cancelar', undefined, 'user', 0); x = await op(c3.numero); ok(r.ok && x.status === 'cancelled' && x.pago === 'released', 'y otra se cancela y suelta su depósito', [r, x]);
    });

    console.log('5b · Una solicitud ya hecha, en los demás motores: el negocio propone otra hora, salida o grupo');
    const motor = async (que, NEG, it, { pide, otras, propone }) => deshecho(async () => {
      const b = await v1(`select b.category_id as cat, b.subcategory_ids[1] as sub from businesses b where b.id = $1`, [NEG]);
      if (b.cat === 'NEG-NOCHE') await q(`insert into catalog_age_ready (category_id) values ('NEG-NOCHE') on conflict do nothing`); // 1100: Noche ya trae sugeridos con edad; aquí no se prueba esa puerta
      await enciende(b.cat);
      await q(`update users set phone_verified_at = coalesce(phone_verified_at, now()), status = 'active' where id = $1`, [cliente]); await q(`update booking_policies set auto_approve = false where business_id = $1`, [NEG]);
      await q(`update items set subcategory_id = $2, created_at = now() - interval '20 days' where id = $1`, [it, b.sub]);
      const a = await pide(0); ok(a.ok && (await v1(`select status from operations where number = $1`, [a.numero])).status === 'pending', `${que}: pedida antes del control`, a);
      const antes = await otras(a.numero); await q(`update items set created_at = now() + interval '1 minute' where id = $1`, [it]); const c = await abogado(b.sub), x = await pide(1); ok(c.ok && !x.ok && /no se (pide|reserva)|no se puede pedir/.test(x.msg.es), `${que}: con el control ya no se pide de nuevo (${x.msg?.es})`, [c, x]);
      const L2 = await otras(a.numero); ok(L2.length > 0 && L2.length === antes.length, `${que}: el panel ofrece las mismas opciones que antes del control (${L2.length})`, [antes.length, L2.length]);
      const z = await propone(a.numero, L2[0]); ok(z.ok && (await v1(`select status from operations where number = $1`, [a.numero])).status === 'change_proposed', `${que}: y la propuesta sale`, z);
    });
    const N = L('noche-reservas'), I = L('inscripciones'), V = L('visitas-inm'), T = L('viajes'), itDe = async (neg, k) => (await v1(`select id::text from items where business_id = $1 and svc_kind = $2 and removed_at is null and sell and status = 'live' order by items.id limit 1`, [neg, k])).id;
    { const NEG = 'la-terraza-night', it = await itDe(NEG, 'mesa'); let n;
      await motor('Noche', NEG, it, { pide: async (i) => { n = n ?? (await N.bookingNoche(NEG, it, null)).noches.find((z) => z.slots.length > 2 && (z.cupo ?? 1) > 0); return N.reservarNoche(cliente, NEG, { svc: it, noche: n.fecha, llega: n.slots[i], pax: 2, visto: { total: 1e8, deposito: 1e8, cover: 1e8, hr: false }, pm: 'pm_sim_visa_4242', clave: randomUUID() }, 'pruebas'); },
        otras: async (num) => (await N.nochePanel(NEG, num)).slots, propone: (num, m) => N.responderMesa(NEG, num, 'otra', yo, m) }); }
    { const NEG = 'ingles-para-todos', it = await itDe(NEG, 'mes'), g = (await q(`select id::text from class_groups where item_id = $1 and status = 'open' order by class_groups.id`, [it])).rows.map((x) => x.id);
      await motor('Inscripciones', NEG, it, { pide: async (i) => I.inscribirme(cliente, NEG, { svc: it, visto: await require('../lib/visto-insc.cjs')(v1, it), grupo: g[i], para: 'yo', clave: randomUUID() }, 'pruebas', null), otras: async (num) => (await I.inscDetalle(NEG, num, yo)).otros, propone: (num, o) => I.responderInsc(NEG, num, 'otro', yo, o.id) }); }
    for (const [que, NEG, k] of [['Visita a una propiedad', 'rentas-hazleton-latino', 'renta'], ['Prueba de manejo', 'autos-el-cibao', 'auto']]) { const it = await itDe(NEG, k), prop = k === 'renta'; let h, bv;
      await q(`insert into class_groups (business_id, city_id, item_id, label, starts_on, start_min, seats_total, purpose) select $1, 'hzl', $2::bigint, '{"es":"Hora de prueba","en":"Test time"}', (now() at time zone 'America/New_York')::date + d, 617, 3, $3 from generate_series(3, 6) d`, [NEG, prop ? it : null, prop ? 'visita' : 'prueba']);
      await motor(que, NEG, it, { pide: async (i) => { bv = bv ?? await V.bookingVisita(NEG, it, null); h = h ?? bv.horas.filter((z) => z.libres == null || z.libres > 0); return V.pedirVisita(i ? yo : cliente, NEG, { item: it, hora: h[i].id, que: bv.item.que, visto: L('visitas-inm-comun').vistoDe(bv.item.copia), licencia: true, clave: randomUUID() }, 'pruebas'); },
        otras: async (num) => (await V.visDetalle(NEG, num, yo)).otras, propone: (num, o) => V.responderVisita(NEG, num, 'otra', yo, o.id) }); }
    { const NEG = 'van-express-nyc', it = await itDe(NEG, 'asiento'), S = L('transporte'), dia = async (i) => (await v1(`select ((now() at time zone 'America/New_York')::date + $1::int)::text as d`, [i])).d;
      const quedan = async () => (await v1(`select count(*)::int as n from trip_runs where item_id = $1 and run_at > now() + interval '2 days'`, [it])).n, limpia = () => q(`delete from trip_runs r where r.item_id = $1 and r.run_at > now() + interval '2 days' and not exists (select 1 from operations o where o.details->>'run' = r.id::text)`, [it]);
      await q(`update trip_runs set seats_outside = 0, status = 'scheduled' where item_id = $1 and run_at > now()`, [it]);
      await motor('Viaje por asiento', NEG, it, { pide: async (i) => { const ymd = await dia(1), r = (await S.salidasDe(NEG, ymd)).find((z) => z.item === it && z.quedan > 2) ?? { run: null, m: 480 }; return T.reservarViaje(cliente, NEG, { svc: it, day: ymd, m: r.m, run: r.run, adults: 1, visto: { total: 9999999 }, pm: 'pm_sim_visa_4242', clave: randomUUID() }, 'pruebas'); },
        otras: async (num) => { await limpia(); const n0 = await quedan(), L0 = (await T.viajePanel(NEG, num)).otras; if (n0 === 0) ok(await quedan() > 0, 'Viaje por asiento: las salidas de los próximos días se crean para poder ofrecerlas'); return L0; }, propone: (num, o) => T.responderViaje(NEG, num, 'otra', yo, { run: o.run }) }); }
    // La operación de otro negocio, o una que no lleva ese artículo, no abre nada.
    await deshecho(async () => {
      const VP = L('visible-publico'), it = await itDe('la-terraza-night', 'mesa'), otro = await itDe('la-terraza-night', 'vip'), suyo = async (i, o) => (await v1(`select ${VP.DE_LA_OPERACION('i', '$2')} as v from items i where i.id = $1`, [i, o])).v;
      const nueva = async (neg, d) => (await v1(`insert into operations (business_id, city_id, user_id, kind, pay_mode, client_key, status, number, details) select $1, 'hzl', $2, 'night', 'none', gen_random_uuid(), 'pending', 'A-99' || floor(random() * 90000 + 10000)::int, $3::jsonb returning id::text`, [neg, cliente, JSON.stringify(d)])).id;
      const a = await nueva('la-terraza-night', { item: it }), b = await nueva('van-express-nyc', { item: it }); ok(await suyo(it, a) && !(await suyo(otro, a)) && !(await suyo(it, b)) && !(await suyo(it, null)), 'solo el artículo de ESA operación y de ESE negocio');
    });

    console.log('6 · Un encargo');
    await deshecho(async () => {
      const T = 'csub-tienda', AE = L('apartados-encargo'), APT = L('apartados'), sub = (await v1(`select id from subcategories where category_id = 'NEG-TIENDA' and status = 'on' order by sort, id limit 1`)).id;
      await q(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, modules_on) values ($1, 'hzl', 'NEG-TIENDA', $2, 'Tienda Control', 'active', '{shop}')`, [T, [sub]]); await q(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["09:00","18:00"]]'::jsonb from generate_series(0, 6) d`, [T]);
      await q(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [T]); await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_csubt', 'enabled', true, true, true)`, [T]);
      const it = (await v1(`insert into items (business_id, module, name, descr, price_cents, tax_pct, sell, status, stock_mode, subcategory_id) values ($1, 'shop', '{"es":"Placa","en":"Plaque"}', '{"es":"","en":""}', 3000, 6, true, 'live', 'none', $2) returning id::text`, [T, sub])).id;
      const ACC = cargarApp('apps/web/app/panel/acciones-encargos.ts', { ...comun, 'apps/web/lib/panel.ts': { accesoPanel: async () => ({ negocio: { id: T, city_id: 'hzl' }, yo: { id: yo }, partes: ['all', 'cat', 'ord'] }) }, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null } });
      const g = await ACC.encargoGuardarItem(T, it, { on: true, lead: 2, pack: 1, min: 1, campos: [] }); ok(g.ok, 'una tienda con un producto por encargo', g);
      const D = await AE.fechasEncargoTienda(T, [{ item: it, q: 1 }]), dia = { fecha: D.dias[1].fecha, hora: D.dias[1].horas[0] };
      const encarga = () => AE.encargar(cliente, { negocio: T, lineas: [{ item: it, qty: 1, v: null }], dia: '', hora: 0, clave: randomUUID(), encargo: dia, pago: { pm: 'pm_sim_visa_4242' }, visto: 3180 }, 'pruebas');
      const op = async (num) => v1(`select o.id::text as op, o.number as numero, o.status, (select p.status from payments p where p.operation_id = o.id order by p.id desc limit 1) as pago, (select dc.cliente from delivery_codes dc where dc.operation_id = o.id) as cod from operations o where number = $1`, [num]);
      const e1 = await encarga(), e2 = await encarga(), e3 = await encarga(); ok(e1.ok && e2.ok && e3.ok, 'tres encargos antes del control', [e1, e2, e3]);
      await enciende('NEG-TIENDA'); ok((await abogado(sub)).ok && !(await APT.tiendaVenta(T)).some((x) => x.id === it), 'con el control, el producto deja de salir');
      let r = await AE.encargoNegocio(await op(e1.numero), T, { que: 'tengo' }, yo), x = await op(e1.numero); ok(r.ok && r.cobro === 'cobrado' && x.status === 'confirmed' && x.pago === 'captured', 'el ya hecho se acepta y se cobra', [r, x]);
      const no = await encarga(); ok(!no.ok && /ya no|no está/.test(no.msg.es) && no.encargo?.item === it, `y uno nuevo no entra (${no.msg?.es})`, no);
      await C.query(`set local session_replication_role = replica`); await q(`update operation_encargos set prep_from = now() - interval '1 hour', cancel_until = now() - interval '1 hour', fecha = fecha_en_ciudad('hzl', now()) where operation_id = $1::bigint`, [x.op]); await C.query(`set local session_replication_role = origin`);
      r = await AE.encargoNegocio(x, T, { que: 'listo' }, yo); const en = await AE.encargoNegocio(x, T, { que: 'recogio', codigo: x.cod }, yo); ok(r.ok && en.ok && (await op(e1.numero)).status === 'done', 'queda listo y se entrega con su código', [r, en]);
      r = await AE.encargoCliente(cliente, e2.numero, 'cancelar'); ok(r.ok && (await op(e2.numero)).status === 'cancelled' && (await op(e2.numero)).pago === 'released', 'otro lo cancela quien encargó y se suelta su tarjeta', r);
      const y = await op(e3.numero); await AE.encargoNegocio(y, T, { que: 'tengo' }, yo); r = await AE.encargoNegocio(y, T, { que: 'cancelarEncargo', motivo: 'agotado' }, yo); ok(r.ok && (await op(e3.numero)).status === 'cancelled' && (await op(e3.numero)).pago === 'refunded', 'y otro lo cancela la tienda, con su dinero de vuelta', [r, await op(e3.numero)]);
      ok(/no se cambia/.test((await AE.encargoCliente(cliente, e1.numero, 'cambiar')).msg.es), 'cambiarlo de día no existe para ningún encargo, con control o sin él');
    });

    console.log('7 · La autoridad de corredor de carga');
    await deshecho(async () => {
      const K = 'fmcsa_corredor', CL = 'autoridad_corredor_fmcsa', PRO = (await v1(`select id from businesses where category_id = 'NEG-PRO' and status = 'active' order by id limit 1`)).id, PN = L('permisos-negocio');
      const k = await v1(`select k.*, (select string_agg(r.scope || r.status, ',') from license_rules r where r.kind = k.key) as reglas from license_kinds k where key = $1`, [K]); ok(k.registry_site === 'safer.fmcsa.dot.gov' && k.number_label === 'MC #' && k.reglas === 'USon' && k.title.en === L('catalogo-sub-comun').PERMISO_ETIQ[CL].en, 'su licencia, con número MC, registro oficial y una regla federal');
      const ofrece = async () => (await q(`select k.key from license_kinds k join license_kind_categories kc on kc.kind = k.key where kc.category_id = 'NEG-PRO'`)).rows.map((x) => x.key), admite = async () => PN.licenciaAdmitida(C, PRO, 'NEG-PRO', K);
      ok(!(await ofrece()).includes(K) && (await ofrece()).length >= 3 && (await admite()) === null && !JSON.stringify(await PN.permisosDe(PRO, C)).includes(K), 'a un negocio de Profesionales que no la necesita no se le ofrece ni la puede mandar');
      const s = (await v1(`select subcategory_ids[1] as s from businesses where id = $1`, [PRO])).s; await q(`insert into subcategory_controls (subcategory_id, control, license_need) values ($1, 'permiso', $2)`, [s, CL]); await enciende('NEG-PRO');
      const P = await PN.permisosDe(PRO, C); ok(P.permisos.some((p) => p.opciones.some((o) => o.kind === K)) && (await admite())?.estado === null, 'a quien tiene algo que la pide, sí');
      const vig = async () => (await v1(`select permiso_vigente($1, $2) as v`, [PRO, CL])).v; ok(!(await vig()), 'sin mandarla, no cumple');
      await q(`insert into licenses (business_id, kind, title, number, status, checked_at, city_id, expires_on) select id, $2, '{"es":"Prueba","en":"Test"}', 'MC-000001', 'valid', now(), city_id, current_date + 300 from businesses where id = $1`, [PRO, K]); const e1 = (await v1(`select c.state as s from businesses b join cities c on c.id = b.city_id where b.id = $1`, [PRO])).s, a = await vig();
      await q(`insert into cities select (jsonb_populate_record(c, '{"id":"nj-prueba","state":"NJ","status":"on"}')).* from cities c where c.id = 'hzl'`); await q(`update businesses set city_id = 'nj-prueba' where id = $1`, [PRO]);
      ok(e1 !== 'NJ' && a && await vig() && (await v1(`select permiso_vigente($1, $2, now(), 'TX') as v`, [PRO, CL])).v, `verificada, vale en ${e1}, en NJ y para un cliente de otro estado`);
      await q(`update licenses set kind = 'fmcsa_mc' where business_id = $1 and kind = $2`, [PRO, K]); ok(!(await vig()), 'la autoridad de transportista (MC interestatal) no es la de corredor');
    });
    console.log('CONTROL-SUBCATEGORIA en verde');
  } finally { await C.query('rollback').catch(() => undefined); await C.end(); }
})().catch((e) => { console.error(e); process.exit(1); });
