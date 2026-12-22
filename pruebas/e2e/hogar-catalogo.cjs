// 22 dic (CA-7a, porción H; plan docs/diseno/plan/ca7a.md, comprobaciones 5, 6 y 9) · El catálogo de Hogar en la base, en el servidor y en la pantalla.
//   1. En una transacción que se deshace (SQL y el SERVIDOR real, pruebas/lib/ts-servidor.cjs): cada columna nueva de la plantilla guarda lo de la lista; lo que pide
//      permiso no se enciende ni con SQL ni con la acción del Super Admin, y su control se lee de la plantilla; con la categoría apagada un sugerido no se liga ni
//      con la petición a mano; el alta crea sin precio, sin opciones y sin lo apagado; los alias encuentran el servicio solo con la categoría encendida, por su índice.
//   2. Super Admin (iPhone 15 y escritorio 1280): Hogar apagada se VE entera: familias, perfiles, sugeridos, los 7 apagados con su motivo, ES y EN; sin editar.
//   3. Apagada, el dueño no ve sugeridos y el alta usa su lista; encendida (solo dentro de la prueba), sí: panel, alta, chips y botón de la tarjeta.
// Capturas en docs/capturas/hogar/ (PRUEBAS_CAPTURAS cambia el destino). Al terminar, Hogar queda como estaba (apagada).
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/hogar-catalogo.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { chromium } = require('playwright');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const B = ENT.B, CAT = 'NEG-HOGAR', ADM = '5705550199', DUENO = '5705550222', CLIENTA = '5705550122', NEG = 'plomeria-rodriguez';
const CAP = process.env.PRUEBAS_CAPTURAS || path.join(ENT.RAIZ, 'docs', 'capturas', 'hogar'); fs.mkdirSync(CAP, { recursive: true });
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
// Los rótulos de la fila de íconos llevan guiones de corte invisibles (U+00AD).
const contieneN = (p, t) => espera(async () => (await texto(p)).replace(/\u00ad/g, '').includes(t));
const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, ESC = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 };
const foto = async (p, nombre, ancla) => { if (ancla) await p.getByText(ancla).first().evaluate((x) => { x.scrollIntoView({ block: 'start' }); window.scrollBy(0, -130); }); else await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(450); await p.screenshot({ path: path.join(CAP, `${nombre}.png`) }); };
const cabe = async (p, d) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${d}: nada se sale del ancho`);
const LISTA = JSON.parse(fs.readFileSync(path.join(ENT.RAIZ, 'packages/db/catalogo/hogar.json'), 'utf8'));

async function enLaBase() {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0;
  const conSp = async (f) => { const s = `hc_${++n}`; await C.query(`savepoint ${s}`); try { const r = await f(); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p)), v1 = async (t, p) => (await q(t, p)).rows[0], cod = async (t, p) => { try { await q(t, p); return 'pasó'; } catch (e) { return e.constraint || e.code; } };
  const DB = { db: () => ({ query: q }), tx: (f) => conSp(() => f(C)) };
  try {
    await C.query('begin');
    const yo = (await v1(`select u.id::text as id from users u order by u.created_at, u.id limit 1`)).id, auditados = [];
    const T = new Map((await q(`select id::text, subcategory_id || '/' || key as k, status, control, control_reason as motivo, license_need as permiso, section, opts, alias, marks, notice from service_templates where subcategory_id like 'NEG-HOGAR-%'`)).rows.map((x) => [x.k, x]));
    // La base dice lo mismo que la lista, sugerido por sugerido.
    const mal = [];
    for (const s of LISTA.subcategorias) for (const t of s.servicios) {
      const x = T.get(`${s.id}/${t.key}`), g = t.control?.grupo ?? 'normal', f = t.fuera ?? {};
      if (!x || x.control !== g || x.status !== (g === 'normal' ? 'on' : 'off') || (g !== 'normal' && (x.motivo?.es !== t.control.porque || !x.motivo.en || x.permiso !== t.control.permiso.license_kind_propuesta))
        || x.section?.es !== f.seccion || !x.section.en || x.opts.length !== (f.grupos ?? []).length || (f.alias ?? '').split(',').map((a) => a.trim()).filter(Boolean).join() !== x.alias.join() || (f.marcas ?? []).join() !== x.marks.join()
        || (t.control?.aviso?.es ?? null) !== (x.notice?.es ?? null)) mal.push(`${s.id}/${t.key}`);
    }
    ok(T.size === 586 && !mal.length, `los 586 sugeridos llevan su control, motivo, permiso, sección, opciones, alias, marcas y aviso${mal.length ? ` (no: ${mal.slice(0, 4)})` : ''}`);
    const hechas = LISTA.subcategorias.flatMap((s) => s.servicios).flatMap((x) => x.preguntas ?? []), enBase = Number((await q(`select coalesce(sum(jsonb_array_length(questions)), 0) as n from service_templates where subcategory_id like 'NEG-HOGAR-%'`)).rows[0].n);
    ok(hechas.length > 0 && enBase === hechas.length && !LISTA.subcategorias.flatMap((s) => s.servicios).some((x) => x.fuera?.preguntas_en_espera?.length), `se cargan todas las preguntas de la lista (${enBase} de ${hechas.length}), sin ninguna en espera`);
    const op = [...T.values()].flatMap((x) => x.opts);
    ok(op.length === 266 && op.every((g) => g.t.es && g.t.en && g.o.length >= 2 && g.o.every((o) => o.n.es && o.n.en && o.p === 0 && o.m === 0)), `los ${op.length} grupos de opciones, con la forma de items.svc_opts, en los dos idiomas y sin precio`);

    // Comprobación 5 y permisos · Lo que pide permiso no se enciende: ni la base ni la acción del Super Admin, con la categoría apagada o encendida.
    const cam = T.get('NEG-HOGAR-53/instalacion_de_camaras_de_seguridad');
    ok(await cod(`update service_templates set status = 'on' where id = $1`, [cam.id]) === 'service_templates_control_apagado', 'la base no deja encender un sugerido que pide permiso');
    ok(await cod(`update service_templates set control = 'permiso' where id = $1`, [T.get('NEG-HOGAR-02/reparacion_de_fuga').id]) !== 'pasó', 'ni ponerle control a uno encendido sin apagarlo y decir por qué');
    ok(await cod(`update service_templates set opts = '[{"t":{"es":"Tamaño"},"o":[{"n":{"es":"Uno"},"p":500,"m":0},{"n":{"es":"Dos"},"p":0,"m":0}]}]' where id = $1`, [T.get('NEG-HOGAR-02/reparacion_de_fuga').id]) === 'service_templates_opts_ok', 'una opción de un sugerido no lleva precio');
    const AS = cargarApp('apps/web/app/admin/acciones-catalogo-sub.ts', { 'next/cache': { revalidatePath() {} }, 'apps/web/lib/db.ts': DB, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
      'apps/web/lib/admin.ts': { staff: async () => ({ id: yo, puede: () => true }), auditar: async (_c, e) => { auditados.push(e); } } });
    let r = await AS.plantillaEstado(cam.id, true, 'prueba');
    ok(!r.ok, `apagada la categoría, el Super Admin no lo enciende (${r.mensaje})`);
    const enciende = (v) => q(`update categories set catalog_on = $2 where id = $1`, [CAT, v]);

    // Con la categoría apagada, un sugerido no se liga ni con la petición a mano (oficioGuardar real).
    const neg = (await v1(`select b.id, b.city_id as ciudad, b.owner_user_id::text as dueno, (select s.id::text from item_sections s where s.business_id = b.id and s.module = 'svc' and s.removed_at is null order by s.id limit 1) as sec from businesses b where b.id = $1`, [NEG]));
    const AO = cargarApp('apps/web/app/panel/acciones-oficios.ts', { 'next/cache': { revalidatePath() {} }, 'apps/web/lib/db.ts': DB, 'apps/web/lib/panel.ts': { accesoPanel: async () => ({ negocio: { id: NEG, city_id: neg.ciudad }, yo: { id: yo }, partes: ['all'] }) },
      'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: yo }) }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } });
    const fuga = T.get('NEG-HOGAR-02/reparacion_de_fuga'), forma = (o) => ({ name: 'Reparación de fuga', en: 'Leak repair', desc: '', descEn: '', sec: neg.sec, newSec: '', k: 'fijo', cents: 12000, dur: 90, a: {}, foto: null, visible: true, subcategory_id: 'NEG-HOGAR-02', template_id: fuga.id, ...o });
    r = await AO.oficioGuardar(NEG, 'new', forma({}));
    ok(!r.ok && /ya no está/.test(r.mensaje.es), `apagada: ligar un servicio a un sugerido se rechaza (${r.mensaje?.es})`);
    await enciende(true);
    r = await AS.plantillaEstado(cam.id, true, 'prueba');
    ok(!r.ok && /permiso/i.test(r.mensaje) && !auditados.length, `encendida la categoría, tampoco se enciende y se dice por qué (${r.mensaje})`);
    r = await AO.oficioGuardar(NEG, 'new', forma({ template_id: cam.id, subcategory_id: null }));
    ok(!r.ok, `el negocio no puede ligar el que pide permiso (${r.mensaje?.es})`);
    r = await AO.oficioGuardar(NEG, 'new', forma({}));
    const mio = await v1(`select svc_opts as opts, template_id::text as tpl, subcategory_id as sub, sell from items where business_id = $1 and template_id = $2`, [NEG, fuga.id]);
    ok(r.ok && mio.tpl === fuga.id && JSON.stringify(mio.opts) === '[]', 'encendida: el sugerido se agrega con su precio; las opciones de la lista NO se copian');

    // «Presupuesto en tu casa» de la lista (204 sugeridos «pres» y 43 «visita»): con la marca «Gratis» del dueño se publica y se reserva; a $0 sin ella, no (decisión CZ; las
    // reglas, una a una, en cat-abierto-precio 4b).
    const VP = cargar('apps/web/lib/visible-publico.ts'), pres = (await v1(`select id::text, name from service_templates where subcategory_id = 'NEG-HOGAR-02' and svc_kind = 'pres' and status = 'on' order by sort limit 1`));
    const gr = (o) => AO.oficioGuardar(NEG, 'new', forma({ name: pres.name.es, en: '', k: 'pres', cents: 0, template_id: pres.id, ...o }));
    r = await gr({}); ok(!r.ok && /Ponle tu precio/.test(r.mensaje.es), `un presupuesto sugerido a $0, sin decir nada, no sale (${r.mensaje?.es})`);
    r = await gr({ gratis: true });
    ok(r.ok && (await v1(`select (${VP.SERVICIO_VIVO('i')}) as v from items i where i.id = $1`, [r.id])).v && (await v1(`select filter_values @> array['presfree'] as v from businesses where id = $1`, [NEG])).v, 'marcado «Gratis», sale en la ficha y el negocio entra en «Presupuesto gratis»');
    const VI = cargarApp('apps/web/lib/visitas.ts', { 'apps/web/lib/db.ts': DB }), horas = () => conSp(() => VI.horasVisita(NEG, { svc: r.id, opts: {}, adds: [], z: null, w: null, n: 1 }, 1, null)), h1 = await horas();
    await q(`update items set is_free = false where id = $1`, [r.id]);
    ok(h1 && (await horas()) === null, 'y se reserva (da horas); sin la marca, el mismo servicio a $0 no da ninguna');
    await q(`update items set is_free = true where id = $1`, [r.id]);
    // Revisión del 22 dic: una opción o un extra con precio, o pasar a una forma que no puede ser gratis, apagan la marca vengan de donde vengan (0531).
    for (const [set, que] of [[`svc_opts = '[{"t":{"es":"A","en":"A"},"o":[{"n":{"es":"x","en":"x"},"p":0,"m":0},{"n":{"es":"y","en":"y"},"p":5000,"m":0}]}]'::jsonb`, 'una opción con precio'], [`svc_attrs = svc_attrs || '{"x":[{"n":{"es":"x","en":"x"},"p":900,"m":0}]}'::jsonb`, 'un extra con precio'], [`svc_kind = 'hora'`, 'pasar a «por hora»']]) {
      await C.query('savepoint marca'); await q(`update items set ${set} where id = $1`, [r.id]); const m = (await v1(`select is_free as g from items where id = $1`, [r.id])).g; await C.query('rollback to savepoint marca');
      ok(m === false, `${que} apaga «Gratis» en la base`);
    }
    // El Compa lo dice con la misma palabra, nunca «$0».
    const CN = cargarApp('apps/web/lib/compa/contexto-negocio.ts', { 'apps/web/lib/db.ts': DB });
    await q(`update items set sort = -100 where id = $1`, [r.id]); const cn = await CN.contextoNegocio(NEG, 'es', ['menu'], null), dice = JSON.stringify(cn);
    ok(dice.includes(`"precio":"Gratis"`) && !/"precio":"(desde )?\$0"/.test(dice), 'El Compa dice «Gratis», nunca «$0» ni «desde $0»');
    // H2 · Apagada, el perfil cargado no le pide nada nuevo a un servicio que ya está ligado a su especialidad.
    const CS = cargarApp('apps/web/lib/catalogo-sub.ts', { 'apps/web/lib/db.ts': DB }), pide = () => CS.askServicio(NEG, r.id), con = await pide();
    await q(`update categories set catalog_on = false where id = $1`, [CAT]); const sin = await pide(); await q(`update categories set catalog_on = true where id = $1`, [CAT]);
    ok(con !== null && sin === null, 'con la categoría apagada, la reserva no pide lo del perfil');
    ok((await v1(`select count(*)::int as n from service_templates where svc_kind in ('pres', 'visita') and subcategory_id like 'NEG-HOGAR-%'`)).n === 247, 'los 247 sugeridos de visita y presupuesto pueden marcarse');

    // El alta: todo sin precio y sin vender, sin opciones y sin lo apagado aunque se pida.
    const otro = (await v1(`select id from businesses where category_id = $1 and status = 'active' and id <> $2 order by id limit 1`, [CAT, NEG])).id;
    await q(`update businesses set subcategory_ids = array['NEG-HOGAR-53', 'NEG-HOGAR-02'] where id = $1`, [otro]);
    const AC = cargarApp('apps/web/lib/onb/alta-catalogo.ts', { 'apps/web/lib/db.ts': DB });
    const nAlta = await conSp(() => AC.altaCatalogo(C, { cat: CAT, negocio: otro, ciudad: neg.ciudad, actor: yo, op: 'casa', tpls: [cam.id, T.get('NEG-HOGAR-53/configuracion_de_camaras_en_tu_celular').id, fuga.id], cust: [] }));
    const filas = (await q(`select i.price_cents as cents, i.sell, i.is_free as gratis, i.svc_opts as opts, t.status, t.key from items i join service_templates t on t.id = i.template_id where i.business_id = $1`, [otro])).rows;
    ok(nAlta === 2 && filas.length === 2 && filas.every((f) => f.cents === 0 && !f.sell && !f.gratis && JSON.stringify(f.opts) === '[]' && f.status === 'on'), `el alta crea 2 filas sin precio, sin vender y sin opciones; el que pide permiso no se crea (${filas.map((f) => f.key)})`);

    // H5 · Alias en Buscar: la plantilla, no la fila. «quitar aislamiento» no está en el nombre «Retiro de aislamiento viejo».
    const ais = T.get('NEG-HOGAR-27/retiro_de_aislamiento_viejo'), c = await v1(`select st_y(center::geometry) as lat, st_x(center::geometry) as lng from cities where id = $1`, [neg.ciudad]);
    await q(`insert into items (business_id, module, section_id, name, price_cents, svc_kind, duration_min, sell, subcategory_id, template_id) values ($1, 'svc', $2, '{"es":"Retiro de aislamiento viejo","en":"Old insulation removal"}', 30000, 'fijo', 120, true, 'NEG-HOGAR-27', $3)`, [NEG, neg.sec, ais.id]);
    const BU = cargarApp('apps/web/lib/buscar.ts', { 'apps/web/lib/db.ts': DB }), BP = cargarApp('apps/web/lib/buscar-platos.ts', { 'apps/web/lib/db.ts': DB });
    const punto = { ciudad: neg.ciudad, lat: Number(c.lat), lng: Number(c.lng), rad: 60 };
    const busca = async (t) => { const E = await BU.entender(t), p = await BP.platos(E, { punto }), g = await BU.negocios(E, { punto, limite: 50 }), z = await BP.porQue(E, { punto, ids: [NEG] }); return { s: p.items.filter((x) => x.biz === NEG && x.name.es === 'Retiro de aislamiento viejo').length, n: !g.parcial && g.items.some((x) => x.id === NEG), z: z.get(NEG)?.name.es }; };
    let e = await busca('quitar aislamiento');
    ok(e.s === 1 && e.n && e.z === 'Retiro de aislamiento viejo', `encendida, un alias encuentra el servicio (una vez), su negocio y la razón de la fila (${JSON.stringify(e)})`);
    e = await busca('retiro de aislamiento');
    ok(e.s === 1, 'por su nombre sale una sola vez (las dos ramas no lo duplican)');
    await q(`update items set removed_at = now() where business_id = $1 and template_id = $2`, [NEG, ais.id]);
    ok((await busca('quitar aislamiento')).s === 0, 'un servicio que su ficha no muestra tampoco sale por el alias');
    await q(`update items set removed_at = null where business_id = $1 and template_id = $2`, [NEG, ais.id]);
    await enciende(false);
    e = await busca('quitar aislamiento');
    ok(e.s === 0 && !e.n && !e.z, 'apagada la categoría, los alias no cuentan');
    await enciende(true);
    // H5 · Las TRES consultas (negocios, platos y la razón de la fila), con el SQL que de verdad manda la app: la rama del alias entra por sus índices y la del nombre
    // sigue usando los suyos. En una base chica el planificador prefiere leer la tabla: sin esa opción se ve si el índice se PUEDE usar (con `n` materializado, o sin
    // «removed_at is null» en porQue(), no se puede). Medido aparte con 120,000 servicios y sin forzar nada: buscar-platos.ts.
    const capt = [], BPc = cargarApp('apps/web/lib/buscar-platos.ts', { 'apps/web/lib/db.ts': { db: () => ({ query: async (t, p) => { capt.push([t, p]); return q(t, p); } }) } }), E5 = await BU.entender('quitar aislamiento');
    await BPc.platos(E5, { punto }); await BPc.porQue(E5, { punto, ids: [NEG] });
    ok(capt.length >= 2, 'el SQL de platos() y de porQue(), capturado');
    const plan = async (t, p) => { await C.query('set local enable_seqscan = off'); const r = (await q(`explain ${t}`, p)).rows.map((x) => x['QUERY PLAN']).join('\n'); await C.query('set local enable_seqscan = on'); return r; };
    for (const [n, t, p] of [['negocios()', BP.NEGOCIOS_POR_PLATO('$2'), [neg.ciudad, 'quitar:*A & aislamiento:*A']], ['platos()', ...capt.find(([t]) => /hit as \(/.test(t))], ['porQue()', ...capt.find(([t]) => /distinct on/.test(t))]]) {
      const x = await plan(t, p);
      ok(/service_templates_alias_gin/.test(x) && /items_template_idx/.test(x) && (n === 'porQue()' ? /items_search_gin|Bitmap Index Scan on items_biz_idx|items_biz_idx on items x\b/ : /items_search_gin/).test(x) && !/items_pkey on items x\b/.test(x) && !/Seq Scan on (items|service_templates)\b/.test(x), `EXPLAIN de ${n}: el alias entra por service_templates_alias_gin e items_template_idx, el nombre por su índice, y nadie lee la tabla entera`);
    }
  } finally { await C.query('rollback').catch(() => {}); await C.end(); }
}

// Hasta D1 del alta por la pantalla (como alta-catalogo.cjs).
async function hastaD1(p, tel, subs, nombre) {
  const seguir = () => p.getByText('Seguir', { exact: true }).last().click();
  await p.goto(B + '/publica'); await p.getByText('Publica tu negocio en 5 minutos').waitFor();
  await p.getByPlaceholder('(570) 555-0134').fill(tel); await p.getByText('Enviarme el código').click();
  const cod = await p.locator('[data-modo-pruebas] b').textContent({ timeout: 8000 });
  await p.getByPlaceholder('······').fill(cod.trim()); await p.getByText('Verificar').click();
  await p.getByText('¿Cómo te llamas?').waitFor(); await p.getByPlaceholder('Rafael').fill('Lucía'); await p.getByPlaceholder('Núñez').fill('Prueba'); await seguir();
  await p.getByText('¿Qué tipo de negocio tienes?').waitFor({ timeout: 10000 });
  await p.getByText('Hogar', { exact: true }).first().click(); await p.locator('text=/¿QUÉ HACES/').waitFor({ timeout: 8000 });
  for (const s of subs) { const x = p.locator(`[data-screen-label="ONB-NEG-B1 · tu negocio"] span:has-text("${s}")`).first(); if (!(await x.count())) await p.getByText(/^Ver (más|todas)/).first().click().catch(() => {}); await x.click(); }
  await p.getByPlaceholder(/^Ej\.: /).first().fill(nombre); await p.waitForTimeout(700); await seguir();
  await p.locator('[data-screen-label^="ONB-NEG-C1"], [data-screen-label^="ONB-NEG-D1"]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(300);
  for (let i = 0; i < 6 && await p.locator('text=RESPONDE LO QUE FALTA').count(); i++) {
    const g = p.locator('[data-screen-label^="ONB-NEG-C1"]').first().locator(':scope > div');
    for (let k = 0, n = await g.count(); k < n; k++) { const o = g.nth(k).locator('div[role=button], span[style*="border-radius: 999px"], div[style*="cursor: pointer"]').first(); if (await o.count()) await o.click().catch(() => {}); await p.waitForTimeout(80); }
  }
  if (await p.locator('[data-screen-label^="ONB-NEG-C1"]').count()) await seguir();
  await p.locator('[data-screen-label^="ONB-NEG-D1"]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(600);
}

(async () => {
  console.log('\n1 · En la base y en el servidor'); await enLaBase();
  const ON0 = sql(`select catalog_on from categories where id = '${CAT}'`);
  const FV0 = sql(`select filter_values from businesses where id = '${NEG}'`);
  ok(ON0 === 'f', 'Hogar está apagada');
  const { telLibre } = require('../lib/negocio-nuevo.cjs');
  const br = await chromium.launch(), err = []; 
  const nueva = async (o, lang) => { const c = await br.newContext(o); if (lang) await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  try {
    console.log('\n2 · El Super Admin la ve entera, apagada');
    for (const [d, o] of [['tel', TEL], ['esc', ESC]]) {
      const p = await nueva(o); await entrar(p, ADM);
      await p.goto(B + `/admin/catalogo?c=${CAT}`);
      ok(await contiene(p, 'Cargada y apagada: ningún negocio ni cliente ve nada de esto.'), `${d}: dice que está cargada y apagada`);
      const t = await texto(p);
      ok(t.includes('FAMILIAS · 10/10') && t.includes('Plomería, electricidad y clima') && t.includes('58 perfiles') && t.includes('SUGERIDOS APAGADOS · 7'), `${d}: sus 10 familias, 58 perfiles y los 7 apagados`);
      const motivos = LISTA.subcategorias.flatMap((s) => s.servicios).filter((x) => x.control?.grupo === 'permiso');
      ok(motivos.length === 7 && motivos.every((x) => t.includes(x.es) && t.includes(x.control.porque)), `${d}: cada apagado con su motivo a la vista`);
      ok(/servicios sugeridos · \d+ apagados? · Cerraduras, cámaras y conexión/.test(t), `${d}: cada subcategoría dice cuántos sugeridos, cuántos apagados y su familia`);
      await cabe(p, d); await foto(p, `sa-${d}-1-hogar-apagada`, 'EXPERIENCIA POR SUBCATEGORÍA'); await foto(p, `sa-${d}-2-apagados-por-permiso`, /^SUGERIDOS APAGADOS/);
      await p.goto(B + `/admin/catalogo?c=${CAT}&s=NEG-HOGAR-53`);
      ok(await contiene(p, 'La experiencia de esta categoría está apagada'), `${d}: la subcategoría dice que nadie más la ve`);
      const s = await texto(p), sub = LISTA.subcategorias.find((x) => x.id === 'NEG-HOGAR-53');
      ok(sub.servicios.every((x) => s.includes(x.es)), `${d}: están sus ${sub.servicios.length} sugeridos`);
      ok((s.match(/PIDE PERMISO/g) ?? []).length === 4 && s.includes('Licencia de instalador de sistemas de seguridad'), `${d}: los 4 apagados dicen «pide permiso», cuál y por qué`);
      ok(await p.getByRole('button', { name: 'Editar', exact: true }).count() === 0 && await p.getByRole('button', { name: 'Agregar servicio', exact: true }).count() === 0, `${d}: apagada se revisa, no se edita`);
      await cabe(p, d); await foto(p, `sa-${d}-3-subcategoria`); await foto(p, `sa-${d}-4-sugeridos`, 'Instalación de cámaras de seguridad');
      await p.getByRole('listitem').filter({ hasText: 'Instalación de cámaras de seguridad' }).getByRole('button', { name: 'Ver', exact: true }).click();
      ok(await contiene(p, 'OPCIONES DE LA LISTA') && await contiene(p, '2 cámaras · 4 cámaras · 6 cámaras · 8 cámaras') && await contiene(p, 'cctv · camaras de vigilancia') && await contiene(p, 'Sigue apagado hasta que To’Latino pueda comprobar ese permiso.'), `${d}: «Ver» enseña el sugerido entero (motivo, opciones, alias, preguntas)`);
      await cabe(p, d); await foto(p, `sa-${d}-5-uno-por-permiso`);
      await p.context().close();
    }
    const en = await nueva(TEL, 'en'); await entrar(en, ADM); await en.goto(B + `/admin/catalogo?c=${CAT}&s=NEG-HOGAR-53`);
    ok(await contiene(en, 'NEEDS A PERMIT') && await contiene(en, 'Security system installer license') && await contiene(en, 'Several states require a license to install security'), 'en inglés, el permiso y el motivo también');
    ok(!(await texto(en)).includes('Varios estados piden licencia'), 'y sin el motivo en español');
    await foto(en, 'sa-tel-6-en-ingles', 'Security camera installation'); await en.context().close();

    console.log('\n3 · Apagada: el dueño y el alta, como siempre');
    const due = await nueva(TEL); await entrar(due, DUENO);
    await due.goto(B + `/panel/${NEG}/vendes/servicios`); ok(await contiene(due, 'Precio completo antes de empezar'), 'el dueño ve sus servicios');
    ok(!(await texto(due)).includes('SUGERIDOS PARA TU NEGOCIO'), 'y ningún sugerido');
    const cli = await nueva(TEL); await cli.goto(B + '/c/hogar'); await cli.waitForLoadState('networkidle').catch(() => {});
    ok(!(await texto(cli)).replace(/\u00ad/g, '').includes('Cerraduras, cámaras y conexión'), 'la categoría no enseña las familias');

    console.log('\n4 · Encendida solo en la prueba');
    sql(`update categories set catalog_on = true where id = '${CAT}'`);
    for (const [d, o] of [['tel', TEL], ['esc', ESC]]) {
      const p = d === 'tel' ? due : await nueva(o); if (d === 'esc') await entrar(p, DUENO);
      await p.goto(B + `/panel/${NEG}/vendes/servicios`); ok(await contiene(p, 'SUGERIDOS PARA TU NEGOCIO') && await contiene(p, 'Reparación de fuga'), `${d}: el panel sugiere los de sus especialidades`);
      await cabe(p, `panel ${d}`); await foto(p, `on-${d}-1-panel-sugeridos`, 'SUGERIDOS PARA TU NEGOCIO');
    }
    // «Gratis» (decisión CZ) · Un presupuesto sugerido no se guarda a la vista sin precio; con la marca del dueño, sale en su página con esa palabra.
    const PRES = 'Cambio de tubería de agua', tPres = sql(`select id from service_templates where subcategory_id = 'NEG-HOGAR-02' and name->>'es' = '${PRES}'`);
    for (const [d, o] of [['esc', ESC], ['tel', TEL]]) { // el teléfono, de último: es el que lo guarda
      const p = d === 'tel' ? due : await nueva(o); if (d === 'esc') await entrar(p, DUENO);
      const v = (l) => l.filter({ visible: true }).first();
      await p.goto(B + `/panel/${NEG}/vendes/servicios`); await contiene(p, 'SUGERIDOS PARA TU NEGOCIO'); await v(p.getByText(/^Plomería · \d+$/)).click();
      await v(p.getByText(/^Ver los \d+ sugeridos$/)).click(); await v(p.getByText(PRES, { exact: true })).click();
      ok(await contiene(p, 'Para guardar falta: el precio, o marca «Gratis».') && !(await texto(p)).includes('0 = GRATIS'), `${d}: a $0 dice que falta el precio o marcar «Gratis»`);
      await v(p.locator('[role="switch"][aria-label="Gratis"]')).click();
      ok(await contiene(p, 'Tu página dice «Gratis» y se reserva sin depósito.') && !(await texto(p)).includes('Para guardar falta') && !(await texto(p)).includes('LA VISITA PARA MEDIR'), `${d}: marcado, ya se puede guardar y no pide precio`);
      await cabe(p, `gratis ${d}`); await v(p.getByText('Tu página dice «Gratis» y se reserva sin depósito.')).evaluate((x) => x.scrollIntoView({ block: 'center' })); await p.waitForTimeout(300); await p.screenshot({ path: path.join(CAP, `on-${d}-4-gratis.png`) });
      if (d === 'esc') { await p.context().close(); continue; }
      await v(p.getByRole('button', { name: 'Agregar', exact: true }).last()).click();
      ok(await espera(() => sql(`select is_free and sell and price_cents = 0 from items where business_id = '${NEG}' and template_id = ${tPres} and removed_at is null`) === 't'), 'guardado con la marca, a la vista');
      await cli.goto(B + `/n/${NEG}?tab=svc`); ok(await contiene(cli, PRES), 'la ficha lo enseña');
      ok(/Cambio de tubería de agua.{0,220}Gratis/.test(await texto(cli)), 'con la palabra «Gratis»');
      await cli.getByText(PRES).filter({ visible: true }).first().evaluate((x) => x.scrollIntoView({ block: 'center' })); await cli.waitForTimeout(450); await cli.screenshot({ path: path.join(CAP, 'on-tel-5-ficha-gratis.png') });
      // Reservarlo de punta a punta con un negocio que SÍ retiene depósito: la pantalla dice «Gratis» (nunca «$0» ni «Desde»), no pide tarjeta y la cita queda en $0.
      const POL = sql(`select coalesce(deposit_cents, 0) from booking_policies where business_id = '${NEG}'`); sql(`update booking_policies set deposit_cents = 2500 where business_id = '${NEG}'`);
      // La casa de la clienta, como la prepara pq4e: la misma dirección, dentro de la zona del negocio.
      const ANA = `(select id from users where phone = '+1${CLIENTA}')`, OAK = `user_id = ${ANA} and street = '112 W Oak St' and removed_at is null`;
      sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) select ${ANA}, 'casa', '112 W Oak St', '18201', ST_SetSRID(ST_MakePoint(-75.9775, 40.9584), 4326)::geography, 'numero', 'hzl', false where not exists (select 1 from user_addresses where ${OAK})`);
      sql(`insert into user_homes (user_id, address_id, kind, tenure, is_default) select ${ANA}, id, 'casa', 'dueno', false from user_addresses where ${OAK} and not exists (select 1 from user_homes h where h.user_id = ${ANA} and h.address_id = user_addresses.id and h.removed_at is null) limit 1`);
      sql(`update user_homes set tenure = 'dueno', is_default = false where user_id = ${ANA} and removed_at is null; update user_homes set is_default = true where user_id = ${ANA} and removed_at is null and address_id = (select id from user_addresses where ${OAK} limit 1)`);
      const cl = await nueva(TEL); await entrar(cl, CLIENTA); const idP = sql(`select id from items where business_id = '${NEG}' and template_id = ${tPres} and removed_at is null`), antesOp = sql(`select coalesce(max(id), 0) from operations`);
      try {
        await cl.goto(B + `/n/${NEG}/visita?s=${idP}`); const bh = cl.locator('[data-screen-label="APP-NEG-HOGAR-BOOKING · móvil"]'), barra = cl.locator('[data-screen-label="Booking · barra"]'); await barra.waitFor();
        const limpia = async (q) => { const t = (await barra.innerText()) + ' ' + (await bh.innerText()); ok(/Gratis/.test(t) && !/\$0(?![\d.,])[^]{0,3}$/m.test(await barra.innerText().then((x) => (q === 'pago' ? '' : x))) && !/Desde\s*(\$0|Gratis)/i.test(t), `reserva (${q}): dice «Gratis», sin «$0» ni «Desde»`); };
        await limpia('servicio'); await cl.waitForTimeout(300); await cl.screenshot({ path: path.join(CAP, 'on-tel-6-reserva-gratis.png') });
        await barra.getByRole('button', { name: 'Continuar' }).click(); await bh.getByText('LLEGA ENTRE').waitFor();
        const franja = bh.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /\d (AM|PM)–\d+ (AM|PM)/ }).first(); await franja.waitFor(); await franja.click();
        await barra.getByRole('button', { name: 'Continuar' }).click(); await bh.getByText('CÓMO SE COBRA').waitFor(); await limpia('pago'); await cl.waitForTimeout(300); await cl.screenshot({ path: path.join(CAP, 'on-tel-7-reserva-gratis-pago.png'), fullPage: true });
        await barra.getByRole('button', { name: /Enviar solicitud|Confirmar/ }).click(); await cl.waitForURL(/\/cita\/C-\d+/);
        const num = cl.url().split('/cita/')[1].split('?')[0];
        ok(sql(`select total_cents || '|' || deposit_cents || '|' || pay_mode || '|' || (select count(*) from payments where operation_id = o.id) from operations o where number = '${num}'`) === '0|0|local|0', `la cita ${num} queda en $0, sin depósito y sin ningún cobro, aunque el negocio retiene $25`);
        ok(await contiene(cl, 'La visita es gratis') && /TOTAL Gratis/.test(await texto(cl)) && !/\$0(?!\d)/.test(await texto(cl)), 'la cita dice «Gratis», nunca «$0»');
        await cl.waitForTimeout(500); await cl.screenshot({ path: path.join(CAP, 'on-tel-8-cita-gratis.png'), fullPage: true });
      } finally { sql(`update booking_policies set deposit_cents = ${POL || 0} where business_id = '${NEG}'; update operations set status = 'cancelled' where id > ${antesOp} and business_id = '${NEG}' and status in ('pending', 'confirmed')`); await cl.context().close(); }
    }
    await cli.goto(B + '/c/hogar'); ok((await contieneN(cli, 'electricidad y clima')), 'la categoría enseña los chips de familia');
    const tc = (await texto(cli)).replace(/\u00ad/g, '');
    ok((tc.match(/QUÉ NECESITAS/g) ?? []).length <= 1 && !tc.includes('Electricista Calefacción'), 'reemplazan la fila de 12 que Hogar ya traía: no salen las dos');
    await cabe(cli, 'categoría tel'); await foto(cli, 'on-tel-2-categoria');
    const ce = await nueva(ESC); await ce.goto(B + '/c/hogar'); await contieneN(ce, 'electricidad y clima'); await cabe(ce, 'categoría esc'); await foto(ce, 'on-esc-2-categoria'); await ce.context().close();
    await cli.goto(B + '/c/hogar?need=plagas'); const nP = Number(sql(`select count(*) from businesses where category_id = '${CAT}' and status = 'active' and subcategory_ids && (select array_agg(subcategory_id) from subcategory_profiles where family = 'plagas')`));
    ok(await contiene(cli, `${nP} resultado`), `elegir una familia deja sus negocios (${nP})`);
    for (const [d, o] of [['tel', TEL], ['esc', ESC]]) {
      const p = await nueva(o), tel = telLibre();
      await hastaD1(p, tel, ['Plomería'], `Plomeria CA7 ${tel.slice(-4)}`);
      const D1 = p.locator('[data-screen-label^="ONB-NEG-D1"]').first(), t = (await D1.innerText()).replace(/\s+/g, ' ');
      ok(t.includes('PON EL PRECIO DESPUÉS') && t.includes('Reparación de fuga') && !/\$\s?\d/.test(t), `${d}: el alta enseña los sugeridos del catálogo y ningún precio de la lista vieja`);
      await cabe(p, `alta ${d}`); await foto(p, `on-${d}-3-alta`); await p.context().close();
    }
    ok(!err.length, `sin errores en las pantallas (${err.slice(0, 2).join(' | ')})`);
    console.log('hogar-catalogo: OK');
  } finally {
    await br.close().catch(() => {});
    /* con una cita encima no se borra: se retira y se desliga del catálogo (hogar-sin-cambios parte de una base sin sugeridos usados) */ sql(`update items set removed_at = now(), sell = false, is_free = false, template_id = null, subcategory_id = null where business_id = '${NEG}' and is_free and removed_at is null; update businesses set filter_values = '${FV0}' where id = '${NEG}'`);
    sql(`update categories set catalog_on = ${ON0 === 't'} where id = '${CAT}'`);
  }
})().catch((e) => { console.error(e); process.exit(1); });
