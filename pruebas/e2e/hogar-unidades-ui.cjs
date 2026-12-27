// Hogar H-2, pieza 3 (docs/diseno/plan/hogar-2.md) · Las unidades en pantalla, sobre la app construida, en teléfono (390) y computadora (1440), en español e inglés:
//   A. El editor del panel: «Por medida» no trae unidad puesta, la pide para guardar, y «cuadro» se explica como 100 pies cuadrados.
//   B. La pantalla de medir del cliente: la pregunta, la explicación, la cuenta y el mínimo.  C. «Reservar otra vez» con otra unidad no trae el número de antes.
//   D. La ficha, la cita del cliente y la del panel dicen la misma unidad.
// Crea sus servicios y su cita en plomeria-rodriguez y los quita al final. Capturas en $PRUEBAS_CAPTURAS (por defecto, las de la corrida).
// Uso: node pruebas/e2e/hogar-unidades-ui.cjs   (base y app arriba).
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B, OUT = (process.env.PRUEBAS_CAPTURAS || ENT.S + '/cap') + '/', H = 'plomeria-rodriguez'; require('fs').mkdirSync(OUT, { recursive: true });
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
let bien = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); bien++; console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const texto = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
const dice = async (p, re, m) => { for (let i = 0; i < 40; i++) { if (re.test(await texto(p))) return ok(true, m); await p.waitForTimeout(250); } throw new Error(`ASSERT ${m} · ${(await texto(p)).slice(0, 900)}`); };
const vis = (l) => l.filter({ visible: true }).first();

