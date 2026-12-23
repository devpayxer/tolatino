// 23 dic (Hogar H-1a, S6 y P2) · En pantalla, sobre la app construida:
//   A. Las siete subcategorías de Hogar que exigen foto y venden a precio cerrado la piden en el primer paso (antes la pantalla no decía nada y el servidor rechazaba la reserva sin salida).
//   B. «¿Cuánto mide?» y «¿Cuántas horas?»: la cuenta, el mínimo del negocio y «No sé la medida», en teléfono y en computadora (deja sus capturas).
// Crea sus servicios en plomeria-rodriguez y los quita al final. Uso: node pruebas/e2e/hogar-foto-medida-ui.cjs   (base y app arriba).
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B, OUT = ENT.S + '/cap/', H = 'plomeria-rodriguez';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
let bien = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); bien++; console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const texto = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
const dice = async (p, re, m) => { for (let i = 0; i < 40; i++) { if (re.test(await texto(p))) return ok(true, m); await p.waitForTimeout(250); } throw new Error(`ASSERT ${m} · ${(await texto(p)).slice(0, 700)}`); };

const creados = [];
const svc = (n, k, c, a, sub) => { const id = sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, svc_opts, sell, status, subcategory_id) values ('${H}', 'svc', '{"es":"${n}","en":"${n}"}', ${c}, '${k}', 60, '${JSON.stringify(a)}', '[]', true, 'live', ${sub ? `'${sub}'` : 'null'}) returning id`); creados.push(id); return id; };
const antes = sql(`select array_to_string(subcategory_ids, ',') from businesses where id = '${H}'`);
const encendida = sql(`select catalog_on from categories where id = 'NEG-HOGAR'`) === 't'; // apagada, el perfil no pide nada (H2)
let hecho = false;
const volver = () => { if (hecho) return; hecho = true; sql(`update categories set catalog_on = ${encendida} where id = 'NEG-HOGAR'; update businesses set subcategory_ids = string_to_array('${antes}', ',') where id = '${H}'; ${creados.length ? `update items set removed_at = now(), sell = false, subcategory_id = null where id in (${creados.join(',')});` : ''}`); };
process.on('exit', volver); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(130));

(async () => {
  const b = await chromium.launch(), err = [];
  try {
    const siete = sql(`select subcategory_id || '|' || (select x from unnest(kinds) x where x in ('fijo', 'area', 'hora') order by array_position(array['fijo', 'area', 'hora'], x) limit 1) from subcategory_profiles where subcategory_id like 'NEG-HOGAR-%' and ask->>'fotos' = 'req' and kinds && array['fijo', 'area', 'hora'] order by 1`).split('\n').map((x) => x.split('|'));
    ok(siete.length === 7, `siete subcategorías exigen foto y venden a precio cerrado (${siete.length})`);
    sql(`update businesses set subcategory_ids = subcategory_ids || array[${siete.map(([s]) => `'${s}'`).join(',')}] where id = '${H}'`);
    sql(`update categories set catalog_on = true where id = 'NEG-HOGAR'`);
    const abrir = async (o) => { const p = await (await b.newContext(o)).newPage(); p.on('pageerror', (e) => err.push(e.message)); await entrar(p, '5705550122'); return p; };
    const TEL = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, PC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };

    console.log('A · La foto que exige el servicio');
    const t = await abrir(TEL);
    for (const [s, k] of siete) { await t.goto(`${B}/n/${H}/visita?s=${svc(`Foto ${s.slice(-2)}`, k, 12000, {}, s)}`); await dice(t, /FOTOS · AL MENOS UNA/, `${s} (${k}): pide la foto en el primer paso`); }
    await t.goto(`${B}/n/${H}/visita?s=${svc('Sin foto', 'fijo', 12000, {}, null)}`); await dice(t, /¿Dónde es\?|TU CASA|Tu casa/i, 'un servicio que no la exige abre igual'); ok(!/AL MENOS UNA/.test(await texto(t)), 'y no la pide');

    console.log('B · Por medida y por hora');
    const piso = svc('Instalar piso laminado', 'area', 900, { u: 'pie2', min: 60000 }), hora = svc('Arreglos de la casa', 'hora', 8500, { mh: 2 });
    for (const [n, o] of [['tel', TEL], ['pc', PC]]) {
      const p = n === 'tel' ? t : await abrir(o), foto = async (x) => { await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}hogar-1a-${x}-${n}.png` }); };
      await p.goto(`${B}/n/${H}/visita?s=${piso}`); await dice(p, /CUÁNTO MIDE/i, `${n}: pregunta cuánto mide`); await dice(p, n === 'tel' ? /DESDE \$600/ : /Desde \$600/, `${n}: sin medida, el precio dice «Desde»`); await foto('medida-vacia');
      const campo = p.locator('input[inputmode="numeric"]:visible').first();
      await campo.fill('500'); await dice(p, /\$4,500/, `${n}: 500 pie² a $9 son $4,500`); await foto('medida');
      await campo.fill('20'); await dice(p, /m[ií]nimo[^$]*\$600/i, `${n}: 20 pie² cobra el mínimo de $600 y lo dice`); await foto('medida-minimo');
      await p.getByText('No sé la medida', { exact: true }).filter({ visible: true }).first().click(); await dice(p, /\$600/, `${n}: «No sé la medida» reserva con el mínimo`); await foto('medida-nose');
      await p.goto(`${B}/n/${H}/visita?s=${hora}`); await dice(p, /CUÁNTAS HORAS/i, `${n}: pregunta cuántas horas`); await dice(p, /\$170/, `${n}: parte de su mínimo de 2 horas ($170)`);
      await p.getByRole('button', { name: 'Uno más' }).filter({ visible: true }).first().click(); await dice(p, /\$255/, `${n}: 3 horas son $255`); await foto('horas');
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n}: nada se sale de la pantalla`);
    }
    ok(!err.length, `sin errores de página ${err.join(' | ').slice(0, 200)}`);
  } finally { await b.close(); }
  console.log(`hogar-foto-medida-ui: ${bien} comprobaciones ✓`); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
