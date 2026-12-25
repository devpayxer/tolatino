// Hito 19 nov · Hacer clic antes de que React conecte la página: el clic cae en el HTML del servidor y no hace nada (pedidos2c: el interruptor
// no cambió y «Guardar» siguió apagado; vec9m: el plato no abrió su hoja). React marca cada elemento que hidrata con sus props
// (__reactProps…): se espera a que ESE elemento las tenga (máx. 15 s) y entonces se actúa.
// 25 dic · Se busca el elemento en cada vuelta: si React rehace ese trozo, el primero queda suelto y nunca se conecta aunque el nuevo ya lo esté
// (c6-combos-ui en iPad: «sin hidratar en 15000 ms»; fi1a-visto: «not attached»).
const hidratado = async (loc, ms = 15000) => {
  const t0 = Date.now(); await loc.waitFor({ timeout: ms });
  while (!(await loc.evaluate((el) => Object.keys(el).some((y) => y.startsWith('__reactProps')), undefined, { timeout: 1000 }).catch(() => false))) {
    if (Date.now() - t0 > ms) throw new Error('sin hidratar en ' + ms + ' ms');
    await new Promise((r) => setTimeout(r, 100));
  }
  return loc;
};
module.exports = { hidratado };
