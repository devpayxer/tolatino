// 30 dic 2026 (C-6, piezas 9 y 10; plan docs/diseno/plan/comida-parte-4.md, C1 y C2) · Guardián comboCobradoCompleto (dinero: CE, nace con su «al revés»).
// Un combo, una opción en dos pasos y unas libras se cobran enteros o no se venden: el freno solo se levanta con los dos interruptores de la ciudad; la línea sale de lineaDePedido y su total no se
// vuelve a multiplicar; y lo que descontó cada parte es exactamente lo que vuelve (inventario_de_pedido). Al revés: pruebas/alreves/alrevesComboCobradoCompleto.cjs. De punta a punta: c6-cobro-base.
const G = "comboCobradoCompleto";
export const NOMBRE = G;
export function comboCobradoCompleto({ existsSync, falla, sinComent, ultimaFn }) {
  const PE = "apps/web/lib/pedir.ts", LP = "apps/web/lib/linea-pedido.ts", PD = "apps/web/lib/pedidos.ts", M = "packages/db/migrations/1500_combos_y_libras_en_el_cobro.sql";
  for (const f of [PE, LP, PD, M]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del cobro de combos");
  const pe = sinComent(PE), lp = sinComent(LP), pd = sinComent(PD), sql = sinComent(M);
  const pide = (f, t, L) => { for (const [x, d] of L) if (!t.includes(x)) falla(G, f, 0, d); };
  pide(M, sql, [["('comida.cobro_completo', false, true,", "cobrar combos nace encendido o sin ciudad"]]);
  pide(PE, pe, [
    ["flag_en_ciudad('comida.cobro_completo', b.city_id) and flag_en_ciudad('menu_completo', b.city_id) as on", "el freno se levanta sin los dos interruptores de la ciudad"],
    ["if (cobro.on) for (const x of i.rows) x.sin_cobro = false;", "el freno se levanta con el cobro apagado: las partes de un combo no se cobrarían"],
    ["if (i.sin_cobro) i.sell = false;", "lo que el cobro no sabe cobrar se vende"],
    ["if (it.sinCobro) { await c.query(\"rollback\");", "el pedido acepta lo que el cobro no sabe cobrar"],
    ["lineaDePedido(F.cobro, { id, cents: fila.cents, grp: it.grp, lb: it.lb }", "la línea del pedido no pasa por la función del precio con lo que leyó el servidor"],
    ["if (!R1.ok) { await c.query(\"rollback\");", "una línea que no se puede cobrar entra igual"],
    ["for (const g of X.gasta) {", "las partes de un combo no miran su inventario ni su tope"],
    ["cuenta.set(g.id, total);", "las partes de un combo no descuentan su inventario"],
    ["total: X.total,", "el total de la línea no es el de la función del precio"],
    ["x.q, x.unit, x.total, x.tax,", "la línea guarda otro total que el cobrado"],
  ]);
  if (/x\.unit \* x\.q/.test(pe)) falla(G, PE, 0, "vuelve a multiplicar precio por cantidad: unas libras saldrían a otro precio");
  pide(LP, lp, [
    ["if (r.mal) return no(r.mal);", "una línea con un «no» de la cuenta se cobra"],
    ["if (!e.ok) { if (e.por === \"agotado\") it.ago = true; else { it.nosell = true; it.sinCobro = true; } }", "un combo que no se puede vender sale a la venta"],
    ["...(p ? { p } : {})", "la parte del combo no guarda de qué plato es: su inventario no vuelve"],
    ["n: lb === null ? l.q : Math.ceil(lb)", "las libras no gastan lo mismo que devuelven"],
    ["...partesDe(r.ops as Elegida[], partes, l.q)", "las partes no se descuentan"],
  ]);
  if (!/from inventario_de_pedido\(\$1::bigint\)/.test(pd)) falla(G, PD, 0, "al cancelar no vuelven las partes de un combo (inventario_de_pedido)");
  const inv = ultimaFn("inventario_de_pedido") ?? "", cam = ultimaFn("camion_inventario_vuelve") ?? "";
  if (!inv.includes("ceil(l.lb)::int") || !/select \(x\.o ->> 'p'\)::bigint, l\.qty/.test(inv)) falla(G, M, 0, "inventario_de_pedido no cuenta las libras o las partes");
  if ((cam.match(/inventario_de_pedido\(new\.id\)/g) ?? []).length !== 2) falla(G, M, 0, "un pedido de camión cancelado no devuelve las partes de sus combos");
}
