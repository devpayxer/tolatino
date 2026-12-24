// Hogar H-2, pieza 4 (docs/diseno/plan/hogar-2.md) · Las opciones con precio en pantalla, sobre la app construida, en teléfono (390) y computadora (1440), en español e inglés:
//   A. El editor del panel: «por pie²» en el precio de la opción, el total de ejemplo, y no se guarda sin decir el precio de cada una; ya no dice «escríbenos».
//   B. Un sugerido sin precio dice «Pon tu precio» y que todavía no sale, nunca «Gratis», y ofrece sus opciones sin precio.  C. La hoja del cliente y su total.
//   D. «Lo que elegiste en este servicio cambió»: el negocio cambia la opción con la reserva a medias; no se crea la cita y la pantalla enseña lo de ahora.
//   E. En un presupuesto las opciones no llevan precio.  F. «Tus licencias» de una mudanza dice la verdad de la licencia declarada.
// Crea sus servicios en plomeria-rodriguez y los quita al final. Capturas en $PRUEBAS_CAPTURAS (por defecto, las de la corrida).
// Uso: node pruebas/e2e/hogar-opciones-ui.cjs   (base y app arriba).
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B, OUT = (process.env.PRUEBAS_CAPTURAS || ENT.S + '/cap') + '/', H = 'plomeria-rodriguez'; require('fs').mkdirSync(OUT, { recursive: true });
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
let bien = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); bien++; console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const texto = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
const dice = async (p, re, m) => { for (let i = 0; i < 40; i++) { if (re.test(await texto(p))) return ok(true, m); await p.waitForTimeout(250); } throw new Error(`ASSERT ${m} · ${(await texto(p)).slice(0, 1500)}`); };
const vis = (l) => l.filter({ visible: true }).first();

