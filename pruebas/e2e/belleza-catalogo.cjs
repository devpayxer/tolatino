// 22 dic (S-1, carril Servicios; plan docs/diseno/plan/carril-servicios.md) · Belleza en el catálogo por subcategoría, con su motor de citas (fijo, desde, extra, consulta).
//   1. En una transacción que se deshace, con el SERVIDOR real (pruebas/lib/ts-servidor.cjs): la base dice lo de la lista; lo que pide permiso no se enciende; el alta
//      crea sin precio y sin «gratis»; a $0 nada sale en la ficha ni se reserva (ni con la petición directa, ni por el precio de una persona); el panel guarda la forma;
//      el depósito es min(depósito, total del servidor) y la comisión nunca lo pasa; un extra solo no se reserva; 18+ y preguntas antes de retener la tarjeta; con
//      la categoría apagada no cambia nada.
//   2. En la pantalla, encendida solo en la prueba: el dueño ve sus sugeridos (con EXTRA), y la clienta confirma los 18 y contesta para reservar un tatuaje.
// Capturas en docs/capturas/belleza/ (PRUEBAS_CAPTURAS cambia el destino). Al terminar, Belleza queda como estaba (apagada).
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/belleza-catalogo.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execSync } = require('child_process');
const { chromium } = require('playwright');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { entrarComo, telLibre } = require('../lib/negocio-nuevo.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const B = ENT.B, CAT = 'NEG-BELL';
const CAP = process.env.PRUEBAS_CAPTURAS || path.join(ENT.RAIZ, 'docs', 'capturas', 'belleza'); fs.mkdirSync(CAP, { recursive: true });
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 250)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const LISTA = JSON.parse(fs.readFileSync(path.join(ENT.RAIZ, 'packages/db/catalogo/belleza.json'), 'utf8'));
// Un negocio de Belleza abierto todos los días de 8 a 20, con una persona que recibe citas.
const NEGOCIO = (id, dueno, subs, nombre) => `
  insert into businesses (id, city_id, category_id, subcategory_ids, name, status, origin, operation, address, geo, phone, filter_values, modules_on, category_attrs, is_demo, owner_user_id, svc_model)
    select '${id}', city_id, category_id, '${subs}', '${nombre}', 'active', 'self', 'local', address, geo, null, '{}', array['svc','citas','staff'], '{}'::jsonb, false, '${dueno}', 'emp' from businesses where id = 'barberia-el-primo';
  insert into business_stats_cache (business_id, plan, rating_avg, review_count) values ('${id}', 'pro', 0, 0) on conflict (business_id) do nothing;
  insert into business_hours (business_id, module, weekday, open, ranges) select '${id}', '', d, true, '[["08:00","20:00"]]'::jsonb from generate_series(0, 6) d;
  insert into business_members (business_id, user_id, kind, display_name, status, show_on_page, takes_bookings, panel_access, sort, same_as_business_hours)
    values ('${id}', '${dueno}', 'owner', 'Rosa Prueba', 'active', true, true, '{all}', 0, true);`;

