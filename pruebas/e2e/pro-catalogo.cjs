// 22 dic (S-2, carril Servicios) · Profesionales en el catálogo por subcategoría, con su motor (consulta, honorario fijo, por hora, % si ganas, sin cita y «se cotiza» con unidad).
//   En una transacción que se deshace, con el SERVIDOR real: la base dice lo de la lista; lo de permiso y abogado no se enciende; el alta crea sin precio; a $0 nada
//   sale ni se pide; «Desde $25 por página» se guarda, se lee y viaja a la consulta; la tarifa del gobierno solo vive en «fijo»; la consulta pagada se descuenta una
//   sola vez; y las preguntas del catálogo no se guardan en claro (lo del caso va cifrado en op_private).
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/pro-catalogo.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execSync } = require('child_process');
const { chromium } = require('playwright');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { entrarComo, telLibre } = require('../lib/negocio-nuevo.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const B = ENT.B, CAT = 'NEG-PRO';
const CAP = process.env.PRUEBAS_CAPTURAS || path.join(ENT.RAIZ, 'docs', 'capturas', 'profesionales'); fs.mkdirSync(CAP, { recursive: true });
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 250)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const LISTA = JSON.parse(fs.readFileSync(path.join(ENT.RAIZ, 'packages/db/catalogo/profesionales.json'), 'utf8'));
// Una oficina de Profesionales abierto todos los días de 8 a 20, con una persona que recibe citas.
const NEGOCIO = (id, dueno, subs, nombre) => `
  insert into businesses (id, city_id, category_id, subcategory_ids, name, status, origin, operation, address, geo, phone, filter_values, modules_on, category_attrs, is_demo, owner_user_id, svc_model)
    select '${id}', city_id, '${CAT}', '${subs}', '${nombre}', 'active', 'self', 'local', address, geo, null, '{}', array['svc','citas','staff'], '{}'::jsonb, false, '${dueno}', 'emp' from businesses where id = 'barberia-el-primo';
  insert into business_stats_cache (business_id, plan, rating_avg, review_count) values ('${id}', 'pro', 0, 0) on conflict (business_id) do nothing;
  insert into business_hours (business_id, module, weekday, open, ranges) select '${id}', '', d, true, '[["08:00","20:00"]]'::jsonb from generate_series(0, 6) d;
  insert into business_members (business_id, user_id, kind, display_name, status, show_on_page, takes_bookings, panel_access, sort, same_as_business_hours)
    values ('${id}', '${dueno}', 'owner', 'Rosa Prueba', 'active', true, true, '{all}', 0, true);`;