const creados = [], NOM = `Piso O${Date.now() % 100000}`; let hecho = false, quitar = '';
const PISO = [{ t: { es: 'Material', en: 'Material' }, o: [{ n: { es: 'Laminado', en: 'Laminate' }, p: 0, m: 0 }, { n: { es: 'Roble', en: 'Oak' }, p: 150, m: 60 }, { n: { es: 'Sin subsuelo', en: 'No subfloor' }, p: -50, m: 0 }] }];
const svc = (n, k, c, a, o, tpl) => { const id = sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, svc_opts, sell, status, section_id, subcategory_id, template_id) values ('${H}', 'svc', '{"es":"${n}","en":"${n}"}', ${c}, '${k}', 60, '${JSON.stringify(a)}', '${JSON.stringify(o)}', ${c > 0}, 'live', (select id from item_sections where business_id = '${H}' and module = 'svc' and removed_at is null order by sort, id limit 1), ${tpl ? `(select subcategory_id from service_templates where id = ${tpl})` : 'null'}, ${tpl ?? 'null'}) returning id`); creados.push(id); return id; };
const ESTABA = sql(`select catalog_on from categories where id = 'NEG-HOGAR'`) === 't'; // los sugeridos salen con la categoría encendida: se enciende y se deja como estaba
const volver = () => { if (hecho) return; hecho = true; if (quitar) sql(quitar); sql(`update categories set catalog_on = ${ESTABA} where id = 'NEG-HOGAR'; update operations set status = 'cancelled' where business_id = '${H}' and details->>'svcId' in (${creados.map((x) => `'${x}'`).join(',') || "''"}); update items set removed_at = now(), sell = false, template_id = null, subcategory_id = null where business_id = '${H}' and removed_at is null and (id in (${creados.join(',') || 0}) or name->>'es' like '${NOM}%')`); };
process.on('exit', volver); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(130));

(async () => {
  const b = await chromium.launch(), err = [];
  try {
    const TEL = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }, PC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
    const abrir = async (o, tel, en) => { const c = await b.newContext(o); if (en) await c.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); await entrar(p, tel); if (en) await c.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); return p; };
    const LADOS = [['tel', TEL], ['pc', PC]], cabe = async (p, m) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${m}: nada se sale de la pantalla`);
    sql(`update categories set catalog_on = true where id = 'NEG-HOGAR'`);
    const tpl = sql(`select t.id from service_templates t where t.subcategory_id = 'NEG-HOGAR-04' and t.key = 'cambio_de_calentador_con_tanque' limit 1`), sug = svc(`${NOM} calentador`, 'fijo', 0, {}, [], tpl), piso = svc(`${NOM} madera`, 'area', 300, { u: 'pie2', min: 15000 }, PISO);

    for (const [n, o] of LADOS) for (const en of [false, true]) {
      const E = (a, z) => (en ? z : a), t = `${n}-${E('es', 'en')}`, p = await abrir(o, '5705550222', en), foto = async (x) => { await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}opc-${x}-${t}.png` }); };
      const campo = (k) => p.getByLabel(k, { exact: true }).filter({ visible: true }), centro = async (l) => l.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      console.log(`A · El editor (${t})`);
      await p.goto(`${B}/panel/${H}/vendes/servicios?det=of:${piso}`); await dice(p, E(/CAMBIA EL PRECIO · POR PIE²/, /PRICE CHANGE · PER SQ FT/), `${t}: el precio de la opción dice por qué unidad`);
      ok(!/escríbenos|write to us/i.test(await texto(p)), `${t}: ya no dice «escríbenos»`);
      await dice(p, E(/Por ejemplo, 200 pie² con «Roble»: 200 × \(\$3 \+ \$1\.50\) = \$900\./, /For example, 200 sq ft with “Roble”: 200 × \(\$3 \+ \$1\.50\) = \$900\./), `${t}: y un total de ejemplo`);
      const suma = campo(E('CUÁNTO SUMA · POR PIE²', 'HOW MUCH IT ADDS · PER SQ FT')).first(); await centro(suma); await foto('editor-medida'); await suma.fill('1,75'); await dice(p, E(/= \$950/, /= \$950/), `${t}: «1,75» se lee $1.75 y el ejemplo cambia`);
      await vis(p.getByText(E('Agregar opción', 'Add option'), { exact: true })).click(); await campo(E('OPCIÓN 4', 'OPTION 4')).fill('Bambú');
      await dice(p, E(/Para guardar falta:[^.]*el precio de cada opción de «Material»/, /To save, add:[^.]*the price of each option in “Material”/), `${t}: sin decir el precio de la nueva, no se guarda`);
      await dice(p, E(/ASÍ LO VE EL CLIENTE.*Desde \$2\.50\/pie²/, /HOW THE CLIENT SEES IT.*From \$2\.50\/sq ft/), `${t}: la vista previa dice «Desde»`); await cabe(p, `${t} editor`);
      if (n === 'tel' && !en) {
        await p.getByRole('button', { name: 'Igual', exact: true }).filter({ visible: true }).last().click(); await vis(p.getByRole('button', { name: 'Guardar', exact: true })).click(); let g = ''; for (let i = 0; i < 40 && !/Bamb/.test(g); i++) { g = sql(`select svc_opts from items where id = ${piso}`); await p.waitForTimeout(250); }
        const G = JSON.parse(g)[0].o; ok(G.length === 4 && G[1].p === 175 && G[3].p === 0 && G[2].p === -50, 'se guarda: +$1.75, −$0.50 y la nueva a +$0 dicho'); sql(`update items set svc_opts = '${JSON.stringify(PISO)}' where id = ${piso}`);
      }
      console.log(`B · Un sugerido sin precio (${t})`);
      await p.goto(`${B}/panel/${H}/vendes/servicios?det=of:${sug}`); await dice(p, E(/OPCIONES SUGERIDAS · SIN PRECIO/, /SUGGESTED OPTIONS · NO PRICE/), `${t}: ofrece sus opciones sin precio`);
      await dice(p, E(/Todavía no sale: saldrá cuando le pongas precio/, /Not showing yet: it will once you set a price/), `${t}: dice que todavía no sale`); const x = await texto(p); ok(E(/ASÍ LO VE EL CLIENTE.*Pon tu precio/, /HOW THE CLIENT SEES IT.*Set your price/).test(x) && !E(/ASÍ LO VE EL CLIENTE.*Gratis/, /HOW THE CLIENT SEES IT.*Free/).test(x), `${t}: «Pon tu precio», nunca «Gratis»`);
      await centro(vis(p.getByText(E('Todavía no sale: saldrá cuando le pongas precio.', 'Not showing yet: it will once you set a price.')))); await foto('sin-precio');
      await vis(p.getByText(E(/^Gas natural · /, /^Natural gas · /))).click(); await campo(E('GRUPO 1 · QUÉ ELIGE', 'GROUP 1 · WHAT THEY PICK')).waitFor(); await centro(campo(E('GRUPO 1 · QUÉ ELIGE', 'GROUP 1 · WHAT THEY PICK'))); await foto('sugeridas');
      await dice(p, E(/Para guardar falta:.*el precio de cada opción/, /To save, add:.*the price of each option/), `${t}: agregadas, piden su precio`); await cabe(p, `${t} sugerido`);
      await p.context().close();

      console.log(`C · El cliente (${t})`);
      const v = await abrir(o, '5705550122', en), fv = async (y) => { await v.waitForTimeout(600); await v.screenshot({ path: `${OUT}opc-${y}-${t}.png` }); };
      await v.goto(`${B}/n/${H}?tab=svc&of=${piso}`); await dice(v, E(/Roble.{0,30}\+\$1\.50\/pie²/, /Oak.{0,30}\+\$1\.50\/sq ft/), `${t}: la hoja dice +$1.50 por pie²`); await dice(v, E(/−\$0\.50\/pie²/, /−\$0\.50\/sq ft/), `${t}: y lo que resta`);
      await vis(v.getByText(E(/^Roble/, /^Oak/))).click(); await fv('hoja');
      await v.goto(`${B}/n/${H}/visita?s=${piso}&o=0-1`); await vis(v.locator('[data-mide]')).fill('200'); await dice(v, /\$900/, `${t}: 200 pie² con Roble dan $900`); await dice(v, E(/\$4\.50\/PIE²/i, /\$4\.50\/SQ FT/i), `${t}: y arriba dice $4.50 por pie², con su opción`); await fv('medir'); await cabe(v, `${t} visita`);
      await v.goto(`${B}/n/${H}/visita?s=${piso}`); await v.waitForURL(new RegExp(`tab=svc&of=${piso}`), { timeout: 15000 }); await dice(v, E(/¿?Material/, /Material/), `${t}: sin elegir, vuelve a la hoja del servicio`);
      await v.context().close();
    }
    // Mismo precio y otro nombre: no lo para el total, lo para el nombre (visto.o).
    // En una base recién sembrada la clienta no tiene casa: se le pone una cerca del negocio y se quita al final.
    if (sql(`select count(*) from user_homes h join users u on u.id = h.user_id where u.phone = '+15705550122' and h.removed_at is null`) === '0') {
      const dir = sql(`insert into user_addresses (user_id, street, zip, city_id, geo, geo_quality) select u.id, '100 W Broad St', '18201', 'hzl', b.geo, 'numero' from users u, businesses b where u.phone = '+15705550122' and b.id = '${H}' returning id`), casa = sql(`insert into user_homes (user_id, address_id, tenure, is_default) select id, ${/^\d+$/.test(dir) ? dir : `'${dir}'`}, 'dueno', true from users where phone = '+15705550122' returning id`);
      quitar += `update user_homes set removed_at = now(), is_default = false where id = '${casa}'; update user_addresses set removed_at = now() where id = '${dir}';`;
    }
    const CAM = svc(`${NOM} cambio`, 'desde', 12000, {}, [{ t: { es: 'Material', en: 'Material' }, o: [{ n: { es: 'Bronce', en: 'Brass' }, p: 0, m: 0 }, { n: { es: 'Acero', en: 'Steel' }, p: 2000, m: 0 }] }]);
    for (const [n, o] of LADOS) for (const en of [false, true]) {
      const E = (a, z) => (en ? z : a), t = `${n}-${E('es', 'en')}`, m = await abrir(o, '5705550122', en), citas = () => sql(`select count(*) from operations where business_id = '${H}' and details->>'svcId' = '${CAM}'`), pon = (es, i) => sql(`update items set svc_opts = jsonb_set(jsonb_set(svc_opts, '{0,o,1,n,es}', '"${es}"'), '{0,o,1,n,en}', '"${i}"') where id = ${CAM}`);
      console.log(`D · Lo que elegiste cambió (${t})`); pon('Acero', 'Steel');
      await m.goto(`${B}/n/${H}/visita?s=${CAM}&o=0-1`); await dice(m, E(/Acero/, /Steel/), `${t}: la reserva dice lo que eligió`);
      const listo = () => m.getByRole('button', { name: E(/^(Enviar solicitud|Confirmar cita)$/, /^(Send request|Confirm booking)$/) }).filter({ visible: true }), sigue = () => m.getByRole('button', { name: E('Continuar', 'Continue'), exact: true }).filter({ visible: true });
      const franja = async () => { const f = m.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /\d+ (AM|PM)–\d+ (AM|PM)/, visible: true }).first(); await f.waitFor(); await f.click(); };
      if (n === 'tel') { await sigue().first().click(); await franja(); await sigue().first().click(); } else await franja();
      await listo().first().waitFor(); const perm = m.getByText(E(/Tengo el permiso de mi landlord/, /landlord.s permission/)).filter({ visible: true }).first(); if (await perm.count()) await perm.click();
      for (let i = 0; i < 60 && await listo().first().isDisabled(); i++) await m.waitForTimeout(250);
      const antes = citas(); pon('Cobre', 'Copper'); await listo().first().click();
      await dice(m, E(/Lo que elegiste en este servicio cambió/, /What you chose for this service changed/), `${t}: al enviar, avisa que lo que eligió cambió`); await dice(m, E(/Material: cobre/i, /Material: copper/i), `${t}: y ya enseña lo de ahora`);
      ok(citas() === antes && /\/visita/.test(m.url()), `${t}: no se creó ninguna cita y sigue en la reserva`);
      await vis(m.getByText(E(/Lo que elegiste en este servicio cambió/, /What you chose for this service changed/))).evaluate((e) => e.scrollIntoView({ block: 'center' })); await m.waitForTimeout(400); await m.screenshot({ path: `${OUT}opc-cambio-${t}.png` }); await cabe(m, `${t} aviso`); await m.context().close();
    }
    console.log('E · Un presupuesto: opciones sin precio');
    const PRE = svc(`${NOM} presupuesto`, 'pres', 5000, { rng: [30000, 90000] }, [{ t: { es: 'Pisos', en: 'Floors' }, o: [{ n: { es: 'Un piso', en: 'One floor' }, p: 0, m: 0 }, { n: { es: 'Dos pisos', en: 'Two floors' }, p: 0, m: 0 }] }]);
    for (const en of [false, true]) { const p = await abrir(TEL, '5705550222', en), E = (a, z) => (en ? z : a);
      await p.goto(`${B}/panel/${H}/vendes/servicios?det=of:${PRE}`); await dice(p, E(/En un presupuesto las opciones no cambian el precio/, /In an estimate, options do not change the price/), `${E('es', 'en')}: el editor lo dice`);
      const x = await texto(p); ok(!E(/CAMBIA EL PRECIO/, /PRICE CHANGE/).test(x) && !E(/Para guardar falta/, /To save, add/).test(x), `${E('es', 'en')}: y no pide su precio`); await p.context().close(); }
    console.log('F · Tus licencias de una mudanza');
    const MU = sql(`select b.id from businesses b where b.status = 'active' and 'NEG-HOGAR-47' = any(b.subcategory_ids) and exists (select 1 from license_rules r where r.license_class = 'licencia_mudanza' and r.status = 'on') order by b.id limit 1`), DU = sql(`select id from users where phone = '+15705550222'`);
    const YA = sql(`select count(*) from business_members where business_id = '${MU}' and user_id = '${DU}'`) !== '0'; if (!YA) { quitar += `delete from business_members where business_id = '${MU}' and user_id = '${DU}';`; sql(`insert into business_members (business_id, user_id, kind, status, display_name) values ('${MU}', '${DU}', 'owner', 'active', 'Prueba')`); }
    for (const en of [false, true]) { const p = await abrir(TEL, '5705550222', en), E = (a, z) => (en ? z : a);
      await p.goto(`${B}/panel/${MU}/pagina/lic`); await dice(p, E(/basta con declarar tu licencia con su número/, /declaring your license with its number is enough/), `${E('es', 'en')}: dice que cuenta desde que se declara`);
      ok(!E(/solo cuenta la licencia que To.Latino encuentra/, /only a license To.Latino finds/i).test(await texto(p)), `${E('es', 'en')}: y ya no dice que solo cuenta la del registro`); await p.context().close(); }
    ok(!err.length, `sin errores de página ${err.join(' | ').slice(0, 200)}`);
  } finally { await b.close(); }
  console.log(`hogar-opciones-ui: ${bien} comprobaciones ✓`); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
