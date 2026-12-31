// 25 dic · Reservar «la primera hora libre de hoy» se cae sola: hoy solo valen las horas de dentro de 1 hora en adelante, y si cambia el minuto entre elegir
// y enviar la app dice, con razón, «Esa hora ya no está libre» (sal4j3 en el CI). Las pruebas que piden cita por la pantalla eligen el SEGUNDO día con horas,
// que nunca es hoy (hoy se llama «HOY 25», no «JUE 25»).
// Mientras llegan las horas del día nuevo, las del anterior siguen en la pantalla (aria-busy): se espera a que se vayan, o se tocaría una hora de otro día.
const DIA = /^(DOM|LUN|MAR|MIÉ|JUE|VIE|SÁB) \d+$/, HORA = /^\s*\d{1,2}:\d{2} (AM|PM)\s*$/;
const otroDia = async (p) => {
  const dia = p.getByRole('radio', { name: DIA }).and(p.locator(':not([aria-disabled="true"])')).locator('visible=true').nth(1);
  await dia.waitFor(); const nombre = (await dia.getAttribute('aria-label')) || (await dia.innerText()).replace(/\s+/g, ' ').trim();
  await dia.click(); await p.getByRole('radio', { name: nombre, exact: true, checked: true }).locator('visible=true').first().waitFor();
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await p.waitForFunction(() => !document.querySelector('[aria-busy="true"]'));
  return nombre;
};
/** Otro día y su primera hora libre. Devuelve el día elegido. */
const otroDiaYHora = async (p) => { const d = await otroDia(p); await p.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: HORA }).locator('visible=true').first().click(); return d; };
module.exports = { otroDia, otroDiaYHora };
