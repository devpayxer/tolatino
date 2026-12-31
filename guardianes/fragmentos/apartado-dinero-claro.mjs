// 23 dic (TIE-0; docs/diseno/plan/tiendas-completa.md, decisión FL; dinero: nace con su «al revés») · Guardián apartadoDineroClaro.
// Lo que se vio en pantalla: «Devolver» del Super Admin decía «Ese pedido no existe» en todo apartado (su número empieza con A-); el detalle de un plan de pagos en
// el panel salía con «PASA undefined» y «en la caja» aunque ya estuviera pagado; y el artículo 11 del apartado borraba el primero sin avisar. Afirma:
//   (a) devolverTx admite el número de TODO lo que la pantalla deja devolver: cada tipo de DEVUELVE con la letra con que lib/ crea su número;
//   (b) un plan de pagos no se devuelve por monto (el servidor lo niega diciendo cómo, y la pantalla no ofrece el botón);
//   (c) el detalle del panel no pinta día, hora ni «en la caja» en un plan; y el carrito no recorta: el que no cabe no entra y se dice, con el tope del servidor.
// Al revés: pruebas/alreves/alrevesApartadoDinero.cjs. De punta a punta: pruebas/e2e/tie0-devolver.cjs y tie0-tienda-ui.cjs.
export const NOMBRE = "apartadoDineroClaro";
// Con qué empieza el número de cada tipo y quién lo crea. Un tipo nuevo en DEVUELVE sin su línea aquí es un fallo.
const NUMERO = { order: ["", null], hold: ["A-", "apartados.ts"], appointment: ["C-", "citas.ts"], party: ["F-", "fiestas-reservas.ts"], trip: ["V-", "viajes.ts"], night: ["N-", "noche-reservas.ts"],
  enrollment: ["I-", "inscripciones.ts"], private_event: ["EP-", "evento-privado.ts"], plan: ["PL-", "planes.ts"], rental: ["T-", "rentas.ts"], table: ["R-", "reservas.ts"] /* C-11a · la garantía cobrada */, dine_in: ["MQ-", "mesa-qr-cobro.ts"] /* C-11b */ };

export function apartadoDineroClaro({ existsSync, falla, sinComent }) {
  const G = NOMBRE, W = "apps/web", TX = `${W}/app/admin/acciones-tx.ts`, UI = `${W}/app/admin/Transacciones.tsx`, PA = `${W}/app/panel/Apartados.tsx`, T = `${W}/app/(app)/n/[id]/Tienda.tsx`, AP = `${W}/lib/apartados.ts`;
  for (const f of [TX, UI, PA, T, AP]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del dinero de un apartado");
  const no = (f, t) => falla(G, f, 0, t), tx = sinComent(TX), ui = sinComent(UI), pa = sinComent(PA), t = sinComent(T);
  const i = tx.indexOf("export async function devolverTx("), dev = i < 0 ? "" : tx.slice(i, tx.indexOf("\n}", i));

  // (a) · El número.
  const m = /if \(!\/(\^[^/\n]+\$)\/\.test\(String\(numero \?\? ""\)\)/.exec(dev), tipos = /const DEVUELVE = new Set\(\[([^\]]*)\]\)/.exec(ui);
  if (!m || !tipos) no(TX, "devolverTx valida el número y Transacciones dice qué se devuelve (DEVUELVE)");
  else for (const [, k] of tipos[1].matchAll(/"(\w+)"/g)) {
    const n = NUMERO[k];
    if (!n) { no(UI, `se devuelve «${k}» y este guardián no sabe con qué empieza su número`); continue; }
    if (n[1] && !sinComent(`${W}/lib/${n[1]}`).includes("`" + n[0] + "${") && !sinComent(`${W}/lib/${n[1]}`).includes(`'${n[0]}' || nextval(`)) no(`${W}/lib/${n[1]}`, `el número de «${k}» ya no empieza con ${n[0]}: actualiza devolverTx y este guardián`);
    if (!new RegExp(m[1]).test(`${n[0]}9510`)) no(TX, `devolverTx no admite el número de «${k}» (${n[0]}9510): «Devolver» diría que no existe`);
  }

  // (b) · El plan de pagos.
  const lee = dev.search(/if \(o\.kind === "hold" && \(await db\(\)\.query\(`select 1 from layaway_plans where operation_id = \$1::bigint`, \[o\.id\]\)\)\.rowCount\) return \{ ok: false/), paga = dev.indexOf("devolverOperacion(");
  if (lee < 0 || paga < lee) no(TX, "un plan de pagos no se devuelve por monto: se niega antes de devolver nada");
  if (!/DEVUELVE\.has\(x\.k\) && [^\n]*!x\.apt\?\.plan &&/.test(ui)) no(UI, "la pantalla no ofrece «Devolver» en un plan de pagos");

  // Con una disputa del banco abierta, tampoco: el dinero ya va por el banco. S-98 · La perdida la frena la puerta común, que deja solo el resto (devolverConDisputa).
  const dis = dev.search(/if \(\(await qAcceso\(\{ equipo: s\.id \}, `select 1 from payments p where p\.operation_id = \$1::bigint and cobro_en_disputa\(p\.id\)`, \[o\.id\]\)\)\.rowCount\) return \{ ok: false/);
  if (dis < 0 || paga < dis) no(TX, "con una disputa del banco abierta no se devuelve por monto");
  // Un encargo devuelto entero no se anuncia pagado ni se entrega.
  if (!/else if \(sinPagar\) out\.push\([^\n]*\n\s*else if \(x\.etapa === "ready"\)/.test(pa) || !/if \(e\.puedeEntregar && R && !sinPagar\)/.test(pa)) no(PA, "un encargo devuelto entero no sale «Listo y pagado» ni se ofrece entregarlo");

  // (c) · El panel y el carrito.
  const d = pa.slice(pa.indexOf("export function apartadoDetalle("));
  if (!/: x\.plan \? E2\("· plan de pagos", "· layaway"\) : x\.ship \?/.test(d) || !/\n\s*: x\.plan \? \[\{ k: E2\("CLIENTE"[^\n]*\n\s*: \[\{ k: E2\("CLIENTE"[^\n]*E2\("PASA"/.test(d) || !/: x\.plan \? E2\("Recogido · el plan ya estaba pagado completo\."[^\n]*: E2\(`Recogido · \$\{money\(x\.tot\)\} en la caja/.test(d)) no(PA, "el detalle de un plan no pinta día, hora ni «en la caja»");
  const tope = /export const MAX_LINEAS = (\d+)/.exec(sinComent(AP))?.[1], mio = /const MAX_LINEAS_CARRITO = (\d+);/.exec(t)?.[1];
  if (!tope || tope !== mio) no(T, `el carrito usa el tope del servidor (MAX_LINEAS = ${tope})`);
  if (!/if \(c\.length > MAX_LINEAS_CARRITO\) \{ setAvisoG\([^\n]*return; \}/.test(t) || /\]\.slice\(-\d+\)/.test(t)) no(T, "el artículo que no cabe no entra y se dice: el carrito nunca borra uno callado");
}
