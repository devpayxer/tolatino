// C-6, pieza 6 (docs/diseno/plan/c6-menu-y-alergias.md, regla 11) · «Libra y media» contra la base, sin servidor: la 0854, platoGuardar y platoDuplicar con el rol de la app, el editor
// del plato, cómo se escriben las libras y la cuenta de una línea al centavo. Todo en una transacción que se deshace. Uso: node pruebas/e2e/c6-libras-base.cjs
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 500)}`}`); } };
const POOL = cargar('apps/web/lib/db.ts').db();
let W = null, NSP = 0, panel = null;
const tx = async (fn) => { const n = `app_${++NSP}`; await W.query(`savepoint ${n}`); try { const r = await fn(W); await W.query(`release savepoint ${n}`); return r; } catch (e) { await W.query(`rollback to savepoint ${n}`); throw e; } };
const S = { 'apps/web/lib/db.ts': { db: () => W, tx }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true }, 'apps/web/lib/panel.ts': { accesoPanel: async (id, parte) => (panel && panel.negocio.id === id && (panel.partes.includes('all') || panel.partes.includes(parte)) ? panel : null) } };
const app = (r) => cargarApp(r, S);
const A = app('apps/web/app/panel/acciones-menu.ts'), M = app('apps/web/lib/menu.ts'), L = app('apps/web/lib/linea-menu.ts'), U = app('apps/web/lib/unidad-venta.ts');
const NEG = 'sabor-dominicano';

