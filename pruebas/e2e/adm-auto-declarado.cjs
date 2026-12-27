// 23 dic (LAUNCH «Auto»; permisos) · Super Admin › Negocio › Ficha: verificar lo que un taller declara (ASE) y quitarle la verificación. Declararlo no lo muestra al cliente;
// el equipo lo verifica con motivo y auditoría, sale en su página y se puede quitar; lo que el negocio no declara no se verifica; quien solo mira no ve el botón y, si repite
// la petición, el servidor la rechaza. Y un servicio con la descripción vacía ('{}') abre su detalle en el panel sin error.
// Patrón de adm-auto-esp.cjs. Lee el estado inicial y lo restaura (la auditoría es de solo inserción).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B, T = 'taller-hermanos-pena', ADM = '5705550199', LECTURA = '5705550693', DUENO = '5705550211', MOT = `Prueba declarado ${Date.now()} [adm-auto-declarado]`;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const ver = () => sql(`select 'ase' = any(filter_values) from businesses where id = '${T}'`) === 't';
const auds = () => sql(`select string_agg(action, ',' order by id) from audit_entries where target_id = '${T}' and action like 'negocio.declarado.%' and reason = '${MOT}'`);
(async () => {
  require('../lib/negocio-nuevo.cjs').equipo(LECTURA);
  const F0 = sql(`select filter_values::text from businesses where id = '${T}'`), C0 = sql(`select coalesce(category_attrs::text, '{}') from businesses where id = '${T}'`);
  const IT = sql(`select id from items where business_id = '${T}' and module = 'svc' and removed_at is null order by id limit 1`), D0 = sql(`select coalesce(descr::text, '') from items where id = ${IT}`);
  sql(`update businesses set filter_values = array_remove(filter_values, 'ase'), category_attrs = jsonb_set(coalesce(category_attrs, '{}'::jsonb), '{declarado}', '{\"ase\": true}'::jsonb) where id = '${T}'`);
  const b = await chromium.launch(); const err = [];
  const nueva = async (w, h) => { const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const confirmar = async (p, boton, cta) => {
    await p.goto(B + `/admin/negocios/${T}?tab=ficha`);
    await p.getByRole('button', { name: boton, exact: true }).first().click();
    await p.getByRole('textbox').last().fill(MOT);
    await p.getByRole('button', { name: cta, exact: true }).last().click();
  };
  try {

    const ad = await nueva(1360, 900); await entrar(ad, ADM);
    let cap = null; ad.on('request', (q) => { if (!cap && q.method() === 'POST' && q.headers()['next-action'] && (q.postData() || '').includes(MOT)) cap = { id: q.headers()['next-action'], body: q.postData(), url: q.url() }; });
    await ad.goto(B + `/admin/negocios/${T}?tab=ficha`);
    ok(await contiene(ad, 'sin verificar. No sale en su página'), 'declarado sin verificar: la ficha del equipo lo dice');
    ok(await contiene(ad, 'Tipos de vehículo que atiende') && await contiene(ad, 'Marcas que atiende'), 'AUT-32: la ficha del equipo dice los tipos y las marcas que atiende');
    const avisos = (k) => Number(sql(`select count(*) from notifications n join business_members m on m.user_id = n.user_id where m.business_id = '${T}' and m.kind = 'owner' and m.status = 'active' and n.tpl = '${k}'`)), a0 = [avisos('biz_dato_ok'), avisos('biz_dato_no')];
    const CTA = await (async () => { await ad.getByRole('button', { name: 'Verificar', exact: true }).first().click(); await ad.getByRole('textbox').last().waitFor(); return 'Confirmar'; })();
    await confirmar(ad, 'Verificar', CTA);
    ok(await espera(() => ver()), 'el equipo lo verifica con motivo');
    ok(auds() === 'negocio.declarado.verificar', 'queda en la auditoría con su motivo');
    await ad.goto(B + `/admin/negocios/${T}?tab=ficha`);
    ok(await contiene(ad, 'Declarado por el negocio y verificado'), 'y la ficha del equipo dice que ya sale en su página');
    // Solo lectura: lo ve sin botón, y repetir la petición del equipo no cambia nada.
    sql(`update businesses set filter_values = array_remove(filter_values, 'ase') where id = '${T}'`);
    const le = await nueva(1360, 900); await entrar(le, LECTURA); await le.goto(B + `/admin/negocios/${T}?tab=ficha`);
    ok(await contiene(le, 'sin verificar. No sale en su página') && (await le.getByRole('button', { name: 'Verificar', exact: true }).count()) === 0, 'lectura: lo ve y no tiene cómo verificarlo');
    ok(!!cap, 'se tomó la petición del equipo para repetirla');
    const repite = (p) => p.evaluate(async (c) => (await fetch(c.url, { method: 'POST', headers: { 'next-action': c.id, 'content-type': 'text/plain;charset=UTF-8', accept: 'text/x-component' }, body: c.body })).text(), cap);
    await repite(le); await new Promise((r) => setTimeout(r, 800));
    ok(!ver() && auds() === 'negocio.declarado.verificar', 'lectura: el servidor rechaza la petición repetida');
    // Lo que el negocio no declara no se verifica, ni repitiendo la petición con permiso.
    sql(`update businesses set category_attrs = category_attrs - 'declarado' where id = '${T}'`);
    await repite(ad); await new Promise((r) => setTimeout(r, 800));
    ok(!ver() && auds() === 'negocio.declarado.verificar', 'lo que el negocio no declara no se puede verificar');
    // Ya no lo declara pero sigue verificado: se ve y se quita.
    sql(`update businesses set filter_values = array_append(filter_values, 'ase') where id = '${T}'`);
    await ad.goto(B + `/admin/negocios/${T}?tab=ficha`);
    ok(await contiene(ad, 'hoy el negocio no lo declara'), 'verificado y sin declarar: la ficha del equipo lo dice');
    const fila = ad.locator('div').filter({ hasText: 'hoy el negocio no lo declara' }).filter({ has: ad.getByRole('button', { name: 'Quitar', exact: true }) }).last();
    await fila.getByRole('button', { name: 'Quitar', exact: true }).last().click();
    await ad.getByRole('textbox').last().fill(MOT); await ad.getByRole('button', { name: CTA, exact: true }).last().click();
    ok(await espera(() => !ver()) && auds() === 'negocio.declarado.verificar,negocio.declarado.quitar', 'el equipo quita la verificación, con su auditoría');
    // AUT-70 · El dueño recibe su aviso al verificar y al quitar, sin el motivo interno; las peticiones rechazadas de arriba no avisaron.
    ok(await espera(() => avisos('biz_dato_ok') === a0[0] + 1 && avisos('biz_dato_no') === a0[1] + 1), 'el dueño recibe un aviso al verificar y otro al quitar');
    ok(sql(`select count(*) from notifications where tpl in ('biz_dato_ok','biz_dato_no') and (body like '%{%' or body like '%${MOT}%')`) === '0', 'el aviso sale completo y sin el motivo interno');
    // El detalle de un servicio con la descripción vacía.
    sql(`update items set descr = '{}'::jsonb where id = ${IT}`);
    const n = sql(`select name->>'es' from items where id = ${IT}`);
    const du = await nueva(1440, 900); await entrar(du, DUENO); await du.goto(B + `/panel/${T}/vendes/servicios`, { timeout: 150000 });
    await du.getByText(n, { exact: true }).first().click();
    ok(await contiene(du, 'ASÍ LO VE EL CLIENTE', 20000), 'un servicio con la descripción vacía abre su detalle en el panel');
    if (err.length) throw new Error('errores de página: ' + err.join(' | '));
    console.log('adm-auto-declarado OK');
  } finally {
    sql(`update items set descr = ${D0 ? `'${D0.replace(/'/g, "''")}'::jsonb` : 'null'} where id = ${IT}`);
    sql(`update businesses set filter_values = '${F0}'::text[], category_attrs = '${C0.replace(/'/g, "''")}'::jsonb where id = '${T}'`);
    await b.close();
  }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