async function enLaBase() {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let k = 0;
  const conSp = async (f) => { const s = `bc_${++k}`; await C.query(`savepoint ${s}`); try { const r = await f(); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p)), v1 = async (t, p) => (await q(t, p)).rows[0], cod = async (t, p) => { try { await q(t, p); return 'pasó'; } catch (e) { return e.constraint || e.code; } };
  // enviarCita abre su propia transacción: aquí es un punto de guardado de la que se deshace al final.
  const conectar = async () => { const s = `cx_${++k}`; return { release() {}, query: (t, p) => (/^begin$/i.test(t) ? C.query(`savepoint ${s}`) : /^commit$/i.test(t) ? C.query(`release savepoint ${s}`) : /^rollback$/i.test(t) ? C.query(`rollback to savepoint ${s}`) : C.query(t, p)) }; };
  let fila0 = Promise.resolve(); const enFila = (t, p) => { const r = fila0.then(() => q(t, p)); fila0 = r.catch(() => {}); return r; }; // la ficha lee en paralelo: aquí, de una en una
  const DB = { db: () => ({ query: enFila, connect: conectar }), tx: (f) => conSp(() => f(C)) };
  try {
    await C.query('begin');
    const enciende = (v) => q(`update categories set catalog_on = $2 where id = $1`, [CAT, v]);
    const T = new Map((await q(`select id::text, subcategory_id || '/' || key as k, svc_kind, status, control, license_need as need, attrs from service_templates where subcategory_id like 'NEG-PRO-%'`)).rows.map((x) => [x.k, x]));
    const L = [...LISTA.subcategorias.flatMap((s) => [...s.servicios, ...(s.fuera?.apagado_abogado ?? []).map((t) => ({ ...t, ab: 1 }))].map((t) => ({ s, t }))), ...LISTA.apagado_abogado.subcategorias.flatMap((s) => s.servicios.map((t) => ({ s, t: { ...t, ab: 1 } })))];
    // 0821 (GK 4) · Lo «normal» de los abogados (01, 04 a 13) pide licencia desde entonces; lo demás, como la lista.
    const DE_ABOGADO = /^NEG-PRO-(01|0[4-9]|1[0-3])$/, control = (s, t) => { const g = t.control?.grupo ?? 'normal'; return g === 'normal' && !t.ab && DE_ABOGADO.test(s.id) ? 'permiso' : g; };
    const faltan = L.filter(({ s, t }) => { const x = T.get(`${s.id}/${t.key}`); return !x || x.svc_kind !== t.kind || (t.ab ? x.control !== 'abogado' : x.control !== control(s, t)); });
    const por = (g) => [...T.values()].filter((x) => x.control === g);
    ok(T.size === 509 && L.length === 509 && !faltan.length && por('normal').length === 325 && por('permiso').length === 92 && por('abogado').length === 92, `509 sugeridos como la lista: 325 normales, 92 con permiso (83 son de abogados), 92 que revisa un abogado${faltan.length ? ` (mal: ${faltan.slice(0, 3).map((x) => x.t.key)})` : ''}`);
    const deAb = (x) => /^(inmigracion|abogado)$/.test(x.need ?? ''), pideLic = por('permiso').filter(deAb);
    ok([...por('permiso').filter((x) => !deAb(x)), ...por('abogado')].every((x) => x.status === 'off') && pideLic.length === 83 && pideLic.every((x) => x.status === 'on'), 'los 101 regulados de la lista nacen apagados; los 83 de abogados siguen encendidos y piden su licencia');
    ok([...por('normal'), ...pideLic].every((x) => ['cons', 'fijo', 'hora', 'pct', 'walk', 'cotiza'].includes(x.svc_kind) && !('gov' in (x.attrs ?? {}))), 'solo formas del motor de Profesionales; ningún sugerido trae una tarifa del gobierno');
    ok([...por('normal'), ...pideLic].every((x) => !x.attrs?.cred || x.svc_kind === 'cons'), '«se descuenta si lo contrata» solo en consultas');

    const us = (await q(`select id::text from users order by users.created_at, users.id limit 2`)).rows.map((x) => x.id), [dueno, cliente] = us, NEG = 'procat-tx';
    const de = (f) => [...T.entries()].find(([k, x]) => x.control === 'normal' && x.status === 'on' && k.startsWith(f.sub ?? 'NEG-PRO-') && f.t(x));
    const [kU, tU] = de({ t: (x) => x.svc_kind === 'cotiza' && x.attrs?.u }), SUB = kU.split('/')[0], [kF, tF] = de({ t: (x) => x.svc_kind === 'fijo' && !x.attrs?.mes }), [kC, tC] = de({ t: (x) => x.svc_kind === 'cons' && x.attrs?.cred });
    await q(NEGOCIO(NEG, dueno, `{${[...new Set([SUB, kF.split('/')[0], kC.split('/')[0]])].join(',')}}`, 'Oficina Procat'));
    const ciudad = (await v1(`select city_id as c from businesses where id = $1`, [NEG])).c, yo = (await v1(`select id::text from business_members where business_id = $1`, [NEG])).id;
    const AC = cargarApp('apps/web/lib/onb/alta-catalogo.ts', { 'apps/web/lib/db.ts': DB }), ADB = { hayAcceso: async () => true, qAcceso: (_a, t, p) => q(t, p), txAcceso: (_a, f) => f(C), ponerAcceso: async () => {} };
    await enciende(true);
    await conSp(() => AC.altaCatalogo(C, { cat: CAT, negocio: NEG, ciudad, actor: dueno, op: 'local', tpls: [tU.id, tF.id, tC.id, ...por('permiso').filter((x) => x.status === 'off').concat(por('abogado')).slice(0, 20).map((x) => x.id)], cust: [] }));
    const F = (await q(`select id::text, template_id::text as t, section_id::text as sec, price_cents as c, sell, is_free as g, svc_kind as k, svc_attrs as a from items where business_id = $1`, [NEG])).rows, it = (t) => F.find((x) => x.t === t.id);
    ok(F.length === 3 && F.every((x) => x.c === 0 && !x.sell && !x.g), 'el alta crea los tres normales, sin precio y sin vender; nada de lo apagado');
    ok(it(tU).a.u.es === tU.attrs.u.es && it(tC).a.cred === true, 'la unidad y el «se descuenta» viajan con el sugerido');

    const PP = cargarApp('apps/web/lib/pro-publico.ts', { 'apps/web/lib/db.ts': DB }), PC = cargarApp('apps/web/lib/pro-comun.ts');
    const CP = cargarApp('apps/web/lib/citas-pro.ts', { 'apps/web/lib/db.ts': DB, 'apps/web/lib/acceso-db.ts': ADB });
    let hora = 540; const pide = async (svc, o = {}) => { const r = await CP.enviarCitaPro(cliente, NEG, { svc, con: 'any', i: 2, m: hora, modo: 'oficina', sit: 'primera', nota: '', clave: crypto.randomUUID(), ...o }, 'local'); if (r.ok) { hora += 120; await q(`update operations set status = 'confirmed' where number = $1`, [r.numero]); } return r; };
    await q(`update items set sell = true, status = 'live' where business_id = $1`, [NEG]);
    ok(!(await PP.proPublico(NEG))?.servicios.length, 'a $0, con «se vende» puesto a mano, nada sale en la ficha');
    let r = await pide(it(tU).id); ok(!r.ok, `y la petición directa no lo reserva (${r.msg?.es})`);

    const AS = cargarApp('apps/web/app/panel/acciones-servicios.ts', { 'next/cache': { revalidatePath() {} }, 'apps/web/lib/db.ts': DB, 'apps/web/lib/panel.ts': { accesoPanel: async () => ({ negocio: { id: NEG, city_id: ciudad }, yo: { id: dueno }, partes: ['all'] }) },
      'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: dueno }) }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } });
    const guarda = (x, k, price, a = {}, o = {}) => AS.servicioGuardar(NEG, x.id, { name: 'Servicio procat', en: 'Procat service', desc: '', descEn: '', sec: x.sec, newSec: '', price, desde: false, dur: 30, buf: 0, foto: null, visible: true, extra: false, hacen: {}, opts: [], k, a, ...o });
    const fila = (x) => v1(`select price_cents as c, svc_kind as k, svc_attrs as a, template_id is not null as t from items where id = $1`, [x.id]);
    r = await guarda(it(tU), 'cotiza', 0); ok(!r.ok, 'un «se cotiza» del catálogo sin su «desde» no se publica');
    r = await guarda(it(tU), 'cotiza', 25, { u: { es: 'página', en: 'page' }, gov: 5000, cred: true }); let f = await fila(it(tU));
    ok(r.ok && f.c === 2500 && f.k === 'cotiza' && f.a.u.en === 'page' && !f.a.gov && !f.a.cred && f.t, 'con $25 queda «se cotiza» por página; la tarifa del gobierno y el descuento no entran en esa forma');
    r = await guarda(it(tF), 'fijo', 300, { gov: 5000 }); f = await fila(it(tF)); ok(r.ok && f.c === 30000 && f.a.gov === 5000, 'el honorario fijo guarda aparte la tarifa del gobierno');
    r = await guarda(it(tC), 'cons', 50, { cred: true }); f = await fila(it(tC)); ok(r.ok && f.a.cred === true, 'la consulta de $50 se descuenta si lo contrata');
    // CZ (0536) · Una consulta gratis: solo si la oficina la marca «Gratis».
    await conSp(async () => { let g = await guarda(it(tC), 'cons', 0, {}); ok(!g.ok, 'una consulta del catálogo a $0 sin marcarla «Gratis» no se publica');
      g = await guarda(it(tC), 'cons', 0, {}, { gratis: true }); const z = (await PP.proPublico(NEG)).servicios.find((x) => x.id === it(tC).id); ok(g.ok && z && PC.precioPro(z, true).l === 'Gratis', 'marcada «Gratis», sale y lo dice');
      g = await pide(it(tC).id); ok(g.ok, 'y se reserva'); throw new Error('deshacer'); }).catch((e) => { if (e.message !== 'deshacer') throw e; });
    const s = (await PP.proPublico(NEG)).servicios, u = s.find((x) => x.id === it(tU).id);
    ok(s.length === 3 && PC.precioPro(u, true).l === 'Desde $25 por página' && PC.precioPro(u, false).l === 'From $25 per page', 'la ficha dice «Desde $25 por página» / «From $25 per page»');

    const op = (num) => v1(`select total_cents as t, deposit_cents as d, pay_mode as p, customer_answers as a, details from operations where number = $1`, [num]);
    r = await pide(it(tU).id, { cents: 1, total: 1 }); let o = r.ok ? await op(r.numero) : null;
    ok(r.ok && o.t === 0 && o.d === 0 && o.p === 'local' && /Desde \$25 por página/.test(o.details.precio.es) && /From \$25 per page/.test(o.details.precio.en), `pedirlo no cobra nada en la app y la cita dice «Desde $25 por página» (${r.msg?.es ?? 'ok'})`);
    r = await pide(it(tC).id, { nota: 'Es sobre mi contrato', resp: ['dato del caso'] }); o = r.ok ? await op(r.numero) : null;
    ok(r.ok && o.t === 5000 && o.details.cred === true && !o.a && !JSON.stringify(o.details).includes('contrato'), 'la consulta de $50 se paga en la oficina; ni la nota ni respuestas del caso quedan en claro');
    // PR-2b H1 · Las preguntas del sugerido llegan al pedir; lo que contesta va cifrado con la nota, y se borra con ella.
    const h0 = hora, pideEn = pide; await conSp(async () => {
      const I = it(tF).id, QS = [{ es: '¿Ya tienes fecha de audiencia?', en: 'Do you have a hearing date?' }, { es: '¿En qué estado está el caso?', en: 'Which state is the case in?' }], { descifrar } = cargarApp('apps/web/lib/cifrado.ts');
      await q(`update service_templates set questions = $2::jsonb where id = $1`, [tF.id, JSON.stringify(QS)]);
      const priv = async (num) => (await v1(`select p.answers_enc as e, p.note_enc as n, o.customer_answers as claro, o.details::text || coalesce(o.customer_note, '') as d, o.id from op_private p join operations o on o.id = p.operation_id where o.number = $1`, [num]));
      const CS = cargarApp('apps/web/lib/catalogo-sub.ts', { 'apps/web/lib/db.ts': DB }); ok((await CS.askServicio(NEG, I)).preguntas.length === 2, 'la página de pedir recibe las dos preguntas del trámite');
      hora = 540; const pide = (id, o = {}) => pideEn(id, { i: 5, ...o }); // otro día: aquí se piden muchas
      let z = await pide(I, { resp: ['El 14 de marzo', 'Ohio', 'una de más'] }); ok(z.ok, 'pide con sus respuestas'); let x = await priv(z.numero); const L = CP.respuestasPro(descifrar(x.e));
      ok(L.length === 2 && L[0].q.es === QS[0].es && L[0].a === 'El 14 de marzo' && L[1].a === 'Ohio', 'la oficina las lee, cada una con su pregunta; la de más se ignora');
      ok(!x.claro && !x.d.includes('marzo') && !x.d.includes('Ohio') && !Buffer.from(x.e).toString('utf8').includes('Ohio'), 'en la base van cifradas y en ningún otro sitio de la cita');
      ok((z = await pide(I)).ok && !(await priv(z.numero)).e, 'sin contestar nada, o desde la app anterior, reserva igual');
      ok(!(z = await pide(I, { resp: ['llámame al 570 555 0143'] })).ok && /teléfonos/.test(z.msg.es) && !(z = await pide(I, { resp: ['', 'mi número es A123456789'] })).ok && /A-number/.test(z.msg.es), 'ni teléfonos ni números de caso');
      ok(CP.respuestasPro('no es json').length === 0 && CP.respuestasPro(null).length === 0, 'algo que no se puede leer no rompe la pantalla');
      await enciende(false); z = await pide(I, { resp: ['El 14 de marzo'] }); ok(z.ok && !(await priv(z.numero)).e, 'con la categoría apagada no se pregunta ni se guarda'); await enciende(true);
      z = await pide(I, { sit: null, resp: ['El 14 de marzo'] }); x = await priv(z.numero); ok(!x.n && x.e, 'una cita solo con respuestas');
      const barrido = fs.readFileSync(path.join(ENT.RAIZ, 'apps/web/lib/citas-flujo.ts'), 'utf8').match(/`(with z as \([^`]*update op_private p set note_enc = null, answers_enc = null[^`]*)`/)[1]
        .replaceAll('${DIAS_PRIVADO}', "cfg_int('sp_notas_purga_dias')").replaceAll('${ESPERA_TOTAL_DIAS}', '30').replace('${VIAJE_CUMPLIO}', 'false'); if (barrido.includes('${')) throw new Error('la purga de lo privado cambió de forma');
      await q(barrido); ok((await priv(z.numero)).e, 'mientras la cita sigue viva, no se borran'); await q(`update operations set status = 'done', done_at = now() - interval '400 days', updated_at = now() - interval '400 days' where number = $1`, [z.numero]); await q(barrido); ok(!(await priv(z.numero)).e, 'cumplido el plazo, se borran aunque no hubiera nota');
      throw new Error('deshacer');
    }).catch((e) => { if (e.message !== 'deshacer') throw e; }); hora = h0;
    // PR-2b H2 · Las opciones: la misma cuenta en la ficha, las horas y la reserva; el servidor pone los precios.
    await conSp(async () => {
      hora = 540; const OP = cargarApp('apps/web/lib/pro-opciones.ts'), HS2 = cargarApp('apps/web/lib/citas-salud.ts', { 'apps/web/lib/db.ts': DB, 'apps/web/lib/acceso-db.ts': ADB }), I = it(tF).id;
      const b = (es) => ({ es, en: es }), GR = [{ t: b('Para quién'), o: [{ n: b('Individual'), p: 0, m: 0 }, { n: b('Pareja'), p: 10000, m: 45 }] }], pon = (id, g) => q(`update items set svc_opts = $2::jsonb where id = $1`, [id, JSON.stringify(g)]);
      await pon(I, GR); await q(`update items set svc_attrs = '{"gov":5000}' where id = $1`, [I]);
      const S = () => PP.proPublico(NEG).then((z) => z.servicios.find((x) => x.id === I)), v = (s, e) => { const c = OP.conOpciones(s, e); return { opts: e, visto: { fee: s.cents, gov: s.gov, gx: s.gx, una: s.una, opc: OP.vistoDe(c) } }; }, ped = (e, o = {}) => S().then((s) => pide(I, { i: 6, ...v(s, e), ...o }));
      let s = await S(); ok(PC.precioPro(OP.desdeOpciones(s), true).l === 'Desde $350' && PC.precioPro(OP.desdeOpciones(s), false).l === 'From $350', 'la ficha dice «Desde» con la opción más barata y su tarifa');
      let z = await ped([1]), o = await op(z.numero), d = o.details; ok(z.ok && d.honorario === 40000 && d.gov === 0 && d.gx === true && d.opts[0].o.es === 'Pareja' && /\$400 · MÁS LA TARIFA DEL GOBIERNO/.test(d.precio.es), 'pareja: $400, y lo del gobierno va aparte porque ya no se sabe cuánto es');
      const li = await v1(`select l.options as x, o.duration_min as m from operation_lines l join operations o on o.id = l.operation_id where o.number = $1`, [z.numero]); ok(li.m === s.dur + 45 && li.x[0].cents === 10000, 'la agenda guarda el tiempo de esa opción');
      z = await ped([0]); d = (await op(z.numero)).details; ok(z.ok && d.honorario === 30000 && d.gov === 5000 && !d.gx, 'individual: su precio y la tarifa de la oficina');
      ok(!(z = await ped([])).ok && z.precio && !(await pide(I, { i: 6 })).ok, 'sin elegir no se reserva; la app anterior tampoco, si la opción cambia el precio');
      ok(!(await ped([1], { opts: [5] })).ok && !(await ped([1], { opts: [1, 0] })).ok && !(await ped([1], { opts: ['1'] })).ok, 'una posición que no existe, de más o que no es número, no');
      s = await S(); const viejo = v(s, [1]); await pon(I, [{ ...GR[0], o: [GR[0].o[0], { ...GR[0].o[1], p: 15000 }] }]); z = await pide(I, { i: 6, ...viejo }); ok(!z.ok && z.precio && /cambió/.test(z.msg.es), 'si la opción subió mientras miraba, no se reserva a otro precio');
      await pon(I, [{ ...GR[0], o: [GR[0].o[0], { ...GR[0].o[1], m: 60 }] }]); ok(!(await pide(I, { i: 6, ...viejo })).ok, 'ni con otro tiempo'); await pon(I, [{ ...GR[0], o: [GR[0].o[0], { ...GR[0].o[1], p: -30000 }] }]); ok(!(await pide(I, { i: 6, ...viejo })).ok && OP.conOpciones(await S(), [1]) === null, 'una opción que lo deja en $0 no se reserva');
      await pon(I, [{ ...GR[0], o: GR[0].o.map((x) => ({ ...x, p: 0, m: 0 })) }]); ok((await pide(I, { i: 6 })).ok, 'la app anterior reserva igual si la opción no cambia nada');
      await pon(I, GR); const a0 = await HS2.horasSalud(NEG, I, 'any', 7, 'NEG-PRO', false, [0]), a1 = await HS2.horasSalud(NEG, I, 'any', 7, 'NEG-PRO', false, [1]); ok(a1.dur === a0.dur + 45 && a1.sl.filter((h) => h.free).at(-1).m < a0.sl.filter((h) => h.free).at(-1).m && (await HS2.horasSalud(NEG, I, 'any', 7, 'NEG-PRO', false, [9])) === null, 'las horas libres son las del tiempo que eligió'); ok(OP.conOpciones({ k: 'fijo', cents: 1, dur: 30, gov: 0, opts: [{ ...GR[0], o: GR[0].o.map((x) => ({ ...x, m: 20 })) }] }, []).dur === 50, 'sin elegir, el tiempo es el de la opción más corta');
      await pon(it(tC).id, GR); const c = (await PP.proPublico(NEG)).servicios.find((x) => x.id === it(tC).id); z = await pide(it(tC).id, { i: 6, ...v(c, [1]) }); o = await op(z.numero); ok(z.ok && o.t === 5000 && o.details.honorario === 5000 && o.details.opts[0].p === 0, 'en una consulta la opción cambia el tiempo, nunca el precio');
      let g = await guarda(it(tU), 'cotiza', 25, {}, { opts: [{ t: 'Plazo', tEn: '', o: [{ n: 'Normal', nEn: '', p: 0, m: 0 }, { n: 'Hoy', nEn: '', p: 20, m: 0 }] }] }); ok(!g.ok && /precio fijo/.test(JSON.stringify(g)), 'el editor no deja una opción con precio en lo que se cotiza');
      g = await guarda(it(tF), 'fijo', 300, {}, { opts: [{ t: 'Plazo', tEn: '', o: [{ n: 'Normal', nEn: '', p: 0, m: 0 }, { n: 'Hoy', nEn: '', p: 20, m: 0 }] }] }); ok(g.ok, 'y sí en un precio fijo');
      throw new Error('deshacer');
    }).catch((e) => { if (e.message !== 'deshacer') throw e; }); hora = h0;

    // Subcategorías con control (0570): quien YA estaba conserva y vende lo suyo; lo nuevo no sale, y nadie agrega de ahí un sugerido.
    { const K = (await q(`select subcategory_id as s, control as c, license_need as l, reason as r from subcategory_controls where subcategory_id like 'NEG-PRO-%' order by 1`)).rows;
      ok(K.filter((x) => x.c === 'abogado').map((x) => x.s.slice(8)).join() === '02,14,15,31,32,33,34,35,36,37' && K.filter((x) => x.c === 'permiso').map((x) => x.s + x.l).join() === 'NEG-PRO-54autoridad_corredor_fmcsa', 'once con control: diez de abogado y Despacho de camiones con su autoridad de corredor');
      ok(K.every((x) => x.c === 'permiso' || (x.r.es.length > 20 && x.r.en.length > 20 && !/Pennsylvania|New York|New Jersey|Florida|Texas|California/.test(x.r.es + x.r.en))), 'cada una de abogado dice por qué, en los dos idiomas y sin nombrar un estado');
      for (const [i, sb] of ['NEG-PRO-02', 'NEG-PRO-15', 'NEG-PRO-54'].entries()) await conSp(async () => {
        const N2 = `procat-ya${i}`; await enciende(false); await q(`update subcategory_controls set updated_at = now()`); await q(NEGOCIO(N2, dueno, `{${sb}}`, 'Oficina Ya'));
        const nuevo = async (nom, cuando) => (await v1(`insert into items (business_id, module, name, price_cents, duration_min, svc_kind, sell, status, subcategory_id, created_at) values ($1, 'svc', jsonb_build_object('es', $2::text, 'en', $2::text), 5000, 30, 'cons', true, 'live', $3, now() + $4::interval) returning id::text`, [N2, nom, sb, cuando])).id;
        const viejo = await nuevo('De antes', '-1 day'); await enciende(true); const post = await nuevo('De después', '1 minute');
        const ids = (await PP.proPublico(N2)).servicios.map((x) => x.id); ok(ids.includes(viejo) && !ids.includes(post), `${sb}: encendida, lo que ya vendía sigue en su ficha y lo nuevo no sale`);
        const cita = (svc, m) => CP.enviarCitaPro(cliente, N2, { svc, con: 'any', i: 3, m, modo: 'oficina', sit: 'primera', nota: '', clave: crypto.randomUUID() }, 'local');
        const a = await cita(viejo, 600), b = await cita(post, 720); ok(a.ok && !b.ok, `${sb}: lo de antes se reserva; lo nuevo, no (${b.msg?.es})`);
        const alta = await conSp(() => AC.altaCatalogo(C, { cat: CAT, negocio: N2, ciudad, actor: dueno, op: 'local', tpls: [...T.entries()].filter(([k]) => k.startsWith(`${sb}/`)).map(([, x]) => x.id), cust: [] })).then(() => 'pasó', (e) => e.es ?? String(e));
        ok(alta !== 'pasó' && (await v1(`select count(*)::int as n from items where business_id = $1 and template_id is not null`, [N2])).n === 0, `${sb}: ninguno de sus sugeridos se agrega (${alta})`); throw new Error('deshacer');
      }).catch((e) => { if (e.message !== 'deshacer') throw e; }); }

    // «Consulta hoy · 4 PM» sale de la agenda: la misma hora que da el motor al reservar; sin hora libre, no sale; la que escribió el negocio no se toca.
    const PH = cargarApp('apps/web/lib/proxima-hora.ts', { 'apps/web/lib/db.ts': DB, 'apps/web/lib/acceso-db.ts': ADB }), HS = cargarApp('apps/web/lib/citas-salud.ts', { 'apps/web/lib/db.ts': DB, 'apps/web/lib/acceso-db.ts': ADB });
    const T0 = async () => (await v1(`select category_attrs->'tarjeta'->'eta' as e, category_attrs->'prox' as p from businesses where id = $1`, [NEG])), primera = async () => { const h = await HS.horasSalud(NEG, it(tC).id, 'any', 0, 'NEG-PRO'), g = h.sl.find((z) => z.free); return g ? { i: 0, m: g.m } : h.sig; };
    ok(await PH.barrerProximaHora() >= 1, 'el barrido calcula la próxima hora'); let pr = await primera(), t0 = await T0(), ph = await PH.proximaHora(NEG);
    ok(pr && ph.i === pr.i && ph.m === pr.m && t0.e.es === PH.etiquetaProxima(ph.ymd, ph.i, ph.m, true).es && /^Consulta /.test(t0.e.es) && /^Consult /.test(t0.e.en), `la tarjeta dice la hora que da el motor («${t0.e?.es}» / «${t0.e?.en}»)`);
    r = await CP.enviarCitaPro(cliente, NEG, { svc: it(tC).id, con: 'any', i: pr.i, m: pr.m, modo: 'oficina', sit: 'primera', nota: '', clave: crypto.randomUUID() }, 'local'); ok(r.ok, 'esa hora se puede reservar de verdad');
    await PH.recalcularProxima(NEG); const t1 = await T0(); ok(t1.e.es !== t0.e.es, `reservada, la etiqueta pasa a la siguiente («${t1.e.es}»)`);
    await q(`update businesses set temp_closed_until = now() + interval '30 days' where id = $1`, [NEG]); await PH.recalcularProxima(NEG); let t2 = await T0(); ok(!t2.e && t2.p, 'cerrada un mes, la etiqueta no sale');
    await q(`update businesses set temp_closed_until = null where id = $1`, [NEG]); await PH.recalcularProxima(NEG); ok((await T0()).e, 'abierta otra vez, vuelve');
    const modos = (await v1(`select modules_on as m from businesses where id = $1`, [NEG])).m; await q(`update businesses set modules_on = array_remove(modules_on, 'citas') where id = $1`, [NEG]); await PH.barrerProximaHora(); ok(!(await T0()).e, 'apagó sus citas: el barrido le quita la etiqueta en el momento');
    await q(`update businesses set modules_on = $2 where id = $1`, [NEG, modos]);
    await q(`update businesses set temp_closed_until = null, category_attrs = (category_attrs - 'prox') || '{"tarjeta":{"eta":{"es":"Sin cita","en":"Walk in"}}}' where id = $1`, [NEG]); await PH.recalcularProxima(NEG); await PH.barrerProximaHora(); t2 = await T0(); ok(t2.e.es === 'Sin cita' && !t2.p, 'la etiqueta que puso el negocio no se toca');
    ok(PH.etiquetaProxima('2026-10-05', 9, 660, true).es === 'Consulta lun 5 oct · 11 AM' && PH.etiquetaProxima('2026-10-05', 9, 660, false).en === 'Appointment Mon Oct 5 · 11 AM' && PH.etiquetaProxima('2026-10-05', 1, 630, true).en === 'Consult tomorrow · 10:30 AM', 'mañana, por su día o con su fecha, en los dos idiomas');
    const SEM = fs.readFileSync(path.join(ENT.RAIZ, 'infra/pruebas/semilla/0001_negocios.sql'), 'utf8').split('\n').filter((l) => l.startsWith('values (') && l.includes("'NEG-PRO'"));
    ok(SEM.length > 20 && !SEM.some((l) => /"eta":\{"es":"[^"]*(\d (AM|PM)|mañana|martes|lunes|esta semana|espera ~)/.test(l)), 'la semilla de Profesionales no trae ningún día, hora ni espera escritos a mano');

    await enciende(false);
    ok((await PP.proPublico(NEG)).servicios.length === 3, 'con la categoría apagada, lo que ya tiene precio sigue saliendo');
  } finally { await C.query('rollback').catch(() => {}); await C.end(); }
}

const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ESC = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 };
const foto = async (p, nombre, ancla) => { if (ancla) await p.getByText(ancla).locator('visible=true').first().evaluate((x) => { x.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(450); await p.screenshot({ path: path.join(CAP, `${nombre}.png`) }); };
const cabe = async (p, d) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${d}: nada se sale del ancho`);

(async () => {
  console.log('\n1 · En la base y en el servidor'); await enLaBase();
  if (process.env.SOLO_BASE) return console.log(`\n${n} comprobaciones (solo la base)`);
  ok(sql(`select catalog_on from categories where id = '${CAT}'`) === 'f', 'Profesionales está apagada');
  const tel = telLibre(), k = tel.slice(-4), ID = `procat-${k}`, br = await chromium.launch(), err = [];
  const nueva = async (o, lang) => { const c = await br.newContext(o); if (lang) await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  try {
    const p = await nueva(TEL); await entrarComo(p, tel, { nombre: 'Rosa', apellido: 'Prueba' });
    const [sub, key] = sql(`select subcategory_id || '|' || key from service_templates where subcategory_id like 'NEG-PRO-%' and status = 'on' and svc_kind = 'cotiza' and attrs->'u'->>'es' = 'página' order by id limit 1`).split('|');
    sql(NEGOCIO(ID, sql(`select id from users where phone = '+1${tel}'`), `{${sub}}`, `Oficina Procat ${k}`));
    sql(`insert into item_sections (business_id, module, name, sort) values ('${ID}', 'svc', '{"es":"Servicios","en":"Services"}', 0);
         insert into items (business_id, module, section_id, name, price_cents, duration_min, svc_kind, svc_attrs, sell, subcategory_id, template_id)
           select '${ID}', 'svc', (select id from item_sections where business_id = '${ID}'), t.name, 0, 30, t.svc_kind, t.attrs, false, t.subcategory_id, t.id from service_templates t where t.subcategory_id = '${sub}' and t.key = '${key}'`);
    const svc = sql(`select id from items where business_id = '${ID}'`), nom = JSON.parse(sql(`select name::text from items where id = ${svc}`));
    console.log('\n2 · Encendida solo en la prueba: el editor');
    sql(`update categories set catalog_on = true where id = '${CAT}'`);
    await p.goto(`${B}/panel/${ID}/vendes/servicios`); ok(await contiene(p, 'SUGERIDOS PARA TU NEGOCIO') && (await texto(p)).includes(nom.es), 'el panel enseña su servicio sin precio y los sugeridos de su especialidad'); await cabe(p, 'tel'); await foto(p, 'panel-tel-1-lista');
    for (const [d, o, lang] of [['tel', TEL], ['esc', ESC], ['esc-en', ESC, 'en']]) {
      const x = d === 'tel' ? p : await nueva(o, lang); if (x !== p) await entrarComo(x, tel);
      await x.goto(`${B}/panel/${ID}/vendes/servicios?det=svc:${svc}`); ok(await contiene(x, lang ? 'PER… · OPTIONAL' : 'POR CADA… · OPCIONAL') && (await texto(x)).includes(lang ? 'FROM · THE LOWEST PRICE' : 'DESDE · EL PRECIO MÁS BAJO'), `${d}: el editor pide el «desde» y por cada qué`);
      if (d === 'tel') { const campo = x.locator('label, div').filter({ hasText: /^DESDE · EL PRECIO MÁS BAJO/ }).locator('input:visible').last(); await campo.fill('25'); ok(await contiene(x, 'Sale «Desde $25 por página».'), 'y dice cómo va a salir'); }
      await cabe(x, d); await foto(x, `panel-${d}-2-editor`, lang ? 'PER… · OPTIONAL' : 'POR CADA… · OPCIONAL');
      if (d === 'tel') { await x.getByRole('button', { name: 'Guardar', exact: true }).locator('visible=true').first().click(); ok(await espera(() => sql(`select price_cents || '/' || (svc_attrs->'u'->>'es') from items where id = ${svc}`) === '2500/página'), 'se guarda: $25 por página'); sql(`update items set sell = true, status = 'live' where id = ${svc}`); }
      if (x !== p) await x.context().close();
    }
    console.log('\n3 · La ficha');
    for (const [d, o, lang] of [['tel', TEL], ['esc', ESC], ['esc-en', ESC, 'en']]) {
      const x = await nueva(o, lang); await x.goto(`${B}/n/${ID}?tab=svc`); const f = lang ? 'From $25 per page' : 'Desde $25 por página';
      ok(await contiene(x, f), `${d}: la ficha dice «${f}»`); await cabe(x, d); await foto(x, `ficha-${d}`, f);
      await x.goto(`${B}/c/profesionales`); if (await espera(async () => (await x.locator('[data-tl="FilaIconos"]:visible a').count()) > 0, 8000)) { const I = await x.locator('[data-tl="FilaIconos"]:visible').first().locator('a').evaluateAll((E) => E.map((e) => e.querySelector('svg')?.innerHTML ?? '')); ok(I.every(Boolean) && new Set(I).size === I.length, `${d}: ${I.length} familias, cada una con su ícono`); ok(!(await texto(x)).toUpperCase().includes(lang ? 'WHAT DO YOU NEED TYPE OF BUSINESS' : 'QUÉ NECESITAS TIPO DE NEGOCIO'), `${d}: una sola fila de íconos`); await foto(x, `categoria-${d}`); } else ok(false, `${d}: la categoría no enseña sus familias (${x.url()})`);
      await x.context().close();
    }
    ok(!err.length, `sin errores en la pantalla${err.length ? `: ${err[0].slice(0, 200)}` : ''}`);
  } finally {
    sql(`update categories set catalog_on = false where id = '${CAT}'; update businesses set status = 'hidden' where id = '${ID}'`);
    await br.close();
  }
  console.log(`\n${n} comprobaciones: el catálogo de Profesionales`);
})().catch((e) => { console.error(e); process.exit(1); });
