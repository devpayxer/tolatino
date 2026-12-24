// 24 dic · Guardián precioVistoAlReservar (familia de S-62; dinero: CE, nace con su «al revés»). Una cita no se crea con un precio o un depósito mayor que el que la persona vio.
//   (1) La pantalla manda lo que enseñó. (2) El motor lo compara con lo que acaba de contar, ANTES de retener la tarjeta y de guardar. (3) Solo lo que sube frena: la baja se aplica.
// Al revés: pruebas/alreves/alrevesPrecioVistoAlReservar.cjs. De verdad: pruebas/e2e/precio-visto-al-reservar.cjs.
export const NOMBRE = "precioVistoAlReservar";
const TS = "apps/web/lib/total-servicio.ts", FI = "apps/web/app/(app)/n/[id]";
const M = [
  ["citas", "subioLoVisto(f.visto, { total: calc.cents, dep, cxh: P.x.pol.cxh });", "cita/Booking", "visto: cambiar ? null : { total: P.cents, dep, cxh: cp.pol.cxh },"],
  ["citas-salud", "subioLoVisto(f.visto, { total: acc ? 0 : dice ?? 0 });", "consulta/Consulta", "visto: { total: segRef && aceptan(sa.clinica, segRef) ? 0 : sinP ?? 0 },"],
  ["citas-pro", "subioLoVisto(f.visto, { total: s.cents, pct: s.k === \"pct\" });", "tramite/Tramite", "visto: { total: s0.cents, gov: s0.gov, gx: s0.gx, una, ...(O?.ol.length ? { opc: vistoDe(O) } : {}) },"],
];
export function precioVistoAlReservar({ falla, sinComent }) {
  const t = sinComent(TS);
  for (const [x, m] of [["if (ahora.total > x.total)", "no frena un precio que subió"], ["dep > x.dep)", "no frena un depósito que subió"], ["ahora.cxh > x.cxh)", "no frena una cancelación gratis más corta"]]) if (!t.includes(x)) falla(NOMBRE, TS, 0, `subioLoVisto ${m} (o frena también la baja)`);
  // Tras verificar la tarjeta por un depósito, otro monto nunca toma lo verificado: la pasarela lo mira y suelta lo de antes. La llave va sin el monto para que lo encuentre (guardián intentoConTarjeta).
  const PA = "apps/web/lib/pagos/pasarela.ts";
  if (!sinComent("apps/web/lib/citas.ts").includes("idem: `cita-${f.clave}-${pm.slice(-24)}`")) falla(NOMBRE, "apps/web/lib/citas.ts", 0, "la llave de la retención no es la del intento con su tarjeta: la pasarela no encontraría lo que se verificó por otro depósito");
  if (!sinComent(PA).includes("if (!a || a.monto === centavos ||")) falla(NOMBRE, PA, 0, "tras verificar la tarjeta se tomaría la de otro depósito: nadie compara el monto");
  // Salud · El precio de un paquete es de todas sus sesiones: se compara el que dice el consultorio, también en las que esta cita no suma.
  if (!sinComent("apps/web/lib/citas-salud.ts").includes("const dice = sinSeguroDe(it), visto = f.visto?.total ?? 0, subio = !acc && dice === null && visto > 0")) falla(NOMBRE, "apps/web/lib/citas-salud.ts", 0, "no compara con el precio que dice el consultorio, o calla cuando dejó de decirlo");
  for (const [lib, llama, pant, manda] of M) {
    const f = `apps/web/lib/${lib}.ts`, s = sinComent(f), i = s.indexOf(llama), corta = 'if (subio) { await c.query("rollback"); return no(subio.es, subio.en, { precio: true }); }', j = s.indexOf(corta, i), g = s.indexOf("insert into operations ("), r = s.indexOf("pasarela.retener(");
    if (i < 0 || j < 0 || j - i > 200) falla(NOMBRE, f, 0, "el motor no compara lo que vio el cliente con lo que va a guardar");
    else if (j > g || (r >= 0 && j > r)) falla(NOMBRE, f, 0, "lo compara después de retener o de guardar");
    if (!sinComent(`${FI}/${pant}.tsx`).includes(manda)) falla(NOMBRE, `${FI}/${pant}.tsx`, 0, "la pantalla no manda el precio que enseñó");
  }
}
