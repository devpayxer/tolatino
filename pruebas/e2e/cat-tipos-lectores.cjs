// 21 dic (catálogo abierto, CA-3 · docs/diseno/plan/catalogo-abierto.md punto 3 y revisión 4, 8 y 9) · Los LECTORES del tipo de negocio leen la base
// (subcategories.business_type vía tipo_negocio, con el tipo forzado delante), no el nombre de la subcategoría. Carga el código REAL del servidor de las
// 9 categorías (pruebas/lib/ts-servidor.cjs cargarApp, con la base de verdad en una transacción que se deshace al final) y comprueba:
//   1. Para cada negocio de la semilla de las 9 categorías, el tipo que dan las funciones del servidor es el que daba el código antes de CA-3
//      (pruebas/catalogo/tipos-referencia.json, por combinación de subcategorías) o su tipo forzado.
//   2. Renombrar sus subcategorías no cambia el tipo (ni el flujo: la misma herramienta).
//   3. El tipo forzado (kind_override de la tabla de su categoría) gana en las 8 que lo guardan.
//   4. La acción del Super Admin tipoForzado (app/admin/acciones-negocios.ts): valida contra los tipos encendidos de la categoría REAL, pide motivo,
//      audita antes y después, avisa al dueño, rechaza Profesionales (sin columna) y no deja al equipo actuar sobre su propio negocio.
//   5. (revisión de CA-3, 22 dic) Profesionales, como los otros 8, cuenta solo sus subcategorías vivas (antes de CA-3 leía los ids tal cual): con
//      su primera apagada toma el de la siguiente viva y con todas apagadas el de fábrica, igual en herramientaSP y en la ficha 360.
//   6. (revisión de CA-3, 22 dic) Un forzado cuyo tipo se apagó después en catalog_business_types: los lectores lo siguen aplicando y la ficha 360
//      lo muestra forzado (marcado «apagado») y deja volver a «por subcategoría».
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/cat-tipos-lectores.cjs
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const REF = require('../catalogo/tipos-referencia.json');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);
const muestra = (xs) => xs.slice(0, 5).map((x) => JSON.stringify(x)).join(' · ');
const TABLA = { 'NEG-NOCHE': 'noche_settings', 'NEG-INMUEBLE': 'inm_settings', 'NEG-FE': 'fe_settings', 'NEG-EDU': 'insc_settings', 'NEG-TRANS': 'trans_settings',
  'NEG-DEALER': 'dealer_settings', 'NEG-DEPORTE': 'insc_settings', 'NEG-NINOS': 'insc_settings' };
