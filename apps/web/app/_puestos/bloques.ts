/* P-3 · Lo que se hace con un puesto, en bloques del panel: lo usan Mi puesto (/puesto/[id], el vendedor) y el panel del mercado (/panel/{id}/puestos).
   Solo pinta y manda: quién puede y qué pasa lo decide el servidor (lib/puestos.ts). */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { ApartadoPuesto, MiPuesto, PasoApartado, ProductoIn, ProductoMio, ProgramasIn } from "@/lib/puestos";
import { ESTADOS, MOTIVOS, MOTIVOS_CANCELAR, PAGOS, POR, PRECIO_PUESTO, TOPE_PUESTO, type Bi } from "@/lib/puestos-comun";
import { diaTexto, horaPared } from "@/lib/encargos-comun";
import { cajaCantidad, cajaDinero, confirmaPrecio, textoDeCentavos, usd, type CambioPrecio, type EstadoConfirma } from "@/lib/dinero-comun";
import { subirFoto } from "@/lib/subir-foto";
import { fotoCss } from "@tolatino/ui";

export type ResUi = { ok: boolean; mensaje?: Bi; confirma?: CambioPrecio[] };
export type PuestoApi = {
  E2: (a: string, b: string) => string; es: boolean; desk: boolean; pending: boolean; cat: boolean; ord: boolean;
  ui: Record<string, any>; setUi: (p: Record<string, any>) => void; toast: (t: string) => void; // eslint-disable-line @typescript-eslint/no-explicit-any
  run: (f: () => Promise<any>, ok?: string, after?: (r: any) => void) => unknown; pick: (cb: (f: File[]) => void) => void; // eslint-disable-line @typescript-eslint/no-explicit-any
  ficha: (x: { vende: Bi; foto: string | null; pagos: string[]; programas: ProgramasIn; confirmar?: boolean }) => Promise<ResUi>;
  producto: (id: string | null, x: ProductoIn) => Promise<ResUi>;
  hay: (producto: string, hay: boolean) => Promise<ResUi>; quitar: (producto: string) => Promise<ResUi>; renovar: () => Promise<ResUi>;
  paso: (numero: string, paso: PasoApartado, motivo?: string) => Promise<ResUi>; noVa: (fecha: string) => Promise<ResUi>; siVa: (fecha: string) => Promise<ResUi>;
};
export const fotoBloque = (url: string | null) => (url ? fotoCss(`url("${url}")`, 160) : "");
export const programasFilas = (a: Pick<PuestoApi, "E2">, g: ProgramasIn, poner: (g: ProgramasIn) => void): Fila[] => {
  const { E2 } = a, f = (k: keyof ProgramasIn, t: string): Fila => ({ icon: "card", t, tgOn: g[k], onTg: () => poner({ ...g, [k]: !g[k] }) });
  return [f("snap", "SNAP (EBT)"), f("wic", E2("Vales de WIC para mercados", "WIC farmers market checks")), f("mayores", E2("Vales para personas mayores", "Senior farmers market checks"))];
};
export const pagosChips = (es: boolean, k: string, v: string[], poner: (v: string[]) => void): Bloque => ({ type: "chips", k,
  items: Object.entries(PAGOS).map(([id, t]) => ({ l: es ? t.es : t.en, v: v.includes(id) ? "selected" : "filter", onClick: () => poner(v.includes(id) ? v.filter((x) => x !== id) : [...v, id]) })) });
export const subir = async (a: PuestoApi, file: File, listo: (id: string, url: string) => void) => {
  const r = await subirFoto(file).catch(() => null);
  if (r?.ok && r.id && r.url) listo(r.id, r.url);
  else a.toast(r?.mensaje ? (a.es ? r.mensaje.es : r.mensaje.en) : a.E2("No se pudo subir la foto.", "Could not upload the photo."));
};

