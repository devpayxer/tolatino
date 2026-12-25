// 24 dic (docs/diseno/plan/comida-en-casa.md; permisos) · El permiso de comida casera también por lo que DECLARA el negocio («Cocino en mi casa»). Con las funciones reales del servidor y
// todo en una transacción que se deshace. Una comprobación por regla. Guardián: controlEnTodoLector.
// Uso: node pruebas/correr.mjs c6-casa-base
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 400)}`}`); } };
const RUN = randomUUID().slice(0, 8), CASA = 'licencia_alimentos_casa';

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  const q = (t, p) => C.query(t, p), v1 = async (t, p) => (await q(t, p)).rows[0];
  const DB = { db: () => ({ query: (t, p) => C.query(t, p) }), tx: (f) => f(C) };
  const st = { 'apps/web/lib/db.ts': DB }, V = cargarApp('apps/web/lib/visible-publico.ts', st), PN = cargarApp('apps/web/lib/permisos-negocio.ts', st);
  try {
    await q('begin');
    const yo = (await v1(`select id::text from users order by users.created_at, users.id limit 1`)).id;
    const neg = async (n, o = {}) => { const id = `casa-${RUN}-${n}`; await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, owner_user_id, works_from_home) values ($1, 'hzl', $2, $1, 'active', '{menu}', $3, $4::uuid, $5)`,
      [id, o.cat ?? 'NEG-FOOD', o.subs ?? [], yo, o.casa ?? true]); return id; };
    const plato = async (b, sub = null, cuando = 'now()', mod = 'menu') => (await v1(`insert into items (business_id, module, name, price_cents, sell, status, subcategory_id, created_at) values ($1, $2, '{"es":"Plato","en":"Dish"}', 900, true, 'live', $3, ${cuando}) returning id::text`, [b, mod, sub])).id;
    const sale = async (id) => (await q(`select 1 from items i where i.id = $1 and ${V.PLATO_VIVO('i')}`, [id])).rowCount === 1;
    const suelto = async (id) => (await q(`select 1 from items i where i.id = $1 and ${V.CONTROL_OK('i')}`, [id])).rowCount === 1;
    // Como en la vida real: el negocio la manda y el equipo la verifica con su fecha.
    const verifica = (b, kind, dias = 200) => q(`update licenses set status = 'valid', checked_at = coalesce(checked_at, now()) + interval '1 second', expires_on = fecha_en_ciudad('hzl', now()) + $3::int where business_id = $1 and kind = $2`, [b, kind, dias]);
    const manda = (b, kind) => q(`insert into licenses (business_id, city_id, kind, title, number, status, issued_by) values ($1, 'hzl', $2, '{"es":"Permiso","en":"Permit"}', 'A-1', 'review', 'Oficina de prueba')`, [b, kind]);
    const lic = async (b, kind) => { await manda(b, kind); await verifica(b, kind); };
    const casaDe = async (b) => (await PN.permisosDe(b)).permisos.find((x) => x.clase === CASA);
    // Una especialidad de Comida sin control: la que elegiría quien quisiera saltarse el permiso.
    const LIBRE = (await v1(`select s.id from subcategories s where s.category_id = 'NEG-FOOD' and not exists (select 1 from subcategory_controls k where k.subcategory_id = s.id) order by s.id limit 1`)).id;

    console.log('Con la lista de Comida apagada (regla 3)');
    await q(`update categories set catalog_on = false where id = 'NEG-FOOD'`);
    const B0 = await neg('apagada', { subs: [LIBRE] }), p0 = await plato(B0);
    ok(await sale(p0) && !(await casaDe(B0)), 'no se pide nada, como a las especialidades');
    await q(`update categories set catalog_on = true where id = 'NEG-FOOD'`);
    await q(`update subcategory_controls set control_at = now() - interval '1 day', control_grace_until = null where license_need = $1`, [CASA]);
    ok(!(await sale(p0)), 'encendida, sí');

    console.log('Lo que declara manda, tenga la especialidad que tenga (reglas 1 y 5)');
    const B1 = await neg('uno', { subs: [LIBRE] }), a = await plato(B1), b = await plato(B1, LIBRE);
    ok(!(await sale(a)) && !(await sale(b)), 'sin permiso no sale, ni con especialidad ni sin ella');
    ok(!(await v1(`select novedad_permitida($1::bigint) as x`, [a])).x && !(await v1(`select articulo_permitido($1, null, null, now()) as x`, [B1])).x, 'ni en una oferta ni en la regla');
    { const FI = cargarApp('apps/web/lib/ficha.ts', st), pagina = (b) => q('insert into business_stats_cache (business_id) values ($1) on conflict do nothing', [b]); await pagina(B1); const f = await FI.ficha(B1, 'es').catch((e) => ({ tiro: String(e) })), B9 = await neg('con', { subs: [LIBRE] }); await lic(B9, 'comida_casera'); await pagina(B9); const g = await FI.ficha(B9, 'es').catch((e) => ({ tiro: String(e) }));
      ok(f?.cocinaNo === true && g?.cocinaNo === false && FI.hoyNoVende(f.hoy, 'es').sub === 'Todavía no recibe pedidos.' && !FI.hoyNoVende(f.hoy, 'es').cols.length, 'su página sabe que todavía no puede vender; con el permiso, sí', { f: f?.cocinaNo ?? f, g: g?.cocinaNo ?? g }); }
    const pc = await casaDe(B1);
    ok(pc && pc.estado === 'falta' && pc.ocultos === 2 && pc.opciones.some((o) => o.kind === 'comida_casera'), 'el panel dice qué falta, cuántos no salen y con qué se resuelve (regla 6)', pc);
    ok((await PN.licenciaAdmitida(C, B1, 'NEG-FOOD', 'comida_casera')) !== null, 'y puede mandarla');
    const Bv = await neg('vacio', { subs: [LIBRE] });
    ok((await casaDe(Bv))?.estado === 'falta', 'también antes de poner su primer plato');
    await manda(B1, 'comida_casera');
    ok(!(await sale(a)) && (await casaDe(B1)).estado === 'revision', 'en revisión no vende');
    await verifica(B1, 'comida_casera');
    ok(await sale(a) && await sale(b) && (await casaDe(B1)).estado === 'verificada', 'verificada, sale');
    await verifica(B1, 'comida_casera', -1);
    ok(!(await sale(a)), 'vencida, deja de salir');

    console.log('Se suma a lo de su especialidad (regla 2)');
    const B2 = await neg('dos', { subs: ['NEG-FOOD-05'] }), c = await plato(B2, 'NEG-FOOD-05');
    await lic(B2, 'comida_casera'); ok(!(await sale(c)), 'solo con el de casa, falta el de su especialidad');
    await lic(B2, 'comida_preparada'); ok(await sale(c), 'con los dos, sale');
    const B3 = await neg('tres', { subs: ['NEG-FOOD-01'] }); await plato(B3, 'NEG-FOOD-01');
    ok((await PN.permisosDe(B3)).permisos.filter((x) => x.clase === CASA).length === 1, 'el mismo permiso se pide una sola vez');

    console.log('Lo de antes sigue (regla 4) y los demás no cambian (regla 7)');
    const B4 = await neg('antes', { subs: [LIBRE] }), viejo = await plato(B4, null, `now() - interval '3 days'`), nuevo = await plato(B4);
    ok(await sale(viejo) && !(await sale(nuevo)), 'lo publicado antes del permiso sale; lo nuevo, no');
    await q(`update subcategory_controls set control_grace_until = now() - interval '1 hour' where subcategory_id = 'NEG-FOOD-01'`);
    ok(!(await sale(viejo)), 'terminado el plazo, tampoco');
    await q(`update subcategory_controls set control_grace_until = null where subcategory_id = 'NEG-FOOD-01'`);
    const B5 = await neg('local', { subs: [LIBRE], casa: false }); ok(await sale(await plato(B5)) && !(await casaDe(B5)), 'quien cocina en su local no lo necesita');
    const B6 = await neg('taller', { cat: 'NEG-AUTO', subs: [] }); ok(await suelto(await plato(B6, null, 'now()', 'svc')) && !(await casaDe(B6)), 'un taller que trabaja desde casa no cambia');
    ok((await v1(`select $1 = any (cocinas_de_casa()) as x`, [B1])).x && !(await v1(`select $1 = any (cocinas_de_casa()) as x`, [B6])).x, 'la lista trae solo cocinas');
  } catch (e) { fallas++; console.log(`  ✗ se cortó: ${String(e.stack ?? e).split('\n').slice(0, 4).join(' | ')}`); } finally {
    await q('rollback').catch(() => undefined); await C.end();
  }
  console.log(fallas ? `✗ c6-casa-base: ${fallas} de ${checks} fallaron` : `✓ c6-casa-base: ${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})();
