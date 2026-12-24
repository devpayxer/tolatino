// 22 dic (CA-7a) · Publica tu negocio por la pantalla hasta D1 (lo que vende), para una categoría. La usan las pruebas de los catálogos cargados.
/* 24 dic · Un oficio de Hogar a domicilio no se publica sin su punto base en el mapa (H-3), y las tablas de direcciones están vacías en una base recién sembrada: la dirección que
   escriben estas pruebas («412 N Wyoming St») se pone aquí, una vez, y se quita al terminar. */
let puesta = false;
function direccionDePrueba() {
  if (puesta) return; puesta = true;
  const { sql } = require('./negocio-nuevo.cjs'), quita = `delete from geo_points where source = 'prueba' and hash = 'alta-hogar-412'`;
  sql(quita);
  sql(`insert into geo_points (num, num_i, street, norm, state, zip, place, source, hash, geom) values ('412', 412, 'N Wyoming St', dir_abrev('N Wyoming St'), 'PA', '18201', 'Hazleton', 'prueba', 'alta-hogar-412', st_setsrid(st_point(-75.97531, 40.96208), 4326))`);
  process.on('exit', () => { try { sql(quita); } catch (e) { console.error('dirección de prueba sin quitar:', e.message); } });
}
async function hastaD1(p, B, tel, cat, subs, nombre, respuestas = []) {
  if (cat === 'Hogar') direccionDePrueba();
  const seguir = () => p.getByText('Seguir', { exact: true }).last().click();
  await p.goto(B + '/publica'); await p.getByText('Publica tu negocio en 5 minutos').waitFor();
  await p.getByPlaceholder('(570) 555-0134').fill(tel); await p.getByText('Enviarme el código').click();
  const cod = await p.locator('[data-modo-pruebas] b').textContent({ timeout: 8000 });
  await p.getByPlaceholder('······').fill(cod.trim()); await p.getByText('Verificar').click();
  await p.getByText('¿Cómo te llamas?').waitFor(); await p.getByPlaceholder('Rafael').fill('Lucía'); await p.getByPlaceholder('Núñez').fill('Prueba'); await seguir();
  await p.getByText('¿Qué tipo de negocio tienes?').waitFor({ timeout: 10000 });
  if (!(await p.getByText(cat, { exact: true }).filter({ visible: true }).count())) await p.getByText('Todas', { exact: true }).first().click(); // las que no están entre las primeras
  await p.getByText(cat, { exact: true }).filter({ visible: true }).first().click(); await p.locator('text=/¿QUÉ HACES/').waitFor({ timeout: 8000 });
  for (const s of subs) { const x = p.locator(`[data-screen-label="ONB-NEG-B1 · tu negocio"] span:has-text("${s}")`).first(); if (!(await x.count())) await p.getByText(/^Ver (más|todas)/).first().click().catch(() => {}); await x.click(); }
  await p.getByPlaceholder(/^Ej\.: /).first().fill(nombre); await p.waitForTimeout(700); await seguir();
  await p.locator('[data-screen-label^="ONB-NEG-C1"], [data-screen-label^="ONB-NEG-D1"]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(300);
  for (const r of respuestas) if (typeof r === 'function') await r(p); else await p.getByText(r, { exact: true }).filter({ visible: true }).first().click(); // las preguntas de su categoría (C1)
  for (let i = 0; i < 6 && await p.locator('text=RESPONDE LO QUE FALTA').count(); i++) {
    const g = p.locator('[data-screen-label^="ONB-NEG-C1"]').first().locator(':scope > div');
    for (let k = 0, n = await g.count(); k < n; k++) { const o = g.nth(k).locator('div[role=button], span[style*="border-radius: 999px"], div[style*="cursor: pointer"]').first(); if (await o.count()) await o.click().catch(() => {}); await p.waitForTimeout(80); }
  }
  if (await p.locator('[data-screen-label^="ONB-NEG-C1"]').count()) await seguir();
  await p.locator('[data-screen-label^="ONB-NEG-D1"]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(600);
}
module.exports = { hastaD1 };
