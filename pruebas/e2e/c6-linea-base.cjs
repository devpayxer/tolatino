// C-6, pieza 4 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 7 a 11) · La función única del precio (lib/linea-menu.ts) y lo que la base impide en los grupos (0852), sin servidor.
// Lo de la base, dentro de una transacción que se deshace. Uso: node pruebas/e2e/c6-linea-base.cjs
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d)}`}`); } };
const L = cargar('apps/web/lib/linea-menu.ts');
const op = (k, cents, x = {}) => ({ k, cents, off: false, ...x });
// 1 proteína (obligatoria, una) · 2 extras (hasta 3; el queso hasta doble) · 3 término (lo abre la res) · c9 parte de combo (dos, cada una es un plato; la res abre el 3)
const G = {
  1: { req: true, max: 1, o: [op('Pollo', 0), op('Res', 200, { abre: ['3'] }), op('Chivo', 400, { off: true })] },
  2: { req: false, max: 3, o: [op('Queso', 75, { max: 2 }), op('Aguacate', 150), op('Huevo', 100, { max: 9 })] },
  3: { req: true, max: 1, o: [op('Medio', 0), op('Con hueso', 50)] },
  c9: { req: true, min: 2, max: 2, o: [op('Arroz', 0, { max: 2 }), op('Tostones', 100), op('Res', 300, { abre: ['3'] })] },
};
const P = { cents: 1000, grp: ['1', '2'] };
const cu = (ch, x = {}, p = P, g = G) => L.cuentaLinea(p, g, { ch, q: 1, ...x });
const por = (r) => r.mal && r.mal.por;