function lineas(x: ApartadoPuesto, es: boolean) {
  return x.lineas.map((l) => `${l.q} × ${es ? l.nombre.es : l.nombre.en}${l.falta ? (es ? " (ya no hay)" : " (not available)") : ""}`).join(" · ");
}
export function apartadosBloques(p: MiPuesto, a: PuestoApi): Bloque[] {
  const { E2, es, ui, setUi } = a, B: Bloque[] = [], n = (t: Bi) => (es ? t.es : t.en);
  if (p.proximo) B.push({ type: "note", tone: "info", icon: "calendar", t: `${E2("Próximo día de mercado: ", "Next market day: ")}${n(p.proximo.dia)}, ${horaPared(p.proximo.abre)}–${horaPared(p.proximo.cierra)}.` });
  else B.push({ type: "note", tone: "warn", icon: "calendar", t: E2("No hay un próximo día de mercado en el horario.", "There is no upcoming market day in the hours.") });
  const fila = (x: ApartadoPuesto): Fila => {
    const hecho = (paso: PasoApartado, ok: string, motivo?: string) => () => a.run(() => a.paso(x.numero, paso, motivo), ok, () => setUi({ cxPst: null }));
    const acts: NonNullable<Fila["acts"]> = [];
    if (x.estado === "pendiente") acts.push({ l: E2("Aceptar", "Accept"), v: "primary", off: a.pending, onClick: hecho("aceptar", E2("Aceptado. Le avisamos.", "Accepted. We let them know.")) },
      { l: E2("No hay", "Not available"), v: "secondary", off: a.pending, onClick: () => { if (window.confirm(E2(`¿Decirle a ${x.cliente} que no hay? Se cancela su apartado.`, `Tell ${x.cliente} it is not available? Their reservation is canceled.`))) hecho("no_hay", E2("Cancelado. Le avisamos.", "Canceled. We let them know."))(); } });
    if (x.estado === "aceptado" && x.empezo) acts.push({ l: E2("Recogido", "Picked up"), v: "primary", off: a.pending, onClick: hecho("recogido", E2("Marcado como recogido.", "Marked as picked up.")) },
      { l: E2("No recogido", "Not picked up"), v: "secondary", off: a.pending, onClick: hecho("no_recogido", E2("Marcado.", "Marked.")) });
    if (x.estado === "no_recogido") acts.push({ l: E2("Sí lo recogió", "They did pick it up"), v: "secondary", off: a.pending, onClick: hecho("recogido", E2("Marcado como recogido.", "Marked as picked up.")) });
    if ((x.estado === "pendiente" || x.estado === "aceptado") && ui.cxPst !== x.numero) acts.push({ l: E2("Cancelar", "Cancel"), v: "secondary", off: a.pending, onClick: () => setUi({ cxPst: x.numero }) });
    const est = ESTADOS[x.estado];
    return { key: x.numero, icon: "bag", t: `${x.cliente} · ${usd(x.total)}`, s: lineas(x, es),
      m: [x.numero, n(x.dia).toUpperCase(), x.estado === "pendiente" ? `${E2("CONTESTA ANTES DEL", "ANSWER BY")} ${n(x.responde).toUpperCase()}` : "", x.motivo ? n(x.motivo).toUpperCase() : "", x.nota ? `${E2("NOTA", "NOTE")}: ${x.nota}` : ""].filter(Boolean).join(" · "),
      tag: n(est).toUpperCase(), tone: x.estado === "pendiente" ? "action" : x.estado === "aceptado" ? "signal" : "neutral", acts: acts.length ? acts : undefined };
  };
  const vivos = p.apartados.filter((x) => x.estado === "pendiente" || x.estado === "aceptado"), antes = p.apartados.filter((x) => !vivos.includes(x));
  if (!p.apartados.length) B.push({ type: "empty", icon: "bag", t: E2("Todavía no hay apartados", "No reservations yet"), s: E2("Cuando alguien aparte algo, sale aquí. Se paga en el puesto.", "When someone reserves, it shows here. They pay at the stall.") });
  if (vivos.length) B.push({ type: "rows", k: E2("APARTADOS", "RESERVATIONS"), items: vivos.map(fila) });
  const cx = vivos.find((x) => x.numero === ui.cxPst);
  if (cx) B.push({ type: "chips", k: E2(`CANCELAR EL DE ${cx.cliente.toUpperCase()} · ¿POR QUÉ?`, `CANCEL ${cx.cliente.toUpperCase()}’S · WHY?`),
    items: [...MOTIVOS_CANCELAR.map((m) => ({ l: n(MOTIVOS[m]!), v: "filter", onClick: () => a.run(() => a.paso(cx.numero, "cancelar", m), E2("Cancelado. Le avisamos.", "Canceled. We let them know."), () => setUi({ cxPst: null })) })), { l: E2("Volver", "Back"), v: "filter", onClick: () => setUi({ cxPst: null }) }] });
  if (antes.length) B.push({ type: "rows", k: E2("ÚLTIMOS 7 DÍAS", "LAST 7 DAYS"), items: antes.map(fila) });
  if (p.proximo) B.push({ type: "acts", items: [{ l: `${E2("No voy el ", "I will not go on ")}${n(p.proximo.dia)}`, v: "secondary", icon: "close", off: a.pending,
    onClick: () => { if (window.confirm(E2("¿No vas ese día? Se cancelan los apartados de ese día y avisamos a cada persona.", "Not going that day? That day’s reservations are canceled and we tell each person."))) a.run(() => a.noVa(p.proximo!.fecha), E2("Listo. Avisamos a quienes apartaron.", "Done. We told those who reserved.")); } }] });
  if (p.noVa.length) B.push({ type: "rows", k: E2("DÍAS QUE NO VAS", "DAYS YOU SKIP"), items: p.noVa.map((f) => ({ key: f, icon: "calendar", t: n(diaTexto(f)), compact: true, acts: [{ l: E2("Sí voy", "I am going"), v: "secondary", off: a.pending, onClick: () => a.run(() => a.siVa(f), E2("Listo: sales para ese día.", "Done: you show for that day.")) }] })) });
  return B;
}

