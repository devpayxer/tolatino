"use client";
/* C-6, pieza 5 (docs/diseno/plan/c6-menu-y-alergias.md, regla 10) · El editor de las partes de un combo (Lo que vendes › Menú › el plato › Combo), con los bloques del sistema y el mismo
   patrón del editor de grupos de opciones (Menu.tsx › grpDet). Qué plato puede ir y por qué no lo dice el servidor (lib/combos.ts › comboPanel); aquí se enseña.
   Comparado (regla 4): Toast (el combo con su precio, partes con nombre y lo que suma cada elección) y DoorDash (de cuántos a cuántos, y cuántas veces cada una). */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { ComboPanel, PiezaCombo } from "@/lib/combos";
import { ELIGE_MAX, HUECOS_MAX, PARTES_MAX, POR_QUE_NO, centavosDe, desdeCombo, estadoCombo, seLlena, type HuecoIn } from "@/lib/combo-grupos";
import type { Grupos } from "@/lib/linea-menu";
import { usd } from "@/lib/dinero-comun";
import { comboGuardar, comboQuitar } from "./acciones-combo";
import type { Ctx, Sec } from "./Panel";

const nm = (c: Ctx, x: { es: string; en: string }) => (c.es ? x.es : x.en || x.es);
const motivo = (c: Ctx, k: keyof typeof POR_QUE_NO) => nm(c, POR_QUE_NO[k]);
const cuantos = (c: Ctx, h: HuecoIn) => !h.req ? c.E2(`Opcional · hasta ${h.max}`, `Optional · up to ${h.max}`) : h.min === h.max ? c.E2(`Elige ${h.max}`, `Pick ${h.max}`) : c.E2(`Elige de ${h.min} a ${h.max}`, `Pick ${h.min} to ${h.max}`);
const suma = (v: string) => { const n = centavosDe(v); return n ? `+${usd(n)}` : undefined; };

