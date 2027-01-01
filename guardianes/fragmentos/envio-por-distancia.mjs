/* C-7a (Z1 y Z2; 1504) · El envío por distancia: lo decide una sola función (lib/tramos-envio.ts › envioPara) con la distancia que mide el servidor, antes de cobrar, en cada motor de Comida que lleva a
   domicilio. Al revés: pruebas/alreves/alrevesEnvioPorDistancia.cjs. */
const G = "envioPorDistancia";
export const NOMBRE = G;
const L = "apps/web/lib/", PE = L + "pedir.ts", TR = L + "tramos-envio.ts", TP = L + "tramos-panel.ts", AC = "apps/web/app/panel/acciones-comida.ts";
export function envioPorDistancia({ existsSync, falla, sinComent, ultimaFn }) {
  for (const f of [PE, TR, TP, AC, L + "fogon.ts", L + "medida.ts"]) if (!existsSync(f)) return falla(G, f, 0, "ya no está: el guardián se quedó sin qué mirar");
  const no = (f, m) => falla(G, f, 0, m), pe = sinComent(PE), tr = sinComent(TR), ac = sinComent(AC);
  if (!pe.includes("case when b.category_id = 'NEG-FOOD' and flag_en_ciudad('comida.tramos_envio', b.city_id) then ds.tramos end as tramos,")) no(PE, "los tramos solo cuentan en Comida y donde la ciudad los tiene encendidos");
  if (!pe.includes("zone_mi: zonaDe(b.zone_mi, b.tramos)")) no(PE, "con tramos, la zona llega hasta el último");
  const orden = ["dir = await dirEntrega(c, userId, b.id, D.zone,", "if (!dir.dentro)", "const W = envioPara(D, dir.mi);", "if (W.min && sub < W.min)", "envio = D.free && sub >= D.free ? 0 : W.fee;", "await retenerPedido("].map((t) => pe.indexOf(t));
  if (orden.some((n, i) => n < 0 || (i && n < orden[i - 1]))) no(PE, "al pedir: la dirección, que llegue, su tramo, su mínimo y su precio, antes de retener");
  if (/\? 0 : (?:D\.fee|b\.fee_cents)/.test(pe)) no(PE, "un envío que no mira la distancia");
  for (const [f, s] of [["fogon.ts", "a.sub"], ["medida.ts", "cents"]]) { const t = sinComent(L + f);
    if (!t.includes("envioPara({ fee: b.fee_cents, min: b.min_order_cents, tramos: b.tramos }, dir.mi)") || !t.includes(`${s} >= b.free_over_cents ? 0 : W.fee;`)) no(L + f, "el envío no sale de envioPara con la distancia medida"); }
  if (!tr.includes("T.find((y) => mi <= y.mi)") || !tr.includes("mi == null ? T[0]!")) no(TR, "el tramo es el primero que alcanza esa distancia");
  if (!sinComent(TP).includes("const l = leerTramos(entra);\n  if (!l.ok) return l;") || !sinComent(TP).includes("if (!b?.on) return")) no(TP, "al guardar se revisan los tramos y que la ciudad los tenga");
  const fn = ac.slice(ac.indexOf("export async function envioTramos"));
  if (!/await entrar\(id, "dlv"\);\s*if \(!a\) return SIN_ACCESO;/.test(fn.slice(0, 260)) || !fn.includes('auditar(c, a, "entrega.tramos"')) no(AC, "guardar los tramos pide el permiso Entrega y deja su auditoría");
  if (!/between 1 and 5\b/.test(String(ultimaFn("tramos_envio_ok") ?? "")) || !/<= antes/.test(String(ultimaFn("tramos_envio_ok") ?? ""))) no("packages/db/migrations", "la base exige hasta 5 tramos, de menor a mayor");
}