const creados = [], NOM = `Techo U${Date.now() % 100000}`; let op = null, hecho = false;
const svc = (n, c, a) => { const id = sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, svc_opts, sell, status) values ('${H}', 'svc', '{"es":"${n}","en":"${n}"}', ${c}, 'area', 60, '${JSON.stringify(a)}', '[]', true, 'live') returning id`); creados.push(id); return id; };
const volver = () => { if (hecho) return; hecho = true; if (op) sql(`update operations set status = 'cancelled' where id = ${op}`); sql(`update items set removed_at = now(), sell = false where business_id = '${H}' and removed_at is null and (id in (${creados.join(',') || 0}) or name->>'es' like '${NOM}%')`); };
process.on('exit', volver); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(130));

(async () => {
  const b = await chromium.launch(), err = [];
  try {
    const TEL = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }, PC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
    const abrir = async (o, tel, en) => { const c = await b.newContext(o); if (en) await c.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); await entrar(p, tel); if (en) await c.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); return p; };
    const LADOS = [['tel', TEL], ['pc', PC]], cabe = async (p, m) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${m}: nada se sale de la pantalla`);

    console.log('A · El editor del panel pide la unidad');
    for (const [n, o] of LADOS) for (const en of [false, true]) {
      const E = (a, z) => (en ? z : a), t = `${n}-${E('es', 'en')}`, p = await abrir(o, '5705550222', en), foto = async (x) => { await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}editor-${x}-${t}.png` }); };
      await p.goto(`${B}/panel/${H}/vendes/servicios?det=of:new`); await vis(p.getByText(E('Nuevo servicio', 'New service'))).waitFor();
      const campo = (k) => vis(p.getByLabel(k, { exact: true }));
      await campo(E('NOMBRE', 'NAME')).fill(`${NOM} ${t}`);
      await vis(p.getByText(E('Por medida', 'By size'), { exact: true })).click();
      await dice(p, E(/Para guardar falta:[^.]*la unidad/, /To save, add:[^.]*the unit/), `${t}: sin unidad puesta, la pide para guardar`);
      const cuadro = vis(p.getByText(E('cuadro', 'square'), { exact: true })); await cuadro.evaluate((e) => e.scrollIntoView({ block: 'center' })); await foto('sin-unidad');
      await cuadro.click(); await dice(p, E(/PRECIO POR CUADRO/, /PRICE PER SQUARE/), `${t}: el precio es por cuadro`); await dice(p, E(/100 pies cuadrados/, /100 square feet/), `${t}: y dice que son 100 pies cuadrados`);
      await campo(E('PRECIO POR CUADRO', 'PRICE PER SQUARE')).fill('450'); await dice(p, E(/\$450\/cuadro/, /\$450\/square/), `${t}: así lo ve el cliente`);
      await vis(p.getByText(E('cuadro', 'square'), { exact: true })).evaluate((e) => e.scrollIntoView({ block: 'center' })); await foto('cuadro'); await cabe(p, t);
      if (!en && n === 'tel') {
        await vis(p.getByRole('button', { name: 'Agregar', exact: true })).click(); let g = ''; for (let i = 0; i < 40 && !g; i++) { g = sql(`select svc_attrs->>'u' || '|' || price_cents from items where business_id = '${H}' and removed_at is null and name->>'es' = '${NOM} ${t}'`); await p.waitForTimeout(250); }
        ok(g === 'cuadro|45000', `se guarda: $450 por cuadro (${g})`);
      }
      await p.context().close();
    }

    console.log('B · El cliente mide');
    const U = { cuadro: svc(`${NOM} cuadro`, 45000, { u: 'cuadro', min: 90000 }), yarda: svc(`${NOM} mulch`, 9500, { u: 'yarda' }), pie: svc(`${NOM} canaleta`, 1200, { u: 'pie', min: 30000 }), punto: svc(`${NOM} luces`, 14500, { u: 'punto' }) };
    const VE = { cuadro: [20, /\$9,000/, /CUÁNTOS CUADROS DE TECHO/i, /HOW MANY ROOFING SQUARES/i, /1 cuadro = 100 pies cuadrados de techo/, /1 square = 100 square feet of roof/], yarda: [6, /\$570/, /CUÁNTAS YARDAS CÚBICAS/i, /HOW MANY CUBIC YARDS/i, /3 pulgadas/, /3 inches/],
      pie: [80, /\$960/, /PIES LINEALES/i, /LINEAR FT/i, /solo el largo/, /length only/], punto: [4, /\$580/, /CUÁNTAS TOMAS O LUCES/i, /HOW MANY OUTLETS OR LIGHTS/i, /1 punto = una toma/, /each outlet, light/] };
    let num = null;
    for (const [n, o] of LADOS) for (const en of [false, true]) {
      const t = `${n}-${en ? 'en' : 'es'}`, p = await abrir(o, '5705550122', en), foto = async (x) => { await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}medir-${x}-${t}.png` }); };
      for (const [u, [x, total, qes, qen, nes, nen]] of Object.entries(VE)) {
        await p.goto(`${B}/n/${H}/visita?s=${U[u]}`); await dice(p, en ? qen : qes, `${t}: la pregunta de ${u}`); await dice(p, en ? nen : nes, `${t}: y su explicación`);
        await vis(p.locator('[data-mide]')).fill(String(x)); await dice(p, total, `${t}: ${x} dan ${String(total).slice(2, -1)}`); await foto(u);
      }
      await cabe(p, t);
      if (n === 'tel' && !en) {
        console.log('C · Reservar otra vez');
        const valor = async (x) => { await p.goto(`${B}/n/${H}/visita?s=${U.yarda}&${x}`); await vis(p.locator('[data-mide]')).waitFor(); return vis(p.locator('[data-mide]')).inputValue(); };
        ok((await valor('n=5&u=yarda')) === '5' && (await valor('n=500&u=pie2')) === '' && (await valor('n=500')) === '', 'con la misma unidad trae el número; si el negocio la cambió, o no se sabe, se pregunta de nuevo');
        console.log('D · La misma unidad en la ficha, la cita y el panel');
        await p.goto(`${B}/n/${H}`); await dice(p, /\$450\/cuadro/, 'la ficha: $450/cuadro');
        const r = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, pay_mode, sent_at, answered_at, confirmed_at, client_key, is_test)
          select 'C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', '${H}', u.id, 'confirmed', (current_date + 2 + time '10:00') at time zone 'America/New_York', 120, 0, jsonb_build_object('rubro', 'hogar', 'svc', i.name, 'svcId', i.id::text, 'k', 'area', 'n', 20, 'u', 'cuadro', 'opts', '[]'::jsonb, 'adds', '[]'::jsonb, 'sms', false, 'win', 720), 900000, 900000, 'local', now(), now(), now(), gen_random_uuid(), true
          from users u, items i where u.phone = '+15705550122' and i.id = ${U.cuadro} returning id || '|' || number`).split('\n')[0]; [op, num] = r.split('|');
        sql(`insert into operation_events (operation_id, kind, actor) values (${op}, 'sent', 'user'), (${op}, 'confirmed', 'business')`);
        await p.goto(`${B}/cita/${num}`); await dice(p, /20 cuadros de techo \(2,000 pie²\)/, 'la cita del cliente: 20 cuadros de techo (2,000 pie²)'); await foto('cita');
        const d = await abrir(PC, '5705550222', false); await d.goto(`${B}/panel/${H}/hoy?det=cita:${num}`); await dice(d, /20 cuadros de techo \(2,000 pie²\)/, 'el panel dice lo mismo'); await d.waitForTimeout(400); await d.screenshot({ path: `${OUT}panel-cita-pc-es.png` }); await d.context().close();
      }
      await p.context().close();
    }
    ok(!err.length, `sin errores de página ${err.join(' | ').slice(0, 200)}`);
  } finally { await b.close(); }
  console.log(`hogar-unidades-ui: ${bien} comprobaciones ✓`); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
