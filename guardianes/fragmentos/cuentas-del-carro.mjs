// 24 dic (Va-1; venta-autos-completa.md D1, D5, D6, D10 a D12; decisión GU) · Guardián cuentasDelCarro: ningún número de un carro lo pone la app.
//   · Placas y título: los del carro o los generales que escribió el dealer; sin dato, null: no entran en el total y se dice. Ni un valor de fábrica, en el código ni en la base.
//   · Un bote, un remolque, un carrito de golf o un título salvage no llevan el general.
//   · El plan de pago (enganche, meses y tasa o pago a la semana): el del carro o el general que escribió el dealer, siempre completo; sin dato no hay pago (D7 y D8, 1050).
//   · La garantía de la herramienta no toca la de los carros; la tarjeta, el filtro y las preguntas la sacan de los carros que se ven.
//   · La tasa del pago de ejemplo la escribe el dealer; la inspección del estado nace apagada; con salvage, nunca.
//   · «Desde» es el total en la puerta más bajo; «carros en el lote» son los que se ven; «Gratis», solo si está marcado gratis.
//   · Vendido u oculto se confirma antes: cancela pruebas de manejo.
// La cuenta misma (una sola fórmula, el tope, el pago de ejemplo) la guarda totalEnLaPuerta. Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesCuentasDelCarro.cjs.
import { readFileSync } from "node:fs";
const G = "cuentasDelCarro";
export const NOMBRE = G;
const N = "apps/web/app/admin/acciones-negocios.ts";
const A = "apps/web/lib/autos.ts", C = "apps/web/lib/autos-comun.ts", P = "apps/web/lib/autos-publico.ts", U = "apps/web/app/panel/Autos.tsx", D = "apps/web/app/(app)/n/[id]/Dealer.tsx";
const M = "packages/db/migrations/1049_placas_y_titulo_por_carro.sql", M2 = "packages/db/migrations/1050_plan_de_pago_por_carro.sql", O = "apps/web/lib/onb/datos.ts";