const RUBRO = { 'NEG-EDU': 'edu', 'NEG-DEPORTE': 'dep', 'NEG-NINOS': 'ninos' };

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  let sp = 0;
  const q = async (t, p) => { const n = `tl_${++sp}`; await C.query(`savepoint ${n}`); try { const r = await C.query(t, p); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  // Un bloque que se deshace (savepoint): renombrar o forzar sin tocar lo de los demás pasos.
  const aparte = async (f) => { const n = `ap_${++sp}`; await C.query(`savepoint ${n}`); try { return await f(); } finally { await C.query(`rollback to savepoint ${n}`); } };
  const conexion = async () => ({ query: (t, p) => C.query(t, p), release() {} });
  const DB = { db: () => ({ query: (t, p) => C.query(t, p), connect: conexion }), tx: (f) => aparte2(f) };
  // tx de la acción: un savepoint que se confirma si la función termina y se deshace si lanza (como la transacción del servidor).
  async function aparte2(f) { const n = `tx_${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(C); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } }
  const stubs = { 'apps/web/lib/db.ts': DB, 'next/cache': { revalidatePath() {}, revalidateTag() {} } };
  try {
    await C.query('begin');
    const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, stubs);
    const SP = L('salud-pro'), NO = L('noche'), IN = L('inmuebles'), INP = L('inmuebles-publico'), FE = L('fe'), IP = L('inscripciones-publico'), TR = L('transporte'),
      AU = L('autos'), AUP = L('autos-publico'), DE = L('deporte'), NI = L('ninos');
    // Lo que usa cada categoría hoy para decidir su flujo: la herramienta del panel y, donde la hay, la ficha pública.
    const LECT = {
      'NEG-PRO': [['herramientaSP', async (id) => (await SP.herramientaSP(id, 'pro', C))?.kind]],
      'NEG-NOCHE': [['kindNoche', async (id) => (await NO.kindNoche(id, C))?.kind], ['herramientaNoche', async (id) => (await NO.herramientaNoche(id, C))?.kind]],
      'NEG-INMUEBLE': [['herramientaInm', async (id) => (await IN.herramientaInm(id, C))?.kind], ['inmPublica', async (id) => (await INP.inmPublica(id))?.kind]],
      'NEG-FE': [['herramientaFe', async (id) => (await FE.herramientaFe(id, C))?.kind]],
      'NEG-EDU': [['inscPublica', async (id) => (await IP.inscPublica(id))?.tipo]],
      'NEG-TRANS': [['kindTrans', async (id) => (await TR.kindTrans(id, C))?.kind], ['herramientaTrans', async (id) => (await TR.herramientaTrans(id, C))?.kind]],
      'NEG-DEALER': [['herramientaAutos', async (id) => (await AU.herramientaAutos(id, C))?.kind], ['autosPublica', async (id) => (await AUP.autosPublica(id))?.kind]],
      'NEG-DEPORTE': [['herramientaDeporte', async (id) => (await DE.herramientaDeporte(id, C))?.kind], ['inscPublica', async (id) => (await IP.inscPublica(id))?.tipo]],
      'NEG-NINOS': [['herramientaNinos', async (id) => (await NI.herramientaNinos(id, C))?.kind], ['inscPublica', async (id) => (await IP.inscPublica(id))?.tipo]],
    };
    const cats = Object.keys(LECT);
    const ovSql = (cat) => (TABLA[cat] ? `(select x.kind_override from ${TABLA[cat]} x where x.business_id = b.id)` : 'null::text');
    const negocios = async (cat) => (await q(`select b.id, b.subcategory_ids as subs, ${ovSql(cat)} as ov from businesses b where b.category_id = $1 and b.status = 'active' order by b.id`, [cat])).rows;
    const tipos = async (cat) => (await q(`select key, is_default as d from catalog_business_types where category_id = $1 and status = 'on' order by sort`, [cat])).rows;
    const refDe = (cat, subs) => REF.negocios.find((x) => x.cat === cat && x.subs.join(',') === subs.join(','));
    const leer = async (cat, id) => { const o = {}; for (const [n, f] of LECT[cat]) o[n] = await f(id); return o; };

    parte('1 · Cada negocio de la semilla, el tipo de antes (o su forzado)');
    const N = {};
    for (const cat of cats) {
      const T = await tipos(cat), filas = await negocios(cat), malos = [];
      let comparados = 0;
      for (const b of filas) {
        const ref = refDe(cat, b.subs), ov = b.ov && T.some((t) => t.key === b.ov) ? b.ov : null;
        // Educación no leía su forzado (insc_settings.kind_override) antes de CA-3: ahora sí; sin forzado, lo de la referencia.
        const esperado = ov ?? ref?.tipo;
        if (!esperado) continue;
        comparados++;
        const got = await leer(cat, b.id);
        for (const [n, v] of Object.entries(got)) if (v !== esperado) malos.push({ id: b.id, lector: n, esperado, da: v });
        (N[cat] ??= []).push({ ...b, tipo: esperado, ov });
      }
      ok(comparados >= 5 && !malos.length, `${cat}: ${comparados} de ${filas.length} negocios con su referencia, mismo tipo en ${LECT[cat].map((x) => x[0]).join(' y ')}${malos.length ? `: ${malos.length} distintos, ${muestra(malos)}` : ''}`);
    }
    const varias = Object.values(N).flat().filter((b) => b.subs.length > 1).length;
    ok(varias > 40, `y la mayoría son de varias subcategorías (${varias}): el desempate pasa por los lectores`);

    parte('2 · Renombrar sus subcategorías no cambia el tipo ni el flujo');
    for (const cat of cats) {
      const T = await tipos(cat), def = T.find((t) => t.d)?.key;
      const b = (N[cat] ?? []).find((x) => !x.ov && x.tipo !== def) ?? (N[cat] ?? []).find((x) => !x.ov);
      if (!b) { ok(false, `${cat}: sin un negocio para renombrar`); continue; }
      const got = await aparte(async () => {
        await q(`update subcategories set name = jsonb_build_object('es', 'Zz renombrada ' || id, 'en', 'Zz renamed ' || id), updated_at = now() where id = any($1)`, [b.subs]);
        return leer(cat, b.id);
      });
      const malos = Object.entries(got).filter(([, v]) => v !== b.tipo);
      ok(!malos.length, `${cat}: ${b.id} con sus ${b.subs.length} subcategorías renombradas sigue siendo ${b.tipo}${malos.length ? ` (da ${muestra(malos)})` : ''}`);
    }

    parte('3 · El tipo forzado gana');
    for (const cat of cats.filter((c) => TABLA[c])) {
      const T = await tipos(cat), b = (N[cat] ?? []).find((x) => !x.ov);
      const otro = T.find((t) => t.key !== b?.tipo)?.key;
      if (!b || !otro) { ok(false, `${cat}: sin negocio o sin otro tipo`); continue; }
      const got = await aparte(async () => {
        const cols = RUBRO[cat] ? '(business_id, city_id, rubro)' : TABLA[cat] === 'trans_settings' ? '(business_id)' : '(business_id, city_id)';
        const vals = RUBRO[cat] ? `select id, city_id, '${RUBRO[cat]}' from businesses where id = $1` : TABLA[cat] === 'trans_settings' ? 'select $1::text' : 'select id, city_id from businesses where id = $1';
        await q(`insert into ${TABLA[cat]} ${cols} ${vals} on conflict (business_id) do nothing`, [b.id]);
        await q(`update ${TABLA[cat]} set kind_override = $2 where business_id = $1`, [b.id, otro]);
        return leer(cat, b.id);
      });
      const malos = Object.entries(got).filter(([, v]) => v !== otro);
      ok(!malos.length, `${cat}: ${b.id} forzado a ${otro} (era ${b.tipo}) da ${otro}${malos.length ? ` (no: ${muestra(malos)})` : ''}`);
    }

    parte('4 · La acción del Super Admin: tipoForzado');
    const aud = [], avisos = [];
    let quien = null;
    const ADM = cargarApp('apps/web/app/admin/acciones-negocios.ts', { ...stubs,
      'apps/web/lib/admin.ts': { auditar: async (_c, a) => { aud.push(a); }, staff: async () => quien },
      'apps/web/lib/avisos.ts': { avisar: async () => true, avisarTelefono: async () => true, avisarNegocio: async (b, k, d) => { avisos.push({ b, k, d }); return true; } },
      'apps/web/lib/idioma.ts': { idioma: async () => 'es' } });
    const noche = N['NEG-NOCHE'].find((x) => !x.ov && x.tipo !== 'karaoke');
    const ajeno = (await v1(`select u.id::text from users u where not exists (select 1 from business_members m where m.user_id = u.id) order by u.created_at, u.id limit 1`)).id;
    quien = { id: ajeno, cities: [], puede: () => true };
    const sinMotivo = await ADM.tipoForzado(noche.id, 'karaoke', '  ');
    ok(!sinMotivo.ok, `sin motivo se rechaza (${sinMotivo.mensaje})`);
    const deOtra = await ADM.tipoForzado(noche.id, 'lot', 'Prueba: tipo de otra categoría');
    ok(!deOtra.ok, `un tipo de otra categoría (lot de Autos en Noche) se rechaza (${deOtra.mensaje})`);
    const apagado = await aparte(async () => { await q(`update catalog_business_types set status = 'off' where category_id = 'NEG-NOCHE' and key = 'billar'`); return ADM.tipoForzado(noche.id, 'billar', 'Prueba: tipo apagado'); });
    ok(!apagado.ok, `un tipo apagado de su categoría se rechaza (${apagado.mensaje})`);
    const pro = N['NEG-PRO'][0];
    const rPro = await ADM.tipoForzado(pro.id, 'tax', 'Prueba: Profesionales');
    ok(!rPro.ok, `Profesionales (sin dónde guardarlo) se rechaza (${rPro.mensaje})`);
    aud.length = 0; avisos.length = 0;
    const bien = await ADM.tipoForzado(noche.id, 'karaoke', 'El local es karaoke todas las noches');
    const ov = (await v1(`select kind_override as k from noche_settings where business_id = $1`, [noche.id]))?.k;
    ok(bien.ok && ov === 'karaoke' && (await NO.kindNoche(noche.id, C)).kind === 'karaoke', `uno encendido de su categoría se guarda y gana (${bien.mensaje})`);
    ok(aud.length === 1 && aud[0].action === 'negocio.tipo' && aud[0].after?.tipo === 'karaoke' && /por subcategoría/.test(aud[0].before?.tipo ?? '') && aud[0].reason === 'El local es karaoke todas las noches',
      `auditado con antes, después y motivo (${JSON.stringify(aud[0] && { a: aud[0].action, antes: aud[0].before, despues: aud[0].after })})`);
    ok(avisos.length === 1 && avisos[0].b === noche.id && /ajustó el tipo de tu negocio/.test(avisos[0].d.texto) && /adjusted your business type/.test(avisos[0].d.texto_en),
      `el dueño recibe «To'Latino ajustó el tipo de tu negocio» (ES/EN)`);
    const vuelve = await ADM.tipoForzado(noche.id, null, 'Prueba: vuelve a sus subcategorías');
    ok(vuelve.ok && (await NO.kindNoche(noche.id, C)).kind === noche.tipo && !(await NO.kindNoche(noche.id, C)).forzado, `null vuelve al de sus subcategorías (${noche.tipo})`);
    const edu = N['NEG-EDU'].find((x) => !x.ov && x.tipo !== 'arte');
    const rEdu = await ADM.tipoForzado(edu.id, 'arte', 'Prueba: Educación');
    ok(rEdu.ok && (await IP.inscPublica(edu.id)).tipo === 'arte', `Educación: el forzado se guarda en insc_settings y la ficha lo usa (${rEdu.mensaje})`);
    // Un negocio de Noche con dueño: quien actúa es su dueño (o de su equipo).
    const suyoN = await v1(`select m.business_id as b, m.user_id::text as id from business_members m join businesses b on b.id = m.business_id
                             where b.category_id = 'NEG-NOCHE' and m.status = 'active' and m.kind = 'owner' order by b.id limit 1`);
    const dueno = suyoN?.id;
    if (dueno) {
      quien = { id: dueno, cities: [], puede: () => true };
      const suyo = await ADM.tipoForzado(suyoN.b, 'karaoke', 'Prueba: su propio negocio');
      ok(!suyo.ok && /es tuyo/.test(suyo.mensaje ?? ''), 'el equipo no cambia el tipo de su propio negocio (esSuNegocio)');
    } else ok(false, 'ningún negocio de Noche tiene dueño en la semilla');
    quien = { id: ajeno, cities: [], puede: (m, a) => !(m === 'neg' && a === 'editar') };
    const sinPermiso = await ADM.tipoForzado(noche.id, 'karaoke', 'Prueba: sin permiso');
    ok(!sinPermiso.ok, 'sin neg:editar se rechaza');

    parte('5 · Profesionales, como los otros 8: solo sus subcategorías vivas');
    const TN = L('tipo-negocio');
    const proN = N['NEG-PRO'].find((x) => x.subs.length > 1 && x.tipo !== 'law') ?? N['NEG-PRO'].find((x) => x.tipo !== 'law');
    if (!proN) ok(false, 'NEG-PRO: sin un negocio de tipo distinto del de fábrica');
    else {
      const r1 = await aparte(async () => { await q(`update subcategories set status = 'off' where id = $1`, [proN.subs[0]]);
        return [(await SP.herramientaSP(proN.id, 'pro', C))?.kind, (await TN.tipoDelNegocio(proN.id, C))?.deSubs,
          (await v1(`select coalesce((select s.business_type from unnest($1::text[]) with ordinality u(id, o) join subcategorias_vivas s on s.id = u.id
                      where s.category_id = 'NEG-PRO' order by s.business_type_rank, u.o limit 1), 'law') as t`, [proN.subs])).t]; });
      ok(r1[0] === r1[2] && r1[1] === r1[2], `${proN.id}: su primera subcategoría (${proN.subs[0]}) apagada toma el de la siguiente viva, ${r1[2]} (herramientaSP ${r1[0]}, ficha ${r1[1]}; antes ${proN.tipo})`);
      const r2 = await aparte(async () => { await q(`update subcategories set status = 'off' where id = any($1)`, [proN.subs]);
        return [(await SP.herramientaSP(proN.id, 'pro', C))?.kind, (await TN.tipoDelNegocio(proN.id, C))?.deSubs]; });
      ok(r2[0] === 'law' && r2[1] === 'law', `todas apagadas: el de fábrica, law (herramientaSP ${r2[0]}, ficha ${r2[1]}; antes ${proN.tipo})`);
    }
    const nocheOn = N['NEG-NOCHE'].find((x) => !x.ov && x.tipo !== 'bar' && x.subs.length === 1);
    if (nocheOn) {
      const r3 = await aparte(async () => { await q(`update subcategories set status = 'off' where id = any($1)`, [nocheOn.subs]); return (await NO.kindNoche(nocheOn.id, C)).kind; });
      ok(r3 === 'bar', `igual que Noche: ${nocheOn.id} con su subcategoría apagada cae al de fábrica (${r3})`);
    }

    parte('6 · Un forzado cuyo tipo se apagó: los lectores lo aplican y la ficha 360 lo muestra y lo deja quitar');
    quien = { id: ajeno, cities: [], puede: () => true };
    await aparte(async () => {
      const f1 = await ADM.tipoForzado(noche.id, 'karaoke', 'Prueba: forzado que luego se apaga');
      await q(`update catalog_business_types set status = 'off' where category_id = 'NEG-NOCHE' and key = 'karaoke'`);
      const t1 = await TN.tipoDelNegocio(noche.id, C), k1 = (await NO.kindNoche(noche.id, C)).kind;
      const chip = t1?.opciones.find((o) => o.key === 'karaoke');
      ok(f1.ok && k1 === 'karaoke' && t1?.forzado === 'karaoke' && t1?.tipo === 'karaoke' && chip?.apagado === true,
        `forzado a karaoke y karaoke apagado: el lector da ${k1}; la ficha, forzado ${t1?.forzado} y el chip ${chip ? `«apagado» ${chip.apagado}` : 'no sale'}`);
      const otrosApagados = (t1?.opciones ?? []).filter((o) => o.apagado && o.key !== 'karaoke');
      ok(!otrosApagados.length, `solo el forzado apagado sale en la lista (${otrosApagados.map((o) => o.key).join(', ') || 'ninguno más'})`);
      const quita = await ADM.tipoForzado(noche.id, null, 'Prueba: vuelve a sus subcategorías');
      const t2 = await TN.tipoDelNegocio(noche.id, C);
      ok(quita.ok && t2?.forzado === null && t2?.tipo === noche.tipo && !t2?.opciones.some((o) => o.key === 'karaoke'),
        `«Por subcategoría» lo quita (${quita.mensaje}): vuelve a ${t2?.tipo} y el tipo apagado sale de la lista`);
    });

    parte('7 · El Catálogo que cambia el tipo de negocios activos: permiso, cuenta y derivados (22 dic, hallazgos C y D)');
    const ACC = cargarApp('apps/web/app/admin/acciones-catalogo.ts', { ...stubs, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
      'apps/web/lib/admin.ts': { auditar: async (_c, a) => { aud.push(a); }, staff: async () => quien } });
    const editor = { id: ajeno, cities: [], puede: (s, a) => s === 'cat' && a === 'editar' }, admin = { id: ajeno, cities: [], puede: () => true };
    const hoy = (id) => v1(`select derived_night is null as nulo from noche_settings where business_id = $1`, [id]);
    const sub7 = async (id) => v1(`select status, category_id as cat, business_type as tipo, business_type_rank as rango from subcategories where id = $1`, [id]);
    // Un local de una sola subcategoría con tipo propio (no el de fábrica) y su herramienta al día.
    const L7 = (await q(`select b.id, b.subcategory_ids[1] as sub, s.business_type as tipo from businesses b join subcategories s on s.id = b.subcategory_ids[1] join noche_settings n on n.business_id = b.id
        where b.category_id = 'NEG-NOCHE' and b.status = 'active' and cardinality(b.subcategory_ids) = 1 and s.business_type not in ('bar', 'dj', 'promo', 'salon') and n.kind_override is null order by b.id`)).rows, n7 = L7[0];
    ok(!!n7, `un local de Noche con tipo propio: ${n7?.id} (${n7?.tipo})`);
    await NO.recalcularFiltrosNoche(C, n7.id);
    const rechazada = async (f, nombre) => {
      quien = editor; const a0 = aud.length, s0 = JSON.stringify(await sub7(n7.sub)); const r = await f();
      ok(!r.ok && /lo hace un Admin/.test(r.mensaje) && JSON.stringify(await sub7(n7.sub)) === s0 && aud.length === a0 && !(await hoy(n7.id)).nulo, `${nombre} con solo cat:editar se rechaza y no deja nada a medias (${r.mensaje})`);
      quien = admin;
    };
    const auditada = (x) => /^\d+ negocios? cambian? de flujo$/.test(x ?? '');
    await aparte(async () => {
      await rechazada(() => ACC.subEstado(n7.sub, false, 'Prueba'), 'quitar');
      const r = await ACC.subEstado(n7.sub, false, 'Prueba');
      ok(r.ok && auditada(aud.at(-1).after.tipo) && (await hoy(n7.id)).nulo && (await NO.kindNoche(n7.id, C)).kind === 'bar', `quitar con cat:encender: cambia el tipo, la auditoría lo cuenta (${aud.at(-1).after.tipo}) y el local queda en la cola del barrido`);
      await NO.recalcularFiltrosNoche(C, n7.id);
      await rechazada(() => ACC.subEstado(n7.sub, true, 'Prueba'), 'restaurar');
    });
    // Mover: el candado de la 0519 no deja mover una que tenga perfil o sugeridos (con la 1100, todas las de Noche los tienen). La prueba se hace la suya, sin perfil, del mismo
    // tipo y rango, y pone al local en ella; todo dentro del punto que se deshace.
    const sub0 = n7.sub;
    await aparte(async () => {
      await q(`insert into subcategories (id, category_id, sort, name, status, business_type, business_type_rank)
          select 'NEG-NOCHE-990', category_id, 990, '{"es":"Prueba de mover","en":"Move test"}'::jsonb, 'on', business_type, business_type_rank from subcategories where id = $1`, [sub0]);
      await q(`update businesses set subcategory_ids = array['NEG-NOCHE-990'] where id = $1`, [n7.id]); n7.sub = 'NEG-NOCHE-990'; await NO.recalcularFiltrosNoche(C, n7.id);
      await rechazada(() => ACC.subMover(n7.sub, 'NEG-FIESTA', 'Prueba'), 'mover');
      const t0 = await sub7(n7.sub), r = await ACC.subMover(n7.sub, 'NEG-FIESTA', 'Prueba'), ida = aud.at(-1);
      ok(r.ok && (await sub7(n7.sub)).tipo === null && ida.before.tipo && auditada(ida.after.cambian), `mover a una categoría sin tipos: sin tipo, y la auditoría dice el que tenía (${ida.before.tipo}; ${ida.after.cambian})`);
      const v = await ACC.subMover(n7.sub, 'NEG-NOCHE', 'Prueba'), t1 = await sub7(n7.sub);
      ok(v.ok && t1.tipo === t0.tipo && t1.rango === t0.rango && aud.at(-1).after.tipo === ida.before.tipo && /Su tipo de negocio/.test(v.mensaje), `volver a traerla repone su tipo y su rango (${t1.tipo}, ${t1.rango}): ${v.mensaje}`);
      await ACC.subMover(n7.sub, 'NEG-FIESTA', 'Prueba');
      await q(`update catalog_business_types set status = 'off' where category_id = 'NEG-NOCHE' and key = $1`, [t0.tipo]);
      const w = await ACC.subMover(n7.sub, 'NEG-NOCHE', 'Prueba');
      ok(w.ok && (await sub7(n7.sub)).tipo === 'bar' && /está apagado/.test(w.mensaje) && aud.at(-1).after.tipo_anterior_apagado === ida.before.tipo, `si su tipo se apagó mientras tanto, toma el de fábrica y se dice (${w.mensaje})`);
    });
    n7.sub = sub0;
    await aparte(async () => {
      const otra = (await v1(`select id from subcategories where category_id = 'NEG-NOCHE' and status = 'on' and business_type = 'bar' order by id limit 1`)).id;
      await rechazada(() => ACC.subFusionar(n7.sub, otra, 'Prueba'), 'fusionar');
      let r = await ACC.subFusionar(n7.sub, otra, 'Prueba');
      ok(r.ok && auditada(aud.at(-1).after.tipo) && (await hoy(n7.id)).nulo, `fusionar con cat:encender: ${aud.at(-1).after.tipo}`);
      await NO.recalcularFiltrosNoche(C, n7.id);
      await rechazada(() => ACC.subSeparar(n7.sub, 'Prueba'), 'separar');
      r = await ACC.subSeparar(n7.sub, 'Prueba');
      ok(r.ok && auditada(aud.at(-1).after.tipo) && (await hoy(n7.id)).nulo && (await NO.kindNoche(n7.id, C)).kind === n7.tipo, `separar: vuelve a ${n7.tipo} (${aud.at(-1).after.tipo})`);
    });
    await aparte(async () => {
      // Nadie cambia de tipo: una subcategoría sin negocios, y una cuyo único local tiene el tipo forzado: basta cat:editar.
      quien = editor;
      const vacia = (await v1(`select s.id from subcategories s where s.business_type is not null and s.status = 'on' and not exists (select 1 from businesses b where b.subcategory_ids @> array[s.id]) order by s.id limit 1`)).id;
      let r = await ACC.subEstado(vacia, false, 'Prueba');
      ok(r.ok && !('tipo' in aud.at(-1).after), `sin negocios que cambien, quitar pide solo cat:editar (${vacia})`);
      await q(`update noche_settings set kind_override = 'club' where business_id in (select id from businesses where subcategory_ids @> array[$1])`, [n7.sub]);
      r = await ACC.subEstado(n7.sub, false, 'Prueba');
      ok(r.ok && !(await hoy(n7.id)).nulo, `con todos sus locales con el tipo forzado, también (${r.mensaje})`);
    });
    await aparte(async () => {
      quien = editor;
      ok(!(await ACC.subTipo(n7.sub, 'dj', 'Prueba')).ok, 'subTipo sigue pidiendo cat:encender siempre');
      quien = admin;
      const fv = async () => (await v1(`select filter_values as f from businesses where id = $1`, [n7.id])).f, f0 = await fv(), r = await ACC.subTipo(n7.sub, 'dj', 'Prueba');
      ok(r.ok && auditada(aud.at(-1).after.negocios) && (await hoy(n7.id)).nulo && f0.some((x) => x === 'e18' || x === 'e21'), `subTipo: ${aud.at(-1).after.negocios}; el local queda en la cola (sus filtros eran ${f0.filter((x) => /^e\d/.test(x))})`);
      await NO.barrerNoche();
      const f1 = await fv();
      ok(!(await hoy(n7.id)).nulo && !f1.some((x) => x === 'e18' || x === 'e21'), 'la vuelta siguiente del barrido rehace sus filtros con el tipo nuevo (un DJ no tiene edad de entrada) y lo saca de la cola');
    });
    for (const [cat, tabla] of [['NEG-INMUEBLE', 'inm_settings'], ['NEG-FE', 'fe_settings'], ['NEG-DEALER', 'dealer_settings'], ['NEG-DEPORTE', 'insc_settings'], ['NEG-NINOS', 'insc_settings'], ['NEG-EDU', 'insc_settings']]) await aparte(async () => {
      quien = admin;
      const b = (await v1(`select b.id, b.subcategory_ids[1] as sub, s.business_type as tipo from businesses b join subcategories s on s.id = b.subcategory_ids[1]
          where b.category_id = $1 and b.status = 'active' and not exists (select 1 from ${tabla} x where x.business_id = b.id and x.kind_override is not null) order by b.id limit 1`, [cat]));
      const otro = b && (await v1(`select key from catalog_business_types where category_id = $1 and status = 'on' and key <> $2 order by sort limit 1`, [cat, b.tipo])).key;
      if (!b) { ok(false, `${cat}: sin negocio`); return; }
      await q(`update businesses set subcategory_ids = subcategory_ids[1:1] where id = $1`, [b.id]);
      await q(`insert into ${tabla} (business_id, city_id${RUBRO[cat] ? ', rubro' : ''}) select id, city_id${RUBRO[cat] ? `, '${RUBRO[cat]}'` : ''} from businesses where id = $1 on conflict (business_id) do nothing`, [b.id]);
      await q(`update ${tabla} set derived_on = current_date where business_id = $1`, [b.id]);
      const r = await ACC.subTipo(b.sub, otro, 'Prueba');
      ok(r.ok && (await v1(`select derived_on is null as nulo from ${tabla} where business_id = $1`, [b.id])).nulo, `${cat}: ${b.id} pasa de ${b.tipo} a ${otro} y queda en la cola de su barrido`);
    });
  } catch (e) {
    fallas++; console.log(`  ✗ ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(`\n${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`);
  process.exit(fallas ? 1 : 0);
})();