type Form = { id: string | null; es: string; en: string; des: string; den: string; por: string; precio: string; tope: string; foto: string | null; url: string | null; esta: boolean };
const formDe = (x: ProductoMio | null): Form => ({ id: x?.id ?? null, es: x?.nombre.es ?? "", en: x && x.nombre.en !== x.nombre.es ? x.nombre.en : "", des: x?.detalle.es ?? "", den: x && x.detalle.en !== x.detalle.es ? x.detalle.en : "",
  por: x?.por ?? "unidad", precio: x ? textoDeCentavos(x.cents) : "", tope: x?.tope == null ? "" : String(x.tope), foto: x?.fotoId ?? null, url: x?.foto ?? null, esta: x ? x.esta : true });

export function productosBloques(p: MiPuesto, a: PuestoApi): Bloque[] {
  const { E2, es, ui, setUi } = a, B: Bloque[] = [], n = (t: Bi) => (es ? t.es : t.en);
  const F = ui.prodPst as Form | undefined | null, poner = (x: Partial<Form>) => setUi({ prodPst: { ...F!, ...x } });
  if (F) {
    const precio = cajaDinero(E2, { k: E2("PRECIO", "PRICE"), val: F.precio, cero: false, ph: "3.50", onChange: (v) => poner({ precio: v }), ...PRECIO_PUESTO });
    const tope = cajaCantidad(E2, { k: E2("TOPE POR DÍA DE MERCADO · OPCIONAL", "LIMIT PER MARKET DAY · OPTIONAL"), val: F.tope, decimales: 0, ph: E2("Sin tope", "No limit"), onChange: (v) => poner({ tope: v }), help: E2("Cuántos se pueden apartar para un mismo día.", "How many can be reserved for the same day."), ...TOPE_PUESTO });
    const valido = F.es.trim().length >= 2 && !!precio.leido?.ok && tope.leido?.ok !== false;
    const conf = confirmaPrecio(E2, { estado: ui.confPst as EstadoConfirma, poner: (x) => setUi({ confPst: x }), huella: `${F.id} ${F.precio}` }), hecho = () => setUi({ prodPst: null });
    B.push({ type: "group", k: F.id ? E2("EDITAR PRODUCTO", "EDIT ITEM") : E2("PRODUCTO NUEVO", "NEW ITEM"), first: true },
      { type: "field", k: E2("NOMBRE (ESPAÑOL)", "NAME (SPANISH)"), val: F.es, onChange: (v) => poner({ es: v }), ph: E2("Tomate de la casa", "Tomate de la casa"), max: 60 },
      { type: "field", k: E2("NOMBRE EN INGLÉS · OPCIONAL", "NAME IN ENGLISH · OPTIONAL"), val: F.en, onChange: (v) => poner({ en: v }), ph: "Home-grown tomatoes", max: 60 },
      { type: "field", k: E2("DETALLE · OPCIONAL", "DETAIL · OPTIONAL"), val: F.des, onChange: (v) => poner({ des: v }), ph: E2("Unas 3 lb", "Unas 3 lb"), max: 80 },
      { type: "field", k: E2("DETALLE EN INGLÉS · OPCIONAL", "DETAIL IN ENGLISH · OPTIONAL"), val: F.den, onChange: (v) => poner({ den: v }), ph: "About 3 lb", max: 80 },
      { type: "chips", k: E2("CÓMO SE VENDE", "HOW IT IS SOLD"), items: Object.entries(POR).map(([id, t]) => ({ l: n(t), v: F.por === id ? "selected" : "filter", onClick: () => poner({ por: id }) })) },
      precio, tope,
      { type: "rows", items: [{ icon: "calendar", t: E2("Lo hay para el próximo día", "Available for the next day"), s: p.proximo ? n(p.proximo.dia) : undefined, tgOn: F.esta, onTg: () => poner({ esta: !F.esta }) }] },
      { type: "photos", k: E2("FOTO · OPCIONAL", "PHOTO · OPTIONAL"), cols: 3, items: F.url ? [{ bg: fotoBloque(F.url), tag: E2("Quitar", "Remove"), onClick: () => poner({ foto: null, url: null }) }] : [], addL: F.url ? undefined : E2("Subir foto", "Upload photo"),
        onAdd: F.url ? undefined : () => a.pick((fs) => { void subir(a, fs[0]!, (id, url) => poner({ foto: id, url })); }) },
      ...conf.bloques((f) => a.run(f, E2("Guardado.", "Saved."), hecho)),
      ...((() => { const L = [F.es.trim().length < 2 && E2("el nombre", "the name"), !precio.leido?.ok && E2("el precio", "the price"), tope.leido?.ok === false && E2("revisar el tope", "a valid limit")].filter(Boolean); return L.length ? [{ type: "note", falta: true, tone: "warn", t: `${E2("Para guardar falta: ", "To save, add: ")}${L.join(" · ")}.` } as Bloque] : []; })()),
      { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "primary", icon: "check", off: a.pending || !valido, onClick: () => a.run(() => conf.con((confirmado) => a.producto(F.id, { nombre: { es: F.es, en: F.en }, detalle: { es: F.des, en: F.den }, por: F.por, precio: F.precio, foto: F.foto, tope: F.tope, esta: F.esta, confirmado })), E2("Guardado.", "Saved."), () => setUi({ prodPst: null })) },
        { l: E2("Mejor no", "Never mind"), v: "secondary", icon: "close", onClick: () => setUi({ prodPst: null }) }] });
    return B;
  }
  if (p.renovables > 0 && p.proximo) B.push({ type: "note", tone: "info", icon: "calendar", t: E2(`La semana pasada trajiste ${p.renovables} ${p.renovables === 1 ? "producto" : "productos"}.`, `Last time you brought ${p.renovables} ${p.renovables === 1 ? "item" : "items"}.`),
    cta: E2("Lo mismo que la semana pasada", "Same as last week"), onCta: () => a.run(a.renovar, E2("Listo: tu lista sale para el próximo día.", "Done: your list shows for the next day.")) });
  if (!p.productos.length) B.push({ type: "empty", icon: "bag", t: E2("Todavía no hay productos", "No items yet"), s: E2("Agrega lo que traes: nombre, precio y cómo se vende.", "Add what you bring: name, price and how it is sold.") });
  else B.push({ type: "rows", k: E2("PRODUCTOS", "ITEMS"), items: p.productos.map((x): Fila => ({ key: x.id, img: x.foto ? `url("${x.foto}")` : undefined, icon: x.foto ? undefined : "bag", t: n(x.nombre),
    s: [n(x.detalle), `${usd(x.cents)} ${n(POR[x.por] ?? POR.unidad!)}`, x.tope ? E2(`hasta ${x.tope} por día`, `up to ${x.tope} a day`) : ""].filter(Boolean).join(" · "),
    ...(x.oculto != null ? { m: `${E2("OCULTO POR TO’LATINO", "HIDDEN BY TO’LATINO")}: ${x.oculto}`, mFg: "var(--tl-danger)" } : {}),
    tag: x.oculto != null ? E2("OCULTO", "HIDDEN") : x.esta && p.proximo ? E2("ESTA SEMANA", "THIS WEEK") : E2("SUELE TRAER", "USUALLY HAS"), tone: x.oculto != null ? "danger" : x.esta ? "signal" : "neutral",
    acts: [x.esta ? { l: E2("Ya no traigo", "Not bringing it"), v: "secondary", off: a.pending, onClick: () => { if (window.confirm(E2("¿Ya no lo traes? Avisamos a quienes lo apartaron.", "Not bringing it? We tell those who reserved it."))) a.run(() => a.hay(x.id, false), E2("Listo.", "Done.")); } }
      : { l: E2("Lo hay", "Available"), v: "primary", off: a.pending, onClick: () => a.run(() => a.hay(x.id, true), E2("Listo: sale para el próximo día.", "Done: it shows for the next day.")) },
    { l: E2("Editar", "Edit"), v: "secondary", onClick: () => setUi({ prodPst: formDe(x) }) },
    { l: E2("Quitar", "Remove"), v: "secondary", off: a.pending, onClick: () => { if (window.confirm(E2("¿Quitarlo de la lista?", "Remove it from the list?"))) a.run(() => a.quitar(x.id), E2("Quitado.", "Removed.")); } }] })) });
  B.push({ type: "acts", items: [{ l: E2("Agregar producto", "Add item"), v: "primary", icon: "plus", onClick: () => setUi({ prodPst: formDe(null) }) }] });
  return B;
}

