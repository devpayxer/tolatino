// C-6, pieza 5 (docs/diseno/plan/c6-menu-y-alergias.md, regla 10) · Combos contra la base, sin servidor: la 0853, lib/combos.ts, lib/combo-grupos.ts y las acciones del panel, con el
// rol de la app. Todo en una transacción que se deshace, menos «dos cambios a la vez» (dos conexiones), que guarda platos suyos y los borra al final. Uso: node pruebas/e2e/c6-combos-base.cjs
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 500)}`}`); } };
const POOL = cargar('apps/web/lib/db.ts').db();
let W = null, NSP = 0;
const tx = async (fn) => { const n = `app_${++NSP}`; await W.query(`savepoint ${n}`); try { const r = await fn(W); await W.query(`release savepoint ${n}`); return r; } catch (e) { await W.query(`rollback to savepoint ${n}`); throw e; } };
let panel = null, origen = true;
const S = { 'apps/web/lib/db.ts': { db: () => W, tx }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => origen }, 'apps/web/lib/panel.ts': { accesoPanel: async (id, parte) => (panel && panel.negocio.id === id && (panel.partes.includes('all') || panel.partes.includes(parte)) ? panel : null) } };
const app = (r) => cargarApp(r, S);
const G = app('apps/web/lib/combo-grupos.ts'), C = app('apps/web/lib/combos.ts'), A = app('apps/web/app/panel/acciones-combo.ts'), L = app('apps/web/lib/linea-menu.ts');
const NEG = 'sabor-dominicano';

