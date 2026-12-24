// 9b (30 nov, LAUNCH «Consultas que ninguna prueba ejecuta», panel del negocio) · app/panel/acciones-menu.ts: las consultas que ninguna prueba ejecutaba
// (la medida de pruebas/lib/consultas-medir.cjs), por el camino REAL de cada acción del Menú (pruebas/lib/panel-acciones.cjs: la acción de verdad, con
// entrar() → mismoOrigen() → accesoPanel() → yo() sobre una sesión real y los permisos de business_members; sin servidor), y su EFECTO en la base:
//   1. Categorías: crear, editar (renombrar), ocultar/mostrar, ordenar, quitar (sus platos pasan a otra; sin decir a cuál, no).
//   2. Platos: guardar con foto propia (y la ajena se rechaza), inventario (empezar a contar, en 0 se agota solo), ordenar, duplicar.
//   3. Cambios en lote: agotar, activar, mover, precio (redondea a $0.25), dónde se pide, quitar.
//   4. Grupos de opciones: crear con los platos que lo usan, editar (entran y salen platos), apagar una opción, duplicar, quitar (sale de sus platos).
//   5. Horarios: pausa del día, tiempo extra, último pedido, aviso de pocos; lo que no es válido se rechaza sin tocar nada.
//   6. Permisos y otro negocio: sin sesión, de otro sitio, con una parte del panel que no es «Lo que vendes», o con un id de otro negocio, no pasa nada.
// Precondiciones propias (corre dos veces seguidas): su dueña, su negocio y su equipo nuevos en cada corrida.
// Uso: node pruebas/e2e/sqlpanel9b-menu.cjs   (la base y DATABASE_URL, como las demás: $PRUEBAS_SECRETOS)
const ENT = require('../lib/entorno.cjs');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const igual = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}${JSON.stringify(a) === JSON.stringify(b) ? '' : ` (salió ${JSON.stringify(a)}, debía ser ${JSON.stringify(b)})`}`);
const noOk = (r, m) => ok(r && r.ok === false && r.mensaje && r.mensaje.es && r.mensaje.en, m);

(async () => {
  const P = panelAcciones(), M = P.menu, q1 = P.q1, db = P.db;
  const n1 = async (s, v = []) => Number((await q1(s, v)).n);
  const filas = async (s, v = []) => (await db.query(s, v)).rows;
  try {
    const dueno = await P.persona('Duena'), otra = await P.persona('Otra');
    const N = await P.negocio('NEG-FOOD', dueno), B = N.id;
    const O = await P.negocio('NEG-FOOD', otra), B2 = O.id;
    await P.sesion(dueno);
    const acc = async (accion) => n1(`select count(*)::int as n from audit_entries where target_id = $1 and action = $2`, [B, accion]);

    // ── 1 · Categorías ──
    console.log('1 · Categorías: crear, editar, ocultar, ordenar, quitar');
    const cat = async (nombre) => { const r = await M.categoriaGuardar(B, 'new', { name: nombre, en: nombre, avail: 'siempre', av: null, visible: true }); return r; };
    const rE = await cat('Entradas'), rF = await cat('Fuertes'), rP = await cat('Postres');
    ok(rE.ok && rF.ok && rP.ok && rE.id && rF.id && rP.id, 'crear tres categorías (cada una trae su id)');
    const [E, F, Po] = [rE.id, rF.id, rP.id];
    igual((await filas(`select id::text from item_sections where business_id = $1 and removed_at is null order by sort, item_sections.id`, [B])).map((x) => x.id), [E, F, Po], 'quedan en el orden en que se crearon');
    const r1 = await M.categoriaGuardar(B, F, { name: 'Platos fuertes', en: 'Mains', avail: 'siempre', av: null, visible: true });
    ok(r1.ok, 'editar: renombrar «Fuertes»');
    const nf = (await q1(`select name from item_sections where id = $1::bigint`, [F])).name;
    ok(nf.es === 'Platos fuertes' && nf.en === 'Mains', 'el nombre nuevo quedó en español e inglés');
    noOk(await M.categoriaGuardar(B, F, { name: 'entradas', en: 'x', avail: 'siempre', av: null, visible: true }), 'un nombre que ya existe (sin importar mayúsculas) se rechaza');
    noOk(await M.categoriaGuardar(B, '999999999', { name: 'Fantasma', en: 'Ghost', avail: 'siempre', av: null, visible: true }), 'editar una categoría que no existe');
    ok(await M.categoriaVisible(B, E, false).then((r) => r.ok), 'ocultar «Entradas»');
    igual((await q1(`select visible from item_sections where id = $1::bigint`, [E])).visible, false, '«Entradas» quedó oculta');
    ok(await M.categoriaVisible(B, E, true).then((r) => r.ok) && (await q1(`select visible from item_sections where id = $1::bigint`, [E])).visible === true, 'mostrar de nuevo');
    igual(await acc('menu.categoria.ocultar') + await acc('menu.categoria.mostrar'), 2, 'cada cambio de visibilidad deja su línea en la auditoría');
    noOk(await M.categoriaVisible(B, '999999999', false), 'ocultar una que no existe');
    ok((await M.categoriaMover(B, Po, -1)).ok, 'ordenar: «Postres» sube');
    igual((await filas(`select id::text from item_sections where business_id = $1 and removed_at is null order by sort, item_sections.id`, [B])).map((x) => x.id), [E, Po, F], 'el orden nuevo: Entradas, Postres, Platos fuertes');
    await M.categoriaMover(B, E, -1);
    igual((await filas(`select id::text from item_sections where business_id = $1 and removed_at is null order by sort, item_sections.id`, [B])).map((x) => x.id), [E, Po, F], 'la primera no sube más (no cambia nada)');

    // ── 2 · Platos ──
    console.log('2 · Platos: guardar con foto, inventario, ordenar, duplicar');
    const base = { name: 'Pollo guisado', en: 'Stewed chicken', desc: 'Con arroz', descEn: 'With rice', price: '12.50', sec: E, tax: 6, photos: [], sell: true, ch: ['dlv', 'pick'], ago: false, agoU: 'hoy', stk: 'none', left: 0, par: 1,
      maxQ: 0, tags: [], extra: 0, feat: false, avail: 'cat', av: null, grp: [] };
    const foto = `/medios/n/sql9b-${B}.jpg`, ajena = `/medios/n/sql9b-${B2}.jpg`;
    await db.query(`insert into media (owner_kind, owner_id, url, status) values ('user', $1, $2, 'visible'), ('user', $3, $4, 'visible')`, [dueno, foto, otra, ajena]);
    const p1 = await M.platoGuardar(B, 'new', { ...base, photos: [foto] });
    ok(p1.ok && p1.id, 'guardar un plato nuevo con una foto suya');
    const it1 = await q1(`select price_cents, photos, sell, channels, section_id::text as sec, name->>'es' as n from items where id = $1::bigint`, [p1.id]);
    ok(it1.price_cents === 1250 && it1.sec === E && it1.n === 'Pollo guisado' && it1.sell === true, 'el plato quedó con su precio ($12.50), su categoría y «se pide en línea»');
    igual(it1.photos, [foto], 'la foto quedó en el plato');
    const rAj = await M.platoGuardar(B, 'new', { ...base, name: 'Con foto ajena', photos: [ajena] });
    noOk(rAj, 'una foto de OTRA persona se rechaza («Vuelve a subir la foto»)');
    igual(await n1(`select count(*)::int as n from items where business_id = $1 and name->>'es' = 'Con foto ajena'`, [B]), 0, '…y no se guarda nada');
    const p2 = await M.platoGuardar(B, 'new', { ...base, name: 'Arroz con habichuelas', price: '5', stk: 'qty', left: 1, sec: E });
    const p3 = await M.platoGuardar(B, 'new', { ...base, name: 'Tostones', price: '4', sec: E });
    const p4 = await M.platoGuardar(B, 'new', { ...base, name: 'Flan', price: '6', sec: Po });
    ok(p2.ok && p3.ok && p4.ok, 'otros tres platos');
    const p1b = await M.platoGuardar(B, p1.id, { ...base, price: '13', photos: [foto], sec: E });
    ok(p1b.ok && (await q1(`select price_cents from items where id = $1::bigint`, [p1.id])).price_cents === 1300, 'editar el plato: el precio nuevo');

    // Inventario
    ok((await M.platoCuenta(B, p3.id, 0, 'qty')).ok, 'empezar a contar «Tostones» por cantidad');
    let s = await q1(`select stock_mode, stock_left, sold_out from items where id = $1::bigint`, [p3.id]);
    ok(s.stock_mode === 'qty' && s.stock_left === 10 && s.sold_out === false, 'queda contando, con 10 de inicio');
    noOk(await M.platoCuenta(B, p3.id, 0, 'day'), 'empezar a contar uno que ya se cuenta se rechaza');
    ok((await M.platoCuenta(B, p4.id, 0, 'day')).ok, 'empezar a contar «Flan» por día');
    s = await q1(`select stock_mode, stock_par, stock_left from items where id = $1::bigint`, [p4.id]);
    ok(s.stock_mode === 'day' && s.stock_par === 20 && s.stock_left === 20, 'por día: 20 de tope y 20 disponibles');
    ok((await M.platoCuenta(B, p2.id, -1)).ok, '«Arroz con habichuelas» tenía 1 y se resta 1');
    s = await q1(`select stock_left, sold_out, sold_out_until from items where id = $1::bigint`, [p2.id]);
    ok(s.stock_left === 0 && s.sold_out === true && s.sold_out_until === 'manual', 'en 0 se agota solo (hasta que lo reactives)');
    ok((await M.platoCuenta(B, p2.id, 1)).ok, 'se suma 1');
    s = await q1(`select stock_left, sold_out from items where id = $1::bigint`, [p2.id]);
    ok(s.stock_left === 1 && s.sold_out === false, 'vuelve a estar disponible');
    ok((await M.platoCuenta(B, p4.id, -1)).ok && (await q1(`select stock_left from items where id = $1::bigint`, [p4.id])).stock_left === 19, 'por día: resta 1 (19 de 20)');
    noOk(await M.platoCuenta(B, p1.id, -1), 'restar a un plato que no se cuenta se rechaza');

    // Ordenar: E tiene p1, p2, p3 (en ese orden)
    const ordenE = async () => (await filas(`select id::text from items where business_id = $1 and section_id = $2::bigint and removed_at is null order by sort, items.id`, [B, E])).map((x) => x.id);
    igual(await ordenE(), [p1.id, p2.id, p3.id], 'antes de ordenar: Pollo, Arroz, Tostones');
    ok((await M.platoMover(B, p3.id, -1)).ok, 'ordenar: «Tostones» sube');
    igual(await ordenE(), [p1.id, p3.id, p2.id], 'ahora: Pollo, Tostones, Arroz');
    await M.platoMover(B, p1.id, -1);
    igual(await ordenE(), [p1.id, p3.id, p2.id], 'el primero no sube más');
    await M.platoMover(B, p2.id, 1);
    igual(await ordenE(), [p1.id, p3.id, p2.id], 'el último no baja más');

    // Duplicar
    const du = await M.platoDuplicar(B, p1.id);
    ok(du.ok && du.id && du.id !== p1.id, 'duplicar «Pollo guisado»');
    const cp = await q1(`select name->>'es' as n, price_cents, section_id::text as sec, business_id from items where id = $1::bigint`, [du.id]);
    ok(cp.n === 'Pollo guisado (copia)' && cp.price_cents === 1300 && cp.sec === E && cp.business_id === B, 'la copia se llama «… (copia)», con el mismo precio, categoría y negocio');
    igual(await acc('menu.plato.duplicar'), 1, 'la auditoría anota el duplicado');
    noOk(await M.platoDuplicar(B, '999999999'), 'duplicar uno que no existe');

    // ── 3 · Lote ──
    console.log('3 · Cambios en lote');
    const L = [p1.id, p3.id];
    const sec2 = (await q1(`insert into item_sections (business_id, name) values ($1, '{"es":"De otra","en":"Hers"}') returning id::text`, [B2])).id;
    ok((await M.platosLote(B, L, 'ago')).ok, 'agotar hoy dos platos');
    igual((await filas(`select sold_out, sold_out_until from items where id = any($1::bigint[]) order by id`, [L])).map((x) => `${x.sold_out}/${x.sold_out_until}`), ['true/hoy', 'true/hoy'], 'los dos quedan agotados hasta hoy');
    ok((await M.platosLote(B, L, 'on')).ok, 'volver a activarlos');
    igual((await filas(`select sold_out from items where id = any($1::bigint[])`, [L])).map((x) => x.sold_out), [false, false], 'los dos disponibles');
    ok((await M.platosLote(B, L, 'move', F)).ok, 'mover los dos a «Platos fuertes»');
    igual((await filas(`select section_id::text as s from items where id = any($1::bigint[])`, [L])).map((x) => x.s), [F, F], 'quedaron en la otra categoría');
    noOk(await M.platosLote(B, L, 'move', '999999999'), 'mover a una categoría que no existe');
    noOk(await M.platosLote(B, L, 'move', sec2), 'mover a la categoría de OTRO negocio');
    igual(await n1(`select count(*)::int as n from items where business_id = $1 and section_id = $2::bigint`, [B, sec2]), 0, '…y ningún plato terminó en el negocio de la otra persona');
    ok((await M.platosLote(B, [p2.id], 'price', 'p10')).ok, 'precio +10 % a «Arroz» ($5.00)');
    igual((await q1(`select price_cents from items where id = $1::bigint`, [p2.id])).price_cents, 550, '$5.00 + 10 % = $5.50 (redondeado a $0.25)');
    await M.platosLote(B, [p2.id], 'price', 'a50');
    igual((await q1(`select price_cents from items where id = $1::bigint`, [p2.id])).price_cents, 600, '+$0.50 → $6.00');
    await M.platosLote(B, [p2.id], 'price', 'm100');
    igual((await q1(`select price_cents from items where id = $1::bigint`, [p2.id])).price_cents, 500, '−$1 → $5.00');
    noOk(await M.platosLote(B, [p2.id], 'price', 'x'), 'un cambio de precio que no existe');
    ok((await M.platosLote(B, [p2.id], 'ch', 'pick')).ok, 'solo pickup');
    igual(await q1(`select sell, channels from items where id = $1::bigint`, [p2.id]), { sell: true, channels: ['pick'] }, 'se pide en línea, solo para recoger');
    await M.platosLote(B, [p2.id], 'ch', 'ambos');
    igual((await q1(`select channels from items where id = $1::bigint`, [p2.id])).channels, ['dlv', 'pick'], 'ambos: delivery y pickup');
    await M.platosLote(B, [p2.id], 'ch', 'cat');
    igual((await q1(`select sell from items where id = $1::bigint`, [p2.id])).sell, false, 'solo en el catálogo: ya no se pide en línea');
    noOk(await M.platosLote(B, [p2.id], 'ch', 'x'), 'un «dónde se pide» que no existe');
    noOk(await M.platosLote(B, [p2.id], 'xx'), 'una acción que no existe');
    noOk(await M.platosLote(B, [], 'ago'), 'sin platos elegidos');
    ok((await M.platosLote(B, [du.id], 'del')).ok, 'quitar la copia');
    ok((await q1(`select removed_at from items where id = $1::bigint`, [du.id])).removed_at !== null, 'queda con removed_at (nada se borra)');
    igual(await n1(`select count(*)::int as n from items where id = $1::bigint`, [du.id]), 1, '…y la fila sigue ahí');

    // ── 4 · Grupos de opciones ──
    console.log('4 · Grupos de opciones');
    const op = (es, p, on = true) => ({ es, en: es, p, on });
    const g1 = await M.grupoGuardar(B, 'new', { es: 'Término', en: 'Doneness', req: true, max: 1, o: [op('Medio', 0), op('Bien cocido', '1.50')], use: [p1.id, p3.id] });
    ok(g1.ok && g1.id, 'crear el grupo «Término» con dos opciones y dos platos');
    const gr = await q1(`select name->>'es' as n, required, max_pick, options from option_groups where id = $1::bigint`, [g1.id]);
    ok(gr.n === 'Término' && gr.required === true && gr.max_pick === 1 && gr.options.length === 2 && gr.options[1].cents === 150, 'el grupo guarda nombre, «obligatorio», tope y opciones (la segunda con +$1.50)');
    igual((await filas(`select id::text from items where $1::bigint = any(group_ids) order by items.id`, [g1.id])).map((x) => x.id), [p1.id, p3.id].sort((a, b) => a - b), 'lo usan los dos platos');
    const e1b = { es: 'Término de la carne', en: 'Doneness', req: false, max: 2, o: [op('Medio', 0), op('Bien cocido', 0), op('Poco cocido', 0)], use: [p3.id, p2.id] };
    // 24 dic (ADM-10) · «Bien cocido» pasa de $1.50 a $0: se confirma con su antes y su después, y sin confirmar no se guarda nada.
    const g1a = await M.grupoGuardar(B, g1.id, e1b);
    ok(!g1a.ok && g1a.confirma?.length === 1 && g1a.confirma[0].antes === 150 && g1a.confirma[0].ahora === 0 && (await q1(`select name->>'es' as n from option_groups where id = $1::bigint`, [g1.id])).n === 'Término', 'bajar una opción a $0 pide confirmar y no guarda');
    const g1b = await M.grupoGuardar(B, g1.id, e1b, g1a.confirma);
    ok(g1b.ok, 'editar el grupo: nombre, 3 opciones y otros platos');
    igual((await filas(`select id::text from items where $1::bigint = any(group_ids) order by items.id`, [g1.id])).map((x) => x.id), [p3.id, p2.id].sort((a, b) => a - b), 'entra «Arroz», sale «Pollo», «Tostones» sigue');
    igual(await q1(`select name->>'es' as n, required, max_pick, jsonb_array_length(options) as k from option_groups where id = $1::bigint`, [g1.id]), { n: 'Término de la carne', required: false, max_pick: 2, k: 3 }, 'el grupo quedó editado');
    // C-6 · Lo que una opción lleva, cuántas veces se elige y qué grupo abre: se guarda, y una edición que no lo trae (una pestaña de antes, o menu_completo apagado) no lo borra.
    const opsDe = async (id) => (await q1(`select options as o from option_groups where id = $1::bigint`, [id])).o;
    const guarda = (id, o) => M.grupoGuardar(B, id, { es: 'Término de la carne', en: 'Doneness', req: false, max: 2, o, use: [p3.id, p2.id] });
    ok((await guarda(g1.id, [{ ...op('Medio', 0), dietary: { leche: 'si', inventada: 'si' } }, op('Bien cocido', 0), { ...op('Poco cocido', 0), max: 3 }])).ok, 'una opción dice lo que lleva');
    const o1 = await opsDe(g1.id);
    ok(JSON.stringify(o1[0].dietary) === '{"leche":"si"}' && !('dietary' in o1[1]), 'se guarda solo lo conocido; la opción que no lo dijo sigue sin decir');
    ok(!('max' in o1[2]), 'con menu_completo apagado, «cuántas veces» no se guarda');
    noOk(await guarda(g1.id, [{ ...op('Medio', 0), dietary: { vegano: 'si', leche: 'si' } }]), 'una opción que se contradice no se guarda');
    await db.query(`update option_groups set options = jsonb_set(options, '{1,max}', '2') where id = $1::bigint`, [g1.id]);
    ok((await guarda(g1.id, [op('Medio', 0), op('Bien cocido', 0), op('Poco cocido', 0)])).ok, 'guardar sin mandar nada de eso');
    const o2 = await opsDe(g1.id);
    ok(o2[0].dietary?.leche === 'si' && o2[1].max === 2, 'no borra lo que lleva ni cuántas veces');
    ok((await guarda(g1.id, [op('Medio rojo', 0), op('Bien cocido', 0), op('Poco cocido', 0)])).ok && (await opsDe(g1.id))[0].dietary?.leche === 'si', 'renombrar una opción no borra lo que lleva');
    await db.query(`update option_groups set options = jsonb_set(options, '{0,dietary}', '{"mani":"no","leche":"si"}') where id = $1::bigint`, [g1.id]);
    ok((await guarda(g1.id, [op('Con salsa', 0), op('Bien cocido', 0), op('Poco cocido', 0)])).ok && JSON.stringify((await opsDe(g1.id))[0].dietary) === '{"leche":"si"}', 'y un «no lleva» no pasa a la opción con otro nombre');
    { const abre = await M.grupoGuardar(B, 'new', { es: 'Salsas C6', en: 'Sauces', req: false, max: 1, o: [op('Verde', 0)], use: [] }), de = await M.grupoGuardar(B, 'new', { es: 'Tamaño C6', en: 'Size', req: false, max: 1, o: [op('Grande', 1), op('Chico', 0)], use: [] });
      await db.query(`update option_groups set options = jsonb_set(options, '{0,sub}', to_jsonb($2::text)) where id = $1::bigint`, [de.id, abre.id]);
      ok((await M.grupoQuitar(B, abre.id)).ok && !('sub' in (await opsDe(de.id))[0]) && (await M.grupoOpcion(B, de.id, 0, false)).ok, 'quitar el grupo que abría una opción: la opción sigue viva y se puede cambiar'); }
    noOk(await M.grupoGuardar(B, '999999999', { es: 'Fantasma', en: 'Ghost', req: false, max: 1, o: [op('A', 0)], use: [] }), 'editar un grupo que no existe');
    noOk(await M.grupoGuardar(B, 'new', { es: 'Vacío', en: 'Empty', req: false, max: 1, o: [], use: [] }), 'un grupo sin opciones se rechaza');
    ok((await M.grupoOpcion(B, g1.id, 1, false)).ok, 'agotar la opción 2');
    igual((await q1(`select options->1->>'on' as o from option_groups where id = $1::bigint`, [g1.id])).o, 'false', 'la opción quedó apagada');
    ok((await M.grupoOpcion(B, g1.id, 1, true)).ok && (await q1(`select options->1->>'on' as o from option_groups where id = $1::bigint`, [g1.id])).o === 'true', 'volver a activarla');
    noOk(await M.grupoOpcion(B, g1.id, 9, false), 'una opción que no existe');
    const gd = await M.grupoDuplicar(B, g1.id);
    ok(gd.ok && gd.id && gd.id !== g1.id, 'duplicar el grupo');
    igual(await q1(`select name->>'es' as n, max_pick, jsonb_array_length(options) as k from option_groups where id = $1::bigint`, [gd.id]), { n: 'Término de la carne (copia)', max_pick: 2, k: 3 }, 'la copia lleva «(copia)», el mismo tope y las mismas opciones');
    noOk(await M.grupoDuplicar(B, '999999999'), 'duplicar uno que no existe');
    ok((await M.grupoQuitar(B, g1.id)).ok, 'quitar el grupo original');
    ok((await q1(`select removed_at from option_groups where id = $1::bigint`, [g1.id])).removed_at !== null, 'queda con removed_at');
    igual(await n1(`select count(*)::int as n from items where $1::bigint = any(group_ids)`, [g1.id]), 0, 'ningún plato lo sigue usando');
    noOk(await M.grupoQuitar(B, g1.id), 'quitarlo otra vez');

    // categoriaQuitar (ya con platos repartidos): F tiene p1 y p3; E tiene p2 (y la copia quitada); Po tiene p4
    console.log('   · Quitar una categoría');
    noOk(await M.categoriaQuitar(B, F, null), 'quitar una categoría con platos sin decir a cuál pasan');
    noOk(await M.categoriaQuitar(B, F, F), 'pasarlos a la misma categoría');
    noOk(await M.categoriaQuitar(B, F, '999999999'), 'pasarlos a una que no existe');
    ok((await M.categoriaQuitar(B, F, E)).ok, 'quitar «Platos fuertes» pasando sus platos a «Entradas»');
    igual((await filas(`select section_id::text as s from items where id = any($1::bigint[])`, [[p1.id, p3.id]])).map((x) => x.s), [E, E], 'sus platos están en «Entradas»');
    ok((await q1(`select removed_at from item_sections where id = $1::bigint`, [F])).removed_at !== null, 'la categoría quedó con removed_at');
    ok((await M.categoriaQuitar(B, await (async () => (await M.categoriaGuardar(B, 'new', { name: 'Vacía', en: 'Empty', avail: 'siempre', av: null, visible: true })).id)(), null)).ok, 'una categoría vacía se quita sin más');
    noOk(await M.categoriaQuitar(B, F, E), 'quitar la que ya se quitó');

    // ── 5 · Horarios ──
    console.log('5 · Horarios y avisos');
    const ms = async () => q1(`select pause_kind, pause_until > now() as futura, busy_min, last_min, low_alert from menu_settings where business_id = $1`, [B]);
    ok((await M.menuAjustes(B, { pause: 'dia' })).ok, 'pausar hasta mañana (todo el día)');
    let m = await ms();
    ok(m.pause_kind === 'dia' && m.futura === true, 'la pausa del día queda puesta, hacia adelante');
    ok((await M.menuAjustes(B, { pause: '15' })).ok && (await ms()).pause_kind === '15', 'pausar 15 minutos');
    ok((await M.menuAjustes(B, { pause: null })).ok && (await ms()).pause_kind === null, 'quitar la pausa');
    noOk(await M.menuAjustes(B, { pause: '99' }), 'una pausa que no existe');
    ok((await M.menuAjustes(B, { busy: 20, last: 30, low: 3 })).ok, 'tiempo extra 20, último pedido 30, avisar con 3');
    m = await ms();
    ok(m.busy_min === 20 && m.last_min === 30 && m.low_alert === 3, 'los tres valores quedaron guardados');
    noOk(await M.menuAjustes(B, { busy: 7 }), 'un tiempo extra que no existe');
    noOk(await M.menuAjustes(B, { last: 7 }), 'un último pedido que no existe');
    noOk(await M.menuAjustes(B, { low: 7 }), 'un aviso que no existe');
    m = await ms();
    ok(m.busy_min === 20 && m.last_min === 30 && m.low_alert === 3, 'lo rechazado no cambió nada');
    ok(await acc('menu.ajustes') >= 3, 'los ajustes buenos dejan su línea en la auditoría');

    // ── 6 · Permisos y otro negocio ──
    console.log('6 · Permisos y otro negocio');
    const antes = await n1(`select count(*)::int as n from items where business_id = $1 and removed_at is null`, [B]);
    const intruso = await P.persona('Intruso');
    await P.sesion(intruso);
    noOk(await M.platoAgotar(B, p1.id, true, 'hoy'), 'una persona sin lugar en el negocio: sin acceso');
    igual((await q1(`select sold_out from items where id = $1::bigint`, [p1.id])).sold_out, false, '…y el plato no se tocó');
    P.sinSesion();
    noOk(await M.platoAgotar(B, p1.id, true, 'hoy'), 'sin sesión: sin acceso');
    const solo = await P.persona('Solo ordenes');
    await P.equipoCon(B, solo, ['ord']);
    await P.sesion(solo);
    noOk(await M.categoriaVisible(B, E, false), 'alguien del equipo con acceso solo a «Pedidos» no cambia el menú');
    igual((await q1(`select visible from item_sections where id = $1::bigint`, [E])).visible, true, '…y la categoría no se tocó');
    const gente = await P.persona('Con menu');
    await P.equipoCon(B, gente, ['cat']);
    await P.sesion(gente);
    ok((await M.platoAgotar(B, p1.id, true, 'vie')).ok, 'alguien del equipo con «Lo que vendes» sí puede');
    igual(await q1(`select sold_out, sold_out_until from items where id = $1::bigint`, [p1.id]), { sold_out: true, sold_out_until: 'vie' }, 'el plato quedó agotado hasta el viernes');
    await P.sesion(dueno);
    P.otroOrigen(true);
    noOk(await M.platoAgotar(B, p1.id, false, 'hoy'), 'una petición de otro sitio (defensa CSRF) no pasa');
    P.otroOrigen(false);
    igual((await q1(`select sold_out from items where id = $1::bigint`, [p1.id])).sold_out, true, '…y el plato sigue agotado');
    // Un id de plato/categoría/grupo de OTRO negocio, con mi propio negocio: no se toca nada ajeno.
    const ajeno = await M.platoGuardar(B2, 'new', { ...base, name: 'Ajeno', sec: sec2 });
    ok(ajeno.ok === false, 'no puedo crear en el negocio de otra persona (sin acceso)');
    ok((await q1(`select count(*)::int as n from items where business_id = $1`, [B2])).n === 0, '…y su menú sigue vacío');
    const it2 = (await P.q1(`insert into items (business_id, section_id, name, price_cents, module) values ($1, $2::bigint, '{"es":"Su plato","en":"Her dish"}', 500, 'menu') returning id::text`, [B2, sec2])).id;
    noOk(await M.platoAgotar(B, it2, true, 'hoy'), 'agotar el plato de otro negocio con mi negocio: «ya no está en tu menú»');
    noOk(await M.categoriaVisible(B, sec2, false), 'ocultar la categoría de otro negocio');
    igual(await q1(`select sold_out from items where id = $1::bigint`, [it2]), { sold_out: false }, 'el plato de la otra persona no cambió');
    igual(await q1(`select visible from item_sections where id = $1::bigint`, [sec2]), { visible: true }, 'su categoría tampoco');
    igual(await n1(`select count(*)::int as n from items where business_id = $1 and removed_at is null`, [B]) - antes, 0, 'mi menú no cambió por los intentos fallidos');
    // Ids ajenos dentro de acciones que por sí solas SÍ se aceptan: no tocan lo de la otra persona.
    ok((await M.platosLote(B, [it2], 'ago')).ok, 'un lote con el plato de otro negocio no falla (no hay nada mío que cambiar)');
    ok((await M.platosLote(B, [it2], 'del')).ok, '…ni quitándolo');
    igual(await q1(`select sold_out, removed_at is null as vivo from items where id = $1::bigint`, [it2]), { sold_out: false, vivo: true }, '…y su plato ni se agotó ni se quitó');
    const gx = await M.grupoGuardar(B, 'new', { es: 'Con ajeno', en: 'With other', req: false, max: 1, o: [{ es: 'A', en: 'A', p: 0, on: true }], use: [it2] });
    ok(gx.ok, 'un grupo mío que dice usarlo el plato de otro negocio se guarda');
    igual((await q1(`select group_ids from items where id = $1::bigint`, [it2])).group_ids, [], '…pero el plato de la otra persona no lo estrena');
    const xs = (await M.categoriaGuardar(B, 'new', { name: 'Con platos', en: 'With items', avail: 'siempre', av: null, visible: true })).id;
    await M.platoGuardar(B, 'new', { ...base, name: 'Para mover', sec: xs });
    noOk(await M.categoriaQuitar(B, xs, sec2), 'quitar una categoría pasando sus platos a la de OTRO negocio');
    igual(await q1(`select removed_at is null as vivo from item_sections where id = $1::bigint`, [xs]), { vivo: true }, '…y la categoría sigue');
    igual(await n1(`select count(*)::int as n from items where business_id = $1 and section_id = $2::bigint`, [B2, sec2]), 1, '…y la otra persona no recibió ningún plato (solo el suyo)');
    // Lo que solo rechaza el código real: sesión cerrada, acceso apagado por To'Latino, cuenta suspendida.
    const q2 = await P.persona('Cerrada'), q3 = await P.persona('Apagada'), q4 = await P.persona('Suspendida');
    await P.equipoCon(B, q2, ['cat']); const mq3 = await P.equipoCon(B, q3, ['cat']); await P.equipoCon(B, q4, ['cat']);
    await P.sesion(q2); ok((await M.platoAgotar(B, p4.id, true, 'hoy')).ok, 'con «Lo que vendes» y sesión vigente pasa');
    await db.query(`update sessions set signed_out_at = now() where user_id = $1`, [q2]);
    noOk(await M.platoAgotar(B, p4.id, false, 'hoy'), 'la sesión que se cerró («Salir») ya no pasa');
    await P.sesion(q3); await db.query(`update business_members set panel_off_at = now(), panel_off_by = user_id, panel_off_reason = 'prueba sql9b' where id = $1::uuid`, [mq3]);
    noOk(await M.platoAgotar(B, p4.id, false, 'hoy'), 'el miembro con el acceso apagado por To’Latino (panel_off_at) no pasa');
    await P.sesion(q4); await db.query(`update users set status = 'suspended', status_until = now() + interval '1 day' where id = $1`, [q4]);
    noOk(await M.platoAgotar(B, p4.id, false, 'hoy'), 'la cuenta suspendida no pasa');
    igual((await q1(`select sold_out from items where id = $1::bigint`, [p4.id])).sold_out, true, '…y el plato sigue como lo dejó la única que sí pasó');

  } catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e && e.stack ? e.stack.split('\n').slice(0, 5).join(' | ') : e}`); }
  finally { await P.cerrarSesiones(); }
  console.log(`\n${checks} comprobaciones, ${fallas} fallas`);
  process.exit(fallas ? 1 : 0);
})();