(async () => {
  let r = cu({ 1: [0] });
  ok(r.unit === 1000 && r.total === 1000 && !r.mal, 'lo de siempre: una opción sin costo', r);
  r = cu({ 1: [0], 2: [0, 0, 1] }, { q: 3 });
  ok(r.unit === 1300 && r.total === 3900 && !r.mal && r.ops.find((o) => o.gid === '2' && o.ix === 0).n === 2, 'queso doble y aguacate, por tres', r);
  ok(por(cu({ 1: [0], 2: [1, 1] })) === 'tope', 'el aguacate no va doble');
  ok(por(cu({ 1: [0], 2: [2, 2, 2, 2] })) === 'pasa', 'el máximo del grupo cuenta unidades');
  ok(!cu({ 1: [0], 2: [2, 2, 2] }).mal, 'el tope de una opción nunca pasa el del grupo, y hasta ahí se puede');
  r = cu({ 1: [1], '1/1/3': [1] });
  ok(r.unit === 1250 && !r.mal, 'opción dentro de opción: suma las dos', r);
  r = cu({ 1: [1] });
  ok(por(r) === 'falta' && r.mal.gid === '3' && r.unit === 1200, 'la res sin su término no se cobra, y la hoja sí enseña lo que va sumando', r);
  ok(por(cu({ 1: [1, 1], '1/1/3': [0] })) !== null, 'la que abre otro grupo se elige una sola vez');
  ok(por(cu({ 1: [0], '1/1/3': [0] })) === 'cambio', 'lo elegido dentro de una opción que no está elegida se rechaza');
  ok(por(cu({ 1: [0], 7: [0] })) === 'cambio' && por(cu({ 1: [9] })) === 'cambio' && por(cu({ 1: ['0'] })) === 'cambio' && por(cu({ 1: [-1] })) === 'cambio', 'grupo ajeno, opción que no existe o que no es un número');
  ok(por(cu({ 1: [0] }, { k: { 1: ['Pollo'] } })) === null && por(cu({ 1: [0] }, { k: { 1: ['Cerdo'] } })) === 'cambio', 'si la opción ya no se llama como la vio, el menú cambió');
  ok(por(cu({ 1: [2] })) === 'agotada', 'la agotada no se cobra');
  ok(por(cu({})) === 'falta', 'falta la obligatoria');
  for (const q of [0, -1, 1.5, NaN, Infinity, '2']) ok(por(cu({ 1: [0] }, { q })) === 'cantidad' && cu({ 1: [0] }, { q }).total === 0, `cantidad ${q}: no se cobra`);

  // Agotarse por dentro.
  const sin3 = { ...G, 3: { ...G[3], o: G[3].o.map((o) => ({ ...o, off: true })) } };
  ok(!L.seElige(sin3, G[1].o[1]) && !L.platoAgotado(P, sin3) && por(cu({ 1: [1], '1/1/3': [0] }, {}, P, sin3)) === 'agotada', 'sin términos, la res no se elige; el plato sigue por el pollo');
  ok(L.platoAgotado(P, { ...sin3, 1: { ...G[1], o: [{ ...G[1].o[0], off: true }, G[1].o[1]] } }), 'sin pollo y sin términos, el plato está agotado');
  const { 3: _, ...falta3 } = G;
  ok(!L.seElige(falta3, G[1].o[1]) && por(cu({ 1: [1] }, {}, P, falta3)) !== null, 'si el grupo que abre ya no existe, esa opción no se vende');
  const anillo = { a: { req: true, max: 1, o: [op('x', 1, { abre: ['b'] })] }, b: { req: true, max: 1, o: [op('y', 1, { abre: ['a'] })] } };
  ok(L.platoAgotado({ cents: 1, grp: ['a'] }, anillo), 'un anillo no cuelga la cuenta: no se vende');

  // Combo.
  const C = { cents: 1500, grp: ['c9'] };
  r = cu({ c9: [1, 2], 'c9/2/3': [1] }, { q: 2 }, C);
  ok(r.unit === 1950 && r.total === 3900 && !r.mal, 'combo: su precio, lo que suma cada parte y las opciones de la parte', r);
  ok(!cu({ c9: [0, 0] }, {}, C).mal && por(cu({ c9: [0] }, {}, C)) === 'falta' && por(cu({ c9: [0, 0, 1] }, {}, C)) === 'pasa', 'pide dos: una falta, tres pasan, la misma dos veces vale si se permite');
  ok(L.platoAgotado(C, { ...G, c9: { ...G.c9, o: [G.c9.o[1], { ...G.c9.o[0], off: true }] } }), 'si no quedan partes para llenar el combo, está agotado');

  // Libras.
  const K = { cents: 899, grp: ['2'], lb: 0.5 };
  r = cu({ 2: [0] }, { lb: 1.5 }, K);
  ok(r.unit === 974 && r.total === 1461 && !r.mal, 'libra y media: (8.99 + 0.75) × 1.5', r);
  ok(cu({}, { lb: 0.25 }, { ...K, lb: 0.25 }).total === 225, 'un cuarto se redondea una vez (224.75 → 2.25)');
  ok([0, -0.5, 0.25, 0.3, 50.5, NaN].every((lb) => por(cu({}, { lb }, K)) === 'cantidad'), 'libras fuera de paso, negativas o de más: no se cobran');
  ok(por(cu({}, { lb: 1.5, q: 2 }, K)) === 'cantidad' && por(cu({ 1: [0] }, { lb: 1.5 })) === 'cantidad', 'libras y unidades no se multiplican, y lo que no va por libra no lleva libras');
  ok(cu({}, { q: 2 }, K).total === 1798, 'libras enteras como hoy (q = 2) siguen valiendo');
  ok(JSON.stringify(L.podar(P, G, { 1: [0], '1/1/3': [1], 2: [0, 0, 8], 7: [0] })) === JSON.stringify({ 1: [0], 2: [0, 0] }), 'al cambiar de opción se va lo que colgaba de la otra');

  // La base.
  const c = await cargar('apps/web/lib/db.ts').db().connect();
  try {
    await c.query('begin');
    const [a, b] = (await c.query(`select id from businesses where category_id = 'NEG-FOOD' order by id limit 2`)).rows.map((x) => x.id);
    const crea = async (o, n = a) => (await c.query(`insert into option_groups (business_id, name, options) values ($1, '{"es":"Prueba C6"}', $2::jsonb) returning id::text`, [n, JSON.stringify(o)])).rows[0].id;
    const cambia = (id, o) => c.query(`update option_groups set options = $2::jsonb where id = $1`, [id, JSON.stringify(o)]);
    const rechaza = async (f) => { await c.query('savepoint s'); try { await f(); await c.query('release savepoint s'); return null; } catch (e) { await c.query('rollback to savepoint s'); return e.constraint || e.message; } };
    const o1 = (x = {}) => ({ es: 'Una', en: 'One', cents: 0, on: true, ...x });
    const base = await crea([o1()]), ajeno = await crea([o1()], b), madre = await crea([o1({ sub: base }), o1({ max: 2, dietary: { mani: 'no' } })]);
    ok(!!madre, 'una opción abre otro grupo del mismo negocio; otra va hasta doble y dice lo suyo');
    const S = 'option_groups_pasos_sub';
    ok(await rechaza(() => crea([o1({ sub: ajeno })])) === S, 'no abre un grupo de otro negocio');
    ok(await rechaza(() => cambia(madre, [o1({ sub: madre })])) === S, 'ni a sí mismo');
    ok(await rechaza(() => crea([o1({ sub: madre })])) === S, 'ni un grupo que ya abre otro (un nivel)');
    const otro = await crea([o1()]);
    ok(await rechaza(() => cambia(base, [o1({ sub: otro })])) === S, 'ni al revés: el que ya es abierto no abre otro');
    ok(await rechaza(() => crea([o1({ sub: base, max: 2 })])) === S && await rechaza(() => crea([o1({ sub: Number(base) })])) === S, 'la que abre no se repite, y el id va como texto');
    for (const m of [0, 1, 21, 1.5, '2']) ok(await rechaza(() => crea([o1({ max: m })])) === 'option_groups_pasos_max', `máximo ${JSON.stringify(m)}: no se guarda`);
    ok(await rechaza(() => crea([o1({ dietary: { vegano: 'si', leche: 'si' } })])) === 'option_groups_pasos_dietary', 'una opción vegana con leche no se guarda');
    await c.query(`update option_groups set removed_at = now() where id = $1`, [otro]);
    ok(await rechaza(() => crea([o1({ sub: otro })])) === S, 'ni uno quitado');
  } finally { await c.query('rollback'); c.release(); await cargar('apps/web/lib/db.ts').db().end(); }
  console.log(`\n${checks - fallas}/${checks} bien`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