export function fichaBloques(p: MiPuesto, a: PuestoApi): Bloque[] {
  const { E2, es, ui, setUi } = a;
  const base = { es: p.vende.es, en: p.vende.en === p.vende.es ? "" : p.vende.en, foto: p.fotoId, url: p.foto, pagos: p.pagos, g: { snap: p.programas.snap, wic: p.programas.wic, mayores: p.programas.mayores } };
  const F = (ui[`fichaPst${p.id}`] as typeof base | undefined) ?? base, poner = (x: Partial<typeof base>) => setUi({ [`fichaPst${p.id}`]: { ...F, ...x } });
  // Guardar no toca la fecha de SNAP y vales; confirmarla es otro botón (o cambiarlos).
  const guardar = (confirmar: boolean) => a.run(() => a.ficha({ vende: { es: F.es, en: F.en }, foto: F.foto, pagos: F.pagos, programas: F.g, confirmar }), E2("Guardado · tu página ya lo dice.", "Saved · your page says so now."), () => setUi({ [`fichaPst${p.id}`]: undefined }));
  return [
    { type: "field", k: E2("QUÉ VENDES (ESPAÑOL)", "WHAT YOU SELL (SPANISH)"), val: F.es, onChange: (v) => poner({ es: v }), ph: E2("Verduras de la finca, miel", "Farm vegetables, honey"), max: 140 },
    { type: "field", k: E2("EN INGLÉS · OPCIONAL", "IN ENGLISH · OPTIONAL"), val: F.en, onChange: (v) => poner({ en: v }), ph: "Farm vegetables, honey", max: 140 },
    { type: "photos", k: E2("FOTO DEL PUESTO", "STALL PHOTO"), cols: 3, items: F.url ? [{ bg: fotoBloque(F.url), tag: E2("Quitar", "Remove"), onClick: () => poner({ foto: null, url: null }) }] : [], addL: F.url ? undefined : E2("Subir foto", "Upload photo"),
      onAdd: F.url ? undefined : () => a.pick((fs) => { void subir(a, fs[0]!, (id, url) => poner({ foto: id, url })); }) },
    pagosChips(es, E2("CÓMO TE PAGAN EN EL PUESTO", "HOW YOU GET PAID AT THE STALL"), F.pagos, (v) => poner({ pagos: v })),
    { type: "rows", k: E2("SNAP Y VALES · SOLO INFORMA; LA APP NO LOS COBRA", "SNAP AND CHECKS · INFORMATION ONLY; THE APP DOES NOT CHARGE THEM"), items: programasFilas(a, F.g, (g) => poner({ g })) },
    ...(p.programas.vencido ? [{ type: "note", tone: "warn", icon: "warning", t: E2("Hace más de un año que no se confirma: ya no sale en la página. Si sigue igual, toca «Guardar y confirmar hoy».", "Not confirmed for over a year: it no longer shows on the page. If it is still true, tap “Save and confirm today”.") } as Bloque] : []),
    { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "primary", icon: "check", off: a.pending, onClick: () => guardar(false) },
      ...(F.g.snap || F.g.wic || F.g.mayores ? [{ l: E2("Guardar y confirmar hoy", "Save and confirm today"), v: "secondary", icon: "calendar", off: a.pending, onClick: () => guardar(true) }] : [])] },
  ];
}
/* Las pestañas de un puesto. Quien no tiene la parte no ve la pestaña (y el servidor no le manda lo que no le toca). */
export function puestoBloques(p: MiPuesto, a: PuestoApi): Bloque[] {
  const { E2, ui, setUi } = a, pend = p.apartados.filter((x) => x.estado === "pendiente").length;
  const T: [string, string][] = [...(a.ord ? [["ap", E2("Apartados", "Reservations")] as [string, string]] : []), ...(a.cat ? [["pr", E2("Productos", "Items")], ["fi", E2("Ficha", "Details")]] as [string, string][] : [])];
  const tab = T.some(([k]) => k === ui.tabPst) ? (ui.tabPst as string) : T[0]?.[0];
  return [
    ...(p.oculto != null ? [{ type: "note", tone: "danger", icon: "warning", t: `${E2("To’Latino ocultó este puesto", "To’Latino hid this stall")}: ${p.oculto}` } as Bloque] : []),
    ...(T.length > 1 ? [{ type: "tabs", items: T.map(([k, l]) => ({ l, n: k === "ap" && pend ? String(pend) : undefined, on: tab === k, onClick: () => setUi({ tabPst: k, prodPst: null, cxPst: null }) })) } as Bloque] : []),
    ...(tab === "ap" ? apartadosBloques(p, a) : tab === "pr" ? productosBloques(p, a) : tab === "fi" ? fichaBloques(p, a) : []),
  ];
}
