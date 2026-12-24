// 23 dic · Seguridad · S-36 · La licencia vigente es UNA cuenta (0807), y los servicios de abogado piden la suya (0821; decisión GK 4), con las funciones reales del servidor
// (pruebas/lib/ts-servidor.cjs) y la base local. Todo corre dentro de UNA transacción que se deshace al final: la base queda como estaba.
//   1. la fecha: el día que vence vale y al siguiente no, en la ciudad del negocio; sin fecha, según quién la da; 2. de quién es: el negocio, esa persona, quien salió del equipo;
//   3. lo escrito a mano en Profesionales, y que en otra categoría sigue igual; el panel dice lo mismo; 4. los servicios de abogado; 5. los derivados al vencer;
//   6. Analítica con su rol de solo lectura; 7. Niños; 8. un caso sin plazo en Colas; 9. el estado del negocio, definido antes o después de la 0807.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { telLibre } = require('../lib/negocio-nuevo.cjs');
process.env.DATABASE_URL = ENT.DBURL; process.env.AUTH_SECRET = process.env.AUTH_SECRET || ENT.AUTH_SECRET || 'solo-pruebas-solo-pruebas-solo-pruebas';
const { Client } = require(require.resolve('pg', { paths: [path.join(ENT.RAIZ, 'apps/web')] }));
let malos = 0; const ok = (c, m) => { console.log(`  ${c ? '✓' : '✗'}`, m); if (!c) malos++; };

