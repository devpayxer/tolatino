// QA2 · Panel › Clientes › Pedidos: un pedido entregado hace días decía solo «Entregado 8:19 PM» (sin el día): parecía de hoy, y si la hora era más
// tarde que la de ahora, parecía del futuro. Ahora dice «hace N días · hora» (o «ayer hora»); el de hoy sigue con solo la hora. Solo lee.
// Se toma el pedido entregado más reciente que tenga ya 2 o más días (de la semilla: 1098–1104); otras pruebas dejan pedidos nuevos y lo viejo baja en la lista.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = ENT.B, BIZ = 'sabor-dominicano';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
(async () => {
  const NUM = sql(`select o.number from operations o where o.business_id = '${BIZ}' and o.status = 'done' and o.number ~ '^[0-9]+$' and o.done_at < now() - interval '50 hours' order by o.done_at desc limit 1`);
  const dias = Number(sql(`select ((now() at time zone c.timezone)::date - (o.done_at at time zone c.timezone)::date) from operations o join cities c on c.id = o.city_id where o.number = '${NUM}' and o.business_id = '${BIZ}'`));
  ok(dias >= 2, `precondición: el pedido #${NUM} se entregó hace ${dias} días`);
  const b = await chromium.launch();
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'm'], [{ width: 1280, height: 800 }, 'd']]) {
    const c = await b.newContext({ viewport: vp, isMobile: tag === 'm' }); const p = await c.newPage();
    await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+15705550133'`);
    const a = await api(p, '/api/cuenta/codigo', { telefono: '5705550133' }); await api(p, '/api/cuenta/verificar', { telefono: '5705550133', codigo: a.codigoPrueba });
    await p.goto(B + `/panel/${BIZ}/clientes`); await p.getByText(`Pedido #${NUM}`).first().waitFor();
    const t = (await p.getByText(`Pedido #${NUM}`).first().locator('xpath=..').innerText()).replace(/\n/g, ' ');
    ok(new RegExp(`Entregado hace ${dias} días · \\d{1,2}:\\d{2} [AP]M`).test(t), `${tag} · #${NUM} dice el día: «${t}»`);
    await c.close();
  }
  await b.close();
  console.log(`\n${n} comprobaciones`);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
