// Doctores · DO-2 (S9) · Super Admin › Catálogo › Seguros, por estado. El equipo abre un estado con los seguros públicos, agrega una compañía y un plan, y los oculta o los
// muestra; cada cambio lleva motivo y queda en la auditoría; la ficha del consultorio refleja lo que se ve y conserva lo que tenía marcado; un rol de solo lectura no cambia
// nada, tampoco con la petición a mano. Teléfono y computadora, español e inglés. Lo que la prueba crea lo quita al final (la auditoría se queda: solo inserción).
const fs = require('fs');
const { execSync } = require('child_process');
const { chromium } = require('playwright');
const ENT = require('../lib/entorno.cjs');
const B = ENT.B, NEG = 'centro-medico-quisqueya', OUT = (process.env.CAP_DIR || ENT.S + '/cap') + '/'; fs.mkdirSync(OUT, { recursive: true });
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -q -v ON_ERROR_STOP=1 -U tolatino -d tolatino -At`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const idDe = (nombre, archivo) => {
  const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node;
  const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && JSON.stringify(v).includes(archivo));
  if (!e) throw new Error('acción sin id: ' + nombre); return e[0];
};
const accion = async (p, id, args) => {
  const r = await p.evaluate(async ([id, args]) => { const x = await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) }); return x.text(); }, [id, args]);
  const l = r.split('\n').find((x) => /^1:/.test(x));
  try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const ADM = '5705550199', LECTURA = '5705550693', MOT = 'Prueba DO-2 [adm-seguros]', CIA = 'Compania Prueba DO2', PLAN = 'Plan Prueba DO2';

(async () => {
  require('../lib/negocio-nuevo.cjs').equipo(LECTURA);
  if (sql(`select count(*) from insurers where state = 'NJ'`) !== '0') throw new Error('la base ya trae seguros de New Jersey: esta prueba los crea y los quita');
  const antes = sql(`select array_to_string(insurers, ',') from health_settings where business_id = '${NEG}'`), planes0 = sql(`select plans::text from insurers where state = 'PA' and key = 'medicaid'`);
  const n0 = Number(sql(`select count(*) from audit_entries where reason = '${MOT}'`)), aud = () => Number(sql(`select count(*) from audit_entries where reason = '${MOT}'`)) - n0;
  const b = await chromium.launch(), err = []; let vuelve = () => {};
  const nueva = async (w, h) => { const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: w < 500 }); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  try {
    const p = await nueva(1360, 900); await entrar(p, ADM);
    const abre = async (x, boton) => { await x.goto(B + '/admin/catalogo?tab=seg'); await x.getByText(boton).first().waitFor({ timeout: 20000 }); return texto(x); };
    const A = Object.fromEntries(['seguroVisible', 'seguroAgregar', 'segurosPublicos', 'planAgregar', 'planVisible'].map((n) => [n, idDe(n, 'acciones-seguros')]));

    console.log('1 · La pantalla');
    let t = await abre(p, 'Agregar compañía');
    ok(/PÚBLICOS.*Medicaid.*PLANES DE MEDICAID.*PRIVADOS/.test(t), 'Pennsylvania: públicos, planes de Medicaid y privados');
    await p.screenshot({ path: OUT + 'do2-admin-seguros-d.png', fullPage: true });

    console.log('2 · Agregar una compañía');
    let r = await accion(p, A.seguroAgregar, ['PA', CIA, MOT]);
    const KEY = sql(`select key from insurers where state = 'PA' and name->>'es' = '${CIA}'`);
    ok(r?.ok === true && !!KEY && aud() === 1, 'entra en la lista del estado y queda en la auditoría con su motivo');
    t = await abre(p, 'Agregar compañía'); ok(t.includes(CIA) && t.includes('agregó una compañía de seguros') && !/catalogo\.seguro\./.test(t), 'y sale en la pantalla, con el historial en palabras');
    r = await accion(p, A.seguroAgregar, ['PA', CIA.toUpperCase(), MOT]); ok(r?.ok === false, `la misma, con otras mayúsculas, se rechaza (${r?.mensaje})`);
    r = await accion(p, A.seguroAgregar, ['PA', 'Medicaid', MOT]); ok(r?.ok === false, 'una pública no entra como compañía privada');
    r = await accion(p, A.seguroAgregar, ['ZZ', CIA, MOT]); ok(r?.ok === false, 'un estado que no existe se rechaza');
    r = await accion(p, A.seguroAgregar, ['PA', CIA + ' 2', '']); ok(r?.ok === false && sql(`select count(*) from insurers where name->>'es' = '${CIA} 2'`) === '0' && aud() === 1, 'sin motivo no se guarda');

    console.log('3 · La ficha del consultorio');
    sql(`update health_settings set insurers = array_append(insurers, '${KEY}') where business_id = '${NEG}'`);
    const ficha = async () => { await p.goto(B + `/n/${NEG}`); await p.waitForLoadState('networkidle').catch(() => {}); return p.content(); };
    ok((await ficha()).includes(CIA), 'su ficha lo tiene');
    r = await accion(p, A.seguroVisible, ['PA', KEY, false, MOT]);
    ok(r?.ok === true && aud() === 2 && !(await ficha()).includes(CIA), 'oculto: deja de salir en su ficha');
    ok(sql(`select '${KEY}' = any(insurers) from health_settings where business_id = '${NEG}'`) === 't', 'y su marca se conserva');
    r = await accion(p, A.seguroVisible, ['PA', KEY, false, MOT]); ok(r?.ok === false && aud() === 2, 'ocultarlo dos veces no escribe otra vez');
    r = await accion(p, A.seguroVisible, ['PA', KEY, true, MOT]); ok(r?.ok === true && (await ficha()).includes(CIA), 'mostrarlo lo devuelve a su ficha');

    const fee = () => sql(`select category_attrs->'tarjeta'->'fee'->>'es' from businesses where id = '${NEG}'`), fee0 = sql(`select (category_attrs->'tarjeta')::text || '~' || coalesce((category_attrs->'ins')::text, 'null') from businesses where id = '${NEG}'`); vuelve = () => { const [tj, ins] = fee0.split('~'); sql(`update businesses set category_attrs = category_attrs || jsonb_build_object('tarjeta', '${tj.replace(/'/g, "''")}'::jsonb, 'ins', '${ins}'::jsonb) where id = '${NEG}'`); };
    sql(`update health_settings set insurers = array['${KEY}'] where business_id = '${NEG}'`); // solo este consultorio la tiene: no se toca la tarjeta de ningún otro
    r = await accion(p, A.seguroVisible, ['PA', KEY, false, MOT]); const sinC = fee(); r = await accion(p, A.seguroVisible, ['PA', KEY, true, MOT]);
    ok(/^Sin seguro/.test(sinC) && /^Seguros privados/.test(fee()), `la tarjeta de Buscar también lo quita y lo devuelve («${sinC}» → «${fee()}»)`);

    console.log('4 · Un estado nuevo y los planes');
    r = await accion(p, A.segurosPublicos, ['NJ', MOT]);
    ok(r?.ok === true && sql(`select string_agg(key, ',' order by key) from insurers where state = 'NJ'`) === 'chip,medicaid,medicare' && sql(`select plans::text from insurers where state = 'NJ' and key = 'medicaid'`) === '[]', 'New Jersey abre con los tres públicos y sin planes copiados de otro estado');
    r = await accion(p, A.segurosPublicos, ['NJ', MOT]); ok(r?.ok === false, 'no se abre dos veces');
    r = await accion(p, A.seguroAgregar, ['NJ', CIA, MOT]); ok(r?.ok === true && sql(`select key from insurers where state = 'NJ' and kind = 'priv'`) === KEY, 'la misma compañía en otro estado usa la misma clave');
    r = await accion(p, A.planAgregar, ['PA', 'medicaid', PLAN, MOT]);
    const PK = sql(`select x->>'key' from insurers, jsonb_array_elements(plans) x where state = 'PA' and key = 'medicaid' and x->'name'->>'es' = '${PLAN}'`);
    ok(r?.ok === true && !!PK, 'un plan de Medicaid entra');
    r = await accion(p, A.planVisible, ['PA', 'medicaid', PK, false, MOT]);
    ok(r?.ok === true && sql(`select x->>'hidden' from insurers, jsonb_array_elements(plans) x where state = 'PA' and key = 'medicaid' and x->>'key' = '${PK}'`) === 'true', 'y se oculta sin borrarse');

    console.log('5 · Solo lectura');
    const l = await nueva(1360, 900); await entrar(l, LECTURA); await l.goto(B + '/admin/catalogo?tab=seg'); await l.waitForLoadState('networkidle').catch(() => {});
    const foto = () => sql(`select md5(string_agg(i::text, '|' order by state, key)) from insurers i`), f0 = foto(), a0 = aud(), rs = [];
    for (const [n, a] of [['seguroVisible', ['PA', KEY, false, MOT]], ['seguroAgregar', ['PA', 'Otra Prueba DO2', MOT]], ['segurosPublicos', ['NY', MOT]], ['planAgregar', ['PA', 'medicaid', 'Otro Plan DO2', MOT]], ['planVisible', ['PA', 'medicaid', PK, true, MOT]]]) rs.push(await accion(l, A[n], a));
    ok(rs.every((x) => x && x.ok === false) && foto() === f0 && aud() === a0, 'las cinco acciones, pedidas a mano, se rechazan y nada cambia');

    console.log('6 · Teléfono e inglés');
    const m = await nueva(393, 852); await entrar(m, ADM);
    await m.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
    t = await abre(m, 'Add company');
    ok(/PUBLIC/.test(t) && !/Agregar compañía|consultorio lo acepta|consultorios lo aceptan/.test(t) && await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'en inglés entera y sin desbordar en el teléfono');
    await m.screenshot({ path: OUT + 'do2-admin-seguros-en-m.png', fullPage: true });
    ok(!err.length, `sin errores en el navegador${err.length ? ': ' + err[0] : ''}`);
    console.log('OK adm-seguros');
  } finally {
    vuelve();
    sql(`update health_settings set insurers = string_to_array('${antes}', ',') where business_id = '${NEG}'`);
    sql(`delete from insurers where state = 'NJ' or name->>'es' = '${CIA}'`); // solo las filas que puso esta prueba (New Jersey estaba vacío al empezar)
    sql(`update insurers set plans = '${planes0.replace(/'/g, "''")}'::jsonb where state = 'PA' and key = 'medicaid'`);
    await b.close();
  }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