export function cuentasDelCarro({ falla, sinComent }) {
  const a = sinComent(A), c = sinComent(C), p = sinComent(P), u = sinComent(U), d = sinComent(D), m = readFileSync(M, "utf8").replace(/--[^\n]*/g, ""), o = readFileSync(O, "utf8");
  const pide = (ok, f, t) => { if (!ok) falla(G, f, 0, t); };
  // Placas y título.
  pide(!/tags\s*(?:\?\?|\|\|)(?!\s*0\))/.test(a + p + u + d) && /tags: b\.tags,/.test(a), A, "placas y título sin dato es null: la app no pone un número");
  pide(!/coalesce\([^)]*tags_(own_)?cents,\s*[1-9]/.test(a + p), A, "ni en una consulta: un dato de placas que falta no se rellena");
  pide(/export async function recalcularTotales\([^\n]*\n\s*await candadoCuentas\(c, negocio\);\s*const h = await herramientaAutos/.test(a) && (a.match(/await candadoCuentas\(c, negocio\);/g) ?? []).length >= 2, A, "el candado de las cuentas va antes de leer los carros: si no, se publica un total con placas viejas");
  pide(["apps/web/app/(app)/n/[id]/ver/Visita.tsx", "apps/web/app/(app)/vis/[num]/VisEstado.tsx", "apps/web/app/panel/Visitas.tsx"].every((f) => /puertaK\(cp\.puerta, es\)/.test(sinComent(f))), C, "la solicitud de prueba de manejo, su estado y el panel rotulan el total con puertaK");
  pide(/alter column tags_cents drop default, alter column tags_cents drop not null;[\s\S]*alter column tags_cents drop default, alter column tags_cents drop not null;/.test(m), M, "ni el negocio ni el carro traen placas y título de fábrica");
  pide(/check \(otd_cents = price_cents \+ tax_cents \+ coalesce\(tags_cents, 0\) \+ doc_fee_cents\)/.test(m), M, "la base comprueba la suma, con «aparte» como nada");
  pide((a.match(/placasDe\(/g) ?? []).length >= 3 && !/taxBp, (h|s)\.tags,/.test(a), A, "al cotizar, al guardar y al recalcular, las placas de cada carro salen de placasDe");
  try {
    const cal = new Function("BODY", `const usaPlacasGenerales = ${/export const usaPlacasGenerales = ([^;]*);/.exec(c)[1].replace(/: (Body|boolean)/g, "")};\nreturn ${/export const placasDe = ([^;]*);/.exec(a)[1].replace(/: (number \| null|Body|boolean)(?=[,)])/g, "").replace(/\): number \| null =>/, ") =>")};`)({ carro: { calle: true }, remolque: { calle: true }, trailer: { calle: true }, bote: { calle: false } });
    const da = [cal(null, 20000, "carro", true), cal(9000, 20000, "carro", true), cal(0, 20000, "carro", true), cal(null, null, "carro", true), cal(null, 20000, "carro", false), cal(null, 20000, "bote", true), cal(null, 20000, "remolque", true), cal(null, 20000, "trailer", true), cal(5000, 20000, "bote", false)];
    if (JSON.stringify(da) !== JSON.stringify([20000, 9000, 0, null, null, null, null, null, 5000])) falla(G, A, 0, `placasDe: el del carro manda (0 también), el general solo si va por la calle, y sin dato null (da ${JSON.stringify(da)})`);
    const f = new Function(`return function ${/export (function enLaPuerta\([\s\S]*?\n\})/.exec(a)[1].slice(9).replace(/(\w+): (number \| null|number)/g, "$1").replace("): Puerta", ")")}`)();
    const x = f(1190000, 600, null, 39900);
    if (x.otd !== 1301300 || x.tags !== null) falla(G, A, 0, `sin placas y título el total es precio + impuesto + cargo y lo dice con null (da ${JSON.stringify(x)})`);
  } catch (e) { falla(G, A, 0, `no se pudo correr la cuenta de placas y título (${String(e.message).slice(0, 90)})`); }
  // Donde sale el total sin placas, se dice.
  pide(/if \(d\.tags == null\) return es \? `[^`]*\$\{PLACAS_APARTE\.es\}`\s*: `[^`]*\$\{PLACAS_APARTE\.en\}`;/.test(c) && /export const puertaK = [^;]*d\.tags == null \? \(es \? "EN LA PUERTA, SIN PLACAS"/.test(c), C, "un total sin placas y título lo dice, en los dos idiomas");
  pide(/puertaK\(x\.puerta, es\)/.test(d) && /p\.tags == null \? bi\(PLACAS_APARTE, es\) : E2\("Antes de firmar; nada se agrega después\."/.test(d) && !/EN LA PUERTA/.test(d) && !/EN LA PUERTA \$|"EN LA PUERTA", /.test(u), D, "la página y el panel rotulan el total con puertaK; «nada se agrega después» solo si las placas entraron");
  // Garantía, tasa, inspección.
  pide(!/update vehicle_listings set warranty|set warranty = \$/.test(a), A, "la garantía de la herramienta no cambia la de ningún carro");
  pide(/const gar = garantiaLote\(V\);\s*if \(gar !== "ninguna"\) F\.add\("garantia"\);/.test(a) && /garantia: garantiaLote\(carros\),/.test(p) && !/warranty_default/.test(p), A, "lo que se dice de la garantía sale de los carros que se ven");
  pide(!/aprBp: h\.aprBp \?\?|aprBp: \d/.test(u), U, "la tasa la escribe el dealer: la app no trae ninguna");
  pide(/inspeccion: false, warranty/.test(u) && /p\.inspeccion === true && title !== "salvage"/.test(a), U, "la inspección del estado nace apagada y con salvage no se guarda");
  // El plan de pago: el del carro o el general, completo, y nunca un número de la app.
  pide(/itinDown: b\.idown,/.test(a) && /bhphDown: b\.bd, bhphWeek: b\.bw, bhphMonths: b\.bm,/.test(a) && !/coalesce\([^)]*(itin_down|bhph_(down|week)|bhph)_?(cents|months),\s*[1-9]/.test(a + p) && !/(itinDown|bhphDown|bhphWeek|bhphMonths) (\?\?|\|\|) [1-9]/.test(a + p + u + c), A, "un enganche o un plan que el dealer no ha dicho es null: la app no pone un número");
  pide((a.match(/planDe\(h, /g) ?? []).length === 3 && (a.match(/(?<!function )pagoEjemplo\(|(?<!function )totalBhph\(/g) ?? []).length === 3, A, "al cotizar, al guardar y al recalcular, el plan de cada carro sale de planDe");
  pide(/if \(plan === undefined\) return err\(PLAN_MAL\.es, PLAN_MAL\.en\);/.test(a), A, "un plan de un carro a medias no se guarda");
  pide(/bhph\) && V\.some\(\(x\) => \(x\.est\?\.down \?\? x\.bhph\?\.down \?\? Infinity\) <= 150000\)/.test(a) && /V\.every\(\(x\) => x\.bhph\)/.test(a), A, "«enganche bajo» y «en cada carro» salen de los planes que se ven");
  const m2 = readFileSync(M2, "utf8").replace(/--[^\n]*/g, "");
  pide(["itin_down_cents", "bhph_down_cents", "bhph_week_cents", "bhph_months"].every((k) => new RegExp(`alter column ${k} drop default, alter column ${k} drop not null`).test(m2)) && /\(plan_apr_bp is null\) <> \(plan_week_cents is null\)/.test(m2), M2, "el plan no trae valores de fábrica y la base no acepta uno a medias");
  // Un negocio que falla no frena el recálculo de los demás, no hay cuotas de centavos, y cambiar el tipo del dealer rehace los pagos.
  pide((a.match(/for \(const x of L\) await rehacerUno\(x\.id\);/g) ?? []).length === 2 && /async function rehacerUno[\s\S]{0,260}catch \(e\)[\s\S]{0,260}derived_on = null/.test(a), A, "un negocio que falla al rehacer sus totales no frena a los demás y se vuelve a intentar");
  pide(/if \(pago < 100\) return null;/.test(a), A, "un pago de ejemplo de menos de $1 no sale (la base tampoco lo acepta)");
  pide(/await A\.recalcularTotales\(c, b\.id\); await A\.recalcularFiltrosAutos\(c, b\.id\);/.test(readFileSync(N, "utf8")), N, "al cambiar el tipo del dealer se rehacen los pagos de sus carros");
  // Desde, en el lote, gratis.
  pide(!/Math\.min\([^;]*puerta\.price|minBy\([^)]*\) => x\.puerta\.price/.test(d + p), D, "«desde» es el total en la puerta más bajo, no el precio solo");
  pide(!/lot_total/.test(a + p), A, "«carros en el lote» son los que se ven, contados");
  pide(/s\.cents \? usd\(s\.cents\) : s\.gratis \? E2\("Gratis"/.test(d) && /i\.is_free as gratis/.test(p) && !/: E2\("Gratis", "Free"\)[),;]/.test(d.replace(/s\.gratis \? E2\("Gratis", "Free"\)/g, "")), D, "«Gratis» solo si el negocio lo marcó gratis");
  // Se confirma antes de cancelar pruebas.
  pide(/const CIERRA = \(s: string\) => s === "sold" \|\| s === "hidden";/.test(u) && (u.match(/confirmarCierre\(c, /g) ?? []).length >= 2 && !/status: vend \? "lot" : "sold"/.test(u), U, "vendido u oculto se confirma antes: cancela pruebas de manejo");
  // El alta.
  pide(/Cargo del dealer', 'Dealer doc fee'\][^}]*max: 475, step: 25, def: null \}/.test(o), O, "el alta no trae un cargo del dealer puesto");
}
