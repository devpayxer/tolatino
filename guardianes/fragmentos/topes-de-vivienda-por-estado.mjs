// 23 dic (Br-1; docs/diseno/plan/bienes-raices-completa.md, D1 a D8 y D11; DG) · Guardián topesDeViviendaPorEstado:
// (1) la tasa, el plazo, el impuesto y el tope de depósito o de solicitud de una vivienda nunca van escritos en el código: salen de su tabla con fecha y fuente;
// (2) las tres puertas que cambian lo que se paga para mudarse (guardar la propiedad, la renta y el depósito de la herramienta) pasan por revisarMudanza;
// (3) la herramienta no cambia de golpe lo puesto en cada propiedad; (4) «Gratis» solo si el negocio lo marcó.
// Al revés: pruebas/alreves/alrevesTopesDeViviendaPorEstado.cjs. Prueba: pruebas/e2e/br1-mudanza.cjs.
const G = "topesDeViviendaPorEstado";
export const NOMBRE = G;

export function topesDeViviendaPorEstado({ falla, sinComent }) {
  const I = "apps/web/lib/inmuebles.ts", P = "apps/web/lib/inmuebles-publico.ts", F = "apps/web/app/(app)/n/[id]/Inmueble.tsx", T = "apps/web/app/panel/Inmuebles.tsx", C = "apps/web/lib/inmuebles-comun.ts";
  const t = sinComent(I), una = t.replace(/\s+/g, " "), fn = (n) => { const i = una.indexOf(`function ${n}(`); if (i < 0) return ""; const j = una.slice(i + 10).search(/ (?:export )?(?:async )?function /); return j < 0 ? una.slice(i) : una.slice(i, i + 10 + j); };
  // (1)
  for (const [f, s] of [[I, t], [T, sinComent(T)], [P, sinComent(P)], [C, sinComent(C)], [F, sinComent(F)]]) {
    if (/0\.0\d{2,}|\b2 meses de renta|Hasta 2 meses|\b2 \* (?:rent|v|x\.rent|p\.rent|r)\b/.test(s)) falla(G, f, 0, "una tasa o un tope de depósito escrito en el código: sale de mortgage_references, home_cost_references o housing_rules");
    if (/en Pennsylvania|in Pennsylvania/.test(s)) falla(G, f, 0, "un texto que habla de un solo estado: es un dato por estado (housing_rules) o no se dice");
  }
  if (!/return x\.price != null && x\.pct && r \? cuotaCasa\(x\.price, x\.pct, r, x\.hoa\)/.test(fn("montos") + una)) falla(G, I, 0, "la cuota estimada sale de cuotaCasa con la referencia vigente; sin referencia no hay cuota");
  if (!/cuotaCasa\(p\.price, p\.downPct, r, p\.hoa\)/.test(sinComent(P))) falla(G, P, 0, "la ficha calcula la cuota con la referencia de hoy, la misma de la calculadora");
  if (!/for \(const x of L\) \{.{0,260}try \{ await rehacerCuotas\(db\(\), x\.id\);/.test(una)) falla(G, I, 0, "el barrido rehace las cuotas guardadas cuando cambia o vence la referencia");
  // (2)
  const rev = fn("revisarMudanza");
  if (!/topeDeposito\(R, true, rent\)/.test(rev) || !/dep \+ aparte > t\.cents/.test(rev) || !/esDeposito\(f\.label\)/.test(rev)) falla(G, I, 0, "revisarMudanza compara con el tope del estado el depósito junto con los demás depósitos");
  if (!/const s = cuotaSolicitud\(R\); if \(!s\.puede\) return/.test(rev) || !/s\.tope != null && appFee > s\.tope/.test(rev)) falla(G, I, 0, "revisarMudanza: sin regla del estado no hay cuota de solicitud, y con tope no se pasa");
  if (!/f\.cents > rent/.test(rev)) falla(G, I, 0, "revisarMudanza: ningún pago aparte pasa de un mes de renta");
  if (!/revisarMudanza\(R, kind, rent, dep, appFee, fees\); if \(paso\) return paso;/.test(fn("guardarPropiedad"))) falla(G, I, 0, "guardarPropiedad pasa lo de mudarse por revisarMudanza");
  const h = fn("guardarHerramientaInm");
  if (!/v < x\.rent \? revisarMudanza\([^;]*x\.kind, v, x\.dep, 0, x\.fees\)/.test(h)) falla(G, I, 0, "bajar la renta desde la herramienta vuelve a revisar el depósito y los demás pagos");
  if (!/v > x\.dep \? revisarMudanza\([^;]*x\.kind, x\.rent, v, 0, x\.fees\)/.test(h)) falla(G, I, 0, "subir el depósito desde la herramienta respeta el tope del estado");
  // (3)
  for (const m of h.matchAll(/update property_listings set [^`]*? where ([^`]*)`/g)) if (!/^item_id = \$1::bigint/.test(m[1])) falla(G, I, 0, "la herramienta cambia muchas propiedades a la vez: lo puesto en cada una se cambia en ella (req)");
  if ((h.match(/update property_listings set/g) ?? []).length < 4) falla(G, I, 0, "no encuentro las órdenes de la herramienta sobre la propiedad: el guardián se quedó sin qué comprobar");
  // (4)
  if (!/s\.gratis \? E2\("Gratis", "Free"\)/.test(sinComent(F))) falla(G, F, 0, "un servicio dice «Gratis» solo si el negocio lo marcó (is_free)");
  if (!/i\.is_free as gratis/.test(sinComent(P)) || !/and i\.is_free\) as gratis/.test(una)) falla(G, P, 0, "«gratis» sale de items.is_free, nunca de un precio en 0");
}