/* `x` = lo que leyó comboPanel para este plato; `grps` = los grupos de opciones del menú como los arma la ficha (para decir si hoy se vende). */
export function comboDet(c: Ctx, x: ComboPanel | null, grps: Grupos = {}, volver: () => void = () => c.closeDet()): Sec {
  const { E2, ui } = c;
  if (!x) return { blocks: [{ type: "head", t: E2("Ya no está en tu menú", "No longer on your menu"), onBack: volver }], ed: null };
  const head: Bloque = { type: "head", eye: E2("MENÚ · COMBO", "MENU · COMBO"), t: nm(c, x.name), s: E2("Un precio, y el cliente elige cada parte.", "One price, and the client picks each part."), onBack: volver };
  if (!x.on) return { blocks: [head, { type: "note", tone: "info", icon: "info", t: motivo(c, "apagado") }], ed: null };
  const askQ = ui.cbDel === x.item;
  const quitar: Bloque[] = !x.combo ? [] : [
    ...(askQ ? [{ type: "note", tone: "danger", icon: "trash", t: E2(`¿Quitar las partes de «${x.name.es}»? Queda en tu menú como un plato normal, a ${usd(x.cents)} y sin nada que elegir. Los pedidos ya hechos no cambian.`, `Remove the parts of “${nm(c, x.name)}”? It stays on your menu as a regular item, at ${usd(x.cents)} and with nothing to pick. Past orders do not change.`) } satisfies Bloque] : []),
    { type: "acts", items: askQ ? [{ l: E2("Sí, quitar", "Yes, remove"), v: "danger", icon: "trash", off: c.pending, onClick: () => { c.setUi({ cbDel: null }); c.run(() => comboQuitar(c.d.id, x.item), E2("Ya no es un combo.", "It is no longer a combo."), volver); } }, { l: E2("Cancelar", "Cancel"), v: "soft", onClick: () => c.setUi({ cbDel: null }) }]
      : [{ l: E2("Dejar de ser combo", "Stop being a combo"), icon: "trash", onClick: () => c.setUi({ cbDel: x.item }) }] }];
  if (!x.pro) return { blocks: [head, { type: "note", tone: "info", icon: "lock", t: x.combo ? E2("Los combos son del plan Pro. Sin Pro, este combo no se vende.", "Combos are part of the Pro plan. Without Pro, this combo is not sold.") : motivo(c, "pro") }], tail: quitar, ed: null };
  if (x.mal) return { blocks: [head, { type: "note", tone: "warn", icon: "warning", t: `${E2("Este plato no puede ser un combo.", "This item cannot be a combo.")} ${motivo(c, x.mal)}` }], tail: quitar, ed: null };

  const vacio = (): HuecoIn => ({ id: null, es: "", en: "", req: true, min: 1, max: 1, p: [] });
  const F = c.form<{ h: HuecoIn[] }>(`det:cb:${x.item}`, { h: x.combo ? x.combo.huecos.map((h) => ({ id: h.id, es: h.name.es, en: h.name.en ?? "", req: h.req, min: h.min, max: h.max, p: h.partes.map((p) => ({ id: p.id, extra: (p.extra / 100).toFixed(2), max: p.max })) })) : [vacio()] }), H = F.d.h;
  const sel: number = ui.cbSel?.k === x.item ? ui.cbSel.i : x.combo ? -1 : 0, abre = (i: number) => c.setUi({ cbSel: { k: x.item, i }, cbP: null, cbQ: "" });
  const pon = (i: number, p: Partial<HuecoIn>) => F.set({ h: H.map((h, j) => (j === i ? { ...h, ...p } : h)) });
  const agrega = () => { F.set({ h: [...H, vacio()] }); abre(H.length); };
  const cambia = (i: number, j: number) => { const a = H.slice(); [a[i], a[j]] = [a[j]!, a[i]!]; F.set({ h: a }); abre(j); };
  const Z = new Map(x.piezas.map((z) => [z.id, z])), pueden = x.piezas.filter((z) => !z.mal), noPueden = x.piezas.filter((z) => z.mal);
  const llena = (h: HuecoIn) => seLlena(h, h.p.map((p) => ({ max: p.max, abre: Z.get(p.id)?.abre ?? false })));
  const malas = H.flatMap((h) => h.p).filter((p, i, a) => (Z.get(p.id)?.mal || !Z.has(p.id)) && a.findIndex((q) => q.id === p.id) === i);
  const out: (Bloque | null)[] = [head];

  // Lo que hoy pasa con lo GUARDADO (no con lo que se está escribiendo).
  const est = x.combo ? estadoCombo(x.combo, grps) : null;
  if (est && !est.ok) out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`Hoy no se vende. ${est.parte ? `«${est.parte.es}»: ` : ""}${POR_QUE_NO[est.por].es}`, `Not sold today. ${est.parte ? `“${est.parte.en || est.parte.es}”: ` : ""}${POR_QUE_NO[est.por].en}`) });
  const listo = H.every((h) => h.p.length && h.p.every((p) => centavosDe(p.extra) !== null)), desde = listo ? desdeCombo(x.cents, H.map((h) => ({ ...h, p: h.p.map((p) => ({ extra: centavosDe(p.extra)!, max: Z.get(p.id)?.abre ? 1 : p.max })) }))) : null;
  out.push({ type: "rows", items: [{ icon: "dollar", t: E2("Precio del combo", "Combo price"), s: desde !== null && desde > x.cents ? E2(`Con lo más barato de cada parte sale en ${usd(desde)}.`, `With the cheapest pick of each part it comes to ${usd(desde)}.`) : E2("Se cambia en el plato. Cada parte puede sumar.", "Change it on the item. Each part can add to it."), r: usd(x.cents), chev: false }] });

  out.push({ type: "group", k: E2(`PARTES · ${H.length}`, `PARTS · ${H.length}`), ...(H.length < HUECOS_MAX ? { link: E2("Agregar parte", "Add part"), onLink: agrega } : {}) });
  H.forEach((h, i) => {
    const open = sel === i;
    if (!open) { out.push({ type: "gprev", k: E2(`PARTE ${i + 1}`, `PART ${i + 1}`), title: nm(c, h) || E2("Parte sin nombre", "Unnamed part"), meta: cuantos(c, h), req: h.req, reqL: E2("OBLIGATORIO", "REQUIRED"), multi: h.max > 1,
      options: h.p.map((p) => { const z = Z.get(p.id); return { label: (z ? nm(c, z.name) : E2("Ya no está en tu menú", "No longer on your menu")) + (p.max > 1 ? E2(` · hasta ${p.max}`, ` · up to ${p.max}`) : ""), price: suma(p.extra) ?? "", disabled: !z || !!z.mal }; }) },
      { type: "acts", items: [{ l: E2("Editar parte", "Edit part"), v: "soft", onClick: () => abre(i) }] }); return; }
    out.push({ type: "field", k: E2(`PARTE ${i + 1}`, `PART ${i + 1}`), val: h.es, max: 40, count: `${h.es.length}/40`, ph: E2("Ej. Elige la carne, Acompañante, Bebida", "e.g. Choose the meat, Side, Drink"), onChange: (v) => pon(i, { es: v.slice(0, 40) }) },
      { type: "field", k: E2("EN INGLÉS", "IN ENGLISH"), val: h.en, max: 40, ph: h.es, help: E2("Si lo dejas vacío, se ve en español.", "If empty, it shows in Spanish."), onChange: (v) => pon(i, { en: v.slice(0, 40) }) },
      { type: "rows", items: [{ icon: "check", t: E2("Obligatorio", "Required"), s: h.req ? E2("Tiene que elegir antes de agregar el combo.", "They must choose before adding the combo.") : E2("Puede agregar el combo sin elegir.", "They can add the combo without choosing."), tgOn: h.req, onTg: () => pon(i, h.req ? { req: false, min: 0 } : { req: true, min: 1 }) }] });
    if (h.req) out.push({ type: "step", t: E2("Elige al menos", "Pick at least"), v: String(h.min), onM: () => pon(i, { min: Math.max(1, h.min - 1) }), onP: () => pon(i, { min: Math.min(ELIGE_MAX, h.min + 1), max: Math.max(h.max, Math.min(ELIGE_MAX, h.min + 1)) }) });
    out.push({ type: "step", t: E2("Elige hasta", "Pick up to"), s: E2("Cuenta unidades: el mismo plato dos veces son dos.", "Counts units: the same item twice is two."), v: String(h.max), onM: () => { const m = Math.max(1, h.max - 1); pon(i, { max: m, min: Math.min(h.min, m), p: h.p.map((p) => ({ ...p, max: Math.min(p.max, m) })) }); }, onP: () => pon(i, { max: Math.min(ELIGE_MAX, h.max + 1) }) });

    const ponP = (id: string, y: Partial<HuecoIn["p"][number]>) => pon(i, { p: h.p.map((p) => (p.id === id ? { ...p, ...y } : p)) });
    if (h.p.length) out.push({ type: "group", k: E2(`PLATOS DE ESTA PARTE · ${h.p.length}`, `ITEMS IN THIS PART · ${h.p.length}`) });
    for (const p of h.p) {
      const z = Z.get(p.id), ab = ui.cbP === p.id, mal = !z || z.mal, fila: Fila = { key: p.id, compact: true, ...(z?.img ? { img: `url("${z.img}")`, imgW: "40px" } : { imgIni: z?.name.es.slice(0, 1) || "·", imgW: "40px" }), t: z ? nm(c, z.name) : E2("Ya no está en tu menú", "No longer on your menu"), r: suma(p.extra), chev: false, onClick: () => c.setUi({ cbP: ab ? null : p.id }),
        s: p.max > 1 ? E2(`Hasta ${p.max} veces`, `Up to ${p.max} times`) : undefined, ...(mal ? { m: (z?.mal ? motivo(c, z.mal) : motivo(c, "quitado")).toUpperCase(), mFg: "var(--tl-danger)" } : centavosDe(p.extra) === null ? { tag: E2("PON CUÁNTO SUMA", "SET WHAT IT ADDS"), tone: "action" } : {}), ...(ab ? { bd: "1.5px solid var(--tl-ink)" } : {}) };
      out.push({ type: "rows", items: [fila] });
      if (!ab) continue;
      out.push({ type: "field", k: E2("CUÁNTO SUMA AL PRECIO", "ADDS TO THE PRICE"), val: p.extra, pre: "+$", im: "decimal", ph: "0", help: E2("Si no cuesta más, escribe 0.", "If it costs nothing extra, type 0."), onChange: (v) => ponP(p.id, { extra: v.replace(/[^0-9.]/g, "").slice(0, 7) }) });
      if (z?.abre) out.push({ type: "note", tone: "info", icon: "info", t: E2("Tiene sus propias opciones: se elige una sola vez y el cliente también las escoge.", "It has its own options: it is picked once and the client chooses them too.") });
      else if (h.max > 1) out.push({ type: "step", t: E2("Cuántas veces se puede elegir", "How many times it can be picked"), v: String(p.max), onM: () => ponP(p.id, { max: Math.max(1, p.max - 1) }), onP: () => ponP(p.id, { max: Math.min(h.max, p.max + 1) }) });
      out.push({ type: "acts", items: [{ l: E2("Listo", "Done"), v: "soft", icon: "check", onClick: () => c.setUi({ cbP: null }) }, { l: E2("Quitar del combo", "Remove from combo"), icon: "trash", onClick: () => { pon(i, { p: h.p.filter((y) => y.id !== p.id) }); c.setUi({ cbP: null }); } }] });
    }
    // Los platos que pueden ir, por su categoría; con muchos, se buscan.
    const q = String(ui.cbQ ?? "").trim().toLowerCase(), caben = pueden.filter((z) => !h.p.some((p) => p.id === z.id) && (!q || `${z.name.es} ${z.name.en ?? ""}`.toLowerCase().includes(q)));
    if (h.p.length < PARTES_MAX) {
      if (pueden.length > 12) out.push({ type: "search", val: ui.cbQ ?? "", ph: E2("Buscar un plato", "Search an item"), onChange: (v) => c.setUi({ cbQ: v }), onClear: () => c.setUi({ cbQ: "" }) });
      const secs = [...(c.menu?.sections ?? []).map((s) => ({ id: s.id as string | null, k: nm(c, s.name) })), { id: null, k: E2("Sin categoría", "No category") }];
      for (const s of secs) { const its = caben.filter((z) => (z.sec ?? null) === s.id); if (its.length) out.push({ type: "chips", k: `${E2("AGREGAR", "ADD")} · ${s.k.toUpperCase()}`, items: its.map((z: PiezaCombo) => ({ l: nm(c, z.name), v: "filter", onClick: () => pon(i, { p: [...h.p, { id: z.id, extra: "0", max: 1 }] }) })) }); }
      if (!pueden.length) out.push({ type: "note", tone: "warn", t: E2("Ningún otro plato de tu menú puede ir en este combo.", "No other item on your menu can go in this combo.") });
      if (noPueden.length) out.push({ type: "acts", items: [{ l: ui.cbNo ? E2("Ocultar los que no pueden ir", "Hide the ones that cannot go") : E2(`Ver los que no pueden ir · ${noPueden.length}`, `See the ones that cannot go · ${noPueden.length}`), v: "soft", onClick: () => c.setUi({ cbNo: !ui.cbNo }) }] });
      if (ui.cbNo && noPueden.length) out.push({ type: "rows", items: noPueden.map((z): Fila => ({ key: z.id, compact: true, dim: true, chev: false, t: nm(c, z.name), s: motivo(c, z.mal!) })) });
    }
    if (h.p.length && !llena(h)) out.push({ type: "note", tone: "warn", t: E2(`Con estos platos no se pueden elegir ${h.min}. Agrega otro o deja repetir.`, `These items are not enough to pick ${h.min}. Add another or allow repeats.`) });
    out.push({ type: "acts", items: [{ l: E2("Listo", "Done"), v: "soft", icon: "check", onClick: () => abre(-1) }, ...(i > 0 ? [{ l: E2("Subir", "Move up"), onClick: () => cambia(i, i - 1) }] : []), ...(i < H.length - 1 ? [{ l: E2("Bajar", "Move down"), onClick: () => cambia(i, i + 1) }] : []),
      ...(H.length > 1 ? [{ l: E2("Quitar parte", "Remove part"), icon: "trash", onClick: () => { F.set({ h: H.filter((_, j) => j !== i) }); abre(-1); } }] : [])] });
  });

  out.push({ type: "note", tone: "info", icon: "info", t: E2("Cada parte descuenta su propio inventario. Si se agota, no se puede elegir; si no queda ninguna de una parte obligatoria, el combo sale agotado.", "Each part takes from its own stock. If it runs out, it cannot be picked; if a required part has none left, the combo shows as sold out.") });
  if (malas.length) out.push({ type: "note", falta: true, tone: "danger", t: E2("Hay platos que ya no pueden ir en este combo. Quítalos para guardar.", "Some items can no longer go in this combo. Remove them to save.") });
  const falta = [H.some((h) => h.es.trim().length < 2) ? E2("el nombre de cada parte", "the name of each part") : null, H.some((h) => !h.p.length) ? E2("al menos un plato en cada parte", "at least one item in each part") : null,
    H.some((h) => h.p.some((p) => centavosDe(p.extra) === null)) ? E2("cuánto suma cada plato", "how much each item adds") : null, H.some((h) => h.p.length && !llena(h)) ? E2("platos bastantes para elegir", "enough items to pick from") : null].filter(Boolean);
  if (falta.length && F.dirty) out.push({ type: "note", falta: true, tone: "warn", t: E2(`Para guardar falta: ${falta.join(" · ")}.`, `To save, add: ${falta.join(" · ")}.`) });
  return { blocks: out, tail: quitar, ed: { F, l: x.combo ? E2("Guardar", "Save") : E2("Crear combo", "Create combo"), valid: !falta.length && !malas.length, always: !x.combo, apply: (d: { h: HuecoIn[] }) => comboGuardar(c.d.id, x.item, d.h), onDone: () => { c.setUi({ cbSel: null, cbP: null, cbQ: "", cbNo: false }); volver(); } } };
}
