// Carril PAÍS, paquete D (decisión DG, 23 dic; docs/diseno/plan/todo-el-pais.md §9; migración 0782) · El estado de un negocio es el de su dirección, no el de su ciudad.
//   1. Hoy no cambia nada: sin estado propio, el impuesto y los permisos dan lo mismo que con el de su ciudad.
//   2. Un negocio de Hazleton con su dirección en New Jersey: sin la tasa de ese estado no se vende (nunca con la de Pensilvania), su panel lo dice y el Super Admin lo ve.
//   3. El equipo pone la tasa de New Jersey desde el Super Admin: se vende con esa y no con la de la ciudad.
//   4. Guardar su dirección en Pensilvania escribe el estado (con auditoría) y vuelve a lo de siempre.
// Deja la base como estaba (sus reglas de impuesto se quitan con los disparadores apagados, solo en la base de pruebas).
const ENT = require('../lib/entorno.cjs');
const path = require('path'), crypto = require('crypto');
const { chromium } = require('playwright');
const { entrarComo } = require('../lib/negocio-nuevo.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
process.exitCode = 1; // si se queda esperando algo que no llega, que no salga en verde
const B = ENT.B, TAG = `pe-${crypto.randomBytes(3).toString('hex')}`, CAP = process.env.CAPTURAS_DIR || null, N = 'sabor-dominicano';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` → ${JSON.stringify(d).slice(0, 1500)}`}`); } };
const sql = (t) => require('child_process').execFileSync('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: t }).toString().trim();
(async () => {
  const antes = JSON.parse(sql(`select json_build_object('address', address, 'state', state, 'g', st_astext(geo::geometry), 'casa', works_from_home, 'ed', admin_edits::text) from businesses where id = '${N}'`)), esc = (x) => (x == null ? 'null' : `'${String(x).replace(/'/g, "''")}'`);
  const estado = (e) => sql(`update businesses set state = ${esc(e)} where id = '${N}'`);
  const nombre = sql(`select name from businesses where id = '${N}'`), D_ = sql(`select user_id from business_members where business_id = '${N}' and kind = 'owner' and status = 'active' limit 1`), tel = sql(`select right(phone, 10) from users where id = '${D_}'`);
  const art = sql(`select id from items where business_id = '${N}' and module = 'menu' and sell and removed_at is null and tax_class is null and template_id is null and tax_pct > 0 order by id limit 1`);
  const conClase = sql(`insert into items (business_id, name, module, unit, price_cents, sell, tax_class) select '${N}', '{"es":"Plato ${TAG}","en":"Dish ${TAG}"}', 'menu', unit, 900, true, 'comida_preparada' from items where id = ${art} returning id`);
  const tasa = (i) => sql(`select coalesce(tasa_articulo_o_nula(${i}, 'hzl')::text, 'sin tasa')`), reglas = [];
  const br = await chromium.launch(), err = [];
  let P = null;
  try {
    console.log('\n1 · Hoy no cambia nada');
    estado(null);
    ok(sql(`select count(*) from businesses b join cities c on c.id = b.city_id where b.state is null and estado_negocio(b.id) is distinct from c.state`) === '0', 'sin estado propio, el de su ciudad');
    const mal = sql(`select count(*) from items i join businesses b on b.id = i.business_id join cities c on c.id = b.city_id left join service_templates p on p.id = i.template_id
        where b.state is null and i.tax_class is null and (p.id is null or p.module = 'svc') and tasa_articulo_o_nula(i.id, b.city_id) is distinct from case when i.tax_pct = 0 then 0::numeric else round(c.tax_rate * 100, 3) end`);
    ok(mal === '0', 'lo que no tiene clase cobra la tasa de su ciudad, como siempre');
    const deHoy = tasa(art); ok(Number(deHoy) === 6, `un plato de Hazleton: ${deHoy} %`);
    estado('PA'); ok(tasa(art) === deHoy, 'con «PA» escrito, lo mismo');

    console.log('\n2 · Con su dirección en New Jersey');
    estado('NJ');
    ok(tasa(art) === 'sin tasa' && tasa(conClase) === 'sin tasa', 'sin la tasa de New Jersey no hay tasa: nunca la de Hazleton');
    ok(sql(`select articulo_en_estado(${art}, 'NJ')::text || articulo_en_estado(${art}, 'PA')::text`) === 'truetrue', 'lo que no lleva permiso se manda a los dos estados');
    const cd = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: CAP ? 2 : 1, isMobile: true, hasTouch: true }), p = await cd.newPage(); p.on('pageerror', (e) => err.push(e.message));
    await entrarComo(p, tel); await p.goto(B + `/panel/${N}/vendes/menu`); await p.waitForLoadState('networkidle');
    const nota = p.getByText(/Tu dirección está en Nueva Jersey/).first(); const sale = await nota.waitFor({ timeout: 15000 }).then(() => true, () => false);
    ok(sale, 'el panel del dueño dice por qué no se vende', sale ? undefined : (await p.url()) + (await p.innerText('body')).replace(/\s+/g, ' ').slice(0, 300));
    if (CAP) await p.screenshot({ path: path.join(CAP, 'estado-panel.png') });
    const ca = await br.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: CAP ? 2 : 1 }), a = await ca.newPage(); a.on('pageerror', (e) => err.push(e.message));
    await entrarComo(a, '5705550199'); const abrir = async () => { await a.goto(B + '/admin/planes?tab=tax'); await hidratado(a.getByText('Impuestos', { exact: true }).first()); return (await a.innerText('body')).replace(/\s+/g, ' '); };
    const t1 = await abrir(); ok(t1.includes('SIN TASA EN SU ESTADO') && t1.includes(nombre) && t1.includes('Nueva Jersey'), 'el Super Admin ve quién está sin tasa, y New Jersey sale en las clases', t1.slice(200, 1600));
    if (CAP) await a.screenshot({ path: path.join(CAP, 'estado-admin.png'), fullPage: true });

    // El envío de una tienda: a la misma ciudad pero en otro estado que el negocio, sin tasa (no se supone la del negocio); a su propio estado, la suya.
    const T = 'boutique-yaritza', AP = require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/apartados.ts'), DB = require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/db.ts').db();
    const itT = sql(`select id from items where business_id = '${T}' and module = 'shop' and sell and removed_at is null and tasa_articulo_o_nula(id, 'hzl') > 0 order by id limit 1`), stT = sql(`select coalesce(state, '') from businesses where id = '${T}'`);
    const dirs = sql(`insert into user_addresses (user_id, label, street, apt, zip, city_id, state) values ('${D_}', 'otra', '1 ${TAG} St', '', '18201', 'hzl', 'PA'), ('${D_}', 'otra', '2 ${TAG} St', '', '08865', null, 'NJ'), ('${D_}', 'otra', '3 ${TAG} St', '', '19019', null, 'PA') returning id`).split('\n');
    const env = async (k) => { try { return (await AP.tasasDe(DB, T, [itT], { userId: D_, id: dirs[k] })).get(itT); } catch (e) { return e.constructor.name; } };
    try {
      const h0 = await env(0), h1 = await env(1), h2 = await env(2); sql(`update businesses set state = 'NJ' where id = '${T}'`); const n0 = await env(0), n1 = await env(1), n2 = await env(2);
      ok(h0 > 0 && h1 === 0 && h2 === h0, `hoy, un envío a Hazleton o a otro lugar de Pensilvania cobra ${h0} % y a New Jersey 0, como siempre`);
      ok(n0 === 'SinTasa' && n1 === 'SinTasa' && n2 === 'SinTasa', 'con la tienda en New Jersey, ninguno cobra una tasa que no es', { n0, n1, n2 });
    } finally { sql(`update businesses set state = ${stT ? `'${stT}'` : 'null'} where id = '${T}'; delete from user_addresses where id in (${dirs.map((x) => `'${x}'`).join(',')})`); }

    console.log('\n3 · La tasa de New Jersey');
    await a.locator('button:visible, [role=button]:visible').filter({ hasText: /^Nueva Jersey · todo el estado$/ }).first().click();
    await a.getByRole('listitem').filter({ hasText: 'Nueva Jersey · Comida preparada' }).first().getByRole('button', { name: /^(Poner tasa|Programar cambio)$/ }).click();
    await a.getByLabel(/TASA EN %/).first().fill('6.625'); await a.getByText('Desde ahora', { exact: true }).first().click(); await a.locator('textarea:visible').last().fill(`Prueba ${TAG}`);
    await a.locator('button:visible, [role=button]:visible').filter({ hasText: /^Programar$/ }).last().click();
    await a.getByText(/Listo: 6\.625 % desde ahora/).first().waitFor({ timeout: 12000 }).catch(() => undefined);
    reglas.push(...sql(`select id from tax_class_rules where reason like '%${TAG}%'`).split('\n').filter(Boolean));
    ok(reglas.length === 1 && Number(tasa(conClase)) === 6.625, `el equipo la pone y el plato con clase cobra ${tasa(conClase)} %`);
    ok(tasa(art) === 'sin tasa', 'lo que no tiene clase sigue sin venderse: no hay tasa de ciudad que valga ahí');
    ok(Number(sql(`select tasa_articulo_o_nula(${art}, 'alw')`)) === Number(sql(`select round(tax_rate * 100, 3) from cities where id = 'alw'`)), 'si lo manda a Allentown, manda el estado de Allentown');

    console.log('\n4 · Guardar la dirección');
    // Una calle con su puerta en el mapa (la base local no trae el mapa de la ciudad); se quita al terminar.
    sql(`insert into geo_points (num, num_i, street, norm, state, zip, place, source, hash, geom) values ('412', 412, 'Prueba ${TAG} St', dir_abrev('Prueba ${TAG} St'), 'PA', '18201', 'Hazleton', 'prueba', '${TAG}', st_setsrid(st_point(-75.97485, 40.9662), 4326))`);
    P = panelAcciones(); await P.sesion(D_);
    const r = await P.accion('app/panel/acciones-direccion').direccionGuardar(N, { calle: `412 Prueba ${TAG} St`, zip: '18201', pin: null, state: 'NY', estado: 'NY' });
    ok(r?.ok === true, 'el dueño guarda su dirección', r);
    ok(sql(`select state from businesses where id = '${N}'`) === 'PA' && Number(tasa(art)) === 6, 'el estado sale de la dirección (no de lo que mande el navegador) y vuelve el 6 %');
    ok(sql(`select (before->>'estado') || '>' || (after->>'estado') from audit_entries where action = 'negocio.direccion' and target_id = '${N}' order by id desc limit 1`) === 'NJ>PA', 'y queda en la auditoría');
    // Una calle que no está en el mapa: el código postal, con el pin al lado, no cambia el estado.
    sql(`insert into geo_zips (zip, place, state, geom) values ('08865', 'Phillipsburg', 'NJ', st_setsrid(st_point(-75.18, 40.69), 4326)) on conflict (zip) do nothing`);
    const rz = await P.accion('app/panel/acciones-direccion').direccionGuardar(N, { calle: `9 Inventada ${TAG} St`, zip: '08865', pin: [40.6901, -75.1801] });
    ok(rz?.ok === true && sql(`select state from businesses where id = '${N}'`) === 'PA', 'un código postal de New Jersey con una calle que no existe no lo muda de estado', rz);
    ok(!(await abrir()).includes(`${nombre} `) || !(await a.innerText('body')).includes('SIN TASA EN SU ESTADO'), 'y sale de la lista del equipo');
    ok(err.length === 0, `sin errores en la página (${err.slice(0, 2).join(' | ')})`);
  } finally {
    await br.close();
    sql(`update businesses set address = ${esc(antes.address)}, state = ${esc(antes.state)}, geo = ${antes.g ? `st_setsrid(st_geomfromtext('${antes.g}'), 4326)::geography` : 'null'}, works_from_home = ${antes.casa}, admin_edits = ${esc(antes.ed)}::jsonb where id = '${N}'`);
    sql(`delete from items where id = ${conClase}; delete from geo_points where hash = '${TAG}'; delete from geo_zips where zip = '08865' and place = 'Phillipsburg' and not exists (select 1 from geo_zips where zip <> '08865')`);
    sql(`set session_replication_role = replica; delete from tax_class_rules where reason like '%${TAG}%'`);
    if (P?.cerrar) await P.cerrar(); else if (P) await P.db.end?.().catch(() => undefined);
  }
  console.log(`\n${checks - fallas}/${checks}${fallas ? ' · CON FALLOS' : ' · LISTO'}`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('FALLO', e); process.exit(1); });