(async () => {
  const cli = new Client({ connectionString: ENT.DBURL }); await cli.connect();
  let n = 0, fila = Promise.resolve();
  // Las lecturas en paralelo de la app, de una en una sobre esta misma transacción; sus «begin» son puntos de guardado.
  const q = (t, v) => { const r = fila.then(() => cli.query(t, v)); fila = r.catch(() => {}); return r; };
  const cx = () => { const pila = []; return { release() {}, query: (t, v) => {
    if (t === 'begin') { pila.push(`lv${++n}`); return q(`savepoint ${pila.at(-1)}`); }
    if (t === 'commit') return q(`release savepoint ${pila.pop()}`);
    if (t === 'rollback') return pila.length ? q(`rollback to savepoint ${pila.pop()}`) : Promise.resolve();
    return q(t, v); } }; };
  const pool = { query: q, connect: async () => cx() };
  const tx = async (fn) => { const c = cx(); await c.query('begin'); try { const r = await fn(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const DB = { db: () => pool, tx, enTx: (c, fn) => (c ? fn(c) : tx(fn)), txAuditada: (_g, fn) => tx(fn) };
  const S = { 'apps/web/lib/db.ts': DB, 'apps/web/lib/db-analisis.ts': { dbAnalisis: () => pool, analisisAparte: () => false }, 'apps/web/lib/avisos.ts': { avisar: async () => {}, avisarNegocio: async () => {} } };
  const YA = new Map(), L = (f) => { if (!YA.has(f)) YA.set(f, cargarApp(`apps/web/lib/${f}.ts`, S)); return YA.get(f); };
  const q1 = async (t, v) => Object.values((await q(t, v)).rows[0] ?? {})[0];
  const deshecho = async (f) => { const s = `ld${++n}`; await q(`savepoint ${s}`); try { return await f(); } finally { await q(`rollback to savepoint ${s}`); } };
  await q('begin');
  try {
    const dueno = await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), 'Rosa', 'Prueba', 'hzl', true) returning id`, [`+1${telLibre()}`]);
    await q(`insert into cities select (jsonb_populate_record(c, '{"id":"nj-lic","state":"NJ","status":"on"}')).* from cities c where c.id = 'hzl'`);
    await q(`insert into cities select (jsonb_populate_record(c, '{"id":"la-lic","timezone":"America/Los_Angeles","status":"on"}')).* from cities c where c.id = 'hzl'`);
    let k = 0;
    const negocio = async (cat, subs, ciudad = 'hzl') => { const id = `lic-vig-${++k}`;
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, owner_user_id) values ($1, $2, $3, $1, 'active', '{svc}', $4, $5)`, [id, ciudad, cat, subs, dueno]);
      await q(`insert into business_stats_cache (business_id) values ($1) on conflict do nothing`, [id]); return id; };
    const persona = (b) => q1(`insert into business_members (business_id, kind, display_name, status) values ($1, 'staff', 'Ana Prueba', 'active') returning id::text`, [b]);
    // Una licencia. `vence`: días desde hoy en la ciudad del negocio, o nulo (sin fecha; `plazo`: los días que le quedan sin ella, 1235).
    const lic = (b, kind, { st = 'valid', vence = st === 'valid' ? 30 : null, plazo = null, member = null, estado = null } = {}) => q1(`insert into licenses (business_id, kind, title, number, status, checked_at, verified_at, city_id, expires_on, state, member_id, sin_fecha_hasta)
      select b.id, $2, '{"es":"Prueba","en":"Test"}', 'P-1', $3, now(), now(), b.city_id, case when $4::int is null then null else fecha_en_ciudad(b.city_id, now()) + $4::int end, $5, $6::uuid, fecha_en_ciudad(b.city_id, now()) + $7::int from businesses b where b.id = $1 returning id::text`, [b, kind, st, vence, estado, member, plazo]);
    const vale = (id, cuando = 'now()') => q1(`select licencia_vale($1::bigint, ${cuando})`, [id]), clase = (b, c, st = null) => q1(`select permiso_vigente($1, $2, now(), $3)`, [b, c, st]), suya = (b, c, m) => q1(`select permiso_de_persona($1, $2, $3::uuid)`, [b, c, m]);

    // La 0788 (País) no deja escribir un estado distinto del de la ciudad: aquí se pone a la fuerza, solo esa línea y solo en esta transacción de prueba, para ver que el permiso lo respeta.
    const ponerEstado = async (b, st) => { await q('set local session_replication_role = replica'); await q(`update businesses set state = $2 where id = $1`, [b, st]); await q('set local session_replication_role = origin'); };
    console.log('1 · La fecha');
    // Cada una en su propio negocio: un negocio tiene una sola viva de cada tipo.
    const cpa = async (x) => lic(await negocio('NEG-PRO', ['NEG-PRO-19']), 'cpa', x);
    ok(await vale(await cpa({ vence: 0 })), 'vence hoy: vale');
    ok(!(await vale(await cpa({ vence: -1 }))), 'venció ayer: no, aunque su sello siga en verificada');
    const man = await cpa({ vence: 1 }); ok(await vale(man) && await vale(man, "now() + interval '1 day'") && !(await vale(man, "now() + interval '2 days'")), 'vence mañana: vale hoy y mañana, y no para una cita de pasado mañana');
    const O = await negocio('NEG-PRO', ['NEG-PRO-19'], 'la-lic'), o = await lic(O, 'cpa'); await q(`update licenses set expires_on = '2027-03-10', checked_at = now() + interval '1 second' where id = $1`, [o]);
    ok(await vale(o, `'2027-03-10 23:30 America/Los_Angeles'::timestamptz`) && !(await vale(o, `'2027-03-11 00:30 America/Los_Angeles'::timestamptz`)), 'el día se cuenta en la ciudad del negocio, no en la de quien pregunta');
    ok(await vale(await cpa({ vence: null, plazo: 0 })) && !(await vale(await cpa({ vence: null, plazo: -1 }))) && !(await vale(await cpa({ vence: null }))), 'sin fecha, de un registro oficial: vale hasta su plazo, y sin plazo no');
    const F = await negocio('NEG-FOOD', ['NEG-FOOD-05']), lF = await lic(F, 'comida_preparada', { vence: null, plazo: 10 }); ok(!(await vale(lF)) && !(await clase(F, 'alimentos')), 'la que da una autoridad local, sin fecha: ni vale ni cumple el permiso, tampoco en su plazo');
    await q(`update licenses set expires_on = fecha_en_ciudad(city_id, now()) + 30, checked_at = now() + interval '1 second' where id = $1`, [lF]); ok(await clase(F, 'alimentos'), 'y con su fecha, sí');
    for (const st of ['review', 'expired', 'not_found', 'revoked', 'withdrawn']) ok(!(await vale(await cpa({ st }))), `${st}: no vale`);

    console.log('2 · De quién es');
    const FED = 'autoridad_corredor_fmcsa', kFed = await q1(`select kind from license_rules where license_class = $1 and scope = 'US'`, [FED]);
    const B = await negocio('NEG-PRO', ['NEG-PRO-19']), ana = await persona(B), leo = await persona(B); await lic(B, kFed, { member: ana });
    ok(!(await clase(B, FED)), 'en una clase cualquiera, la licencia de alguien del equipo no es la del negocio');
    ok(await suya(B, FED, ana) && !(await suya(B, FED, leo)) && !(await suya(B, FED, null)), 'la de Ana vale para Ana, no para otra persona ni sin decir quién');
    await q(`update business_members set status = 'removed' where id = $1`, [ana]); ok(!(await suya(B, FED, ana)), 'salió del equipo: ya no cuenta');
    await lic(B, kFed); ok(await clase(B, FED) && await suya(B, FED, leo), 'la del negocio vale para todos');

    console.log('3 · Lo escrito a mano, sin decir de qué especialidad es');
    await q(`update categories set catalog_on = true where id in ('NEG-PRO', 'NEG-HOGAR')`);
    // La fecha en que empezó el control la pone la base (ahora): lo «nuevo» nace un minuto después y lo «de antes», dos días antes.
    const NUEVO = "now() + interval '1 minute'";
    const item = (b, sub = null, tpl = null, cuando = NUEVO) => q1(`insert into items (business_id, module, name, price_cents, duration_min, svc_kind, sell, status, subcategory_id, template_id, created_at) values ($1, 'svc', '{"es":"Hecho a mano","en":"By hand"}', 5000, 30, 'cons', true, 'live', $2, $3::bigint, ${cuando}) returning id::text`, [b, sub, tpl]);
    const CO = L('visible-publico').CONTROL_OK('i'), sale = async (id) => { const a = await q1(`select articulo_permitido(business_id, template_id, subcategory_id, created_at) from items where id = $1`, [id]), b = await q1(`select count(*)::int from items i where i.id = $1 and ${CO}`, [id]); if (a !== (b === 1)) throw new Error('la página y la base no dicen lo mismo'); return a; };
    const PN = L('permisos-negocio');
    await deshecho(async () => {
      const M = await negocio('NEG-PRO', ['NEG-PRO-19', 'NEG-PRO-54']), a = await item(M), b = await item(M, 'NEG-PRO-19'), c = await item(M, 'NEG-PRO-54'), v = await item(M, null, null, "now() - interval '2 days'");
      ok(!(await sale(a)) && !(await sale(c)), 'Profesionales: basta que UNA de sus especialidades pida licencia'); ok(await sale(b), 'con su especialidad puesta manda la suya'); ok(await sale(v), 'lo publicado antes conserva su plazo');
      let p = await PN.permisosDe(M); const x = p.permisos.find((y) => y.clase === FED);
      ok(p.sinPermiso.includes(a) && p.sinPermiso.includes(c) && !p.sinPermiso.includes(b) && !p.sinPermiso.includes(v) && !p.revision.length && x.estado === 'falta' && x.ocultos === 2, 'el panel avisa de los dos y dice qué permiso falta');
      await lic(M, kFed); p = await PN.permisosDe(M); ok(await sale(a) && await sale(c) && !p.sinPermiso.length, 'con la licencia del negocio salen, y el aviso se va');
      const R = await negocio('NEG-PRO', ['NEG-PRO-19', 'NEG-PRO-02']), r = await item(R); p = await PN.permisosDe(R);
      ok(!(await sale(r)) && p.sinPermiso.join() === r && p.revision.join() === r && !p.permisos.some((y) => y.ocultos), 'con una especialidad en revisión: tampoco sale, y el panel lo dice sin mandar a buscar una licencia');
      const N = await negocio('NEG-PRO', ['NEG-PRO-19']); ok(await sale(await item(N)), 'sin ninguna que la pida, sale');
    });
    await deshecho(async () => {
      const H = (await q(`select s.id from subcategories s where s.category_id = 'NEG-HOGAR' and s.status = 'on' and not exists (select 1 from subcategory_controls c where c.subcategory_id = s.id) order by s.id limit 2`)).rows.map((x) => x.id);
      await q(`insert into subcategory_controls (subcategory_id, control, license_need) values ($1, 'permiso', $2)`, [H[0], FED]);
      const dos = await negocio('NEG-HOGAR', H), una = await negocio('NEG-HOGAR', [H[0]]), a = await item(dos), b = await item(una);
      ok(await sale(a) && !(await sale(b)) && !(await PN.permisosDe(dos)).sinPermiso.length && (await PN.permisosDe(una)).sinPermiso.join() === b, 'en otra categoría sigue igual: solo cuando la piden TODAS');
    });
    ok((await q1(`select count(*)::int from businesses b where negocio_en_permiso(b.id) is distinct from (b.id = any (negocios_en_permiso()))`)) === 0, 'la de un negocio y la lista dicen lo mismo en toda la base');

    console.log('4 · Los servicios de abogado');
    const T = (await q(`select subcategory_id as s, control as c, license_need as l, status as st, count(*)::int as n from service_templates where subcategory_id = 'NEG-PRO-01' or subcategory_id between 'NEG-PRO-04' and 'NEG-PRO-13' group by 1, 2, 3, 4`)).rows, suma = (f) => T.filter(f).reduce((z, x) => z + x.n, 0);
    ok(!T.some((x) => x.c === 'normal') && suma((x) => x.l === 'inmigracion') === 13 && suma((x) => x.l === 'abogado') === 70 && suma((x) => x.c === 'abogado') === 10 && T.every((x) => x.c !== 'abogado' || x.st === 'off'), 'los 83 piden licencia (13 de inmigración y 70 de abogado); los 10 que revisa un abogado siguen igual y apagados');
    ok((await q(`select license_class as c from license_rules where persona_basta group by 1 order by 1`)).rows.map((x) => x.c).join() === 'abogado,inmigracion', 'la de una persona basta solo en esas dos clases');
    const tpl = (s) => q1(`select id::text from service_templates where subcategory_id = $1 and control = 'permiso' and status = 'on' order by sort, service_templates.id limit 1`, [s]), tInm = await tpl('NEG-PRO-01'), tFam = await tpl('NEG-PRO-05');
    const caso = (nombre, espera, ciudad, prepara) => deshecho(async () => { const b = await negocio('NEG-PRO', ['NEG-PRO-01', 'NEG-PRO-05'], ciudad), i = await item(b, 'NEG-PRO-01', tInm), f = await item(b, 'NEG-PRO-05', tFam); await prepara(b); const r = [await sale(i), await sale(f)];
      const p = await PN.permisosDe(b), e = (c) => p.permisos.find((x) => x.clase === c).estado; ok(r.join() === espera.join() && [i, f].every((x, j) => p.sinPermiso.includes(x) === !espera[j]) && ['inmigracion', 'abogado'].every((c, j) => (e(c) === 'verificada') === espera[j]), `${nombre}: inmigración ${r[0] ? 'sale' : 'no'}, familia ${r[1] ? 'sale' : 'no'} (el panel: ${e('inmigracion')}, ${e('abogado')})`); });
    await caso('sin licencia', [false, false], 'hzl', async () => {});
    await caso('un abogado del equipo', [true, true], 'hzl', async (b) => lic(b, 'abogado', { member: await persona(b), vence: 200 }));
    await caso('la del propio negocio', [true, true], 'hzl', (b) => lic(b, 'abogado'));
    await caso('la del abogado, vencida', [false, false], 'hzl', async (b) => lic(b, 'abogado', { member: await persona(b), vence: -1 }));
    await caso('la del abogado, en revisión', [false, false], 'hzl', async (b) => lic(b, 'abogado', { member: await persona(b), st: 'review' }));
    await caso('el abogado ya salió del equipo', [false, false], 'hzl', async (b) => { const m = await persona(b); await lic(b, 'abogado', { member: m }); await q(`update business_members set status = 'removed' where id = $1`, [m]); });
    await caso('licencia de otro estado', [true, false], 'hzl', async (b) => lic(b, 'abogado', { member: await persona(b), estado: 'NJ' }));
    await caso('un representante acreditado', [true, false], 'hzl', async (b) => lic(b, 'acreditado', { member: await persona(b) }));
    await caso('un notario', [false, false], 'hzl', async (b) => lic(b, 'notario', { member: await persona(b) }));
    await caso('en un estado sin regla', [true, false], 'nj-lic', async (b) => lic(b, 'abogado', { member: await persona(b) }));
    await deshecho(async () => { const b = await negocio('NEG-PRO', ['NEG-PRO-05']), m = await persona(b), z = await persona(b); await lic(b, 'abogado', { member: m });
      ok(await suya(b, 'abogado', m) && !(await suya(b, 'abogado', z)) && !(await suya(b, 'abogado', null)), 'publicar basta con uno; quién atiende lo contesta permiso_de_persona: solo quien la tiene');
      ok(await clase(b, 'abogado', 'PA') && !(await clase(b, 'abogado', 'NJ')), 'y para un cliente de otro estado, no'); });
    const AC = L('onb/alta-catalogo'), DOS = ['NEG-PRO-01', 'NEG-PRO-05'], T1 = await AC.plantillasCat('NEG-PRO', DOS, pool); ok(T1.length > 15 && T1.every((t) => t.permiso === (t.sub === 'NEG-PRO-01' ? 'inmigracion' : 'abogado')) && !AC.pedidasDe(T1, DOS, null).length, 'el alta dice que piden permiso y no los marca de fábrica');
    await q(`update categories set catalog_on = false where id in ('NEG-PRO', 'NEG-HOGAR')`);

    console.log('5 · Al vencer, el sello y el filtro');
    const D = await negocio('NEG-PRO', ['NEG-PRO-19']), d = await lic(D, 'cpa', { vence: 5 }); await q(`select licencias_refrescar($1)`, [D]);
    const der = async () => { const r = (await q(`select s.lic_valid as l, 'lic' = any(b.filter_values) as f from businesses b join business_stats_cache s on s.business_id = b.id where b.id = $1`, [D])).rows[0]; return `${r.l.join()}|${r.f}`; }; ok(await der() === 'cpa|true', 'vigente: con su sello y en el filtro');
    const AN = L('admin-negocios'), s0 = { id: dueno, role: 'admin', roleName: 'Admin', nick: 'equipo', cities: [], ciudadesRol: [], ciudadVista: null, colas: ['ticket', 'lic'], puede: () => true };
    const lista = async () => JSON.stringify(await AN.listaNegocios(s0, { q: D, plan: [], est: [], mas: ['lic'], cat: '', orden: 'new', pag: 1 })).includes(`"id":"${D}"`); ok(await lista(), 'y en «con licencia» del Super Admin');
    await q(`update licenses set expires_on = fecha_en_ciudad(city_id, now()) - 1, checked_at = now() + interval '1 second' where id = $1`, [d]); ok(!(await lista()), 'venció: el Super Admin ya no la cuenta, sin esperar al barrido');
    const r5 = await L('licencias').barrerLicencias(); ok(r5.vencidas >= 1 && await der() === '|false', 'el barrido vacía el sello y el filtro'); ok((await L('licencias').barrerLicencias()).vencidas === 0, 'y la segunda vez no tiene nada que hacer');

    console.log('6 · Analítica, con su rol de solo lectura');
    const AA = L('admin-analitica'), todo = async () => JSON.stringify([(await AA.noche(s0, 30)).lic, (await AA.inscripcionesAnalitica(s0, 30)).lic, (await AA.feInmAutos(s0, 30)).lic]);
    await deshecho(async () => { const conPermiso = await todo(); await q('set local role tolatino_lectura'); let r; try { r = await todo(); } catch (e) { r = String(e.message); } ok(r === conPermiso && /vigentes/.test(r), `las mismas cifras, sin error de permiso (${r.slice(0, 200)})`); });

    console.log('7 · Niños');
    const NI = L('ninos'), G = 'guarderia-mis-angelitos', h = await NI.herramientaNinos(G); ok(h.kind === 'guard', `${G} es un cuidado (${h.kind})`);
    for (const [v, si, que] of [[null, true, 'sin fecha, en su plazo: recibe'], [0, true, 'vence hoy: recibe'], [-1, false, 'vencida: no recibe']]) await deshecho(async () => {
      await q(`update licenses set expires_on = case when $2::int is null then null else fecha_en_ciudad(city_id, now()) + $2::int end, sin_fecha_hasta = fecha_en_ciudad(city_id, now()) + 10, next_review = null, checked_at = now() + interval '1 second' where business_id = $1 and kind = 'pa_dhs_childcare' and status = 'valid'`, [G, v]);
      ok(((await NI.noRecibeNinos(pool, G, h.kind)) === null) === si, que); });

    console.log('8 · Un caso sin plazo');
    await q(`update queue_items set status = 'decided' where queue = 'ticket' and status = 'open'`);
    const cola = (sub, hace) => q1(`insert into queue_items (queue, subject_kind, subject_id, city_id, opened_at) values ('ticket', 'support_case', $1, 'hzl', now() - make_interval(days => $2))
      on conflict (queue, subject_kind, subject_id) where status = 'open' do update set opened_at = excluded.opened_at returning id::text`, [sub, hace]);
    const sc = await q1(`insert into support_cases (number, user_id, city_id, topic, sla_due_at) values ('TK-999999999901', $1, 'hzl', 'pedido', now() + interval '1 day') returning id::text`, [dueno]), sin = await cola('999999999999999', 900), con = await cola(sc, 0);
    const { casos } = await L('admin-colas').listaCasos({ ...s0, colas: ['ticket'] }, { cola: 'ticket' });
    ok(casos.map((x) => x.id).join() === `${con},${sin}` && casos[1].esp.state === 'ok' && !/VENCIDO/.test(casos[1].esp.label), `lleva 900 días sin plazo: va al final y no sale vencido («${casos[1]?.esp.label}»)`);

    console.log('9 · El estado del negocio, en los dos órdenes');
    await deshecho(async () => {
      const m7 = ['0807_licencia_vigente', '0821_servicios_de_abogado', '1260_permiso_vigente_una_sola'].map((f) => fs.readFileSync(path.join(ENT.RAIZ, `packages/db/migrations/${f}.sql`), 'utf8').replace(/^(begin|commit);$/gm, '')).join('\n');
      await q(`alter table businesses add column if not exists state text`);
      const DE_SU_DIRECCION = `function estado_negocio(p_business text) returns text language sql stable as $$ select coalesce(b.state, c.state) from businesses b join cities c on c.id = b.city_id where b.id = p_business $$`;
      const b = await negocio('NEG-PRO', ['NEG-PRO-05']); await lic(b, 'abogado', { member: await persona(b) }); await ponerEstado(b, 'NJ');
      const e = async () => `${await q1(`select estado_negocio($1)`, [b])} ${await clase(b, 'abogado')}`;
      await deshecho(async () => { await q(`create or replace ${DE_SU_DIRECCION}`); ok(await e() === 'NJ false', 'la otra después de la 0807: la reemplaza y el permiso mira el estado nuevo');
        // En otro estado que el del negocio (no el de su ciudad): lo que pide permiso lo pide también allí.
        await q(`update categories set catalog_on = true where id = 'NEG-PRO'`); const en = (i, st) => q1(`select articulo_en_estado($1, $2)`, [i, st]), PNj = await negocio('NEG-PRO', ['NEG-PRO-05']), i = await item(PNj, 'NEG-PRO-05', tFam); await lic(PNj, 'abogado');
        ok(await en(i, 'PA') && !(await en(i, 'NJ')), 'a domicilio: en su estado ya decidió su página; en otro, pide la de allí');
        await ponerEstado(PNj, 'NJ'); ok(await en(i, 'NJ') && !(await en(i, 'PA')), 'y si el negocio está en NJ, «otro estado» es PA aunque su ciudad sea de PA'); });
      await deshecho(async () => { await q(`drop function estado_negocio(text)`); await q(`create ${DE_SU_DIRECCION}`); await q(m7); ok(await e() === 'NJ false', 'la otra antes: la 0807 corre encima y no la pisa'); });
      await deshecho(async () => { await q(`drop function estado_negocio(text)`); await q(m7); ok(await q1(`select estado_negocio($1)`, [b]) === 'PA', 'sin la otra: la 0807 la crea con el estado de su ciudad'); });
    });

    console.log('10 · Dos estados: el permiso de uno no deja vender en el otro');
    await deshecho(async () => {
      await q(`alter table businesses add column if not exists state text`);
      await q(`create or replace function estado_negocio(p_business text) returns text language sql stable as $$ select coalesce(b.state, c.state) from businesses b join cities c on c.id = b.city_id where b.id = p_business $$`); // la de la 0782
      // New Jersey con la suya, de su propio tipo: una persona tiene una sola viva de cada tipo.
      await q(`insert into license_kinds select (jsonb_populate_record(k, '{"key":"abogado_nj"}')).* from license_kinds k where k.key = 'abogado'`); const TIPO = { PA: 'abogado', NJ: 'abogado_nj' };
      await q(`insert into license_rules (license_class, scope, kind, persona_basta) values ('abogado', 'NJ', 'abogado_nj', true)`); await q(`update categories set catalog_on = true where id = 'NEG-PRO'`);
      const en = (i, st) => q1(`select articulo_en_estado($1, $2)`, [i, st]);
      // [quién, ciudad, estado de su dirección, el suyo, el otro]
      for (const [quien, ciudad, dir, su, otro] of [['de Hazleton, sin otra dirección', 'hzl', null, 'PA', 'NJ'], ['de Hazleton con dirección en New Jersey', 'hzl', 'NJ', 'NJ', 'PA'], ['de New Jersey con dirección en Pennsylvania', 'nj-lic', 'PA', 'PA', 'NJ']]) {
        // [qué tiene: días hasta que vence la de su estado y la del otro (nulo = no la tiene)], ¿sale en su página?, ¿va a la casa de un cliente del otro estado?
        for (const [que, a, z, pagina, fuera] of [['ninguna', null, null, false, false], [`solo la de ${su}, vigente`, 30, null, true, false], [`solo la de ${su}, vencida`, -1, null, false, false], [`solo la de ${otro}, vigente`, null, 30, false, false],
          ['las dos, vigentes', 30, 30, true, true], [`las dos, la de ${otro} vencida`, 30, -1, true, false], [`las dos, la de ${su} vencida`, -1, 30, false, false]]) await deshecho(async () => {
          const b = await negocio('NEG-PRO', ['NEG-PRO-05'], ciudad); await ponerEstado(b, dir); const i = await item(b, 'NEG-PRO-05', tFam), m = await persona(b);
          for (const [v, st] of [[a, su], [z, otro]]) if (v !== null) await lic(b, TIPO[st], { member: m, vence: v, estado: st });
          const r = [await sale(i), await sale(i) && await en(i, otro)], p = await PN.permisosDe(b), x = p.permisos.find((y) => y.clase === 'abogado');
          ok(r[0] === pagina && r[1] === fuera && p.st === su && (x.estado === 'verificada') === pagina && p.sinPermiso.includes(i) === !pagina, `${quien}, ${que}: en su página ${pagina ? 'sí' : 'no'}, a un cliente de ${otro} ${fuera ? 'sí' : 'no'} (${x.estado})`); });
      }
      await deshecho(async () => { const b = await negocio('NEG-PRO', ['NEG-PRO-05']), i = await item(b, 'NEG-PRO-05', tFam); for (const st of ['PA', 'NJ']) await lic(b, TIPO[st], { member: await persona(b), estado: st });
        ok(await sale(i) && !(await en(i, 'NJ')), 'cada una de una persona distinta: nadie tiene las dos, y a un cliente de NJ no'); });
      // Lo que manda desde el panel lleva escrito el estado del negocio cuando no es el de su ciudad; sin escribir, es el de la ciudad.
      let b = '';
      const AP = cargarApp('apps/web/app/panel/acciones.ts', { ...S, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: dueno }) },
        'apps/web/lib/panel.ts': { accesoPanel: async () => ({ negocio: { id: b, city_id: 'hzl', category_id: 'NEG-PRO' }, yo: { id: dueno }, partes: ['all'], kind: 'owner' }) } });
      for (const [dir, espera] of [['NJ', 'NJ'], [null, null]]) { b = await negocio('NEG-PRO', ['NEG-PRO-05']); await ponerEstado(b, dir); const i = await item(b, 'NEG-PRO-05', tFam), r = await AP.licenciaAgregar(b, TIPO[dir ?? 'PA'], null, 'B-1');
        const l = (await q(`select id::text, state, status from licenses where business_id = $1`, [b])).rows[0]; ok(r.ok && l.state === espera && l.status === 'review' && !(await sale(i)), `mandada desde el panel: estado ${espera ?? 'de su ciudad'}, en revisión y sin vender`);
        await q(`update licenses set status = 'valid', expires_on = fecha_en_ciudad(city_id, now()) + 30, checked_at = now() + interval '1 second' where id = $1`, [l.id]); ok(await sale(i) && !(await en(i, dir ? 'PA' : 'NJ')), 'verificada: vende en su estado y no en el otro'); }
    });
  } finally { await cli.query('rollback'); await cli.end(); }
  console.log(malos ? `✗ ${malos} comprobaciones mal` : 'OK licencia-vigente'); process.exit(malos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
