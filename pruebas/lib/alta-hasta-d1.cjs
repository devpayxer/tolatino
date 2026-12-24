// 22 dic (CA-7a) · Publica tu negocio por la pantalla hasta D1 (lo que vende), para una categoría. La usan las pruebas de los catálogos cargados.
async function hastaD1(p, B, tel, cat, subs, nombre, respuestas = [], { marca = true } = {}) {
  const seguir = () => p.getByText('Seguir', { exact: true }).last().click();
  await p.goto(B + '/publica'); await p.getByText('Publica tu negocio en 5 minutos').waitFor();
  await p.getByPlaceholder('(570) 555-0134').fill(tel); await p.getByText('Enviarme el código').click();
  const cod = await p.locator('[data-modo-pruebas] b').textContent({ timeout: 8000 });
  await p.getByPlaceholder('······').fill(cod.trim()); await p.getByText('Verificar').click();
  await p.getByText('¿Cómo te llamas?').waitFor(); await p.getByPlaceholder('Rafael').fill('Lucía'); await p.getByPlaceholder('Núñez').fill('Prueba'); await seguir();
  await p.getByText('¿Qué tipo de negocio tienes?').waitFor({ timeout: 10000 });
  if (!(await p.getByText(cat, { exact: true }).filter({ visible: true }).count())) await p.getByText('Todas', { exact: true }).first().click(); // las que no están entre las primeras
  await p.getByText(cat, { exact: true }).filter({ visible: true }).first().click(); await p.locator('text=/¿QUÉ HACES/').waitFor({ timeout: 8000 });
  for (const s of subs) { const x = p.locator(`[data-screen-label="ONB-NEG-B1 · tu negocio"] span:has-text("${s}")`).first(); if (!(await x.count())) { await p.getByText('Otra', { exact: true }).first().click(); await p.getByPlaceholder('Busca lo que haces').fill(s); await p.getByText(s, { exact: true }).filter({ visible: true }).last().click(); } else await x.click(); }
  await p.getByPlaceholder(/^Ej\.: /).first().fill(nombre); await p.waitForTimeout(700); await seguir();
  await p.locator('[data-screen-label^="ONB-NEG-C1"], [data-screen-label^="ONB-NEG-D1"]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(300);
  for (const r of respuestas) if (typeof r === 'function') await r(p); else await p.getByText(r, { exact: true }).filter({ visible: true }).first().click(); // las preguntas de su categoría (C1)
  // 23 dic · Nada viene contestado: a cada pregunta que falta se le toca su primera opción (o el «−», que pone el mínimo).
  for (let i = 0; i < 12; i++) {
    const q = p.locator('[data-falta]').first(); if (!(await q.count())) break;
    await q.locator('[role=button], [role=radio], span[style*="border-radius: 999px"], div[style*="cursor: pointer"]').first().click(); await p.waitForTimeout(90);
  }
  if (await p.locator('[data-screen-label^="ONB-NEG-C1"]').count()) await seguir();
  await p.locator('[data-screen-label^="ONB-NEG-D1"]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(600);
  // Tampoco lo que vende viene marcado (salvo los sugeridos de un catálogo encendido): se marca lo primero.
  const casillas = p.locator('[data-screen-label^="ONB-NEG-D1"] [role=checkbox]');
  if (marca && await casillas.count() && !(await p.locator('[data-screen-label^="ONB-NEG-D1"] [role=checkbox][aria-checked=true]').count())) await casillas.first().click();
}
// 24 dic (H-3) · E1: quien va a domicilio da un punto base que el mapa encuentre (las tablas de direcciones están vacías en una base nueva: eso lo prueba
// alta-hogar-base). Aquí el negocio tiene local y también va: se publica con su dirección, como antes.
async function direccionE1(p, calle = '412 N Wyoming St') {
  if (await p.locator('[data-punto-base]').count()) { await p.getByText('Tengo local y también voy', { exact: true }).click(); await p.locator('[data-punto-base]').waitFor({ state: 'detached', timeout: 5000 }); }
  const dir = p.getByPlaceholder('312 N Wyoming St'); if (await dir.count()) await dir.fill(calle);
}
module.exports = { hastaD1, direccionE1 };
