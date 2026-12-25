// P-3, pieza 4 (plan docs/diseno/plan/productos-p3.md) · Los puestos del mercado de agricultores en el navegador (teléfono 390 y escritorio): el mercado (gratis,
// sin Pro) agrega un puesto e invita; la vendedora entra con el código, carga su producto y contesta; el vecino ve la ficha, aparta, ve su estado y Mis pedidos, y
// cancela; «Hoy no abrimos», los permisos por parte, la vista de solo lectura del equipo y ocultar desde Super Admin. Crea sus datos; al terminar suspende el mercado.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const crypto = require('crypto');
const { telNuevo } = require('../lib/telefono-libre.cjs');
const OUT = ENT.S + '/cap/', B = ENT.B, RUN = crypto.randomBytes(3).toString('hex'), N = `prd3ui-${RUN}`, ADM = '5705550199';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt`, { input: q }).toString().trim().split('\n')[0];
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const dice = async (p) => (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x && await x.isEnabled()) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await dice(l.page())).slice(0, 900)); };
const escribe = async (l, v) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.fill(v); await new Promise((r) => setTimeout(r, 250)); } throw new Error('sin campo: ' + l + ' · la página dice: ' + (await dice(l.page())).slice(0, 900)); };
const espera = async (f) => { for (let i = 0; i < 48; i++) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const ve = async (p, t) => { const bien = await espera(async () => (await dice(p)).includes(t)); if (!bien) console.log('    la página dice: ' + (await dice(p)).slice(0, 1200)); return bien; };
const foto = async (p, n, full = true) => { await p.waitForTimeout(900); ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `sin desborde horizontal (${n})`); await p.screenshot({ path: `${OUT}p3p-${n}.png`, fullPage: full }); };
const persona = async (nombre) => { const t = await telNuevo(async (q) => ({ v: sql(q) })); sql(`insert into users (phone, first_name, last_name) values ('${t}', '${nombre}', 'Prueba')`); return { tel: t.slice(2), id: sql(`select id from users where phone = '${t}'`) }; };

(async () => {
  const flag = sql(`select enabled || '|' || scope || '|' || cities::text from feature_flags where key = 'mercados.puestos'`).split('|');
  let b;
  try {
    sql(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = 'mercados.puestos'`);
    const DUE = await persona('Elena'), VEN = await persona('Tomasa'), CLI = await persona('Marisol'), MIE = await persona('Pablo');
    sql(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, modules_on, address, phone) values ('${N}', 'hzl', 'NEG-MERC', '{NEG-MERC-18}', 'Mercado de la Plaza ${RUN}', 'active', '{shop,pedidos}', '12 W Broad St', '+15705550999')`);
    sql(`insert into business_stats_cache (business_id, plan) values ('${N}', 'free') on conflict (business_id) do update set plan = 'free'`);
    for (let d = 0; d < 7; d++) sql(`insert into business_hours (business_id, module, weekday, open, ranges) values ('${N}', '', ${d}, ${d === (new Date().getUTCDay() + 3) % 7}, '${d === (new Date().getUTCDay() + 3) % 7 ? '[["08:00","13:00"]]' : '[]'}')`);
    sql(`insert into business_members (business_id, user_id, kind, status, display_name) values ('${N}', '${DUE.id}', 'owner', 'active', 'Elena')`);
    sql(`insert into business_members (business_id, user_id, kind, status, display_name, panel_access) values ('${N}', '${MIE.id}', 'staff', 'active', 'Pablo', '{ord}')`);

    b = await chromium.launch(); const err = [];
    const nuevo = async (tel, movil) => {
      const c = await b.newContext(movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
      const p = await c.newPage(); if (tel) await entrar(p, tel);
      p.on('dialog', (d) => d.accept()); p.on('pageerror', (e) => err.push(e.message)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_/.test(x.text())) err.push('console ' + x.text()); });
      return p;
    };
    const dm = await nuevo(DUE.tel, true), dd = await nuevo(DUE.tel, false), vm = await nuevo(VEN.tel, true), vd = await nuevo(VEN.tel, false), cm = await nuevo(CLI.tel, true), cd = await nuevo(CLI.tel, false);

    console.log('El panel del mercado (sin Pro)');
    await dm.goto(B + `/panel/${N}/vendes`);
    await clic(dm.getByText('Puestos del mercado'));
    await dm.waitForURL(/\/puestos/);
    await clic(dm.getByRole('button', { name: 'Agregar puesto', exact: true }));
    ok(await ve(dm, 'Falta: el nombre del puesto.'), 'puesto sin nombre: el botón apagado dice qué falta');
    await escribe(dm.getByPlaceholder('Finca La Esperanza'), 'Finca La Esperanza'); await escribe(dm.getByPlaceholder('Puesto 4'), 'Puesto 4');
    await clic(dm.getByRole('button', { name: 'Agregar puesto', exact: true }));
    await dm.waitForURL(/puesto=\d+/);
    const P = sql(`select id from mercado_puestos where business_id = '${N}'`);
    ok(await ve(dm, 'Falta: su nombre · su teléfono con 10 números.'), 'invitar sin datos: dice cuáles faltan');
    await escribe(dm.getByPlaceholder('Tomás'), 'Tomasa'); await escribe(dm.getByPlaceholder('570 555 0134'), VEN.tel);
    await foto(dm, 'invitar-m');
    await clic(dm.getByRole('button', { name: 'Invitar', exact: true }));
    ok(await ve(dm, 'Código de Tomasa'), 'el mercado ve el código para dictarlo');
    const COD = sql(`select codigo from puesto_invitaciones where puesto_id = ${P} and estado = 'abierta'`);
    await foto(dm, 'codigo-m');
    await dd.goto(B + `/panel/${N}/puestos?puesto=${P}`); ok(await ve(dd, COD), 'escritorio: el mismo código'); await foto(dd, 'invitar-d');

    console.log('La vendedora');
    await vm.goto(B + '/cuenta'); await clic(vm.getByText('Tengo un código de puesto')); await vm.waitForURL(/\/puesto$/);
    await escribe(vm.getByPlaceholder('AB3D5F7H'), COD); await clic(vm.getByRole('button', { name: 'Aceptar invitación' }));
    await vm.waitForURL(new RegExp(`/puesto/${P}$`));
    await clic(vm.getByRole('tab', { name: /Productos/ }).or(vm.getByText('Productos', { exact: true })));
    await clic(vm.getByRole('button', { name: 'Agregar producto' }));
    ok(await ve(vm, 'Para guardar falta: el nombre · el precio.'), 'producto vacío: dice qué falta para guardar');
    await escribe(vm.getByPlaceholder('Tomate de la casa'), 'Tomate de la casa'); await escribe(vm.getByPlaceholder('Unas 3 lb'), 'Unas 3 lb'); for (const [v, dice1] of [['6,75', 'Se lee $6.75'], ['1,250', 'Se lee $1,250'], ['1.250,50', 'Se lee $1,250.50'], ['1.250', '¿1.250 es 1.25 o 1,250? Escribe 1.25 o 1250.']]) { await escribe(vm.getByPlaceholder('3.50'), v); ok(await ve(vm, dice1), `el precio en el teléfono: «${v}» → ${dice1}`); }
    await foto(vm, 'precio-pregunta-m'); ok(await vm.getByRole('button', { name: 'Guardar', exact: true }).isDisabled(), 'con un precio que se pregunta, no se guarda');
    await escribe(vm.getByPlaceholder('3.50'), '4,50'); await escribe(vm.getByPlaceholder('Sin tope'), '10');
    await clic(vm.getByRole('button', { name: 'Guardar', exact: true }));
    ok(await espera(() => sql(`select price_cents || '|' || tope || '|' || (hasta is not null) from puesto_productos where puesto_id = ${P}`) === '450|10|true'), 'su producto queda con precio, tope y «lo hay»');
    ok(await ve(vm, 'ESTA SEMANA'), 'y se ve como de esta semana'); await foto(vm, 'vendedor-productos-m');
    await clic(vm.getByRole('button', { name: 'Editar', exact: true })); await escribe(vm.getByPlaceholder('3.50'), '450'); await clic(vm.getByRole('button', { name: 'Guardar', exact: true }));
    ok(await ve(vm, '$4.50 → $450') && sql(`select price_cents from puesto_productos where puesto_id = ${P}`) === '450', 'un precio que cambia diez veces o más: enseña el antes y el después, y no guarda todavía'); await foto(vm, 'precio-confirma-m');
    await clic(vm.getByRole('button', { name: 'Corregir', exact: true })); await clic(vm.getByRole('button', { name: 'Mejor no', exact: true }));
    await clic(vm.getByText('Ficha', { exact: true }));
    await escribe(vm.getByPlaceholder('Verduras de la finca, miel'), 'Verduras de la finca');
    await clic(vm.getByRole('button', { name: 'Efectivo', exact: true }));
    await clic(vm.getByRole('switch', { name: /SNAP/ }).or(vm.getByRole('button', { name: /SNAP/ })));
    await clic(vm.getByRole('button', { name: 'Guardar y confirmar hoy' }));
    ok(await espera(() => sql(`select array_to_string(pagos, ',') || '|' || snap from mercado_puestos where id = ${P}`) === 'efectivo|true'), 'cómo pagar y SNAP quedan confirmados');
    await foto(vm, 'vendedor-ficha-m');

    console.log('La ficha y apartar');
    await cm.goto(B + `/n/${N}`);
    ok(await ve(cm, 'PRÓXIMO DÍA DE MERCADO') && await ve(cm, 'Finca La Esperanza') && await ve(cm, 'ESTA SEMANA · HASTA EL') && await ve(cm, 'confirmado el') && await ve(cm, 'Pagas con: Efectivo'), 'la ficha: próximo día, puesto, lo de esta semana y cómo pagar');
    await foto(cm, 'ficha-m');
    await cd.goto(B + `/n/${N}`); ok(await ve(cd, 'Finca La Esperanza'), 'escritorio: también'); await foto(cd, 'ficha-d');
    await clic(cm.locator(`[data-puesto="${P}"]`).getByRole('button', { name: 'Apartar' }));
    const hoja = cm.getByRole('dialog', { name: /Apartar en/ });
    ok(await ve(cm, 'Falta: elige qué apartar') && await hoja.getByRole('button', { name: 'Apartar', exact: true }).isDisabled(), 'apartar sin elegir: dice qué falta');
    await clic(hoja.getByRole('button', { name: 'Agregar', exact: true })); await clic(hoja.getByRole('button', { name: 'Uno más' }));
    ok(await ve(cm, 'Pagas en el puesto.') && await ve(cm, 'cancelar hasta el') && await ve(cm, 'APROXIMADO $9'), 'la hoja dice el corte, que se paga en el puesto y el total');
    await foto(cm, 'apartar-m', false);
    await clic(hoja.getByRole('button', { name: 'Apartar', exact: true }));
    await cm.waitForURL(/\/puesto\/apartado\/PU-\d+/);
    const NUM = cm.url().split('/').pop();
    ok(await ve(cm, 'Esperando respuesta') && await ve(cm, 'APROXIMADO') && await ve(cm, 'pagas en el puesto'), 'su estado, con total aproximado');
    await foto(cm, 'estado-m');
    await cd.goto(B + `/puesto/apartado/${NUM}`); ok(await ve(cd, NUM), 'escritorio: el estado'); await foto(cd, 'estado-d');
    ok((await (await vm.goto(B + `/puesto/apartado/${NUM}`)).status()) === 404, 'otra persona no ve ese apartado');
    await cm.goto(B + '/cuenta/pedidos');
    ok(await ve(cm, 'Apartados en el mercado') && await ve(cm, NUM), 'sale en Mis pedidos, en su sección');
    ok(await ve(cm, 'Todos · 1') && !/(^|\D)0 PEDIDOS/.test(await dice(cm)), 'y el total lo cuenta'); await foto(cm, 'mis-pedidos-m');

    console.log('Contestar y cancelar');
    for (const [p, t] of [[dm, 'm'], [dd, 'd']]) { await p.goto(B + `/panel/${N}/hoy`); ok(await ve(p, 'Apartados en tus puestos') && !(await dice(p)).includes('Nada pendiente'), `Hoy lo cuenta entre lo que espera respuesta (${t})`); await foto(p, `hoy-${t}`); }
    const eq = await nuevo(ADM, false); await eq.goto(B + `/panel/${N}/puestos?puesto=${P}&equipo=1`);
    ok(await ve(eq, 'SOLO LECTURA') && !(await eq.content()).includes('Marisol') && !(await eq.content()).includes(NUM), 'el equipo, en el detalle: ni el nombre de quien apartó ni el apartado llegan al navegador');
    await vm.goto(B + `/puesto/${P}`); ok(await ve(vm, 'Marisol') && !(await dice(vm)).includes(CLI.tel.slice(-4)), 'ella ve el nombre, no el teléfono'); await foto(vm, 'vendedor-m');
    await vd.goto(B + `/puesto/${P}`); ok(await ve(vd, 'Marisol'), 'escritorio: igual'); await foto(vd, 'vendedor-d');
    await clic(vm.getByRole('button', { name: 'Aceptar', exact: true }));
    ok(await espera(() => sql(`select estado from puesto_apartados where numero = '${NUM}'`) === 'aceptado'), 'lo acepta');
    await cm.goto(B + `/puesto/apartado/${NUM}`); ok(await ve(cm, 'Te lo guardan'), 'el vecino lo ve aceptado');
    await clic(cm.getByRole('button', { name: 'Cancelar apartado' })); await clic(cm.getByRole('button', { name: 'Sí, cancelar' }));
    ok(await espera(() => sql(`select estado || '|' || por from puesto_apartados where numero = '${NUM}'`) === 'cancelado|cliente') && await ve(cm, 'Lo cancelaste'), 'cancela hasta el corte');

    console.log('Permisos, solo lectura y «Hoy no abrimos»');
    const om = await nuevo(MIE.tel, true);
    await om.goto(B + `/panel/${N}/puestos?puesto=${P}`); ok(om.url().includes(`/hoy/puestos?puesto=${P}`), 'el enlace del aviso lleva a quien solo tiene «Hoy y pedidos» a sus apartados');
    ok(await ve(om, 'Marisol') && !(await dice(om)).includes('Agregar producto') && !(await dice(om)).includes('QUIÉN LO LLEVA') && !(await dice(om)).includes('Quitar puesto'), 'con solo «Hoy y pedidos»: apartados, nada que editar');
    await om.goto(B + `/panel/${N}/puestos`); ok(await ve(om, 'HOY NO ABRIMOS') && !(await dice(om)).includes('AJUSTES DEL MERCADO'), 'y sin ajustes');
    await dd.goto(B + `/panel/${N}/puestos`); ok(await ve(dd, 'AJUSTES DEL MERCADO') && await ve(dd, 'Finca La Esperanza'), 'la dueña: lista y ajustes'); await foto(dd, 'panel-d');
    await dm.goto(B + `/panel/${N}/puestos`); ok(await ve(dm, 'Lo lleva Tomasa'), 'teléfono: la lista'); await foto(dm, 'panel-m');
    const ad = await nuevo(ADM, false);
    await ad.goto(B + `/panel/${N}/puestos?equipo=1`);
    ok(await ve(ad, 'SOLO LECTURA') && await ve(ad, 'Finca La Esperanza'), 'el equipo lo ve en solo lectura');
    await clic(ad.getByRole('button', { name: 'Guardar ajustes' }));
    ok(await ve(ad, 'Solo lectura: no se guardó nada'), 'y el servidor no le deja guardar');
    const X = sql(`select count(*) from puestos_ajustes where business_id = '${N}'`); ok(X === '0', 'no quedó nada');
    await cm.goto(B + `/n/${N}`); await clic(cm.locator(`[data-puesto="${P}"]`).getByRole('button', { name: 'Apartar' }));
    await clic(cm.getByRole('dialog').getByRole('button', { name: 'Agregar', exact: true })); await clic(cm.getByRole('dialog').getByRole('button', { name: 'Apartar', exact: true }));
    await cm.waitForURL(/\/puesto\/apartado\/PU-\d+/);
    const N2 = cm.url().split('/').pop();
    await dm.goto(B + `/panel/${N}/puestos`); await clic(dm.getByRole('button', { name: 'Por el clima' }));
    ok(await espera(() => sql(`select estado || '|' || motivo from puesto_apartados where numero = '${N2}'`) === 'cancelado|clima'), '«Hoy no abrimos» cancela lo de ese día');

    console.log('Super Admin');
    await ad.goto(B + `/admin/negocios/${N}?tab=vende`);
    ok(await ve(ad, 'Finca La Esperanza') && await ve(ad, 'Tomate de la casa') && !(await dice(ad)).includes('Marisol'), 'puestos y productos, sin decir quién apartó');
    await foto(ad, 'admin-d');
    await clic(ad.getByRole('button', { name: 'Ocultar', exact: true }).last());
    await ad.getByRole('textbox').last().fill('Prueba [prd3-puestos-ui]: foto engañosa');
    await clic(ad.getByRole('button', { name: /^(Ocultar|Confirmar|Guardar)/ }).last());
    ok(await espera(() => sql(`select status from puesto_productos where puesto_id = ${P}`) === 'hidden'), 'oculta el producto con motivo');
    ok(await ve(ad, 'Volver a mostrar'), 'y puede volver a mostrarlo');
    await cm.goto(B + `/n/${N}`); ok(await ve(cm, 'Finca La Esperanza') && !(await dice(cm)).includes('Tomate de la casa'), 'ya no sale en la página');
    const am = await nuevo(ADM, true); await am.goto(B + `/admin/negocios/${N}?tab=vende`); ok(await ve(am, 'Finca La Esperanza'), 'teléfono: Super Admin'); await foto(am, 'admin-m');
    ok(!err.length, 'sin errores en el navegador: ' + err.slice(0, 3).join(' | '));
    console.log('\n✓ prd3-puestos-ui');
  } catch (e) { console.log('  ✗', e.message); process.exitCode = 1; }
  finally {
    sql(`update businesses set status = 'suspended' where id = '${N}'`);
    sql(`update feature_flags set enabled = ${flag[0] === 'true'}, scope = '${flag[1]}', cities = '${flag[2]}' where key = 'mercados.puestos'`);
    if (b) await b.close();
  }
})();
