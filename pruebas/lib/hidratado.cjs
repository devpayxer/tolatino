// Hito 19 nov · Hacer clic antes de que React conecte la página: el clic cae en el HTML del servidor y no hace nada (pedidos2c: el interruptor
// no cambió y «Guardar» siguió apagado; vec9m: el plato no abrió su hoja). React marca cada elemento que hidrata con sus props
// (__reactProps…): se espera a que ESE elemento las tenga (máx. 15 s) y entonces se actúa.
// 25 dic · Se busca el elemento en cada vuelta: si React rehace ese trozo, el primero queda suelto y nunca se conecta aunque el nuevo ya lo esté
// (c6-combos-ui en iPad: «sin hidratar en 15000 ms»; fi1a-visto: «not attached»).
// 2 ene · La marca sola no basta: React la pone MIENTRAS monta, antes de terminar. En ese hueco (0,04 s; 0,2–0,6 s con la máquina cargada) un toque o un router.push
// cae en una versión que se descarta y no abre nunca (volver-sin-vueltas, corrida 53236567822: 36 de 36 perdidos en el hueco, 0 de 480 fuera). Se exige además que la
// página entera esté montada (la raíz ya no está «isDehydrated»). Es la condición de verdad, no más tiempo.
const viva = (el) => { const d = el.ownerDocument, k = Object.keys(d).find((y) => y.startsWith('__reactContainer')); return !!k && d[k].stateNode.current.memoizedState.isDehydrated === false && Object.keys(el).some((y) => y.startsWith('__reactProps')); };
const hidratado = async (loc, ms = 15000) => {
  await loc.waitFor({ timeout: ms });
  // Cada vuelta tiene lo que queda del plazo, no 1 s: un buscador con muchos «has» tarda casi 1 s con la máquina libre (avisos2j, 27 dic) y se cortaba siempre, callando el motivo.
  const t0 = Date.now(); let ultimo = '';
  while (!(await loc.evaluate(viva, undefined, { timeout: Math.max(1000, ms - (Date.now() - t0)) }).catch((e) => { ultimo = String(e.message).split('\n')[0]; return false; }))) {
    if (Date.now() - t0 > ms) throw new Error('sin hidratar en ' + ms + ' ms' + (ultimo ? ' · ' + ultimo : ''));
    await new Promise((r) => setTimeout(r, 100));
  }
  return loc;
};
// 25 dic · La primera página de un navegador nuevo: el servidor estima el ancho por el agente (un iPad acostado sale como teléfono) y, al montar, la app
// mide, lo guarda en tl_ancho y redibuja una vez la versión de computadora (app/_ancho/Ancho.tsx). Tocar o desplazar en medio cae en la pieza que se va
// (repartidor-pase-ui y tie1-encender, solo en iPad). Se espera a que haya medido y a dos cuadros más.
const asentada = async (p, ms = 15000) => {
  await p.waitForFunction(() => document.cookie.split('; ').includes(`tl_ancho=${window.innerWidth}`), undefined, { timeout: ms });
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
};
module.exports = { hidratado, asentada };