(async () => {
  W = await POOL.connect();
  try {
    await W.query('begin');
    const q = async (t, v) => (await W.query(t, v)).rows;
    const rechaza = async (t, v) => { try { await tx(() => W.query(t, v)); return null; } catch (e) { return e.constraint || e.message; } };
    const [n0] = await q(`select b.id, b.city_id, b.owner_user_id as yo from businesses b where b.id = $1`, [NEG]);
    const [{ id: yo }] = await q(`select coalesce($1::uuid, (select id from users order by created_at, id limit 1)) as id`, [n0.yo]);
    const SEC = (await q(`insert into item_sections (business_id, name) values ($1, '{"es":"C6 libras"}') returning id::text`, [NEG]))[0].id;
    const plato = async (es, x = {}) => { const v = { business_id: NEG, section_id: SEC, module: 'menu', name: JSON.stringify({ es, en: `${es} EN` }), price_cents: 1299, tax_class: 'comida_preparada', ...x }, k = Object.keys(v);
      return (await q(`insert into items (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id::text`, Object.values(v)))[0].id; };
    const LECHON = await plato('Lechón', { unit: 'lb' }), ARROZ = await plato('Arroz');
    const paso = async (id) => (await q(`select lb_step::float as s from items where id = $1`, [id]))[0].s;
    panel = { yo: { id: yo }, negocio: { id: NEG, city_id: n0.city_id, category_id: 'NEG-FOOD' }, kind: 'owner', partes: ['cat'] };
    const enc = (on) => W.query(`update feature_flags set enabled = $1 where key = 'menu_completo'`, [on]);

    console.log('La base (0854)');
    ok(await paso(LECHON) === 1 && await paso(ARROZ) === 1, 'lo que no dice nada va de a 1');
    for (const v of [0.5, 0.25, 1]) ok(await rechaza(`update items set lb_step = $2 where id = $1`, [ARROZ, v]) === null, `de a ${v}: entra`);
    for (const v of [0, 0.75, 2, -0.5, 0.33, 'NaN']) ok(await rechaza(`update items set lb_step = $2 where id = $1`, [ARROZ, v]) === 'items_lb_step', `de a ${v}: no entra`);
    ok(/null/.test(await rechaza(`update items set lb_step = null where id = $1`, [ARROZ])), 'ni vacío');
    const op = (await q(`select id from operations order by id limit 1`))[0]?.id;
    ok(!!op, 'hay un pedido de la semilla donde probar la línea');
    const linea = (lb) => rechaza(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, lb) values ($1, $2, '{"es":"Lechón"}', 1, 1299, 1949, $3)`, [op, LECHON, lb]);
    for (const v of [null, 0.25, 1.5, 50]) ok(await linea(v) === null, `una línea con lb ${v}: entra`);
    for (const v of [0, -1, 0.3, 1.1, 50.25, 'NaN']) ok(await linea(v) === 'operation_lines_lb', `una línea con lb ${v}: no entra`);
    const f = (await q(`select unit, final_cents, weight_est, weight_final from operation_lines where item_id = $1 and lb = 1.5`, [LECHON]))[0];
    ok(f.unit === 'lb' && f.final_cents === 1949 && f.weight_est === null && f.weight_final === null, 'se cobra el total de la línea, sin nada de la balanza', f);

    console.log('Guardar, conservar y rechazar');
    await enc(true);
    await W.query('set local role tolatino_app');
    const g = (id, x) => A.platoGuardar(NEG, id, x);
    let r = await g(LECHON, { lbStep: 0.5 });
    ok(r.ok && await paso(LECHON) === 0.5, 'encendido: se guarda de a media', r);
    const au = (await q(`select before, after from audit_entries where target_id = $1 and action = 'menu.plato.editar' order by id desc limit 1`, [NEG]))[0];
    ok(au.before.deA === 1 && au.after.deA === 0.5, 'y queda en la auditoría', au);
    r = await g(LECHON, { price: '13.99' });
    ok(r.ok && await paso(LECHON) === 0.5 && (await q(`select price_cents as c from items where id = $1`, [LECHON]))[0].c === 1399, 'si no llega (una pestaña de antes), se conserva', r);
    for (const v of [0.75, 0, 2, -1, '0.25', 'x', null, NaN, [0.25], {}]) { r = await g(LECHON, { lbStep: v, price: '1' }); ok(!r.ok && !!r.mensaje.en && await paso(LECHON) === 0.5, `${JSON.stringify(v)} (${typeof v}): se rechaza`, r); }
    ok((await q(`select price_cents as c from items where id = $1`, [LECHON]))[0].c === 1399, 'y con eso no se guardó nada más');
    r = await g(ARROZ, { lbStep: 0.25 });
    ok(r.ok && await paso(ARROZ) === 1, 'un plato que no va por libra se guarda y sigue de a 1', r);
    panel.partes = ['ord'];
    ok(!(await g(LECHON, { lbStep: 0.25 })).ok && await paso(LECHON) === 0.5, 'sin «Lo que vendes», no');
    panel.partes = ['cat'];

    console.log('Duplicar');
    r = await A.platoDuplicar(NEG, LECHON);
    const copia = (await q(`select unit, lb_step::float as s from items where id = $1`, [r.id ?? 0]))[0];
    ok(r.ok && copia?.unit === 'lb' && copia.s === 0.5, 'la copia va por libra y de a lo mismo', copia ?? r);

    console.log('El editor y el interruptor');
    // El editor de verdad; de mentira, las piezas que pintan (aquí se miran los bloques que arma, no el dibujo).
    const ED = cargarApp('apps/web/app/panel/Menu.tsx', { ...S, '@tolatino/ui': new Proxy({}, { get: () => () => null }) });
    const arma = (menu, id, es, puesto = {}) => { let d = null; return ED.menuDetalle({ es, E2: (p, y) => (es ? p : y), ui: {}, setUi() {}, det() {}, closeDet() {}, run() {}, toast() {}, pending: false, now: new Date(), d: { id: NEG, cat: 'NEG-FOOD', fotos: [] }, menu, form: (_, b0) => ({ key: 'k', d: d ??= { ...b0 }, dirty: false, set(x) { Object.assign(puesto, x); } }) }, `item:${id}`); };
    const chips = (s) => s.blocks.find((b) => b?.type === 'chips' && /SE VENDE DE A|SOLD BY/.test(b.k ?? ''));
    let menu = await M.menuPanel(NEG);
    ok(menu.completo && menu.items.find((x) => x.id === LECHON).lbStep === 0.5, 'el panel lee de a cuánto se vende');
    for (const es of [true, false]) {
      const puesto = {}, s = arma(menu, LECHON, es, puesto), b = chips(s);
      ok(b?.items.map((x) => x.l).join() === (es ? '1 libra,Media,Un cuarto' : '1 pound,Half,A quarter') && b.items.map((x) => x.v).join() === 'filter,selected,filter', `tres opciones y la suya marcada (${es ? 'ES' : 'EN'})`, b);
      b?.items[2].onClick(); ok(puesto.lbStep === 0.25, 'al tocar «Un cuarto» cambia', puesto);
      ok(!/libras enteras|whole pounds/.test(JSON.stringify(s.blocks)), 'y ya no dice «libras enteras»');
      ok(!chips(arma(menu, ARROZ, es)), 'en lo que no va por libra no sale');
    }
    await W.query('reset role'); await enc(false); await W.query('set local role tolatino_app');
    menu = await M.menuPanel(NEG);
    const s = arma(menu, LECHON, true);
    ok(!chips(s) && /libras enteras/.test(JSON.stringify(s.blocks)), 'apagado: no se ofrece y el texto es el de siempre');
    r = await g(LECHON, { lbStep: 0.25, price: '12.99' });
    ok(r.ok && await paso(LECHON) === 0.5, 'apagado: el plato se guarda y su paso se conserva', r);
    r = await g(LECHON, { lbStep: 7 });
    ok(r.ok && await paso(LECHON) === 0.5, 'apagado, un valor de fuera tampoco entra', r);
    r = await A.platoDuplicar(NEG, LECHON);
    ok(r.ok && await paso(r.id) === 0.5, 'apagado, la copia tampoco pierde lo que tenía', r);

    console.log('La cuenta, al centavo');
    const G = { 7: { req: false, max: 3, o: [{ k: 'Con cuero', cents: 75, off: false }, { k: 'Picado', cents: 33, off: false }] } };
    const c = (lb, paso, x = {}) => L.cuentaLinea({ cents: 1299, grp: ['7'], lb: paso, ...x.p }, G, { ch: x.ch ?? {}, q: x.q ?? 1, lb });
    const da = (r2, total, m) => ok(!r2.mal && r2.total === total, `${m}: ${(total / 100).toFixed(2)}`, r2);
    const niega = (r2, m) => ok(r2.mal?.por === 'cantidad' && r2.total === 0, `${m}: no`, r2);
    da(c(1.5, 0.5), 1949, '1½ lb a $12.99 (19.485)');
    da(c(0.25, 0.25), 325, '¼ lb (3.2475)');
    da(c(0.75, 0.25), 974, '¾ lb (9.7425)');
    da(c(3, 1), 3897, '3 lb de a 1');
    da(c(50, 0.25), 64950, '50 lb, el tope');
    // Con opciones: (12.99 + 0.75 + 0.33) × 1.5 = 21.105, que sube a 21.11. Redondeando cada parte saldría 19.49 + 1.13 + 0.50 = 21.12.
    da(c(1.5, 0.5, { ch: { 7: [0, 1] } }), 2111, '1½ lb con dos opciones, un solo redondeo');
    ok(c(1.5, 0.5, { ch: { 7: [0, 1] } }).unit === 1407, 'y la libra con sus opciones, 14.07');
    niega(c(50.25, 0.25), '50.25 lb'); niega(c(0.3, 0.25), '0.3 lb'); niega(c(0.5, 1), 'media cuando el paso es 1'); niega(c(0.25, 0.5), 'un cuarto cuando el paso es media');
    niega(c(0, 0.25), '0 lb'); niega(c(-1, 1), '−1 lb'); niega(c(NaN, 0.25), 'NaN'); niega(c(1.5, 0.5, { q: 2 }), '1½ lb por dos'); niega(c(1.5, null), 'libras en un plato que no va por libra');
    ok(L.LB_MAX === 50 && await linea(L.LB_MAX) === null && await linea(L.LB_MAX + 0.25) === 'operation_lines_lb', 'el tope de la función y el de la base son el mismo');

    console.log('Cómo se escribe');
    const ES = (a) => a, EN = (_, b) => b, t = (lb, l) => [U.enLibras(ES, lb, l), U.enLibras(EN, lb, l)].join(' | ');
    ok(t(1.5) === '1½ lb | 1½ lb' && t(0.25) === '¼ lb | ¼ lb' && t(2.75) === '2¾ lb | 2¾ lb' && t(12) === '12 lb | 12 lb', 'corto: 1½ lb, ¼ lb, 2¾ lb, 12 lb', t(1.5));
    ok(t(1.5, true) === '1½ libras | 1½ pounds' && t(1, true) === '1 libra | 1 pound' && t(0.5, true) === '½ libra | ½ pound', 'con palabras, en los dos idiomas', t(1.5, true));
    ok(U.enLibras(ES, 0.3) === '0.3 lb', 'lo que no cae en cuartos no se redondea callado');
  } finally { await W.query('rollback'); W.release(); W = null; await POOL.end(); }
  console.log(`\n${checks - fallas}/${checks} bien`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
