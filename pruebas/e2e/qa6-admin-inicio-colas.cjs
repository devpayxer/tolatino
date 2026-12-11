// QA6 · Super Admin (exploratoria como persona). Dos fallos reales:
//   1. Inicio del Super Admin en inglés: todo el texto del Inicio (tarjetas, «últimas acciones», subtítulo, saludo) salía en español.
//      El subtítulo decía «servidor de pruebas» también en producción: ahora depende del entorno.
//   2. Colas: un caso de Soporte SIN negocio salía con una pastilla vacía a la derecha (sin nombre ni inicial); ahora sale quien lo abrió.
// Uso: node pruebas/e2e/qa6-admin-inicio-colas.cjs   (con el servidor sirviendo; por defecto el de PRUEBAS_URL)
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
(async () => {
  const t0 = Date.now(); const b = await chromium.launch(); const err = [];
  for (const [ancho, alto] of [[1280, 800], [390, 844]]) {
    const ctx = await b.newContext({ viewport: { width: ancho, height: alto } }); const p = await ctx.newPage(); p.on('pageerror', (e) => err.push(e.message));
    await entrar(p, '5705550199');
    await ctx.addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
    await p.goto(B + '/admin'); await p.getByText('SUPER ADMIN · HOME').first().waitFor({ timeout: 20000 });
    const en = await p.locator('body').innerText();
    ok(/Hi, Ana/.test(en), `${ancho}: el saludo del Inicio sale en inglés`);
    for (const es of ['nuevos en 7 días', 'personas activas', 'en la auditoría', 'ÚLTIMAS ACCIONES DEL EQUIPO', 'próximamente', 'Todo lo de aquí sale'])
      ok(!en.includes(es), `${ancho}: el Inicio en inglés no trae «${es}»`);
    ok(/new in 7 days/.test(en) && /active people/.test(en), `${ancho}: las tarjetas dicen «new in 7 days» y «active people»`);
    await ctx.addCookies([{ name: 'tl_lang', value: 'es', url: B }]);
    await p.goto(B + '/admin'); await p.getByText('SUPER ADMIN · INICIO').first().waitFor({ timeout: 20000 });
    const es = await p.locator('body').innerText();
    ok(/Hola, Ana/.test(es) && /nuevos en 7 días/.test(es) && /base real del servidor de pruebas/.test(es), `${ancho}: en español sigue igual (sandbox: «servidor de pruebas»)`);
    // Colas (escritorio: en el teléfono la fila no lleva la pastilla de la derecha): el caso de Soporte sin negocio lleva el nombre de quien lo abrió.
    if (ancho < 1000) { await ctx.close(); continue; }
    const tk = sql(`select sc.number || '|' || u.first_name from queue_items q join support_cases sc on sc.id = q.subject_id::bigint join users u on u.id = sc.user_id where q.queue = 'ticket' and q.subject_kind = 'support_case' and q.status = 'open' and sc.business_id is null order by q.id limit 1`);
    ok(!!tk, 'hay un caso de Soporte abierto sin negocio en la semilla');
    const [num, nombre] = tk.split('|');
    await p.goto(B + '/admin/colas'); await p.getByText(num, { exact: false }).first().waitFor({ timeout: 20000 });
    const fila = await p.getByText(num, { exact: false }).first().locator("xpath=ancestor::*[.//*[contains(normalize-space(.), '" + nombre + "')]][1]").innerText();
    ok(fila.includes(nombre) && fila.includes(num), `${ancho}: la fila de ${num} dice quién la abrió (${nombre})`);
    await ctx.close();
  }
  ok(!err.length, `sin errores en las páginas (${err.join(' | ').slice(0, 300) || 'ninguno'})`);
  console.log(`OK qa6-admin-inicio-colas (${Math.round((Date.now() - t0) / 1000)} s)`); await b.close();
})().catch((e) => { console.error('FALLO', e.message.split('\n').slice(0, 4).join(' | ')); process.exit(1); });