async function enLaBase() {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let k = 0;
  // Una conexión sola: lo que el código lanza a la vez (barrerPro, el barrido de Profesionales) se pone en fila, o los puntos de guardado se pisan.
  const dentro = new (require('async_hooks').AsyncLocalStorage)(); let cola = Promise.resolve();
  const conSp = (f) => { if (dentro.getStore()) return punto(f); const r = cola.then(() => dentro.run(true, () => punto(f))); cola = r.catch(() => {}); return r; };
  const punto = async (f) => { const s = `bc_${++k}`; await C.query(`savepoint ${s}`); try { const r = await f(); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p)), v1 = async (t, p) => (await q(t, p)).rows[0], cod = async (t, p) => { try { await q(t, p); return 'pasó'; } catch (e) { return e.constraint || e.code; } };
  // enviarCita abre su propia transacción: aquí es un punto de guardado de la que se deshace al final.
  const conectar = async () => { const s = `cx_${++k}`; return { release() {}, query: (t, p) => (/^begin$/i.test(t) ? C.query(`savepoint ${s}`) : /^commit$/i.test(t) ? C.query(`release savepoint ${s}`) : /^rollback$/i.test(t) ? C.query(`rollback to savepoint ${s}`) : C.query(t, p)) }; };
  const DB = { db: () => ({ query: q, connect: conectar }), tx: (f) => conSp(() => f(C)) };
  try {
    await C.query('begin');
    const enciende = (v) => q(`update categories set catalog_on = $2 where id = $1`, [CAT, v]);
    // La base dice lo mismo que la lista.
    const T = new Map((await q(`select id::text, subcategory_id || '/' || key as k, svc_kind, status, control, control_reason as motivo, license_need as permiso, questions from service_templates where subcategory_id like 'NEG-BELL-%'`)).rows.map((x) => [x.k, x]));
    const L = LISTA.subcategorias.flatMap((s) => s.servicios.map((t) => ({ s, t }))), mal = L.filter(({ s, t }) => { const x = T.get(`${s.id}/${t.key}`), g = t.control?.grupo ?? 'normal'; return x && (x.control !== g || x.status !== (g === 'normal' ? 'on' : 'off') || (g !== 'normal' && !(x.motivo?.es && x.motivo.en))); });
    const por = (g) => [...T.values()].filter((x) => x.control === g);
    ok(T.size === 396 && !mal.length && por('normal').length === 320 && por('permiso').length === 13 && por('abogado').length === 63, `396 sugeridos: 320 normales, 13 con permiso y 63 de abogado, como la lista${mal.length ? ` (no: ${mal.length})` : ''}`);
    ok([...por('permiso'), ...por('abogado')].every((x) => x.status === 'off') && por('normal').every((x) => ['fijo', 'desde', 'extra', 'cons'].includes(x.svc_kind)), 'los 76 regulados nacen apagados y los normales usan solo las cuatro formas que cobra el motor');
    ok(await cod(`update service_templates set status = 'on' where id = $1`, [por('permiso')[0].id]) === 'service_templates_control_apagado' && await cod(`update service_templates set status = 'on' where id = $1`, [por('abogado')[0].id]) === 'service_templates_control_apagado', 'ni uno con permiso ni uno de abogado se enciende con SQL');
    ok(await cod(`update subcategory_profiles set min_age = 12 where subcategory_id = 'NEG-BELL-32'`) === 'subcategory_profiles_min_age_ok', 'la edad mínima solo es 0, 18 o 21');
    ok((await q(`select subcategory_id from subcategory_profiles where min_age > 0 order by 1`)).rows.map((x) => x.subcategory_id).join() === 'NEG-BELL-32,NEG-BELL-34', 'tatuajes y perforaciones piden 18; nada más');
    // S-2 (0603) · La edad por servicio y las marcas de la lista, en su columna.
    { const W = LISTA.subcategorias.flatMap((s) => s.servicios.map((t) => ({ k: `${s.id}/${t.key}`, m: t.fuera?.marcas_en_espera ?? [] }))), M = new Map((await q(`select subcategory_id || '/' || key as k, age_min as e, marks as m from service_templates where subcategory_id like 'NEG-BELL-%'`)).rows.map((x) => [x.k, x]));
      ok(W.every(({ k, m }) => M.get(k).e === (m.includes('18+') ? 18 : 0) && m.filter((x) => x !== '18+').every((x) => M.get(k).m.includes(x))), `${W.filter((x) => x.m.includes('18+')).length} sugeridos con 18 en su columna y las marcas de la lista puestas`); }

    // Nada de salud en las preguntas (quedaría guardado en la cita): un aviso fijo ES/EN que no se guarda.
    const SAL = /alerg|embaraz|amamant|cirug|m[eé]dic|irritad|sensible|retinol|[aá]cidos|lentes de contacto|carillas|alimentos|allerg|pregnan|surgery/i, av = (await q(`select notice from service_templates where subcategory_id like 'NEG-BELL-%' and notice is not null`)).rows;
    ok((await q(`select questions::text as x from service_templates where subcategory_id like 'NEG-BELL-%'`)).rows.every((x) => !SAL.test(x.x)), 'ningún sugerido de Belleza pregunta por la salud');
    ok(av.length > 100 && av.every((x) => /alergias/.test(x.notice.es) && /allergies/.test(x.notice.en)), `los ${av.length} que lo hacían llevan el aviso fijo en ES y EN`);

    // El alta (función real): sin precio, sin vender, sin «gratis»; el extra nace extra; lo apagado no se crea aunque se pida.
    const us = (await q(`select id::text from users order by users.created_at, users.id limit 2`)).rows.map((x) => x.id), [dueno, cliente] = us, NEG = 'bellcat-tx';
    await q(NEGOCIO(NEG, dueno, '{NEG-BELL-01,NEG-BELL-06}', 'Salón Bellcat'));
    const ciudad = (await v1(`select city_id as c from businesses where id = $1`, [NEG])).c;
    const AC = cargarApp('apps/web/lib/onb/alta-catalogo.ts', { 'apps/web/lib/db.ts': DB }), VP = cargarApp('apps/web/lib/visible-publico.ts');
    const id = (s) => T.get(s).id, FADE = id('NEG-BELL-01/fade'), RAIZ = id('NEG-BELL-06/tinte_de_raiz'), CEJ = id('NEG-BELL-01/cejas_con_navaja');
    const off = por('permiso').concat(por('abogado')).map((x) => x.id);
    let e = null; try { await conSp(() => AC.altaCatalogo(C, { cat: CAT, negocio: NEG, ciudad, actor: dueno, op: 'local', tpls: [FADE], cust: [] })); } catch (x) { e = x; }
    ok(e, 'con la categoría apagada, el alta por catálogo se niega');
    await enciende(true);
    await conSp(() => AC.altaCatalogo(C, { cat: CAT, negocio: NEG, ciudad, actor: dueno, op: 'local', tpls: [FADE, RAIZ, CEJ, ...off.slice(0, 20)], cust: [] }));
    const F = (await q(`select i.id::text, t.key, i.price_cents as c, i.sell, i.is_free as g, i.is_extra as x, i.svc_kind as k, i.price_from as d from items i join service_templates t on t.id = i.template_id where i.business_id = $1 order by t.key`, [NEG])).rows, it = (key) => F.find((x) => x.key === key);
    ok(F.length === 3 && F.every((x) => x.c === 0 && !x.sell && !x.g), `el alta crea 3 filas sin precio, sin vender y sin «gratis»; nada de lo apagado (${F.map((x) => x.key)})`);
    ok(it('cejas_con_navaja').x && it('cejas_con_navaja').k === 'extra' && !it('fade').x && it('fade').k === 'fijo' && it('tinte_de_raiz').k === 'desde' && it('tinte_de_raiz').d, 'el extra nace extra, el Fade «fijo» y el tinte «desde»');

    // El motor de citas (función real), con una pasarela de mentira que anota lo que se le pide.
    const ret = [], PAS = { pasarela: { cuentaUsable: () => 'acct_prueba', cliente: async () => null, retener: async (x) => { ret.push(x); return { ok: true, pi: `pi_prueba_${crypto.randomUUID()}`, estado: 'ok' }; } } };
    const CO = cargarApp('apps/web/lib/cobros.ts', { 'apps/web/lib/db.ts': DB });
    const CI = cargarApp('apps/web/lib/citas.ts', { 'apps/web/lib/db.ts': DB, 'apps/web/lib/pagos/pasarela.ts': PAS, 'apps/web/lib/cobros.ts': { ...CO, registrarRetencion: async () => undefined, cobrarOperacion: async () => undefined, soltarSuelta: async () => undefined } });
    const yo = (await v1(`select id::text from business_members where business_id = $1`, [NEG])).id;
    const pub = async (neg = NEG) => { const c = await CI.citasPublica(neg, null); return c ? { s: c.servicios.map((x) => x.id), x: c.extras.map((x) => x.id) } : { s: [], x: [] }; };
    let hora = 540;
    const cita = async (svc, o = {}) => { const r = await CI.enviarCita(cliente, o.neg ?? NEG, { svc, opts: {}, adds: [], con: 'any', i: 2, m: hora, para: 'me', clave: crypto.randomUUID(), pm: 'pm_prueba_1', ...o }, 'local'); if (r.ok) { hora += 60; await q(`update operations set status = 'confirmed' where number = $1`, [r.numero]); } return r; };
    // A $0 aunque alguien ponga «se vende» a mano: no sale ni se reserva.
    await q(`update items set sell = true, status = 'live' where business_id = $1`, [NEG]);
    ok(!(await pub()).s.length && !(await v1(`select bool_or(${VP.SERVICIO_BELLEZA('i')}) as v from items i where i.business_id = $1`, [NEG])).v, 'a $0, con «se vende» puesto a mano, nada sale en la ficha');
    let r = await cita(it('fade').id);
    ok(!r.ok && /ya no está disponible/.test(r.msg.es) && !ret.length, `y la petición directa no lo reserva (${r.msg?.es})`);

    // El panel (acción real) guarda la forma y no acepta $0 en lo del catálogo.
    const AS = cargarApp('apps/web/app/panel/acciones-servicios.ts', { 'next/cache': { revalidatePath() {} }, 'apps/web/lib/db.ts': DB, 'apps/web/lib/panel.ts': { accesoPanel: async () => ({ negocio: { id: NEG, city_id: ciudad }, yo: { id: dueno }, partes: ['all'] }) },
      'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: dueno }) }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } });
    const sec = (await v1(`select section_id::text as s from items where id = $1`, [it('fade').id])).s;
    const guarda = (i, o = {}, visto = null) => AS.servicioGuardar(NEG, i, { name: 'Fade', en: 'Fade', desc: '', descEn: '', sec, newSec: '', price: 25, desde: false, dur: 40, buf: 0, foto: null, visible: true, extra: false, hacen: {}, opts: [], ...o }, visto);
    r = await guarda(it('fade').id, { price: 0 }); ok(!r.ok, `el panel no guarda a $0 (${r.mensaje?.es ?? r.msg?.es})`);
    r = await guarda(it('fade').id, { hacen: { [yo]: 0 } }); ok(!r.ok, `ni con el precio de una persona a $0 (${r.mensaje?.es ?? r.msg?.es})`);
    // 24 dic · Un precio sobre el tope se rechaza y dice el tope; no se guarda recortado.
    const comoEsta = async () => JSON.stringify([await v1(`select price_cents, name, svc_kind, (select jsonb_agg(to_jsonb(s) order by s.member_id) from staff_services s where s.item_id = items.id) as g from items where id = $1`, [it('fade').id]), await v1(`select svc_model, svc_rent_cents from businesses where id = $1`, [NEG])]), tal = await comoEsta();
    for (const [o, re, que] of [[{ price: 10000.01 }, /\$10,000/, 'el precio'], [{ price: -1 }, /sin signo/, 'un precio negativo'], [{ hacen: { [yo]: 25000 } }, /\$10,000/, 'el de una persona'], [{ opts: [{ t: 'Largo', tEn: 'Length', o: [{ n: 'XL', nEn: 'XL', p: 501, m: 0 }] }] }, /\$500/, 'el de una opción']]) {
      r = await guarda(it('fade').id, o); ok(!r.ok && re.test(r.mensaje?.es ?? ''), `${que} fuera del tope se rechaza (${r.mensaje?.es})`); }
    r = await AS.modeloGuardar(NEG, 'chair', 5000.5, null, ''); ok(!r.ok && /\$5,000/.test(r.mensaje?.es ?? ''), `y la renta de la silla (${r.mensaje?.es})`); ok(await comoEsta() === tal, 'y nada de eso cambió lo guardado');
    r = await guarda(it('fade').id, { price: 10000 }); ok(r.ok && (await v1(`select price_cents as c from items where id = $1`, [it('fade').id])).c === 1000000, 'el tope exacto sí entra');
    const forma = async (i) => (await v1(`select svc_kind as k, price_from as d, is_extra as x, price_cents as c, template_id is not null as t from items where id = $1`, [i]));
    r = await guarda(it('fade').id); ok(!r.ok && r.confirma?.length === 1 && (await v1(`select price_cents as c from items where id = $1`, [it('fade').id])).c === 1000000, 'de $10,000 a $25 pregunta antes y no cambia nada');
    r = await guarda(it('fade').id, {}, r.confirma); let f = await forma(it('fade').id); ok(r.ok && f.k === 'fijo' && f.c === 2500 && f.t, 'con su precio queda «fijo» y sigue ligado a su sugerido');
    r = await guarda(it('tinte_de_raiz').id, { name: 'Tinte de raíz', price: 60, desde: true, dur: 90 }); f = await forma(it('tinte_de_raiz').id); ok(r.ok && f.k === 'desde' && f.d, '«Desde · varía» queda «desde»');
    r = await guarda(it('cejas_con_navaja').id, { name: 'Cejas con navaja', price: 5, extra: true, dur: 5 }); f = await forma(it('cejas_con_navaja').id); ok(r.ok && f.k === 'extra' && f.x && f.c === 500, 'el extra queda extra');
    const v = await pub(); ok(v.s.length === 2 && v.x.join() === it('cejas_con_navaja').id, 'con precio, los dos servicios salen y el extra va aparte');

    // Dinero: el total lo cuenta el servidor, el depósito nunca pasa del total ni la comisión del depósito.
    await q(`insert into booking_policies (business_id, deposit_cents, auto_approve) values ($1, 1000, true) on conflict (business_id) do update set deposit_cents = 1000, auto_approve = true`, [NEG]);
    r = await cita(it('fade').id, { adds: [it('cejas_con_navaja').id], cents: 1, total: 1, dep: 1 });
    const op = (num) => v1(`select total_cents as t, deposit_cents as d, customer_answers as a, details from operations where number = $1`, [num]);
    let o = await op(r.numero); ok(r.ok && o.t === 3000 && o.d === 1000 && ret.at(-1).centavos === 1000 && ret.at(-1).comision <= 1000, `Fade $25 + cejas $5 = $30; se retienen $10 aunque la petición diga otra cosa (comisión ${ret.at(-1).comision} centavos)`);
    await q(`update booking_policies set deposit_cents = 50000 where business_id = $1`, [NEG]);
    r = await cita(it('fade').id); o = await op(r.numero); ok(r.ok && o.d === 2500 && ret.at(-1).centavos === 2500 && ret.at(-1).comision <= 2500, 'con un depósito de $500 sobre un servicio de $25 se retienen $25');
    r = await cita(it('cejas_con_navaja').id); ok(!r.ok, `un extra solo no se reserva (${r.msg?.es})`);
    r = await cita(it('fade').id, { adds: [it('tinte_de_raiz').id] }); ok(!r.ok, 'ni un servicio colado como extra');
    await q(`update items set price_cents = 0 where id = $1`, [it('cejas_con_navaja').id]);
    r = await cita(it('fade').id, { adds: [it('cejas_con_navaja').id] }); ok(!r.ok && !(await pub()).x.length, 'un extra del catálogo sin precio no sale ni se suma gratis');
    // El precio de la persona a $0, puesto en la base.
    await q(`insert into staff_services (item_id, member_id, price_cents) values ($1, $2, 0) on conflict (member_id, item_id) do update set price_cents = 0`, [it('fade').id, yo]);
    ok((await pub()).s.includes(it('fade').id), 'con empleados manda el precio del negocio: el $0 guardado de una persona no cuenta (24 dic)');
    await q(`update businesses set svc_model = 'chair' where id = $1`, [NEG]); // «rentan silla»: ahí sí manda el de cada quien
    const antes = ret.length; r = await cita(it('fade').id); ok(!r.ok && ret.length === antes && !(await pub()).s.includes(it('fade').id), 'con la única persona a $0, el servicio no sale ni se reserva a $0');
    // Un servicio propio, sin subcategoría ni sugerido, sigue como hoy: puede tener una persona a $0.
    await q(`update items set template_id = null, subcategory_id = null where id = $1`, [it('fade').id]); ok((await pub()).s.includes(it('fade').id), 'uno propio (sin catálogo) sigue igual que antes');
    await q(`update businesses set svc_model = 'emp' where id = $1`, [NEG]);

    // 18+, preguntas y foto: leídos del servicio, antes de retener la tarjeta.
    const TAT = 'bellcat-tat'; await q(`update businesses set status = 'active' where id = $1`, [NEG]);
    await q(NEGOCIO(TAT, dueno, '{NEG-BELL-32}', 'Tinta Bellcat'));
    await conSp(() => AC.altaCatalogo(C, { cat: CAT, negocio: TAT, ciudad, actor: dueno, op: 'local', tpls: [id('NEG-BELL-32/tatuaje_pequeno')], cust: [] }));
    await q(`update items set price_cents = 8000, sell = true, status = 'live', duration_min = 60 where business_id = $1`, [TAT]);
    await q(`insert into booking_policies (business_id, deposit_cents, auto_approve) values ($1, 2000, true) on conflict (business_id) do update set deposit_cents = 2000, auto_approve = true`, [TAT]);
    const tt = (await v1(`select id::text from items where business_id = $1`, [TAT])).id, m0 = ret.length; hora = 540;
    // S-2 · La edad del sugerido (0603) cuenta aunque su subcategoría no la pida: manda la mayor.
    await conSp(async () => {
      const CJ = 'bellcat-cej', E = (await v1(`select id::text, subcategory_id as s from service_templates where subcategory_id = 'NEG-BELL-19' and age_min = 18 order by service_templates.id limit 1`));
      await q(NEGOCIO(CJ, dueno, '{NEG-BELL-19}', 'Cejas Bellcat'));
      const x = (await v1(`insert into items (business_id, module, name, price_cents, duration_min, svc_kind, sell, status, subcategory_id, template_id) values ($1, 'svc', '{"es":"Cejas","en":"Brows"}', 9000, 60, 'fijo', true, 'live', $2, $3) returning id::text`, [CJ, E.s, E.id])).id;
      const CSX = cargarApp('apps/web/lib/catalogo-sub.ts', { 'apps/web/lib/db.ts': DB }), ed = () => CSX.edadMinima(CJ, [x], C);
      ok(await ed() === 18, 'un sugerido con 18 en una subcategoría sin edad: la reserva pide 18');
      await q(`update items set template_id = null where id = $1`, [x]); ok(await ed() === 0, 'sin ese sugerido, no pide edad');
    });
    r = await cita(tt, { neg: TAT, resp: ['En el brazo'] }); ok(!r.ok && /18 años/.test(r.msg.es) && ret.length === m0, `sin confirmar la edad no se reserva ni se toca la tarjeta (${r.msg?.es})`);
    r = await cita(tt, { neg: TAT, mayor: 'true', resp: ['En el brazo'] }); ok(!r.ok && ret.length === m0, 'un «mayor» que no es verdadero no vale');
    r = await cita(tt, { neg: TAT, mayor: true, para: 'kid', nombre: 'Leo', edad: '8–12', tutor: true, tutorV: '1', resp: ['Brazo'] }); ok(!r.ok && /mayores de 18/.test(r.msg.es) && ret.length === m0, `la cita de un niño se rechaza (${r.msg?.es})`);
    r = await cita(tt, { neg: TAT, mayor: true, resp: ['Llámame al 570-555-0100'] }); ok(!r.ok && ret.length === m0, `un teléfono en la respuesta se rechaza (${r.msg?.es})`);
    await conSp(async () => {
      await C.query(`update subcategory_profiles set ask = ask || '{"fotos":"req"}' where subcategory_id = 'NEG-BELL-32'`);
      const x = await cita(tt, { neg: TAT, mayor: true, resp: ['En el brazo'] }); ok(!x.ok && /foto/.test(x.msg.es) && ret.length === m0, `si el perfil exige foto, sin ella no se reserva (${x.msg?.es})`);
      await C.query(`update subcategory_profiles set ask = ask || '{"fotos":"opt"}' where subcategory_id = 'NEG-BELL-32'`);
    });
    r = await cita(tt, { neg: TAT, mayor: true, resp: ['En el brazo', 'de más', 'de más'] }); o = r.ok ? await op(r.numero) : null;
    ok(r.ok && ret.length === m0 + 1 && o.details.mayor === 18 && JSON.stringify(o.a).includes('En el brazo') && !JSON.stringify(o.a).includes('de más'), 'con la edad y su respuesta se reserva: quedan la edad confirmada y solo la respuesta a su pregunta');

    // «Desde»: se retiene solo el depósito, y la cita recuerda que el total es un precio «desde» (el negocio y el cliente lo leen igual).
    const CS = cargarApp('apps/web/lib/catalogo-sub.ts', { 'apps/web/lib/db.ts': DB });
    ok(o.details.desde === true && o.t === 8000 && o.d === 2000 && ret.at(-1).centavos === 2000, 'un «desde $80» con depósito de $20: se retienen $20, nada más, y la cita guarda que es «desde»');
    const al = (await v1(`insert into items (business_id, module, name, price_cents, duration_min, sell, status, svc_kind, subcategory_id, template_id) select $1, 'svc', name, 9000, 60, true, 'live', svc_kind, subcategory_id, id from service_templates where subcategory_id = 'NEG-BELL-17' and notice is not null order by id limit 1 returning id::text`, [TAT])).id; const pa = await CS.askServicio(TAT, al); ok(pa?.aviso?.es.includes('alergias') && !pa.preguntas.some((x) => SAL.test(x.es)), 'la reserva recibe el aviso y ninguna pregunta de salud');

    // El negocio ve lo que contestó (función real del panel).
    const CP = cargarApp('apps/web/lib/citas-panel.ts', { 'apps/web/lib/db.ts': DB, 'apps/web/lib/acceso-db.ts': { hayAcceso: async () => true, ponerAcceso: async () => undefined, qAcceso: (_a, t, p) => q(t, p), txAcceso: (_a, f) => f(C) }, 'apps/web/lib/pagos/pasarela.ts': PAS });
    const dp = await CP.citaPanel(TAT, r.numero, dueno); ok(dp?.of?.mayor === 18 && dp.of.respuestas.length === 1 && dp.of.respuestas[0].a === 'En el brazo' && dp.desde === true, 'el negocio ve en la cita la respuesta y la edad confirmada');
    // La edad cuenta también por un extra: una perforación añadida a un corte de niño (ronda de revisión).
    await q(`update businesses set subcategory_ids = '{NEG-BELL-01,NEG-BELL-34}' where id = $1`, [NEG]);
    const nuevo = async (sub, key, x, c) => (await v1(`insert into items (business_id, module, name, price_cents, duration_min, sell, status, svc_kind, is_extra, subcategory_id, template_id) select $1, 'svc', name, $4, 30, true, 'live', svc_kind, $5, subcategory_id, id from service_templates where subcategory_id = $2 and key = $3 returning id::text`, [NEG, sub, key, c, x])).id;
    const CN = await nuevo('NEG-BELL-01', 'corte_de_nino', false, 1500), PE = await nuevo('NEG-BELL-34', 'perforacion_adicional_en_la_misma_cita', true, 3000), nino = { para: 'kid', nombre: 'Leo', edad: '8–12', tutor: true, tutorV: '1' }; hora = 540;
    const m1 = ret.length; r = await cita(CN, { i: 3, ...nino, adds: [PE] }); ok(!r.ok && /mayores de 18/.test(r.msg.es) && ret.length === m1, 'una perforación como extra de un corte de niño se rechaza');
    r = await cita(CN, { i: 3, ...nino }); ok(r.ok, 'el corte de niño solo se reserva igual');
    const suelto = (n) => v1(`insert into items (business_id, module, name, price_cents, duration_min, sell, status) values ($1, 'svc', jsonb_build_object('es', $2::text, 'en', $2::text), 9000, 30, true, 'live') returning id::text`, [NEG, n]).then((x) => x.id);
    r = await cita(await suelto('Tatuaje a mano'), { i: 3, ...nino }); ok(!r.ok && /mayores de 18/.test(r.msg.es), 'un «Tatuaje» escrito a mano también pide 18');
    // Una opción que resta no deja en $0 lo del catálogo: ni al guardarla ni al reservar.
    const resta = [{ t: 'Largo', tEn: 'Length', o: [{ n: 'Corto', nEn: 'Short', p: -20, m: 0 }, { n: 'Largo', nEn: 'Long', p: 0, m: 0 }] }];
    r = await guarda(CN, { name: 'Corte de niño', price: 15, opts: resta }); ok(!r.ok, `el panel no guarda una opción que lo deja en $0 (${r.mensaje?.es ?? r.msg?.es})`);
    r = await guarda(CN, { name: 'Corte de niño', price: 15, visible: false, hacen: { [yo]: 0 } }); ok(!r.ok, 'ni el precio de una persona a $0, aunque se guarde oculto');
    await q(`update items set svc_opts = '[{"t":{"es":"L","en":"L"},"o":[{"n":{"es":"a","en":"a"},"p":-2000,"m":0},{"n":{"es":"b","en":"b"},"p":0,"m":0}]}]' where id = $1`, [CN]);
    r = await cita(CN, { i: 4, opts: { 0: 0 } }); ok(!r.ok, 'y puesta a mano en la base, no se reserva a $0'); r = await cita(CN, { i: 4, opts: { 0: 1 } }); ok(r.ok, 'la opción que no resta, sí');
    // S-1b · Un servicio propio (sin catálogo): el total con opciones y extras es exacto o se rechaza; el panel tampoco lo guarda.
    { const op = (p) => JSON.stringify([{ t: { es: 'L', en: 'L' }, o: [{ n: { es: 'a', en: 'a' }, p, m: 0 }, { n: { es: 'b', en: 'b' }, p: 0, m: 0 }] }]);
      const nuevo = async (nombre, cents, extra) => (await v1(`insert into items (business_id, module, section_id, name, price_cents, duration_min, svc_kind, sell, is_extra) select business_id, 'svc', section_id, jsonb_build_object('es', $2::text, 'en', $2::text), $3, 30, $4, true, $5 from items where id = $1 returning id::text`, [CN, nombre, cents, extra ? 'extra' : 'fijo', extra])).id;
      const PR = await nuevo('Propio', 2000, false), EX = await nuevo('Extra propio', 1500, true);
      await q(`update items set svc_opts = $2::jsonb where id = $1`, [PR, op(-5000)]);
      r = await cita(PR, { i: 5, opts: { 0: 0 }, adds: [EX] }); ok(!r.ok, 'un servicio propio que con sus opciones baja de $0 no se reserva, tampoco con un extra');
      await q(`update items set svc_opts = $2::jsonb where id = $1`, [PR, op(-2000)]);
      r = await cita(PR, { i: 5, opts: { 0: 0 } }); ok(!r.ok, 'ni el que con su opción queda justo en $0: a $0 solo lo que el negocio marcó «Gratis» o lo que ya era $0');
      r = await cita(PR, { i: 5, opts: { 0: 1 }, adds: [EX] }); ok(r.ok && (await v1(`select total_cents as t from operations where number = $1`, [r.numero])).t === 3500, 'con la opción que no resta, el total es el servicio más el extra: $35');
      await q(`update items set svc_opts = $2::jsonb where id = $1`, [PR, op(-500)]);
      r = await cita(PR, { i: 5, opts: { 0: 0 }, adds: [EX] }); ok(r.ok && (await v1(`select total_cents as t from operations where number = $1`, [r.numero])).t === 3000, 'la que resta $5 los resta: $30');
      await q(`update items set svc_opts = $2::jsonb where id = $1`, [PR, op(-5000)]); // una cita ya hecha cambia de hora aunque el negocio cambie las opciones; su total no se toca
      { const num = (await v1(`select number from operations where business_id = $1 and details->>'svcId' = $2 and total_cents = 3000`, [NEG, PR])).number, a = await v1(`select scheduled_at::text as t from operations where number = $1`, [num]);
        const z = await CI.enviarCita(cliente, NEG, { svc: PR, opts: { 0: 0 }, adds: [EX], con: 'any', i: 6, m: 600, para: 'me', clave: crypto.randomUUID(), cambiar: num }, 'local'), d = await v1(`select scheduled_at::text as t, total_cents as c, (select count(*)::int from change_proposals p where p.operation_id = o.id) as pr from operations o where number = $1`, [num]);
        ok(z.ok && (d.t !== a.t || d.pr > 0) && d.c === 3000, `cambiar la hora de esa cita sigue funcionando y su total no cambia${z.ok ? '' : ': ' + JSON.stringify(z)}`); }
      r = await guarda(PR, { name: 'Propio', price: 20, opts: [{ t: 'L', tEn: 'L', o: [{ n: 'a', nEn: 'a', p: -50, m: 0 }, { n: 'b', nEn: 'b', p: 0, m: 0 }] }] }); ok(!r.ok, 'y el panel no guarda esa opción en un servicio propio'); }

    // Apagada: ni edad, ni preguntas, y lo que ya tenía precio sigue saliendo.
    await enciende(false);
    r = await cita(tt, { neg: TAT }); ok(r.ok, 'con la categoría apagada, el mismo servicio se reserva como siempre, sin pedir nada nuevo');
    ok((await pub('barberia-el-primo')).s.length > 0, 'y la barbería de la semilla enseña sus servicios igual');
  } finally { await C.query('rollback').catch(() => {}); await C.end(); }
}

const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ESC = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 };
const foto = async (p, nombre, ancla) => { if (ancla) await p.getByText(ancla).locator('visible=true').first().evaluate((x) => { x.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(450); await p.screenshot({ path: path.join(CAP, `${nombre}.png`) }); };
const cabe = async (p, d) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${d}: nada se sale del ancho`);

(async () => {
  console.log('\n1 · En la base y en el servidor'); await enLaBase();
  if (process.env.SOLO_BASE) return console.log(`\n${n} comprobaciones (solo la base)`);
  ok(sql(`select catalog_on from categories where id = '${CAT}'`) === 'f', 'Belleza está apagada');
  { const F = fs.readFileSync(path.join(ENT.RAIZ, 'infra/pruebas/semilla/0001_negocios.sql'), 'utf8').split('\n').filter((l) => l.startsWith('values (') && l.includes("'NEG-BELL'"));
    ok(F.length > 20 && !F.some((l) => /espera ~?\d/.test(l)), 'la semilla de Belleza no trae ninguna espera en minutos que nadie mide'); }
  const tel = telLibre(), k = tel.slice(-4), ID = `bellcat-${k}`, NOMBRE = `Tinta Bellcat ${k}`;
  const br = await chromium.launch(), err = [];
  const nueva = async (o, lang) => { const c = await br.newContext(o); if (lang) await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  try {
    const p = await nueva(TEL); await entrarComo(p, tel, { nombre: 'Rosa', apellido: 'Prueba' });
    const u = sql(`select id from users where phone = '+1${tel}'`); sql(NEGOCIO(ID, u, '{NEG-BELL-32,NEG-BELL-01}', NOMBRE));
    sql(`insert into item_sections (business_id, module, name, sort) values ('${ID}', 'svc', '{"es":"Tatuajes","en":"Tattoos"}', 0);
         insert into items (business_id, module, section_id, name, price_cents, duration_min, price_from, svc_kind, sell, subcategory_id, template_id)
           select '${ID}', 'svc', (select id from item_sections where business_id = '${ID}'), t.name, 8000, 60, true, 'desde', true, t.subcategory_id, t.id from service_templates t where t.subcategory_id = 'NEG-BELL-32' and t.key = 'tatuaje_pequeno';
         insert into booking_policies (business_id, auto_approve) values ('${ID}', false) on conflict (business_id) do nothing`);
    const svc = sql(`select id from items where business_id = '${ID}'`);
    console.log('\n2 · Apagada: el panel y la reserva, como siempre');
    await p.goto(`${B}/panel/${ID}/vendes/servicios`); ok(await contiene(p, 'Tatuaje pequeño') && !(await texto(p)).includes('SUGERIDOS PARA TU NEGOCIO'), 'el dueño ve su servicio y ningún sugerido');
    await p.goto(`${B}/n/${ID}/cita?s=${svc}`); ok(!(await texto(p)).includes('18 años'), 'y la reserva no habla de edad');
    console.log('\n3 · Encendida solo en la prueba');
    sql(`update categories set catalog_on = true where id = '${CAT}'`);
    for (const [d, o] of [['tel', TEL], ['esc', ESC]]) {
      const x = d === 'tel' ? p : await nueva(o); if (x !== p) await entrarComo(x, tel);
      await x.goto(`${B}/panel/${ID}/vendes/servicios`); ok(await contiene(x, 'SUGERIDOS PARA TU NEGOCIO'), `${d}: el panel enseña los sugeridos de sus especialidades`);
      await cabe(x, d); await foto(x, `panel-${d}-1-sugeridos`, 'SUGERIDOS PARA TU NEGOCIO');
      if (x !== p) await x.context().close();
    }
    // S-1b · La página de Belleza: una sola fila, «Qué necesitas», con un ícono distinto por familia; «Tipo de lugar» queda en los filtros y los enlaces de antes sirven.
    for (const [d, o, lang] of [['tel', TEL], ['esc', ESC], ['esc-en', ESC, 'en']]) {
      const x = await nueva(o, lang); await x.goto(`${B}/c/belleza`); await require('../lib/su-ancho.cjs').conSuAncho(x); const f = x.locator('[data-tl="FilaIconos"]:visible').first(); await f.waitFor();
      const D = await f.locator('a').evaluateAll((E) => E.map((e) => ({ t: e.textContent.trim(), i: e.querySelector('svg')?.innerHTML ?? '' })));
      ok(D.length >= 5 && D.every((z) => z.i) && new Set(D.map((z) => z.i)).size === D.length, `${d}: ${D.length} familias, cada una con su ícono (${D.map((z) => z.t).join(' · ')})`);
      if (d !== 'tel') await x.locator('[data-tl="ColumnaFiltros"]').waitFor(); /* la fila de íconos ya está en la primera pintada de teléfono; la columna llega al medir el ancho */
      const t = await texto(x); ok(!/Qué buscas|What are you looking for/i.test(t) && await x.locator('[data-tl="PestanasCategoria"]:visible a').count() <= 1, `${d}: no sale otra fila encima`);
      if (d !== 'tel') ok((t.match(lang ? /type of place/gi : /tipo de lugar/gi) ?? []).length === 1, `${d}: «Tipo de lugar» sale una vez, en los filtros`);
      await cabe(x, d); await foto(x, `categoria-${d}`);
      if (d === 'esc') { await x.goto(`${B}/c/belleza?serv=corte`); ok(await contiene(x, 'Corte') && await x.locator('[data-tl="TarjetaCategoria"]').count() > 0, 'un enlace guardado de «Qué buscas» sigue filtrando'); }
      await x.context().close();
    }
    for (const [d, o, lang] of [['tel', TEL], ['esc', ESC], ['tel-en', TEL, 'en']]) {
      const c = await nueva(o, lang), t2 = telLibre(); await entrarComo(c, t2, { nombre: 'Lucía', apellido: 'Prueba' });
      await c.goto(`${B}/n/${ID}/cita?s=${svc}`);
      if (d !== 'esc') { // en el teléfono va por pasos: primero el día y la hora
        const bk = c.locator('[data-screen-label="APP-NEG-BOOKING · móvil"]'), hora = bk.getByRole('radio', { name: /^\d{1,2}:\d\d/, disabled: false }), dias = bk.getByRole('radio', { name: /^(LUN|MAR|MIÉ|JUE|VIE|SÁB|DOM|MON|TUE|WED|THU|FRI|SAT|SUN) / });
        await dias.first().waitFor(); for (let i = 0; i < 6 && !(await hora.count()); i++) { await dias.nth(i).click(); await c.waitForTimeout(700); }
        await hora.first().click(); await c.locator('[data-screen-label="Booking · barra"]').getByRole('button', { name: /Continuar|Continue/ }).click();
      }
      ok(await contiene(c, lang ? 'I am 18 or older' : 'Tengo 18 años o más'), `${d}: la reserva pide confirmar los 18`);
      { const ph = await c.locator('#cita-nota').locator('visible=true').first().getAttribute('placeholder'); ok(ph === (lang ? 'E.g.: fine lettering on the forearm, in black' : 'Ej.: letras finas en el antebrazo, en negro'), `${d}: el ejemplo de la nota es de tatuajes (${ph})`); }
      const caja = c.getByRole('checkbox', { name: /18/ }).locator('visible=true').first(); ok(await caja.getAttribute('aria-checked') === 'false', `${d}: sin marcar de entrada`);
      ok(!/Para un niño|For a child/i.test(await texto(c)), `${d}: no ofrece «para un niño»`);
      ok((await texto(c)).includes(lang ? 'From $80' : 'Desde $80'), `${d}: el precio «desde» se dice también al reservar`);
      await cabe(c, d); await foto(c, `reserva-${d}-1-edad`, /18/); await caja.click(); ok(await espera(async () => (await caja.getAttribute('aria-checked')) === 'true'), `${d}: se marca`);
      await foto(c, `reserva-${d}-2-marcada`, /18/);
      if (d === 'tel') { // se envía: la cita del cliente y la del negocio dicen «desde», igual que la reserva
        const barra = c.locator('[data-screen-label="Booking · barra"]'); await barra.getByRole('button', { name: 'Continuar' }).click(); ok(await contiene(c, 'No se cobra nada ahora'), 'la revisión dice «Desde $80» y que hoy no se cobra nada'); await foto(c, 'reserva-tel-3-revisa');
        await barra.getByRole('button', { name: 'Enviar solicitud' }).click(); await c.waitForURL(/\/cita\/[^/]+$/, { timeout: 20000 });
        const num = c.url().split('/').pop(); ok(await contiene(c, 'Desde $80') && await contiene(c, 'El negocio te confirma el precio final'), 'la cita del cliente dice «Desde $80»'); ok(!/[Tt]otal\s*\$80/i.test(await texto(c)), 'también en la fila del total'); await foto(c, 'cita-tel-desde', 'Desde $80');
        ok(sql(`select total_cents || '/' || deposit_cents || '/' || (details->>'desde') from operations where number = '${num}'`) === '8000/0/true', 'sin depósito no se retiene nada y la cita guarda el «desde»');
        // El detalle del panel y Soporte dicen lo mismo.
        const pn = await nueva(ESC); await entrarComo(pn, tel); await pn.goto(`${B}/panel/${ID}/hoy?det=cita:${num}`);
        ok(await contiene(pn, 'Desde $80'), 'el negocio lee «Desde $80» en el detalle de la cita'); await foto(pn, 'panel-esc-2-cita-desde', 'Desde $80'); await pn.context().close();
        await c.goto(`${B}/soporte`); const datos = await c.content(); ok(!datos.includes('"s":"$80"') || /"s":"\$80","desde":true/.test(datos.replaceAll('\\"', '"')), 'y Soporte recibe el «desde»');
        // El aviso fijo: se lee antes de reservar; no pregunta nada.
        const con = sql(`insert into items (business_id, module, section_id, name, price_cents, duration_min, svc_kind, sell, subcategory_id, template_id) select '${ID}', 'svc', (select id from item_sections where business_id = '${ID}'), t.name, 9000, 60, 'fijo', true, t.subcategory_id, t.id from service_templates t where t.subcategory_id = 'NEG-BELL-17' and t.notice is not null order by t.id limit 1 returning id`).split('\n')[0];
        for (const [l2, frase] of [['es', 'Si tienes alergias, estás embarazada o tomas medicinas'], ['en', 'If you have allergies, are pregnant or take medication']]) {
          const z = await nueva(ESC, l2); await entrarComo(z, t2); await z.goto(`${B}/n/${ID}/cita?s=${con}`);
          ok(await contiene(z, frase) && !/¿[^?]*(alergia|embarazada)/i.test(await texto(z)), `${l2}: el aviso sale antes de reservar y no se pregunta nada de salud`); await foto(z, `reserva-esc-${l2}-aviso`, frase); await z.context().close();
        }
      }
      await c.context().close();
    }
    ok(!err.length, `sin errores en la pantalla${err.length ? `: ${err[0].slice(0, 200)}` : ''}`);
  } finally {
    sql(`update categories set catalog_on = false where id = '${CAT}'; update businesses set status = 'hidden' where id = '${ID}'`);
    await br.close();
  }
  console.log(`\n${n} comprobaciones: el catálogo de Belleza`);
})().catch((e) => { console.error(e); process.exit(1); });
