// 22 dic (CA-7a) · Publica tu negocio por la pantalla hasta D1 (lo que vende), para una categoría. La usan las pruebas de los catálogos cargados.
async function hastaD1(p, B, tel, cat, subs, nombre, respuestas = []) {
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
