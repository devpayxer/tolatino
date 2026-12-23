"use client";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { SugPanel } from "@/lib/onb/alta-catalogo";
import { sugeridoAgregar } from "./acciones-sugeridos";
import { pidePermiso } from "./Licencias";
import type { Ctx } from "./Panel";
import { nombreUnidad } from "@/lib/unidad-venta";

/* CA-5 · «Sugeridos para tu negocio» y «Pon el precio» en Servicios, Menú y Productos de una categoría con el catálogo encendido (el mismo patrón que
   Oficios.tsx de Auto y Hogar): lo que suele ofrecer cada subcategoría del negocio; «Agregar» crea la fila sin precio (acciones-sugeridos.ts) y el
   dueño pone su precio en la fila. Nunca se sugiere un precio. Comparado (regla 4): Fresha (menú de plantillas por tipo de salón, el precio lo pone
   el salón) y Square/Toast (artículos sugeridos por tipo, con su unidad). */
const DUR = (m: number | null) => (!m ? "" : m < 60 ? `${m} MIN` : `${Math.floor(m / 60)} H${m % 60 ? ` ${m % 60}` : ""}`);

/* La nota de arriba: cuántos le faltan de precio (no salen en la página hasta tenerlo). */
export function ponPrecioNota(c: Ctx, S: SugPanel | null | undefined, mod: "svc" | "menu" | "shop"): Bloque | null {
  const { E2 } = c, n = S?.sinPrecio.length ?? 0;
  if (!n) return null;
  const que = mod === "svc" ? [E2("servicio", "service"), E2("servicios", "services")] : mod === "menu" ? [E2("plato", "item"), E2("platos", "items")] : [E2("producto", "product"), E2("productos", "products")];
  return { type: "note", tone: "info", icon: "info", t: n === 1 ? E2(`Pon el precio a 1 ${que[0]}: sin precio no sale en tu página ni se vende.`, `Set the price of 1 ${que[0]}: without a price it does not show on your page or get sold.`)
    : E2(`Pon el precio a ${n} ${que[1]}: sin precio no salen en tu página ni se venden.`, `Set the price of ${n} ${que[1]}: without a price they do not show on your page or get sold.`) };
}
/* La etiqueta de la fila sin precio. */
export const ponPrecioTag = (c: Ctx, S: SugPanel | null | undefined, id: string): { tag: string; tone: "action" } | null =>
  S?.sinPrecio.includes(id) ? { tag: c.E2("PON EL PRECIO", "SET THE PRICE"), tone: "action" } : null;

export function sugeridosCatBloques(c: Ctx, S: SugPanel | null | undefined, mod: "svc" | "menu" | "shop"): Bloque[] {
  const { E2, es, ui } = c;
  if (!S) return [];
  const grupos = S.espec.filter((e) => S.sug.some((t) => t.sub === e.id));
  if (!grupos.length) return [];
  const tiene = (t: { id: string }) => S.tiene.includes(t.id), pend = (id: string) => S.sug.filter((t) => t.sub === id && !tiene(t)).length;
  const out: Bloque[] = [{ type: "group", k: E2("SUGERIDOS PARA TU NEGOCIO", "SUGGESTED FOR YOUR BUSINESS") }];
  if (!grupos.some((g) => pend(g.id))) return [...out, { type: "note", tone: "ok", icon: "check", t: E2("Ya ofreces todos los sugeridos de tu negocio.", "You already offer every suggestion for your business.") }];
  const sel = grupos.find((g) => g.id === ui.sgSub) ?? grupos.find((g) => pend(g.id)) ?? grupos[0]!;
  if (grupos.length > 1) out.push({ type: "chips", items: grupos.map((g) => ({ l: `${es ? g.name.es : g.name.en} · ${pend(g.id)}`, v: sel.id === g.id ? "selected" : "filter", onClick: () => c.setUi({ sgSub: g.id, sgTodos: false }) })) });
  out.push({ type: "note", tone: "info", icon: "info", t: mod === "svc" ? E2("Agrega lo que ofreces y pon tu precio, o márcalo «Gratis». El precio es solo tuyo: no te sugerimos ninguno.", "Add what you offer and set your price, or mark it “Free”. The price is yours alone: we never suggest one.")
    : E2("Agrega lo que ofreces y pon tu precio. El precio es solo tuyo: no te sugerimos ninguno.", "Add what you offer and set your price. The price is yours alone: we never suggest one.") });
  const L = S.sug.filter((t) => t.sub === sel.id), P = L.filter((t) => !tiene(t)), Y = L.filter(tiene), todos = !!ui.sgTodos, cab = 5;
  const fila = (t: SugPanel["sug"][number], ya: boolean): Fila => ({ key: `sgc${t.id}`, imgIni: (t.name.es || "?").slice(0, 1).toUpperCase(), imgW: "44px", t: es ? t.name.es : t.name.en,
    s: mod === "svc" ? [t.k === "extra" ? E2("EXTRA", "ADD-ON") : "", DUR(t.dur)].filter(Boolean).join(" · ") || undefined : [nombreUnidad(E2, t.unit).replace(/^./, (x) => x.toUpperCase()), t.edad ? E2("21+ · solo en la tienda", "21+ · in store only") : t.tienda ? E2("Solo en la tienda", "In store only") : "", t.ebt ? "EBT" : ""].filter(Boolean).join(" · ") || undefined,
    ...(ya ? { tag: E2("YA LO OFRECES", "YOU ALREADY OFFER IT"), tone: "ok", dim: true, chev: false }
      : pidePermiso(c, t.id) ?? { tag: E2("AGREGAR", "ADD"), tone: "action", chev: false, onClick: () => { void c.run(() => sugeridoAgregar(c.d.id, mod, t.id), E2(`«${t.name.es}» agregado: ponle tu precio.`, `“${t.name.en}” added: set your price.`)); } }) });
  if (!P.length) out.push({ type: "note", tone: "ok", icon: "check", t: E2("Ya ofreces todos los sugeridos de esta subcategoría.", "You already offer every suggestion for this subcategory.") });
  const ver = todos ? P : P.slice(0, cab);
  out.push({ type: "rows", k: `${(es ? sel.name.es : sel.name.en).toUpperCase()} · ${P.length}`, items: [...ver.map((t) => fila(t, false)), ...Y.map((t) => fila(t, true))] });
  if (P.length > cab) out.push({ type: "acts", items: [{ l: todos ? E2("Ver menos", "Show less") : E2(`Ver los ${P.length} sugeridos`, `See all ${P.length} suggestions`), v: "secondary", onClick: () => c.setUi({ sgTodos: !todos }) }] });
  return out;
}
