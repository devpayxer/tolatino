// 23 dic (Br-2) · «Creo que me discriminaron» en el navegador: el botón en el pie de la propiedad, lo del gobierno sin cuenta, lo escrito que espera mientras entras, el caso privado, y que
// el negocio no lo ve; y Catálogo › Reglas de vivienda. Uso: node pruebas/e2e/br2-discriminacion.cjs (con la app servida). Nada se borra: el caso se cierra al terminar.
const ENT = require('../lib/entorno.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B, OUT = ENT.S + '/cap/', NEG = 'rentas-hazleton-latino', VEC = '5705550122', STAFF = '5705550199', MIO = 'Prueba br2d: me dijeron que con niños no.';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); if (!a.codigoPrueba) throw new Error('no llegó el código de ' + tel + ' (¿otra prueba lo pidió hace un momento?): ' + JSON.stringify(a)); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const texto = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
const tocar = async (l) => (await hidratado(l.first())).click();
const ancho = async (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const MIS = `select s.id from support_messages m join support_cases s on s.id = m.case_id where m.body = '${MIO}'`;
const cerrar = () => sql(`update support_cases set status = 'resolved', resolved_at = now(), resolved_by = 'staff' where id in (${MIS}) and status not in ('resolved', 'merged');
  update queue_items set status = 'decided', decision = 'revisado', reason = 'Prueba br2d', decided_at = now() where queue = 'vivienda' and subject_kind = 'business' and subject_id = '${NEG}' and status = 'open';`);
(async () => {
  cerrar();
  const item = sql(`select id from items where business_id = '${NEG}' and svc_kind = 'renta' and sell and status = 'live' and removed_at is null order by id limit 1`);
  const br = await chromium.launch();
  const vecino = async () => {
    const cx = await br.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-US' }), p = await cx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto(`${B}/n/${NEG}?item=${item}`);
    const boton = p.locator(`a[href="/soporte/discriminacion?negocio=${NEG}&item=${item}"]`); await boton.waitFor(); await boton.scrollIntoViewIfNeeded();
    await p.screenshot({ path: OUT + 'br2d-pie-tel.png' }); await tocar(boton); await p.waitForURL('**/soporte/discriminacion**');
    await p.getByText('Creo que me discriminaron').first().waitFor(); let t = await texto(p);
    ok(/1-800-669-9777/.test(t) && /hud\.gov/.test(t) && /un año desde que pasó/.test(t), 'sin cuenta se lee cómo quejarse ante el gobierno');
    ok(/El negocio no se entera/.test(t) && await ancho(p), 'dice que el negocio no se entera, y nada se sale de lado');
    await p.screenshot({ path: OUT + 'br2d-tel.png', fullPage: true });
    await (await hidratado(p.locator('textarea').first())).fill(MIO); await tocar(p.getByText('Entrar y enviar', { exact: true })); await p.waitForURL('**/entrar**');
    await entrar(p, VEC); await p.goto(`${B}/soporte/discriminacion?negocio=${NEG}&item=${item}`);
    await p.waitForFunction((x) => document.querySelector('textarea')?.value === x, MIO); ok(true, 'lo escrito lo esperaba después de entrar');
    const ultimo = sql('select coalesce(max(id), 0) from notifications'); // lo que otra prueba mandó antes no cuenta
    await tocar(p.getByText('Enviar', { exact: true })); await p.getByText('Recibimos tu reporte').first().waitFor();
    const r = sql(`select s.number || '|' || s.topic || '|' || s.priority || '|' || coalesce(s.business_id, 'nadie') || '|' || h.business_id || '|' || h.item_id from housing_reports h join support_cases s on s.id = h.case_id where s.id in (${MIS}) order by s.id desc limit 1`).split('|');
    ok(r[1] === 'seguridad' && r[2] === 'alta' && r[3] === 'nadie' && r[4] === NEG && r[5] === item, 'el caso es de la persona, de prioridad alta, con la propiedad anotada aparte');
    ok((await texto(p)).includes(r[0]), 'y ve su número'); await p.screenshot({ path: OUT + 'br2d-listo-tel.png' });
    ok(sql(`select vivienda_retenida('${NEG}', (select user_id from support_cases where number = '${r[0]}'))`) === 't', 'con el reporte abierto, lo de esa operación se retiene');
    const suyos = sql(`select count(*) from notifications n join business_members m on m.user_id = n.user_id where m.business_id = '${NEG}' and n.id > ${ultimo}`);
    ok(suyos === '0', 'a la gente del negocio no le llegó nada');
    ok(!errs.length, 'vecino: sin errores (' + errs.map((e) => e.slice(0, 140)).join(' · ') + ')'); await cx.close(); return r[0];
  };
  const equipo = async () => {
    const cx = await br.newContext({ viewport: { width: 1360, height: 900 }, locale: 'es-US' }), p = await cx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    await entrar(p, STAFF);
    for (const [n, vp] of [['pc', { width: 1360, height: 900 }], ['tel', { width: 390, height: 844 }]]) {
      await p.setViewportSize(vp); await p.goto(`${B}/admin/catalogo?tab=reglasviv`); await p.getByText('Vivienda para mayores').first().waitFor(); const t = await texto(p);
      ok(/Tiene tope: 2 meses de renta/.test(t) && /Se admite desde los 62 años/.test(t) && /orden de un juez/.test(t), `${n}: las reglas de Pennsylvania se leen con su número`);
      ok(await ancho(p), `${n}: nada se sale de lado`); await p.screenshot({ path: OUT + `br2d-reglas-${n}.png`, fullPage: true });
    }
    const n0 = sql(`select count(*) from housing_rules`);
    await tocar(p.getByText('Agregar un estado', { exact: true }));
    await p.getByText('ESTADO (DOS LETRAS)').waitFor(); await p.screenshot({ path: OUT + 'br2d-regla-nueva-tel.png', fullPage: true });
    ok(sql(`select count(*) from housing_rules`) === n0, 'abrir el formulario no guarda nada');
    ok(!errs.length, 'equipo: sin errores (' + errs.map((e) => e.slice(0, 140)).join(' · ') + ')');
    return p;
  };
  try {
    const [num, p] = await Promise.all([vecino(), equipo()]);
    const caso = sql(`select id from queue_items where queue = 'vivienda' and subject_kind = 'business' and subject_id = '${NEG}' and status = 'open'`); ok(caso, 'se abrió el caso del negocio en Vivienda justa');
    await p.goto(`${B}/admin/colas?cola=vivienda&caso=${caso}`); await p.getByText('REPORTES DE DISCRIMINACIÓN').first().waitFor(); const t = await texto(p);
    ok(t.includes(num) && /no sabe que lo reportaron/.test(t) && !t.includes('br2d'), 'el equipo ve el número y la propiedad, no lo que escribió la persona');
    await p.screenshot({ path: OUT + 'br2d-cola-tel.png', fullPage: true });
    console.log('OK br2-discriminacion');
  } finally { await br.close(); cerrar(); }
})().catch((e) => { console.error(e); process.exit(1); });
