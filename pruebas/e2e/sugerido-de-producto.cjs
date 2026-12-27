// 22 dic (CA-7a, porción C, C-a; docs/diseno/plan/ca7a-c.md, reglas 3 a 9, 11, 12, 14 y 16) · Lo que un plato o producto sugerido lleva llega a la fila del negocio, y el
// editor lo respeta. Las ACCIONES reales del panel (pruebas/lib/panel-acciones.cjs) y los motores reales de pedir, mercado y apartar, con el rol de la app; las plantillas
// son de esta corrida. Al final, la ficha y el editor en el navegador (teléfono y escritorio), con capturas en <salida>/cap/caed-*.png.
//   0. Con las tres categorías apagadas no se sugiere, no se agrega y la ficha es la de siempre.
//   1. El alta y «Agregar» copian edad, solo en la tienda, tabaco, EBT, unidad, forma, alérgenos y tallas; a $0, sin vender y sin clase de impuesto propia.
//   2. Alcohol y lo que está en espera: ni el alta ni la lista; la bebida, con licencia vigente, mililitros y una clase, y conserva su plantilla.
//   3. El editor: lo que no llega se queda; por persona sigue por persona; talla «Recién nacido»; la clase de impuesto; duplicar lo copia todo; lo que fija el sugerido no se baja.
//   4. Las opciones se ofrecen y cada una pide su precio.   5. Tabaco: no se pide, no sustituye, no se aparta ni se encarga.   6. La unidad en la línea, el recibo y el panel.
// Uso: node pruebas/correr.mjs sugerido-de-producto
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), crypto = require('crypto');
const { chromium } = require('playwright');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, det) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${det === undefined ? '' : ` · ${JSON.stringify(det).slice(0, 400)}`}`); } };
const parte = (m) => console.log(`\n${m}`), js = JSON.stringify, bi = (es, en) => ({ es, en });
const RUN = crypto.randomBytes(4).toString('hex'), CAP = path.join(ENT.S, 'cap'), PASO = 'caed-';
const CATS = ['NEG-FOOD', 'NEG-MERC', 'NEG-TIENDA'], SUB = { F: 'NEG-FOOD-09', M: 'NEG-MERC-01', T: 'NEG-TIENDA-01' };

(async () => {
  const A = new Client({ connectionString: ENT.DBURL }); await A.connect(); // la dueña de la base: solo monta y limpia
  const q = async (s, v = []) => (await A.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
  const P = panelAcciones(), S = { 'apps/web/lib/db.ts': P.D, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null, ipCliente: async () => null } };
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S);
  const ALTA = L('onb/alta-catalogo'), PEDIR = L('pedir'), PED = L('pedidos'), MER = require('../lib/merc-visto.cjs')(L('mercado')), APT = L('apartados'), AE = L('apartados-encargo'), UNI = L('unidades-menu'), MENU = L('menu'), MARG = L('margenes'), MC = L('margenes-calculo');
  const SUG = P.accion('app/panel/acciones-sugeridos'), ALC = P.accion('app/panel/acciones-alcohol');
  const antes = { on: await q(`select id, catalog_on from categories where id = any($1)`, [CATS]) };
  const hecho = { perf: [], edad: [], neg: [], lic: null };
  const prender = (on) => A.query(`update categories set catalog_on = $2 where id = any($1)`, [CATS, on]);
  const fila = (id) => q1(`select i.*, i.id::text as id, i.template_id::text as tpl, (select array_agg(v.label || ':' || v.stock_left order by v.sort, v.id) from item_variants v where v.item_id = i.id and v.removed_at is null) as tallas from items i where i.id = $1::bigint`, [id]);
  const deTpl = async (b, t) => fila((await q1(`select id::text from items where business_id = $1 and template_id = $2::bigint and removed_at is null order by items.id limit 1`, [b, t]))?.id ?? 0);
  let br = null;
  try {
    // ── Lo de esta corrida: perfiles, plantillas y tres negocios ──
    for (const [k, s] of Object.entries(SUB)) {
      const cat = s.slice(0, s.lastIndexOf('-'));
      await A.query(`insert into catalog_families (category_id, key, name) values ($1, $2, '{"es":"Prueba","en":"Test"}')`, [cat, `zz_${RUN}`]);
      if ((await A.query(`insert into subcategory_profiles (subcategory_id, family, cta, kinds) values ($1, $2, 'pedir', '{}') on conflict do nothing returning 1`, [s, `zz_${RUN}`])).rowCount) hecho.perf.push(s);
      if ((await A.query(`insert into catalog_age_ready (category_id) values ($1) on conflict do nothing returning 1`, [cat])).rowCount) hecho.edad.push(cat);
      void k;
    }
    const tpl = async (sub, key, x) => { const f = { subcategory_id: sub, key: `zz_${key}_${RUN}`, sort: -50, module: 'shop', unit: 'u', shop_kind: 'unid', tax_class: x.module === 'menu' ? 'comida_preparada' : 'general', ...x }, k = Object.keys(f); // 0572: todo sugerido de producto lleva su clase de impuesto
      return (await q1(`insert into service_templates (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id::text`, k.map((c) => (c === 'opts' || (f[c] && typeof f[c] === 'object' && !Array.isArray(f[c])) ? js(f[c]) : f[c])))).id; };
    const o = (es, en) => ({ n: bi(es, en), p: 0 }), MENUT = { module: 'menu', shop_kind: null };
    const T = {
      tabaco: await tpl(SUB.M, 'tabaco', { name: bi('Cigarros de prueba', 'Test cigarettes'), age_min: 21, in_store_only: true, restricted: 'tabaco' }),
      queso: await tpl(SUB.M, 'queso', { name: bi('Queso de prueba', 'Test cheese'), unit: 'lb', shop_kind: 'peso', ebt: true, marks: ['lac'], tax_class: 'comida_casa' }),
      pan: await tpl(SUB.M, 'pan', { name: bi('Pan de prueba', 'Test bread'), ebt: true }),
      vino: await tpl(SUB.M, 'vino', { name: bi('Vino de prueba', 'Test wine'), age_min: 21, restricted: 'alcohol', alcohol_class: 'vino' }),
      cerveza: await tpl(SUB.M, 'cerveza', { name: bi('Cerveza de prueba', 'Test beer'), age_min: 21, restricted: 'alcohol', alcohol_class: 'cerveza' }),
      espera: await tpl(SUB.M, 'espera', { name: bi('En espera', 'On hold'), status: 'off', hold_reason: bi('Un motivo de prueba.', 'A test reason.') }),
      bandeja: await tpl(SUB.F, 'bandeja', { ...MENUT, name: bi('Bandeja de prueba', 'Test tray'), unit: 'persona', marks: ['mar', 'pica'], opts: [{ t: bi('Proteína', 'Protein'), ob: true, o: [o('Pernil', 'Roast pork'), o('Camarones', 'Shrimp')] }, { t: bi('Para acompañar', 'Sides'), o: [o('Arroz', 'Rice'), o('Ensalada', 'Salad')] }] }),
      pernil: await tpl(SUB.F, 'pernil', { ...MENUT, name: bi('Pernil por libra de prueba', 'Test roast pork by the pound'), unit: 'lb' }),
      ropa: await tpl(SUB.T, 'ropa', { name: bi('Mameluco de prueba', 'Test onesie'), shop_kind: 'talla', tax_class: 'ropa', opts: [{ t: bi('Talla', 'Size'), talla: true, ob: true, o: [o('Recién nacido', 'Newborn'), o('0-3 meses', '0-3 months'), o('XL', 'XL')] }] }),
      arreglo: await tpl(SUB.T, 'arreglo', { name: bi('Arreglo de prueba', 'Test alteration'), shop_kind: 'serv' }),
    };
    const DU = await P.persona('Duena'), CL = await P.persona('Clienta');
    await q(`update users set email = 'caed-' || $2 || '@ejemplo.test', email_verified = true, home_city_id = 'hzl' where id = $1::uuid`, [CL, RUN]);
    const negocio = async (cat, sub, nombre, mods) => {
      const { id } = await P.negocio(cat, DU, `${nombre} ${RUN}`); hecho.neg.push(id);
      await q(`update businesses set subcategory_ids = $2::text[], modules_on = $3::text[] where id = $1`, [id, [sub], mods]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [id]);
      await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [id]);
      await q(`insert into delivery_settings (business_id, pickup, pay_card, auto_accept) values ($1, true, true, true) on conflict (business_id) do update set pickup = true, pay_card = true, auto_accept = true`, [id]);
      await q(`insert into menu_settings (business_id, last_min) values ($1, 15) on conflict (business_id) do update set last_min = 15`, [id]);
      for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]')`, [id, d]);
      return id;
    };
    const F = await negocio('NEG-FOOD', SUB.F, 'Comida caed', '{menu,pedidos}'), M = await negocio('NEG-MERC', SUB.M, 'Mercado caed', '{pedidos}'), TI = await negocio('NEG-TIENDA', SUB.T, 'Tienda caed', '{shop}');
    const TOKEN = await P.sesion(DU);
    const agregar = (n, mod, t) => SUG.sugeridoAgregar(n, mod, t), alta = (n, cat, tpls) => P.D.tx((c) => ALTA.altaCatalogo(c, { cat, negocio: n, ciudad: 'hzl', actor: DU, op: 'local', tpls, cust: [] }));
    const altaNo = async (...a) => { try { return await alta(...a); } catch (e) { return `no: ${e.es ?? e.message}`; } };

    parte('0 · Con la categoría apagada nada cambia');
    ok((await q1(`select count(*)::int as n from categories where id = any($1) and catalog_on`, [CATS])).n === 0, 'las tres categorías están apagadas en la base');
    const r0 = [await agregar(M, 'shop', T.pan), await agregar(F, 'menu', T.bandeja), await ALC.alcSugerido(M, T.vino, { mlUnidad: '750', unidades: '1', abv: '' })];
    ok(r0.every((r) => !r.ok) && (await ALTA.sugeridosPanel(M, 'shop')) === null && String(await altaNo(M, 'NEG-MERC', [T.pan])).startsWith('no'), 'no se sugiere, no se agrega y el alta no usa el catálogo', r0);
    const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [F])).id;
    const viejo = await P.menu.platoGuardar(F, 'new', { name: 'Arroz de antes', en: 'Rice', desc: '', descEn: '', price: '10', sec, tax: 6, photos: [], sell: true, ch: ['pick'], ago: false, agoU: 'hoy', stk: 'none', left: 0, par: 1, maxQ: 0, tags: ['mar'], extra: 0, feat: false, avail: 'siempre', av: null, grp: [] });
    const v0 = await fila(viejo.id);
    ok(viejo.ok && v0.unit === 'u' && v0.tax_class === null && v0.age_min === 0 && Number(v0.tax_pct) === 6, 'un plato de siempre se guarda como siempre', viejo);
    ok(!(await P.menu.platoGuardar(F, viejo.id, { clase: 'general' })).ok, 'y la clase de impuesto no se puede elegir todavía');
    const m0 = await UNI.conUnidades(await PEDIR.menuPublico(F, 'es', null));
    ok(!!m0 && m0.mas === undefined, 'su ficha no recibe ningún dato nuevo (los alérgenos siguen en «Lleva o es»)');

    await prender(true);
    parte('1 · Lo que lleva llega a la fila (reglas 3, 5, 6, 7, 9 y 14)');
    ok(await altaNo(M, 'NEG-MERC', [T.tabaco, T.queso, T.vino, T.espera]) === 2, 'el alta crea el tabaco y el queso; la bebida y lo que está en espera, no');
    const r1 = [await agregar(F, 'menu', T.bandeja), await agregar(F, 'menu', T.pernil), await agregar(M, 'shop', T.pan), await agregar(TI, 'shop', T.ropa), await agregar(TI, 'shop', T.arreglo)];
    ok(r1.every((r) => r.ok), '«Agregar» crea los demás', r1);
    const I = {}; for (const [k, n] of [['tabaco', M], ['queso', M], ['pan', M], ['bandeja', F], ['pernil', F], ['ropa', TI], ['arreglo', TI]]) I[k] = await deTpl(n, T[k]);
    const ve = (x) => js([x.age_min, x.in_store_only, x.restricted, x.ebt, x.unit, x.shop_kind, x.tags, x.tallas]);
    for (const [k, debe] of Object.entries({ tabaco: [21, true, 'tabaco', false, 'u', 'unid', [], null], queso: [0, false, null, true, 'lb', 'peso', [], null], pan: [0, false, null, true, 'u', 'unid', [], null], bandeja: [0, false, null, false, 'persona', null, [], null],
      pernil: [0, false, null, false, 'lb', null, [], null], ropa: [0, false, null, false, 'u', 'talla', [], ['Recién nacido:0', '0-3 meses:0', 'XL:0']], arreglo: [0, true, null, false, 'u', 'serv', [], null] })) ok(ve(I[k]) === js(debe), `${k}: ${ve(I[k])}`, debe);
    ok(Object.values(I).every((x) => x.price_cents === 0 && !x.sell && x.tax_class === null && x.group_ids.length === 0), 'todos a $0, sin vender, sin clase de impuesto propia y sin grupos de opciones');
    const edM = (await L('menu').menuPanel(F, 'menu')).items.find((x) => x.id === I.bandeja.id);
    ok(js([...edM.tpl.marcas].sort()) === '["mar","pica"]' && edM.tags.length === 0, 'los alérgenos de la lista se le sugieren al dueño en el editor, y el plato nace sin declarar ninguno', edM.tpl);
    const etiqueta = (x) => x?.es === 'Talla' && x.en === 'Size';
    ok(etiqueta(I.ropa.size_label), 'la talla se llama «Talla» y «Size»', I.ropa.size_label);

    parte('2 · Alcohol desde un sugerido (regla 4)');
    ok(!(await agregar(M, 'shop', T.vino)).ok && !(await agregar(M, 'shop', T.espera)).ok, 'ni con «Agregar»: la bebida y lo que está en espera');
    const sp = await ALTA.sugeridosPanel(M, 'shop');
    ok(sp.alc.some((x) => x.id === T.vino && x.clase === 'vino') && !sp.sug.some((x) => x.id === T.vino || x.id === T.espera) && !sp.alc.some((x) => x.id === T.espera), 'la bebida va en su lista aparte, con su clase; lo que está en espera, en ninguna');
    const vino = (x = {}, t = T.vino, n = M) => ALC.alcSugerido(n, t, { mlUnidad: '750', unidades: '1', abv: '13.5', ...x }), sinL = await vino();
    ok(!sinL.ok && /licencia/i.test(sinL.mensaje.es) && /license/i.test(sinL.mensaje.en), `sin licencia vigente, no: «${sinL.mensaje?.es}»`);
    const D = L('alcohol-licencia'), ADM = (await q1(`select u.id::text from users u join staff_members s on s.user_id = u.id and s.status = 'active' where u.phone = '+15705550199'`)).id, vence = (await q1(`select (fecha_en_ciudad('hzl', now()) + 365)::text as d`)).d;
    const env = await P.D.tx((c) => D.enviarLicenciaAlcohol(c, { negocio: M, usuario: DU, tipo: 'R', numero: `R-${RUN}`, vence })); hecho.lic = env.licencia;
    ok(env.ok && !(await vino()).ok, 'enviada y sin verificar, tampoco');
    const ver = await P.D.tx((c) => D.verificarLicenciaAlcohol(c, { licencia: env.licencia, staff: ADM, tipo: 'R', vence, permisos: { vino: true, rtd: false, domingo: true, transportista: false } }));
    ok(ver.ok && !(await vino({ mlUnidad: '' })).ok && !(await vino({ mlUnidad: '5' })).ok && !(await vino({}, T.tabaco)).ok && !(await vino({}, T.espera)).ok, 'verificada: sin mililitros, con una medida imposible, con otra cosa o con algo en espera, no', ver);
    const staff = await P.persona('Equipo'); await P.equipoCon(M, staff, ['ord']); await P.sesion(staff);
    ok(!(await vino()).ok, 'alguien del equipo sin «Lo que vendes», tampoco'); await P.sesion(DU);
    const v1 = await vino(), v2 = await vino(), V = await fila(v1.id ?? 0);
    ok(!(await agregar(M, 'shop', T.vino)).ok, 'y «Agregar» sigue sin conocerla');
    ok(v1.ok && v2.ok && v1.id === v2.id && V.tpl === T.vino && js([V.alcohol_class, V.alcohol_ml, Number(V.alcohol_abv), V.restricted, V.age_min, V.in_store_only, V.ebt, V.price_cents, V.sell]) === js(['vino', 750, 13.5, 'alcohol', 21, true, false, 0, false]), 'con todo: una fila (dos toques, una), con su plantilla, su clase y 21+', { v1, V: V && ve(V) });

    parte('3 · El editor respeta lo que hay (reglas 7, 11, 12 y 14)');
    const g = (n, id, x) => P.menu.platoGuardar(n, id, x);
    const b1 = await g(F, I.bandeja.id, { price: '12', sell: true, ch: ['pick'], avail: 'siempre' }), B1 = await fila(I.bandeja.id);
    ok(b1.ok && ve(B1) === ve(I.bandeja) && B1.price_cents === 1200 && B1.sell && B1.name.es === I.bandeja.name.es, 'poner solo el precio no toca nada más: sigue por persona y sin alérgenos declarados', { b1, ve: ve(B1) });
    ok((await g(F, I.bandeja.id, { tags: ['mar', 'pica'] })).ok && js([...(await fila(I.bandeja.id)).tags].sort()) === '["mar","pica"]', 'cuando el dueño los marca, quedan');
    const p1 = await g(F, I.pernil.id, { price: '9', sell: true, ch: ['pick'], avail: 'siempre' }), pq = await g(M, I.queso.id, { tags: ['lac'], price: '5', sell: true, ch: ['pick'], avail: 'siempre' }), pp = await g(M, I.pan.id, { price: '2', sell: true, ch: ['pick'], avail: 'siempre' });
    const Q1 = await fila(I.queso.id);
    ok(p1.ok && pq.ok && pp.ok && Q1.unit === 'lb' && Q1.ebt && Q1.shop_kind === 'peso' && js(Q1.tags) === '["lac"]', 'un producto sin la parte de «cómo se vende» conserva libra, EBT y marcas', { p1, pq, pp });
    const talla = (tallas) => g(TI, I.ropa.id, { price: '15', shop: { k: 'talla', ebt: false, edad: 0, tienda: false, label: 'Talla', tallas } });
    await q(`update item_variants set stock_left = 4 where item_id = $1::bigint and label = 'XL'`, [I.ropa.id]);
    const t1 = await talla(['Recién nacido', '0-3 meses', 'xl', 'XL', 'Dieciséis letra!']), R1 = await fila(I.ropa.id);
    ok(t1.ok && js(R1.tallas) === js(['Recién nacido:0', '0-3 meses:0', 'XL:4', 'Dieciséis letra!:0']), 'la talla admite 16 letras, las de letras van en mayúscula, lo demás como lo escribe el dueño, y conserva lo que queda', { t1, t: R1.tallas });
    ok(etiqueta(R1.size_label), 'y su nombre en inglés sigue siendo «Size»', R1.size_label);
    const clase = [await g(M, I.queso.id, { clase: 'comida' }), await g(M, I.queso.id, { clase: 'comida_casa' })];
    ok(!clase[0].ok && clase[1].ok && (await fila(I.queso.id)).tax_class === 'comida_casa' && (await fila(I.pan.id)).tax_class === null, 'la clase de impuesto, de la lista y solo la que elige el dueño', clase);
    const baja = await g(M, I.tabaco.id, { price: '11', sell: true, ch: ['pick', 'dlv'], rest: null, shop: { k: 'unid', ebt: true, edad: 0, tienda: false, label: '', tallas: [] } });
    ok(baja.ok && ve(await fila(I.tabaco.id)) === ve(I.tabaco) && !(await fila(I.tabaco.id)).sell, 'una pantalla que manda el tabaco sin edad, con EBT y a la venta: sigue 21+, en la tienda, sin EBT y sin pedirse', baja);
    const eb = await g(TI, I.ropa.id, { shop: { k: 'talla', ebt: true, edad: 0, tienda: false, label: 'Talla', tallas: ['Recién nacido', '0-3 meses', 'XL'] } });
    ok(eb.ok && !(await fila(I.ropa.id)).ebt, 'EBT fuera de un mercado, nunca');
    for (const [k, n] of [['queso', M], ['tabaco', M], ['ropa', TI], ['bandeja', F]]) { const d = await P.menu.platoDuplicar(n, I[k].id), a = await fila(I[k].id), c = await fila(d.id ?? 0), sin = (t) => (t ?? []).map((x) => x.split(':')[0]);
      ok(d.ok && ve({ ...c, tallas: sin(c.tallas) }) === ve({ ...a, tallas: sin(a.tallas) }) && c.tax_class === a.tax_class && js(c.size_label) === js(a.size_label) && c.tpl === a.tpl && (c.tallas ?? []).every((x) => x.endsWith(':0')), `duplicar ${k} lo copia todo (las tallas, en 0)`, { d, c: ve(c), a: ve(a) }); await q(`update items set removed_at = now() where id = $1::bigint`, [d.id]); }

    parte('4 · Las opciones se ofrecen y el dueño pone el precio (regla 8)');
    const mp = await MENU.menuPanel(F, 'menu'), mb = mp.items.find((x) => x.id === I.bandeja.id), mr = (await MENU.menuPanel(TI, 'shop')).items.find((x) => x.id === I.ropa.id);
    ok(mb.tpl.opts.length === 2 && mb.tpl.opts[0].ob && !mb.tpl.opts[1].ob && mb.tpl.opts[0].o[1].en === 'Shrimp' && mr.tpl.opts.length === 0, 'el editor recibe sus dos grupos (uno obligatorio); las tallas no salen como opciones', mb.tpl);
    const grupo = (p, sug) => P.menu.grupoGuardar(F, 'new', { es: 'Proteína', en: 'Protein', req: true, max: 1, o: [{ es: 'Pernil', en: 'Roast pork', p: '0', on: true }, { es: 'Camarones', en: 'Shrimp', p, on: true }], use: [I.bandeja.id], sug });
    const g1 = await grupo('', { item: I.bandeja.id, g: 0 }), g2 = await grupo('3', { item: I.bandeja.id, g: 7 }), g3 = await grupo('3', { item: I.queso.id, g: 0 });
    ok(!g1.ok && /precio/.test(g1.mensaje.es) && /price/.test(g1.mensaje.en) && !g2.ok && !g3.ok && (await q1(`select count(*)::int as n from option_groups where business_id = $1`, [F])).n === 0, `un precio en blanco no se guarda como gratis: «${g1.mensaje?.es}»; ni las opciones de otro`);
    const g4 = await grupo('3', { item: I.bandeja.id, g: 0 }), G4 = await q1(`select required, options from option_groups where id = $1::bigint`, [g4.id ?? 0]);
    ok(g4.ok && G4.required && js(G4.options.map((x) => x.cents)) === '[0,300]' && (await fila(I.bandeja.id)).group_ids.map(String).includes(g4.id), 'con sus precios, el grupo queda puesto en su plato', g4);

    parte('5 · El tabaco no sale de la tienda (reglas 3 y 5)');
    // Lo peor que podría pasar: que alguien lo dejara «a la venta» en la fila. Ninguno de los caminos lo acepta igual.
    await q(`update items set sell = true, channels = '{pick,dlv}' where id = $1::bigint`, [I.tabaco.id]);
    const suelto = async (n, mod, s) => (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, sell, age_min, in_store_only, restricted, shop_kind) values ($1, $2, $3::bigint, '{"es":"Tabaco suelto","en":"Loose tobacco"}', 900, 6, '{pick}', true, 21, true, 'tabaco', $4) returning id::text`, [n, mod, s, mod === 'shop' ? 'unid' : null])).id;
    const tabF = await suelto(F, 'menu', sec), tabT = await suelto(TI, 'shop', null), gorra = (await q1(`insert into items (business_id, module, name, price_cents, tax_pct, sell, shop_kind) values ($1, 'shop', '{"es":"Gorra","en":"Cap"}', 1000, 6, true, 'unid') returning id::text`, [TI])).id;
    const RC = await MARG.reglaCargos(P.db, 'hzl');
    const pedirF = (lineas, sub, p = {}) => { const k = MC.cargosDe(RC, sub, true); return PEDIR.crearPedido(CL, { negocio: F, lineas, cuando: 'asap', clave: crypto.randomUUID(), modo: 'pickup', pago: { tipo: 'tarjeta', pm: 'pm_sim_visa_4242' }, regla: RC.regla, visto: { envio: 0, propina: 0, total: sub + Math.round(sub * 0.06) + k.servicio + k.pequeno }, ...p }, 'pruebas'); };
    const f1 = await pedirF([{ item: tabF, opts: {}, q: 1 }], 900);
    ok(!f1.ok, `pedir un plato de tabaco: «${f1.msg?.es}»`, f1);
    const ENCARGO = `insert into item_encargo (item_id, business_id, city_id, enabled, lead_days) select id, business_id, 'hzl', true, 2 from items where id = any($1::bigint[])`, cae = async (id) => q(ENCARGO, [[id]]).then(() => false, () => true);
    ok(await cae(tabF) && await cae(tabT) && !(await cae(gorra)), 'la base no deja poner el tabaco por encargo (una gorra, sí)');
    // Y si la regla ya estaba de antes (sin el disparador), las fechas tampoco lo aceptan.
    await q('begin'); await q('set local session_replication_role = replica'); await q(ENCARGO, [[tabF, tabT]]); await q('commit');
    const fe = await PEDIR.fechasEncargo(F, [{ item: tabF, q: 1 }]), ft = await AE.fechasEncargoTienda(TI, [{ item: tabT, qty: 1, q: 1 }]), fg = await AE.fechasEncargoTienda(TI, [{ item: gorra, qty: 1, q: 1 }]);
    ok(!fe.ok && !ft.ok && fg.ok, 'encargarlo con fecha: en Comida no y en Tiendas no (una gorra, sí)', { fe, ft, fg });
    await q(`delete from item_encargo where item_id = any($1::bigint[])`, [[tabF, tabT, gorra]]);
    const op = await MER.opcionesMercado(M, CL), hora = op?.dias.find((d) => d.k === 'man')?.pk.find((x) => !x.lleno)?.v, regla = (await q1(`select regla_id::text as r from margen_vigente('hzl')`))?.r ?? null;
    const pedirM = (lineas) => MER.crearPedidoMercado(CL, { negocio: M, clave: crypto.randomUUID(), lineas, modo: 'pickup', sub: 'call', dia: 'man', hora, regla, pago: { tipo: 'local' } }, 'pruebas');
    const m1 = await pedirM([{ item: I.tabaco.id, q: 1 }]), m2 = await pedirM([{ item: I.pan.id, q: 1 }, { item: I.queso.id, q: 2 }]);
    ok(!m1.ok && m2.ok && !op.prods.some((x) => x.id === I.tabaco.id && x.puede !== false), `en el mercado, no: «${m1.msg?.es}» (pan y queso, sí)`, { m1, m2 });
    ok((await MER.pasoMercado(M, m2.numero, 'aceptar', DU)).ok, 'el mercado acepta ese pedido');
    const lin = async () => q(`select l.id::text, l.item_id::text as item, l.unit from operation_lines l join operations o on o.id = l.operation_id where o.number = $1 order by l.id`, [m2.numero]);
    const nh = await MER.noHay(M, m2.numero, (await lin())[0].id, I.tabaco.id, DU), nProps = async () => (await MER.vistaMercado(m2.numero, { userId: CL })).props.length;
    ok(!nh.ok && await nProps() === 0, `como sustituto, tampoco: «${nh.msg?.es}»`, nh);
    const oa = await APT.opcionesApartar(TI, CL), dia = oa?.dias.find((d, i) => i > 0 && d.horas.length), aparta = (item) => APT.apartar(CL, { negocio: TI, lineas: [{ item, qty: 1 }], dia: dia?.f, hora: dia?.horas[0], clave: crypto.randomUUID(), visto: oa?.arts.find((x) => x.id === String(item))?.precio }, 'pruebas');
    const a1 = await aparta(tabT), a2 = await aparta(gorra);
    ok(!a1.ok && a2.ok, `apartarlo en una tienda: «${a1.msg?.es}» (una gorra, sí)`, { a1, a2 });

    parte('6 · La unidad se dice en la ficha, la línea, el recibo y el panel (regla 7) y «Puede contener» (regla 6)');
    const mas = (await UNI.conUnidades(await PEDIR.menuPublico(F, 'es', null))).mas;
    ok(mas[I.bandeja.id].u === 'persona' && mas[I.bandeja.id].sug && mas[I.pernil.id].u === 'lb', 'la ficha recibe por persona y por libra', mas);
    const f2 = await pedirF([{ item: I.pernil.id, opts: {}, q: 3 }], 2700);
    const l2 = f2.ok ? await q1(`select l.unit, l.qty::int as q, l.line_total_cents::int as t, l.weight_est from operation_lines l join operations o on o.id = l.operation_id where o.number = $1`, [f2.numero]) : null;
    ok(f2.ok && l2.unit === 'lb' && l2.q === 3 && l2.t === 2700 && l2.weight_est === null, 'tres libras de un plato: cantidad entera, 3 × $9.00 y sin pesaje', { f2, l2 });
    ok(!(await pedirF([{ item: I.pernil.id, opts: {}, q: 1.5 }], 1350)).ok, 'libra y media de un plato, no');
    if (f2.ok) {
      await q(`update items set unit = 'persona' where id = $1::bigint`, [I.pernil.id]);
      const rec = await UNI.pedidoConUnidades(await PEDIR.pedidoDe(CL, f2.numero, 'es'), CL, true), ren = await UNI.pedidoConUnidades(await PEDIR.pedidoDe(CL, f2.numero, 'en'), CL, false), pan = await PED.pedidoNegocio(F, f2.numero);
      ok(rec.lineas[0].sum.startsWith('por libra') && ren.lineas[0].sum.startsWith('per pound') && pan.lineas[0].unidad === 'lb', 'el recibo (ES y EN) y el panel dicen «por libra», aunque el dueño cambie el plato después', { rec: rec.lineas, pan: pan.lineas });
      await q(`update items set unit = 'lb' where id = $1::bigint`, [I.pernil.id]);
    }
    ok((await lin()).every((x) => x.unit === null), 'lo de un mercado sigue con su pesaje de siempre');

    parte('7 · En el navegador: el editor y la ficha, teléfono y escritorio');
    fs.mkdirSync(CAP, { recursive: true });
    br = await chromium.launch();
    const err = [], abre = async (o2, lang) => { const x = await br.newContext(o2); await x.addCookies([{ name: 'tl_s', value: TOKEN, url: ENT.B }, { name: 'tl_lang', value: lang, url: ENT.B }]); const p = await x.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
    const foto = async (p, n, full = true) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(CAP, `${PASO}${n}.png`), fullPage: full }); };
    for (const [n, o2] of [['tel', { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['esc', { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 }]]) {
      const p = await abre(o2, 'es'), entrar = async (neg, cual, nombre) => { await p.goto(`${ENT.B}/panel/${neg}/vendes/${cual}`); await p.getByText(nombre, { exact: true }).first().click(); };
      // Sin nada marcado, el editor dice lo que suele llevar y la ficha del cliente calla; después se marca, como lo haría el dueño.
      await q(`update items set tags = '{}' where id = $1::bigint`, [I.bandeja.id]);
      { const f = await abre(o2, 'es'); await f.goto(`${ENT.B}/n/${F}`); await f.getByText('Bandeja de prueba', { exact: true }).first().click(); await f.getByText(/por persona/i).first().waitFor({ timeout: 15000 }); await f.waitForTimeout(500); ok(!(await f.locator('[data-bloque=contiene], [data-bloque=lleva]').count()), `${n}: sin confirmar, la ficha no dice nada de alérgenos`); await f.context().close(); }
      await entrar(F, 'menu', 'Bandeja de prueba'); await p.getByText(/Nuestra lista dice que suele llevar o ser/).first().waitFor({ timeout: 15000 }); await p.getByText(/Nuestra lista dice/).first().scrollIntoViewIfNeeded(); ok(true, `${n}: el editor le dice al dueño lo que suele llevar`); await foto(p, `${n}-0-suele`, false);
      await q(`update items set tags = '{mar,pica}' where id = $1::bigint`, [I.bandeja.id]);
      await entrar(F, 'menu', 'Bandeja de prueba');
      await p.getByText('QUÉ ES, PARA EL IMPUESTO', { exact: true }).first().waitFor({ timeout: 15000 });
      const tx = await p.locator('body').innerText();
      ok(!(await p.getByText('IMPUESTO', { exact: true }).count()) && /Comida lista para comer · \d+(\.\d+)? %/.test(tx), `${n}: un solo selector de impuesto, con la tasa de su ciudad`);
      ok(/por persona/i.test(tx) && /Para acompañar/i.test(tx), `${n}: el editor dice «por persona» y ofrece las opciones que faltan`); await foto(p, `${n}-1-plato`);
      await entrar(TI, 'productos', 'Mameluco de prueba'); await p.getByText('QUÉ ES, PARA EL IMPUESTO', { exact: true }).first().waitFor({ timeout: 15000 }); await foto(p, `${n}-2-tallas`);
      await entrar(M, 'productos', 'Cigarros de prueba'); await p.getByText('QUÉ ES, PARA EL IMPUESTO', { exact: true }).first().waitFor({ timeout: 15000 }); await foto(p, `${n}-3-tabaco`);
      ok(!(await p.getByText('Se pide en línea', { exact: true }).count()) && !(await p.getByText('Guardar alcohol', { exact: true }).count()), `${n}: el tabaco no ofrece pedirse en línea ni clasificarse como alcohol`);
      await p.goto(`${ENT.B}/panel/${M}/vendes/productos`); await p.getByText('BEBIDAS CON ALCOHOL SUGERIDAS', { exact: true }).first().waitFor({ timeout: 15000 }); await p.getByText('Cerveza de prueba', { exact: true }).first().click(); await p.getByText('Agregar bebida', { exact: true }).first().waitFor({ timeout: 15000 }); await foto(p, `${n}-4-sugeridos`);
      for (const [lang, contiene, por] of [['es', /PUEDE CONTENER/, /por persona/i], ['en', /MAY CONTAIN/, /per person/i]]) {
        const f = await abre(o2, lang); await f.goto(`${ENT.B}/n/${F}`); await f.getByText(lang === 'es' ? 'Bandeja de prueba' : 'Test tray', { exact: true }).first().click(); await f.locator('[data-bloque=contiene]').first().waitFor({ timeout: 15000 });
        const t = await f.locator('body').innerText(); ok(contiene.test(t) && por.test(t), `${n}: la ficha en ${lang} dice «${String(contiene).slice(1, -1)}» y su unidad`); await foto(f, `${n}-5-ficha-${lang}`, false); await f.context().close();
      }
      await p.context().close();
    }
    ok(!err.length, `sin errores en las páginas (${err.slice(0, 2).join(' | ') || 'ninguno'})`);
  } catch (e) { fallas++; console.log(`  ✗ se cortó: ${String(e.stack ?? e).split('\n').slice(0, 4).join(' | ')}`); } finally {
    await br?.close().catch(() => {});
    // Limpieza: las categorías como estaban, y ni plantillas ni perfiles de esta corrida. Lo de los tres negocios queda sin plantilla y fuera de la venta.
    try {
      for (const c of antes.on) await A.query(`update categories set catalog_on = $2 where id = $1`, [c.id, c.catalog_on]);
      await A.query('rollback'); await A.query(`set session_replication_role = replica`); // sin nada a medias; la conexión se cierra al final
      await A.query(`update items set template_id = null, subcategory_id = null, tax_class = null, sell = false, removed_at = coalesce(removed_at, now()) where business_id = any($1::text[])`, [hecho.neg]);
      await A.query(`delete from catalogo_frases where template_id in (select id from service_templates where key like 'zz\\_%' || $1)`, [`\\_${RUN}`]); // 1146
      await A.query(`delete from service_templates where key like 'zz\\_%' || $1`, [`\\_${RUN}`]);
      await A.query(`delete from subcategory_profiles where subcategory_id = any($1) and family = $2`, [hecho.perf, `zz_${RUN}`]);
      await A.query(`delete from catalog_families where key = $1`, [`zz_${RUN}`]);
      await A.query(`delete from catalog_age_ready where category_id = any($1)`, [hecho.edad]);
      await A.query(`set session_replication_role = origin`);
      await P.cerrarSesiones();
      const queda = await q1(`select (select count(*) from service_templates where key like 'zz\\_%' || $1)::int + (select count(*) from catalog_families where key = $2)::int + (select count(*) from categories where id = any($3) and catalog_on)::int as n`, [`\\_${RUN}`, `zz_${RUN}`, CATS]);
      ok(queda.n === antes.on.filter((c) => c.catalog_on).length, 'todo queda como estaba');
    } catch (e) { fallas++; console.log(`  ✗ la limpieza falló: ${e.message}`); }
    await A.end(); await P.db.end().catch(() => {});
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ` · ${fallas} ✗` : ''}`);
  process.exit(fallas ? 1 : 0);
})();