(async () => {
  W = await POOL.connect();
  try {
    await W.query('begin');
    const q = async (t, v) => (await W.query(t, v)).rows;
    const [n0] = await q(`select b.id, b.city_id, b.owner_user_id as yo from businesses b where b.id = $1`, [NEG]);
    const [aj] = await q(`select b.id from businesses b where b.category_id = 'NEG-FOOD' and b.id <> $1 order by b.id limit 1`, [NEG]);
    const [{ id: yo }] = await q(`select coalesce($1::uuid, (select id from users order by created_at, id limit 1)) as id`, [n0.yo]);
    const seccion = async (b, visible = true) => (await q(`insert into item_sections (business_id, name, visible) values ($1, '{"es":"C6"}', $2) returning id::text`, [b, visible]))[0].id;
    const SEC = await seccion(NEG), SECB = await seccion(aj.id), OCULTA = await seccion(NEG, false);
    const plato = async (es, x = {}) => { const v = { business_id: NEG, section_id: SEC, module: 'menu', name: JSON.stringify({ es, en: `${es} EN` }), price_cents: 500, tax_class: 'comida_preparada', ...x }, k = Object.keys(v);
      return (await q(`insert into items (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id::text`, Object.values(v)))[0].id; };
    const cambia = (id, x) => W.query(`update items set ${Object.keys(x).map((k, i) => `${k} = $${i + 2}`).join(', ')} where id = $1`, [id, ...Object.values(x)]);
    const g1 = (await q(`insert into option_groups (business_id, name, required, max_pick, options) values ($1, '{"es":"Término"}', true, 1, '[{"es":"Medio","cents":0,"on":true},{"es":"Con hueso","cents":50,"on":true}]') returning id::text`, [NEG]))[0].id;
    const KB = await plato('Combo familiar', { price_cents: 1500 }), POLLO = await plato('Pollo'), RES = await plato('Res', { group_ids: [g1] }), ARROZ = await plato('Arroz'), TOST = await plato('Tostones'), JUGO = await plato('Jugo');
    await W.query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [NEG]);
    panel = { yo: { id: yo }, negocio: { id: NEG, city_id: n0.city_id }, kind: 'owner', partes: ['all'] };
    const h = (es, req, min, max, p, id = null) => ({ id, es, en: `${es} EN`, req, min, max, p: p.map(([i, extra = '0', m = 1]) => ({ id: i, extra, max: m })) });
    const H0 = () => [h('Carne', true, 1, 1, [[POLLO], [RES, '3.00']]), h('Acompañantes', true, 2, 2, [[ARROZ, '0', 2], [TOST, '1.5']]), h('Bebida', false, 0, 1, [[JUGO, '2']])];
    const enc = (on) => W.query(`update feature_flags set enabled = $1 where key = 'menu_completo'`, [on]);
    const dice = (r) => r.ok ? null : (r.mensaje ?? r.msg).es;

    console.log('Interruptor, permiso y Pro');
    ok((await q(`select enabled from feature_flags where key = 'menu_completo'`))[0]?.enabled === false, 'el interruptor nace apagado');
    await W.query('set local role tolatino_app');
    ok(/todavía no/.test(dice(await A.comboGuardar(NEG, KB, H0()))) && /todavía no/.test(dice(await A.comboQuitar(NEG, KB))), 'apagado: ni guardar ni quitar');
    await enc(true);
    panel.partes = ['ord'];
    ok(/No tienes acceso/.test(dice(await A.comboGuardar(NEG, KB, H0()))), 'sin «Lo que vendes», no');
    panel.partes = ['cat']; origen = false;
    ok(/No tienes acceso/.test(dice(await A.comboGuardar(NEG, KB, H0()))), 'desde otro sitio, no');
    origen = true;
    ok(/No tienes acceso/.test(dice(await A.comboGuardar(aj.id, KB, H0()))) && /No tienes acceso/.test(dice(await A.comboGuardar({ a: 1 }, KB, H0()))), 'en un negocio que no es suyo, no');
    await W.query(`update business_stats_cache set plan = 'free' where business_id = $1`, [NEG]);
    ok(/plan Pro/.test(dice(await A.comboGuardar(NEG, KB, H0()))), 'sin Pro, no');
    await W.query(`update business_stats_cache set plan = 'pro' where business_id = $1`, [NEG]);

    console.log('Lo mal escrito');
    for (const [que, e] of [['nada', null], ['un texto', 'x'], ['vacío', []], ['una parte nula', [null]], ['sin platos', [h('Carne', true, 1, 1, [])]], ['sin nombre', [h(' ', true, 1, 1, [[POLLO]])]], ['mínimo de más', [h('Carne', true, 3, 2, [[POLLO]])]],
      ['mínimo 0 siendo obligatoria', [h('Carne', true, 0, 1, [[POLLO]])]], ['máximo 21', [h('Carne', true, 1, 21, [[POLLO]])]], ['máximo 1.5', [h('Carne', true, 1, 1.5, [[POLLO]])]], ['máximo en texto', [h('Carne', true, 1, '1', [[POLLO]])]], ['el mismo plato dos veces', [h('Carne', true, 1, 1, [[POLLO], [POLLO]])]],
      ['un id que no es número', [h('Carne', true, 1, 1, [['1 or 1=1']])]], ['un hueco que no es suyo', [h('Carne', true, 1, 1, [[POLLO]], '999999999')]], ['no alcanza para el mínimo', [h('Dos', true, 2, 2, [[POLLO]])]], ['la que tiene opciones, dos veces', [h('Dos', true, 2, 2, [[RES, '0', 2]])]],
      ['11 partes', Array.from({ length: 11 }, () => h('Carne', true, 1, 1, [[POLLO]]))]]) ok((await A.comboGuardar(NEG, KB, e)).ok === false, `no se guarda: ${que}`);
    for (const e of ['', '-1', '1e3', '1.999', 'NaN', '1001', 5, null]) ok((await A.comboGuardar(NEG, KB, [h('Carne', true, 1, 1, [[POLLO, e]])])).ok === false, `lo que suma ${JSON.stringify(e)}: no se guarda ni pasa a gratis`);
    ok((await A.comboGuardar(NEG, 'x', H0())).ok === false && (await A.comboGuardar(NEG, '1', H0())).ok === false, 'un plato que no existe');
    ok((await q(`select count(*)::int as n from combo_slots where item_id = $1`, [KB]))[0].n === 0, 'y no quedó nada escrito');
    ok(G.centavosDe('1.1') === 110 && G.centavosDe('19.99') === 1999 && G.centavosDe('0.07') === 7 && G.centavosDe('1000') === 100000, 'los centavos salen exactos');

    console.log('Guardar y precio');
    let r = await A.comboGuardar(NEG, KB, H0());
    ok(r.ok, 'se guarda con el rol de la app', r);
    const au = (await q(`select action, before, after from audit_entries where target_id = $1 and action like 'menu.combo.%' order by id desc limit 1`, [NEG]))[0];
    ok(au?.action === 'menu.combo.guardar' && au.before === null && au.after.partes[0].platos[1].suma === 300, 'queda en la auditoría con lo que suma cada plato', au);
    const lee = async () => (await C.leerCombos(W, NEG))[KB];
    const GR = { [g1]: { req: true, max: 1, o: [{ k: 'Medio', cents: 0, off: false }, { k: 'Con hueso', cents: 50, off: false }] } };
    let k = await lee(), g = G.comboGrupos(k, GR);
    const [c1, c2, c3] = g.grp, P = { cents: 1500, grp: g.grp }, todos = (y) => ({ ...GR, ...y.grps });
    ok(G.estadoCombo(k, GR).ok && k.huecos.length === 3 && c1 === `c${k.huecos[0].id}`, 'se vende, con sus huecos en orden', G.estadoCombo(k, GR));
    const ch = { [c1]: [1], [`${c1}/1/${g1}`]: [1], [c2]: [0, 1], [c3]: [0] };
    r = L.cuentaLinea(P, todos(g), { ch, q: 2 });
    ok(!r.mal && r.unit === 1500 + 300 + 50 + 150 + 200 && r.total === 4400, 'precio propio + lo que suma cada parte + las opciones de la parte, por dos', r);
    ok(L.cuentaLinea(P, todos(g), { ch: { [c1]: [0], [c2]: [0, 0] }, q: 1 }).total === 1500, 'lo barato: el precio del combo (dos arroces, porque se deja repetir)');
    ok(L.cuentaLinea(P, todos(g), { ch: { [c1]: [0], [c2]: [1, 1] }, q: 1 }).mal?.por === 'tope' && L.cuentaLinea(P, todos(g), { ch: { [c1]: [0], [c2]: [0] }, q: 1 }).mal?.por === 'falta' && L.cuentaLinea(P, todos(g), { ch: { [c1]: [1], [c2]: [0, 0] }, q: 1 }).mal?.por === 'falta', 'ni dos tostones, ni un solo acompañante, ni la res sin su término');
    ok(G.desdeCombo(1500, [{ req: true, min: 2, max: 2, p: [{ extra: 100, max: 1 }, { extra: 50, max: 1 }, { extra: 900, max: 2 }] }]) === 1650 && G.desdeCombo(1500, [{ req: true, min: 2, max: 2, p: [{ extra: 0, max: 1 }] }]) === null, '«desde» sale de la misma función; si no se llena, no hay precio');

    console.log('Inventario de las partes');
    const base2 = L.cuentaLinea(P, todos(g), { ch: { [c1]: [0], [c2]: [0, 0], [c3]: [0] }, q: 3 });
    const usa = G.partesDe(base2.ops, g.partes, 3);
    ok(JSON.stringify(usa) === JSON.stringify([{ id: POLLO, n: 3 }, { id: ARROZ, n: 6 }, { id: JUGO, n: 3 }].sort((a, b) => a.id - b.id)), 'tres combos con dos arroces descuentan seis arroces', usa);
    ok(G.partesDe(r.ops, g.partes, 2).every((x) => x.id !== g1) && G.partesDe(r.ops, g.partes, 2).length === 4, 'las opciones de una parte no son otra parte');
    let tiro = null; try { G.partesDe([{ gid: 'c1', ix: 9, n: 1, camino: 'c1', cents: 0 }], g.partes, 1); } catch (e) { tiro = e; } ok(!!tiro, 'una parte que no se reconoce no se calla');
    await cambia(ARROZ, { stock_mode: 'qty', stock_left: 1 }); k = await lee(); g = G.comboGrupos(k, GR);
    ok(g.grps[c2].o[0].max === 1 && L.cuentaLinea(P, todos(g), { ch: { [c1]: [0], [c2]: [0, 0] }, q: 1 }).mal?.por === 'tope', 'queda un arroz: ya no va doble');
    ok(JSON.stringify(G.noAlcanzan(usa, k)) === JSON.stringify([{ id: ARROZ, n: 6, quedan: 1 }]), 'y para tres combos se dice que no alcanza');
    await cambia(ARROZ, { stock_left: 0 }); k = await lee(); g = G.comboGrupos(k, GR);
    ok(g.grps[c2].o[0].off && G.estadoCombo(k, GR).por === 'agotado', 'sin arroz no se pueden elegir dos acompañantes: el combo está agotado');
    await cambia(ARROZ, { stock_mode: 'none' });
    await cambia(JUGO, { sold_out: true, sold_out_until: 'manual' }); k = await lee(); g = G.comboGrupos(k, GR);
    ok(g.grps[c3].o[0].off && G.estadoCombo(k, GR).ok, 'la bebida opcional agotada no se elige; el combo sigue');
    await cambia(JUGO, { sold_out: false });
    await cambia(POLLO, { sold_out: true, sold_out_until: 'manual' });
    ok(G.estadoCombo(await lee(), GR).ok && G.estadoCombo(await lee(), { [g1]: { ...GR[g1], o: GR[g1].o.map((o) => ({ ...o, off: true })) } }).por === 'agotado', 'sin pollo queda la res; sin pollo y sin términos, agotado');
    await cambia(POLLO, { sold_out: false });
    await cambia(JUGO, { status: 'hidden' }); ok(!G.comboGrupos(await lee(), GR).grps[c3], 'lo que ocultó To’Latino no se enseña'); await cambia(JUGO, { status: 'live' });
    await cambia(JUGO, { section_id: OCULTA }); ok(!G.comboGrupos(await lee(), GR).grps[c3], 'ni lo de una categoría que no se ve'); await cambia(JUGO, { section_id: SEC });
    await cambia(POLLO, { channels: ['pick'] }); k = await lee();
    ok(G.comboGrupos(k, GR, { modo: 'dlv' }).grps[c1].o[0].off && !G.comboGrupos(k, GR, { modo: 'pick' }).grps[c1].o[0].off, 'lo que solo se recoge no va a domicilio');
    ok(G.comboGrupos(k, GR, { fuera: new Set([POLLO]) }).grps[c1].o[0].off, 'ni lo que está fuera de su horario'); await cambia(POLLO, { channels: ['dlv', 'pick'] });

    console.log('Cambia después: el plato se guarda y el combo deja de venderse');
    const luego = async (que, id, x, vuelve, por) => { let e = null; try { await tx(() => cambia(id, x)); } catch (y) { e = y; } const s = G.estadoCombo(await lee(), GR); ok(!e && !s.ok && s.por === por, que, e?.message ?? s); await cambia(id, vuelve); };
    await luego('una parte pasa a 21+', JUGO, { age_min: 21, in_store_only: true }, { age_min: 0, in_store_only: false }, 'alcohol');
    await luego('una parte cambia de clase de impuesto', JUGO, { tax_class: 'bebida_azucarada' }, { tax_class: 'comida_preparada' }, 'impuesto');
    await luego('el combo cambia de clase', KB, { tax_class: 'general' }, { tax_class: 'comida_preparada' }, 'impuesto');
    await luego('una parte se vende por libra', JUGO, { unit: 'lb' }, { unit: 'u' }, 'libra');
    await luego('el combo se oculta', KB, { status: 'hidden' }, { status: 'live' }, 'oculto');
    await luego('el combo deja de pedirse en línea', KB, { sell: false }, { sell: true }, 'oculto');
    await W.query(`insert into item_encargo (item_id, enabled, lead_days) values ($1, true, 2)`, [JUGO]);
    ok(G.estadoCombo(await lee(), GR).por === 'encargo' && G.comboGrupos(await lee(), GR).grps[c3].o[0].off, 'una parte pasa a ser por encargo');
    await W.query(`update item_encargo set enabled = false where item_id = $1`, [JUGO]);
    await W.query(`update business_stats_cache set plan = 'free' where business_id = $1`, [NEG]); ok(G.estadoCombo(await lee(), GR).por === 'pro', 'el negocio deja Pro');
    await W.query(`update business_stats_cache set plan = 'pro' where business_id = $1`, [NEG]);
    await enc(false); ok(G.estadoCombo(await lee(), GR).por === 'apagado', 'se apaga el interruptor'); await enc(true);
    ok(G.estadoCombo(await lee(), GR).ok, 'y al arreglarlo se vuelve a vender');

    console.log('Lo que la base no deja (aunque la app se equivoque)');
    const rechaza = async (f) => { try { await tx(f); return null; } catch (e) { return e.constraint || e.message; } };
    const hueco = k.huecos[2].id, mete = (id, s = hueco) => () => W.query(`insert into combo_slot_items (slot_id, item_id) values ($1, $2)`, [s, id]);
    const ajeno = await plato('Ajeno', { business_id: aj.id, section_id: SECB }), CERV = await plato('Cerveza', { age_min: 21, in_store_only: true }), PAST = await plato('Pastel'), LB = await plato('Pernil', { unit: 'lb' }), REFR = await plato('Refresco', { tax_class: 'bebida_azucarada' }), SHOP = await plato('Camisa', { module: 'shop', shop_kind: 'unid', section_id: null }), K2 = await plato('Combo 2');
    await W.query(`insert into item_encargo (item_id, enabled, lead_days) values ($1, true, 2)`, [PAST]);
    await W.query(`insert into combo_slots (item_id, business_id, name) values ($1, $2, '{"es":"Uno"}')`, [K2, NEG]);
    for (const [id, m, que, msg] of [[ajeno, 'negocio', 'un plato de otro negocio', /no está en tu menú/], [CERV, 'alcohol', 'una cerveza', /21\+/], [PAST, 'encargo', 'lo que va por encargo', /encargo/], [LB, 'libra', 'lo que va por libra', /libra/], [REFR, 'impuesto', 'otra clase de impuesto', /impuesto/], [SHOP, 'modulo', 'algo que no es del menú', /no es un plato/i], [K2, 'anidado', 'otro combo', /dentro de otro/], [KB, 'anidado', 'él mismo', /dentro de otro/]]) {
      const b = await rechaza(mete(id)), a = dice(await A.comboGuardar(NEG, KB, [h('Carne', true, 1, 1, [[POLLO], [id]])]));
      ok(b === `combo_${m}` && msg.test(a) && !/Ajeno/.test(a), `${que}: ni directo ni por el panel`, [b, a]);
    }
    ok(await rechaza(() => W.query(`insert into combo_slots (item_id, business_id, name) values ($1, $2, '{"es":"X"}')`, [POLLO, NEG])) === 'combo_anidado', 'un plato que ya es parte no pasa a ser combo');
    ok(await rechaza(() => W.query(`insert into combo_slots (item_id, business_id, name) values ($1, $2, '{"es":"X"}')`, [CERV, NEG])) === 'combo_alcohol', 'ni una cerveza');
    ok((await q(`insert into combo_slots (item_id, business_id, name) values ($1, $2, '{"es":"X"}') returning business_id`, [K2, aj.id]))[0].business_id === NEG, 'el negocio del hueco es el del plato, diga lo que diga quien lo escribe');
    ok(await rechaza(() => W.query(`update combo_slots set item_id = $2 where id = $1`, [hueco, K2])) === 'combo_slots_fijo', 'un hueco no se pasa a otro combo');
    ok(await rechaza(() => W.query(`update combo_slot_items set extra_cents = -1 where slot_id = $1`, [hueco])) === 'combo_slot_items_extra' && await rechaza(() => W.query(`update combo_slots set min_pick = 2 where id = $1`, [k.huecos[0].id])) === 'combo_slots_cuantos', 'ni resta precio ni pide más de lo que deja elegir');
    // Dos clases con el MISMO porcentaje siguen siendo dos clases; y lo de antes, sin clase, tampoco se mezcla: exento con lo que paga.
    const gen = await plato('Vela', { tax_class: 'general' }), tasas = (await q(`select tasa_articulo_o_nula($1, $3)::text as a, tasa_articulo_o_nula($2, $3)::text as b`, [POLLO, gen, n0.city_id]))[0];
    ok(tasas.a !== null && tasas.a === tasas.b && (await rechaza(mete(gen))) === 'combo_impuesto', 'dos clases con la misma tasa en esta ciudad no van juntas', tasas);
    const V0 = await plato('Viejo exento', { tax_class: null, tax_pct: 0 }), V6 = await plato('Viejo', { tax_class: null, tax_pct: 6 }), V7 = await plato('Viejo dos', { tax_class: null, tax_pct: 6 });
    const vs = (await q(`select combo_parte_mal($1, $2) as a, combo_parte_mal($2, $3) as b, combo_parte_mal($2, $4) as c`, [V0, V6, V7, POLLO]))[0];
    ok(vs.a === 'impuesto' && vs.b === null && vs.c === 'impuesto', 'lo de antes, sin clase: exento, con impuesto y con clase son tres cosas', vs);

    console.log('Editar y quitar');
    k = await lee();
    const ids = k.huecos.map((x) => x.id), nuevo = [h('Bebida', true, 1, 1, [[JUGO, '1']], ids[2]), h('Carne', true, 1, 1, [[RES, '4'], [POLLO]], ids[0])];
    ok((await A.comboGuardar(NEG, KB, nuevo)).ok, 'se cambia el orden, lo que suma y se quita una parte');
    k = await lee();
    ok(k.huecos.map((x) => x.id).join() === [ids[2], ids[0]].join() && k.huecos[1].partes.map((p) => `${p.id}:${p.extra}`).join() === `${RES}:400,${POLLO}:0` && k.huecos[0].req, 'los huecos conservan su id', k.huecos);
    ok((await q(`select removed_at is not null as q from combo_slots where id = $1`, [ids[1]]))[0].q, 'lo quitado no se borra');
    ok(/cambió mientras/.test(dice(await A.comboGuardar(NEG, KB, [h('Lados', true, 1, 1, [[ARROZ]], ids[1])]))), 'con una pantalla vieja no se pisa lo nuevo');
    const pp = await C.comboPanel(W, NEG, KB);
    ok(pp.on && pp.pro && pp.piezas.find((x) => x.id === CERV).mal === 'alcohol' && pp.piezas.find((x) => x.id === TOST).mal === null && !pp.piezas.some((x) => x.id === ajeno || x.id === KB) && (await C.comboPanel(W, NEG, ajeno)) === null, 'el editor recibe quién puede ir y por qué no, solo de su menú');
    // El editor, sin pantalla: qué bloques arma con cada estado, en los dos idiomas.
    const ED = app('apps/web/app/panel/ComboEditor.tsx'), secs = [{ id: SEC, name: { es: 'C6', en: 'C6' } }];
    const arma = (x, es, ui = {}, d = null) => ED.comboDet({ es, E2: (p, y) => (es ? p : y), ui, setUi() {}, pending: false, d: { id: NEG }, menu: { sections: secs }, closeDet() {}, run() {}, form: (_, b0) => ({ key: 'k', d: d ?? b0, dirty: true, set() {} }) }, x, GR);
    for (const es of [true, false]) {
      const cerrado = arma({ ...pp, on: false }, es), t = JSON.stringify(cerrado.blocks);
      ok(cerrado.ed === null && !cerrado.tail && cerrado.blocks.length === 2 && (es ? /todavía no están disponibles/ : /not available yet/).test(t), `editor apagado (${es ? 'ES' : 'EN'}): lo dice y no deja escribir`);
      ok(arma({ ...pp, pro: false }, es).ed === null && arma({ ...pp, mal: 'alcohol' }, es).ed === null && arma(null, es).ed === null, 'sin Pro, con un plato que no puede o que ya no está: tampoco');
      const abierto = arma(pp, es, { cbSel: { k: KB, i: 1 }, cbP: RES, cbNo: true }), ab = JSON.stringify(abierto.blocks);
      ok(abierto.ed.valid && ab.includes(es ? 'Cerveza' : 'Cerveza EN') && !ab.includes('undefined') && !ab.includes('Hoy no se vende'), 'abierto: se puede guardar y enseña quién no puede ir y por qué');
    }
    ok(!arma(pp, true, {}, { h: [h('Carne', true, 1, 1, [[POLLO, '']])] }).ed.valid && !arma(pp, true, {}, { h: [h('Carne', true, 1, 1, [[CERV]])] }).ed.valid && !arma(pp, true, {}, { h: [h('Dos', true, 2, 2, [[POLLO]])] }).ed.valid, 'con un precio en blanco, un plato que no puede o sin bastantes, no deja guardar');
    await W.query(`update business_stats_cache set plan = 'free' where business_id = $1`, [NEG]);
    ok((await A.comboQuitar(NEG, KB)).ok && !(await lee()) && (await A.comboQuitar(NEG, KB)).ok === false, 'quien dejó Pro puede volverlo un plato normal; dos veces, no');
    ok(await rechaza(() => W.query(`insert into combo_slots (item_id, business_id, name) values ($1, $2, '{"es":"X"}')`, [ARROZ, NEG])) === null, 'y lo que era parte ya puede ser un combo');
  } finally { await W.query('rollback'); W.release(); W = null; }

  console.log('Dos cambios a la vez');
  const a = await POOL.connect(), b = await POOL.connect();
  let mios = [];
  try {
    mios = (await a.query(`insert into items (business_id, module, name, price_cents, tax_class, sell) select $1, 'menu', jsonb_build_object('es', 'C6 a la vez ' || n), 100, 'comida_preparada', false from generate_series(1, 4) n returning id::text`, [NEG])).rows.map((x) => x.id);
    const [X, Y, K, Z] = mios, hu = (c, i) => c.query(`insert into combo_slots (item_id, business_id, name) values ($1, $2, '{"es":"H"}') returning id::text`, [i, NEG]).then((r) => r.rows[0].id), pa = (c, s, i) => c.query(`insert into combo_slot_items (slot_id, item_id) values ($1, $2)`, [s, i]);
    const alaVez = async (uno, dos) => { await a.query('begin'); await b.query('begin'); await uno(a); let fin = false; const p = dos(b).then(() => null, (e) => e.constraint || e.message).finally(() => { fin = true; }); await new Promise((s) => setTimeout(s, 400)); const espero = !fin; await a.query('commit'); const r = await p; await b.query(r ? 'rollback' : 'commit'); return { espero, r }; };
    let r = await alaVez(async (c) => pa(c, await hu(c, X), Y), async (c) => pa(c, await hu(c, Y), X));
    ok(r.espero && r.r === 'combo_anidado', 'X con Y dentro y, a la vez, Y con X dentro: el segundo espera y no entra', r);
    const s = await hu(a, K);
    r = await alaVez((c) => c.query(`update items set tax_class = 'general' where id = $1`, [Z]), (c) => pa(c, s, Z));
    ok(r.espero && r.r === 'combo_impuesto', 'la parte cambia de clase mientras se agrega: no entra', r);
    await a.query(`update items set tax_class = 'comida_preparada' where id = $1`, [Z]);
    r = await alaVez((c) => pa(c, s, Z), (c) => c.query(`update items set age_min = 21, in_store_only = true where id = $1`, [Z]));
    ok(r.espero && r.r === null && (await a.query(`select combo_parte_mal($1, $2) as m`, [K, Z])).rows[0].m === 'alcohol', 'al revés, el plato se guarda y el combo queda sin venderse', r);
    r = await alaVez((c) => c.query(`update combo_slots set removed_at = now() where id = $1`, [s]), (c) => pa(c, s, Y));
    ok(r.espero && r.r === 'combo_slots_fijo', 'el hueco se quita mientras se le agrega un plato: no entra', r);
  } finally {
    for (const c of [a, b]) await c.query('rollback');
    if (mios.length) { await a.query(`delete from combo_slot_items where slot_id in (select id from combo_slots where item_id = any($1::bigint[]))`, [mios]); await a.query(`delete from combo_slots where item_id = any($1::bigint[])`, [mios]); await a.query(`delete from items where id = any($1::bigint[])`, [mios]); }
    a.release(); b.release(); await POOL.end();
  }
  console.log(`\n${checks - fallas}/${checks} bien`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
