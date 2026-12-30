"use client";
/* C-7c (plan docs/diseno/plan/comida-parte-2.md; dibujos aprobados) · El pastel a la medida en el panel del negocio de Comida: la entrada en «Lo que vendes», los pedidos por lo que les toca, ponerle precio,
   «No puedo hacerlo» y los ajustes de cada pastel. Todo con los bloques del panel; lo que se puede hacer lo decide el servidor (lib/medida-panel.ts).
   Comparado (BU): Square (el estimado que el cliente aprueba y paga) y Etsy (el pedido a la medida se contesta con un precio, desde el mismo mensaje). */
import { fotoFondo, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { CLASE_IMPUESTO_NOMBRE } from "@/lib/clases-impuesto";
import { cajaDinero, leerDinero, LIM_NUM, textoDeCentavos, usd } from "@/lib/dinero-comun";
import { NOMBRES, type Clave } from "@/lib/dieta";
import { diaLargo, franjaTexto, horaPared } from "@/lib/encargos-comun";
import { MOTIVOS } from "@/lib/medida-comun";
import type { FilaMedida, MedidaPanel, MedidasPanel, PastelPanel } from "@/lib/medida-panel";
import { nombreVisible } from "@/lib/textos-cuenta";
import { fotoDe, subirFoto } from "@/lib/subir-foto";
import { medidaGuardar, medidaNoPuedo, medidaPrecio, medidaPreguntar, medidaQuitar } from "./acciones-medida";
import { diaChip, dos, grupo, mayus, type Lista } from "./Fogon";
import type { Ctx, Sec } from "./Panel";

const puede = (c: Ctx, p: string) => c.d.kind === "owner" || c.d.partes.includes("all") || c.d.partes.includes(p);

export type MedData = { vista: "entrada" | "lista" | "ajustes" | "pastel" | "ver" | "no"; panel: MedidasPanel; id: string | null; m?: MedidaPanel | null; comNormal?: number };
const ruta = (c: Ctx, x = "") => `/panel/${c.d.id}/pasteles${x}`;
const nm = (c: Ctx, b: { es: string; en: string } | null) => (b ? (c.es ? b.es : b.en || b.es) : "");
const MITAD = "minmax(0,1fr) minmax(0,1fr)";
const largo = (c: Ctx, pared: string) => `${nm(c, diaLargo(pared.slice(0, 10)))}, ${horaPared(pared.slice(11))}`;
const quien = (c: Ctx, x: { cliente: string }) => nombreVisible(x.cliente || null, c.es);
const titulo = (c: Ctx, x: FilaMedida) => `${nm(c, x.nombre)} · ${c.E2(`${x.porciones} porciones`, `${x.porciones} servings`)}`;

/* Lo que vendes · la entrada. null: la ciudad no lo tiene y nunca ofreció uno. */
export function filaPasteles(c: Ctx): Bloque | null {
  const { E2 } = c, p = c.med?.panel;
  if (!p || (!p.ciudad && !p.pasteles.length)) return null;
  const n = p.esperan.length, hay = p.pasteles.filter((x) => x.activo).length;
  return { type: "rows", items: [{ icon: "calendar", t: E2("Pasteles a la medida", "Custom cakes"), s: n ? E2(`${n} ${n === 1 ? "espera" : "esperan"} tu precio`, `${n} awaiting your price`) : hay ? E2(`${hay} en tu menú`, `${hay} on your menu`) : E2("Te piden precio y pagan al aprobarlo.", "Customers ask for a price and pay on approval."),
    tag: n ? E2("POR RESPONDER", "TO ANSWER") : null, tone: "action", chev: true, bd: n ? "1.5px solid var(--tl-ink)" : undefined, onClick: () => c.nav(ruta(c, puede(c, "ord") && (hay || n || !puede(c, "cat")) ? "" : "/ajustes")) }] };
}
/* Hoy · los que esperan precio: se cierran solos a las 24 horas. null: ninguno. */
export function filaPastelesHoy(c: Ctx): Bloque | null {
  const { E2 } = c, n = c.med?.panel.esperan.length ?? 0;
  return n ? { type: "rows", k: E2("PASTELES A LA MEDIDA", "CUSTOM CAKES"), items: [{ icon: "calendar", t: E2("Pasteles por cotizar", "Cakes to price"), s: E2(`${n} ${n === 1 ? "espera" : "esperan"} tu precio`, `${n} awaiting your price`), tag: E2("POR RESPONDER", "TO ANSWER"), tone: "action", chev: true, bd: "1.5px solid var(--tl-ink)", onClick: () => c.nav(ruta(c)) }] } : null;
}
const avisoDe = (c: Ctx, P: MedidasPanel): Bloque | null => {
  const { E2 } = c, t = P.pausado ? E2(`To’Latino lo pausó en tu negocio. Motivo: ${P.pausado}`, `To’Latino paused this for your business. Reason: ${P.pausado}`) : !P.ciudad ? E2("No está disponible en tu ciudad ahora.", "It is not available in your city right now.") : P.falta ? nm(c, P.falta) : null;
  return t ? { type: "note", tone: "warn", icon: "warning", t } : null;
};

/* ── Los pedidos, por lo que les toca ── */
function lista(c: Ctx, P: MedidasPanel): Bloque[] {
  const { E2 } = c, foto = (x: FilaMedida) => (x.foto ? { img: `url("${x.foto}")`, imgW: "64px" } : { icon: "calendar" });
  const sub = (x: FilaMedida) => `${quien(c, x)} · ${E2("para el", "for")} ${nm(c, diaLargo(x.fecha))}`;
  const por: Fila[] = P.esperan.map((x, i) => ({ key: x.id, ...foto(x), t: titulo(c, x), s: sub(x), m: `${E2("RESPONDE ANTES DEL ", "REPLY BY ")}${largo(c, x.responde).toUpperCase()}`, mFg: "var(--tl-danger)", chev: false, acts: [{ l: c.d.soloVer ? E2("Ver", "View") : E2("Ver y poner precio", "View and set price"), v: i ? "secondary" : "primary", onClick: () => c.nav(ruta(c, `/${x.id}`)) }] }));
  const espera: Fila[] = P.mandados.map((x) => ({ key: x.id, ...foto(x), t: titulo(c, x), s: sub(x), m: x.vence ? `${E2("VALE HASTA EL ", "GOOD UNTIL ")}${diaChip(c, x.vence.slice(0, 10)).toUpperCase()}` : undefined, r: x.cents != null ? usd(x.cents) : undefined, chev: true, onClick: () => c.nav(ruta(c, `/${x.id}`)) }));
  const pagados: Fila[] = P.pagados.map((x) => ({ key: x.id, t: `${diaChip(c, x.fecha)} · ${nm(c, x.nombre)}`, s: `${quien(c, x)} · ${E2(`${x.porciones} porciones`, `${x.porciones} servings`)} · ${horaPared(x.para.slice(11))}`, r: x.cents != null ? usd(x.cents) : undefined, compact: true, chev: true, onClick: () => c.nav(`/panel/${c.d.id}/hoy?det=ped:${x.numero}`) }));
  const arriba: Lista = [{ type: "head", eye: E2("PEDIDOS", "ORDERS"), t: E2("Pasteles a la medida", "Custom cakes"), ...(puede(c, "cat") ? { act: { l: E2("Ajustes", "Settings"), v: "secondary" as const, onClick: () => c.nav(ruta(c, "/ajustes")) } } : {}) }, avisoDe(c, P)];
  if (!por.length && !espera.length && !pagados.length) return dos(c, [...arriba, { type: "empty", icon: "calendar", t: E2("Nadie espera un precio", "No one is waiting for a price"), s: P.pasteles.length ? E2("Cuando te pidan uno, sale aquí y te avisamos.", "When someone asks, it shows here and we let you know.") : E2("Agrega un pastel en Ajustes para que te lo puedan pedir.", "Add a cake in Settings so people can ask for one."), ...(P.pasteles.length || c.d.soloVer || !puede(c, "cat") ? {} : { cta: E2("Agregar un pastel", "Add a cake"), onCta: () => c.nav(ruta(c, "/ajustes/nuevo")) }) }], [], []);
  return dos(c, arriba, [grupo(E2(`ESPERAN TU PRECIO · ${por.length}`, `AWAITING YOUR PRICE · ${por.length}`)), por.length ? { type: "rows", items: por } : { type: "note", tone: "info", icon: "check", t: E2("Ya respondiste a todos.", "You’ve replied to everyone.") }],
    [espera.length ? grupo(E2(`ESPERAN AL CLIENTE · ${espera.length}`, `AWAITING THE CUSTOMER · ${espera.length}`)) : null, espera.length ? { type: "rows", items: espera } : null, pagados.length ? grupo(E2(`PAGADOS · ${pagados.length}`, `PAID · ${pagados.length}`)) : null, pagados.length ? { type: "rows", items: pagados } : null]);
}

/* ── Ver lo que pidió y ponerle precio ── */
const ESTADO = (c: Ctx, m: MedidaPanel): string => { const { E2 } = c; return m.estado === "pagada" ? E2("Ya lo pagó.", "They paid for it.") : m.estado === "retirada" ? E2("El cliente ya no lo quiere.", "The customer no longer wants it.") : m.estado === "cerrada" ? E2("To’Latino lo cerró.", "To’Latino closed it.") : m.estado === "no_puede" ? E2("Dijiste que no puedes hacerlo.", "You said you can’t make it.")
  : m.estado === "vencida" || m.estado === "precio" ? E2("El precio venció sin que lo pagara. Puede pedírtelo otra vez.", "The price expired before they paid. They can ask you again.") : E2("Pasó el plazo sin respuesta y se cerró solo. Puede pedírtelo otra vez.", "The time to reply passed and it closed on its own. They can ask you again."); };
const abierta = (m: MedidaPanel) => (m.estado === "pidiendo" || m.estado === "precio") && !m.vencida;
function ver(c: Ctx, m: MedidaPanel): Bloque[] {
  const { E2, es, d } = c, viva = abierta(m) && !d.soloVer, k = `med:${m.id}:${m.version}`;
  const F = c.form<{ precio: string; nota: string }>(k, { precio: m.estado === "precio" ? textoDeCentavos(m.cents) : "", nota: m.incluye ?? "" }), v = F.d;
  const le = leerDinero(v.precio, { min: 1, max: 10000 }), al = [...m.alergenos.map((a) => nm(c, NOMBRES[a as Clave]?.n ?? null)), m.alergiaNota ?? ""].filter(Boolean).join(", ");
  const pct = m.comision / 100, pctT = (Number.isInteger(pct) ? String(pct) : pct.toFixed(1)), quienes = quien(c, m);
  const mandar = () => { if (!le.ok) return c.toast(E2("Pon un precio entre $1 y $10,000.", "Set a price between $1 and $10,000.")); void c.run(() => medidaPrecio(d.id, m.id, { version: m.version, cents: le.v, incluye: v.nota }), E2("Precio mandado. Te avisamos cuando pague.", "Price sent. We’ll let you know when they pay."), () => c.nav(ruta(c))); };
  const kv = [{ k: E2("PORCIONES", "SERVINGS"), v: String(m.porciones) }, ...(m.sabor ? [{ k: E2("SABOR", "FLAVOR"), v: nm(c, m.sabor) }] : []), ...(m.relleno ? [{ k: E2("RELLENO", "FILLING"), v: nm(c, m.relleno) }] : []), ...(m.modo === "delivery" ? [{ k: E2("LO RECIBE", "THEY GET IT"), v: E2("A domicilio", "Delivered") }] : []), ...(al ? [{ k: E2("ALERGIAS", "ALLERGIES"), v: al, fg: "var(--tl-danger)" }] : [])];
  return dos(c, [{ type: "head", onBack: () => c.nav(ruta(c)), eye: `${quienes} · ${nm(c, diaLargo(m.fecha))}, ${m.modo === "delivery" ? franjaTexto(m.hora) : horaPared(m.hora)}`.toUpperCase(), t: nm(c, m.nombre) }],
    [m.fotos.length ? { type: "photos", k: m.fotos.length === 1 ? E2("SU FOTO", "THEIR PHOTO") : E2("SUS FOTOS", "THEIR PHOTOS"), cols: m.fotos.length === 1 ? (c.desk ? 2 : 1) : 3, items: m.fotos.map((f) => ({ key: f, bg: `url("${f}")`, onClick: () => { window.open(f, "_blank", "noopener"); } })) } : null,
      m.idea ? { type: "note", tone: "info", icon: "chat", t: m.idea } : d.soloVer ? { type: "note", tone: "info", icon: "lock", t: E2("La idea, las alergias y las fotos que mandó el cliente solo las ve el negocio.", "The customer’s idea, allergies and photos are only visible to the business.") } : null,
      { type: "kv", cols: 2, items: kv }],
    viva ? [
      cajaDinero(E2, { k: E2("TU PRECIO", "YOUR PRICE"), val: v.precio, onChange: (precio) => F.set({ precio }), ph: textoDeCentavos(m.desde), min: 1, max: 10000, cero: false, help: le.ok ? E2(`Recibes ${usd(le.v - Math.round((le.v * m.comision) / 10000))}. La comisión es del ${pctT} %.`, `You get ${usd(le.v - Math.round((le.v * m.comision) / 10000))}. The commission is ${pctT}%.`) : undefined }),
      { type: "field", k: E2("QUÉ INCLUYE", "WHAT’S INCLUDED"), area: true, rows: 3, val: v.nota, count: `${v.nota.length}/300`, max: 300, onChange: (nota) => F.set({ nota }) },
      al ? { type: "note", tone: "warn", icon: "warning", t: E2("Si le pones precio, aceptas hacerlo con esa alergia. Si no puedes, díselo en «No puedo hacerlo».", "Setting a price means you can make it with that allergy. If you can’t, tell them with “I can’t make it”.") } : null,
      { type: "note", tone: "info", icon: "calendar", t: E2(`El ${nm(c, diaLargo(m.fecha))} tienes ${m.nPagados} de ${m.cap} ${m.cap === 1 ? "pastel" : "pasteles"}. La fecha se aparta cuando pague.`, `On ${nm(c, diaLargo(m.fecha))} you have ${m.nPagados} of ${m.cap} ${m.cap === 1 ? "cake" : "cakes"}. The date is held once they pay.`) },
      { type: "acts", items: [{ l: m.estado === "precio" ? E2("Cambiar el precio", "Change the price") : E2("Mandar precio", "Send price"), v: "primary", off: c.pending, onClick: mandar }, { l: E2("Preguntar algo", "Ask a question"), v: "secondary", icon: "chat", off: c.pending, onClick: () => void c.run(() => medidaPreguntar(d.id, m.id), undefined, (r: { hilo: string }) => c.nav(`/panel/${d.id}/mensajes?det=msg:${r.hilo}`)) }] },
      { type: "acts", items: [{ l: E2("No puedo hacerlo", "I can’t make it"), v: "secondary", onClick: () => c.nav(ruta(c, `/${m.id}/no`)) }] },
    ] : [{ type: "note", tone: "info", icon: "info", t: abierta(m) ? (m.estado === "precio" ? E2("Ya tiene precio: espera al cliente.", "It has a price: waiting for the customer.") : E2("Espera el precio del negocio.", "Waiting for the business’s price.")) : ESTADO(c, m) }, m.cents != null ? { type: "kv", cols: 2, items: [{ k: E2("PRECIO", "PRICE"), v: usd(m.cents) }] } : null,
      m.numero ? { type: "acts", items: [{ l: E2(`Ver el pedido #${m.numero}`, `See order #${m.numero}`), v: "primary", onClick: () => c.nav(`/panel/${d.id}/hoy?det=ped:${m.numero}`) }] } : null], MITAD);
}

/* ── No puedo hacerlo ── */
function noPuedo(c: Ctx, m: MedidaPanel): Bloque[] {
  const { E2, d } = c, F = c.form<{ motivo: string; msg: string }>(`medno:${m.id}:${m.version}`, { motivo: "dia", msg: "" }), v = F.d, n = quien(c, m).split(" ")[0]!, mo = MOTIVOS.find((x) => x.k === v.motivo)!;
  return dos(c, [{ type: "head", onBack: () => c.nav(ruta(c, `/${m.id}`)), eye: `${quien(c, m)} · ${nm(c, m.nombre)}`.toUpperCase(), t: E2("No puedo hacerlo", "I can’t make it") }],
    [{ type: "chips", k: E2("¿POR QUÉ?", "WHY?"), items: MOTIVOS.filter((x) => x.k !== "alergia" || m.alergenos.length > 0 || !!m.alergiaNota).map((x) => ({ l: nm(c, x.l), v: v.motivo === x.k ? "selected" : "filter", onClick: () => F.set({ motivo: x.k }) })) },
      { type: "field", k: E2(`MENSAJE PARA ${n.toUpperCase()} (OPCIONAL)`, `MESSAGE TO ${n.toUpperCase()} (OPTIONAL)`), area: true, rows: 3, val: v.msg, count: `${v.msg.length}/300`, max: 300, onChange: (msg) => F.set({ msg }) },
      { type: "acts", items: [{ l: E2(`Avisar a ${n}`, `Tell ${n}`), v: "primary", off: c.pending, onClick: () => void c.run(() => medidaNoPuedo(d.id, m.id, { version: m.version, motivo: v.motivo, mensaje: v.msg }), E2("Le avisamos.", "We let them know."), () => c.nav(ruta(c))) }] }],
    [{ type: "note", tone: "info", icon: "calendar", t: mo.otraFecha ? E2(`${n} puede escoger otra fecha y pedirte precio otra vez. No se le cobró nada.`, `${n} can pick another date and ask you for a price again. They weren’t charged.`) : E2(`${n} puede cambiar lo que pide y pedirte precio otra vez. No se le cobró nada.`, `${n} can change the request and ask you for a price again. They weren’t charged.`) }], MITAD);
}

/* ── Los ajustes ── */
function ajustes(c: Ctx, P: MedidasPanel): Bloque[] {
  const { E2, d } = c, add = { l: E2("Agregar un pastel", "Add a cake"), icon: "plus", onClick: () => c.nav(ruta(c, "/ajustes/nuevo")) };
  return dos(c, [{ type: "head", onBack: () => c.nav(puede(c, "ord") ? ruta(c) : `/panel/${d.id}/vendes`), eye: E2("PASTELES A LA MEDIDA", "CUSTOM CAKES"), t: E2("Ajustes", "Settings"), s: E2("El cliente ve «Desde» y te pide precio; tú decides cuánto cuesta cada uno.", "Customers see “From” and ask you for a price; you decide what each one costs."), act: d.soloVer || !P.ciudad || !P.pasteles.length ? undefined : add }, avisoDe(c, P)],
    [P.pasteles.length ? { type: "rows", items: P.pasteles.map((p) => ({ key: p.id, ...(p.fotos[0] ? { img: fotoFondo(p.fotos[0], 360), imgW: "64px" } : { icon: "calendar" }), t: nm(c, p.nombre), s: E2(`De ${p.min} a ${p.max} porciones · pide con ${p.lead} ${p.lead === 1 ? "día" : "días"}`, `${p.min} to ${p.max} servings · ${p.lead} ${p.lead === 1 ? "day" : "days"} ahead`), r: E2(`Desde ${usd(p.desde)}`, `From ${usd(p.desde)}`), tag: p.activo ? (p.tasa ? null : E2("SIN TASA", "NO RATE")) : E2("APAGADO", "OFF"), tone: "neutral", chev: true, onClick: () => c.nav(ruta(c, `/ajustes/${p.id}`)) })) }
      : { type: "empty", icon: "calendar", t: E2("Todavía no ofreces ninguno", "You don’t offer any yet"), s: E2("Agrega el primero: sus porciones, sus sabores y con cuántos días te lo piden.", "Add the first one: its servings, its flavors and how many days ahead."), ...(d.soloVer || !P.ciudad ? {} : { cta: add.l, onCta: add.onClick }) }], []);
}
type Forma = { nombre: string; nombreEn: string; desde: string; clase: string; sabores: string[]; rellenos: string[]; min: number; max: number; lead: number; cap: number; fotos: string[]; activo: boolean };
function pastel(c: Ctx, p: PastelPanel | null): Bloque[] {
  const { E2, es, d } = c, ver = !!d.soloVer;
  const base: Forma = p ? { nombre: p.nombre.es, nombreEn: p.nombre.en, desde: textoDeCentavos(p.desde), clase: p.clase, sabores: p.sabores.map((x) => x.es), rellenos: p.rellenos.map((x) => x.es), min: p.min, max: p.max, lead: p.lead, cap: p.cap, fotos: p.fotos, activo: p.activo }
    : { nombre: "", nombreEn: "", desde: "", clase: "comida_preparada", sabores: [], rellenos: [], min: 10, max: 25, lead: 3, cap: 2, fotos: [], activo: true };
  const F = c.form<Forma>(`pastel:${p?.id ?? "nuevo"}`, base), v = F.d, foto = c.ui.mdFoto as string | null | undefined, ag = c.ui.mdAg as "sabores" | "rellenos" | null | undefined, agT = String(c.ui.mdAgT ?? "");
  const paso = (t: string, k: "min" | "max" | "lead" | "cap", a: number, z: number, s?: string): Bloque => ({ type: "step", t, s, v: String(v[k]), onM: () => F.set({ [k]: Math.max(a, v[k] - 1) }), onP: () => F.set({ [k]: Math.min(z, v[k] + 1) }) });
  const subir = () => c.pickFiles(false, async (fs) => {
    const r = await subirFoto(fotoDe("item", fs[0]!));
    if (r.ok && r.url) F.set({ fotos: [...v.fotos, r.url].slice(0, 6) }); else c.toast(r.mensaje ? r.mensaje[es ? "es" : "en"] : E2("No se pudo subir la foto.", "Couldn’t upload the photo."));
  });
  // Los puestos se quitan tocándolos; «Agregar» abre una caja corta.
  const poner = () => { const t = agT.trim().slice(0, 40); if (ag && t && !v[ag].some((x) => x.toLowerCase() === t.toLowerCase()) && v[ag].length < 12) F.set({ [ag]: [...v[ag], t] }); c.setUi({ mdAg: null, mdAgT: "" }); };
  const opciones = (k: "sabores" | "rellenos", l: string): Lista => [{ type: "chips", k: l, help: v[k].length ? E2("TOCA UNO PARA QUITARLO", "TAP ONE TO REMOVE IT") : undefined, items: [...v[k].map((x) => ({ l: x, v: "selected" as const, onClick: () => F.set({ [k]: v[k].filter((y) => y !== x) }) })), ...(v[k].length < 12 ? [{ l: E2("Agregar", "Add"), v: "filter" as const, onClick: () => c.setUi({ mdAg: ag === k ? null : k, mdAgT: "" }) }] : [])] },
    ag === k ? { type: "field", k: k === "sabores" ? E2("NUEVO SABOR", "NEW FLAVOR") : E2("NUEVO RELLENO", "NEW FILLING"), val: agT, max: 40, onChange: (x) => c.setUi({ mdAgT: x }) } : null, ag === k ? { type: "acts", items: [{ l: E2("Agregar", "Add"), v: "secondary", icon: "plus", off: !agT.trim(), onClick: poner }] } : null];
  const guardar = () => {
    const le = leerDinero(v.desde, { min: 1, max: 10000 }), falta = v.nombre.trim().length < 2 ? E2("Ponle un nombre.", "Give it a name.") : !le.ok ? E2("Pon desde cuánto cuesta, entre $1 y $10,000.", "Set the starting price, between $1 and $10,000.") : v.min > v.max ? E2("El mínimo de porciones no puede pasar del máximo.", "The minimum servings can’t be above the maximum.") : null;
    if (falta || !le.ok) return c.toast(falta ?? "");
    void c.run(() => medidaGuardar(d.id, p?.id ?? null, { nombre: { es: v.nombre, en: v.nombreEn }, desde: le.v, clase: v.clase, sabores: v.sabores, rellenos: v.rellenos, min: v.min, max: v.max, lead: v.lead, cap: v.cap, fotos: v.fotos, activo: v.activo }), E2("Guardado.", "Saved."), () => c.nav(ruta(c, "/ajustes")));
  };
  const cabeza: Bloque = { type: "head", onBack: () => c.nav(ruta(c, "/ajustes")), eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: p ? nm(c, p.nombre) : E2("Nuevo pastel", "New cake") };
  return dos(c, [cabeza],
    [{ type: "photos", k: E2("FOTOS DE TUS TRABAJOS", "PHOTOS OF YOUR WORK"), count: `${v.fotos.length}/6`, cols: 3, items: v.fotos.map((f) => ({ key: f, bg: fotoFondo(f, 360), on: foto === f, onClick: () => c.setUi({ mdFoto: foto === f ? null : f }) })), addL: E2("Agregar foto", "Add photo"), onAdd: ver || v.fotos.length >= 6 ? undefined : subir,
      selActs: foto && v.fotos.includes(foto) && !ver ? [{ l: E2("Quitar", "Remove"), icon: "trash", onClick: () => { F.set({ fotos: v.fotos.filter((x) => x !== foto) }); c.setUi({ mdFoto: null }); } }] : undefined },
      { type: "field", k: E2("NOMBRE", "NAME"), val: v.nombre, max: 60, onChange: (nombre) => F.set({ nombre }) },
      { type: "field", k: E2("NOMBRE EN INGLÉS (OPCIONAL)", "NAME IN ENGLISH (OPTIONAL)"), val: v.nombreEn, max: 60, onChange: (nombreEn) => F.set({ nombreEn }) },
      cajaDinero(E2, { k: E2("PRECIO DESDE", "STARTING PRICE"), val: v.desde, onChange: (desde) => F.set({ desde }), ph: "150", min: 1, max: 10000, cero: false }),
      ...opciones("sabores", E2("SABORES", "FLAVORS")), ...opciones("rellenos", E2("RELLENOS", "FILLINGS")),
      { type: "chips", k: E2("QUÉ ES, PARA EL IMPUESTO", "WHAT IT IS, FOR TAX"), items: (["comida_preparada", "comida_casa", "exento"] as const).map((k) => ({ l: nm(c, CLASE_IMPUESTO_NOMBRE[k]), v: v.clase === k ? "selected" : "filter", onClick: () => F.set({ clase: k }) })) }],
    [paso(E2("Porciones, mínimo", "Servings, minimum"), "min", 1, 500), paso(E2("Porciones, máximo", "Servings, maximum"), "max", 1, 500),
      paso(E2("Días de anticipación", "Days ahead"), "lead", 1, 60, E2("También es hasta cuándo se cancela gratis.", "Also the free cancellation deadline.")),
      paso(E2("Pasteles por día", "Cakes per day"), "cap", 1, 99, E2("Un día lleno ya no se puede escoger.", "A full day can’t be picked.")),
      { type: "rows", items: [{ key: "on", icon: "store", t: E2("Se puede pedir", "Can be ordered"), s: v.activo ? E2("Sale en tu menú.", "It shows on your menu.") : E2("Apagado: no sale en tu menú. Lo ya pedido sigue.", "Off: it doesn’t show on your menu. Existing requests continue."), tgOn: v.activo, onTg: () => F.set({ activo: !v.activo }) }] },
      ver ? null : { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "primary", icon: "check", off: c.pending, onClick: guardar }] },
      p && !ver ? { type: "acts", items: c.ui.mdQuitar === p.id ? [{ l: E2("Sí, quitarlo", "Yes, remove it"), v: "danger", icon: "trash", off: c.pending, onClick: () => void c.run(() => medidaQuitar(d.id, p.id), E2("Quitado de tu menú.", "Removed from your menu."), () => c.nav(ruta(c, "/ajustes"))) }, { l: E2("Dejarlo", "Keep it"), v: "secondary", onClick: () => c.setUi({ mdQuitar: null }) }] : [{ l: E2("Quitar este pastel", "Remove this cake"), v: "secondary", icon: "trash", onClick: () => c.setUi({ mdQuitar: p.id }) }] } : null], MITAD);
}

export function pastelesBloques(c: Ctx): Sec {
  const { E2 } = c, x = c.med!, P = x.panel, noEsta = (t: string, s = E2("Puede ser de otro negocio o ya no está.", "It may belong to another business or be gone.")): Bloque[] => [{ type: "head", onBack: () => c.nav(ruta(c)), t: E2("Pasteles a la medida", "Custom cakes") }, { type: "empty", icon: "calendar", t, s }];
  const p = x.vista === "pastel" && x.id !== "nuevo" ? P.pasteles.find((y) => y.id === x.id) : null;
  const blocks = (x.vista === "ajustes" || x.vista === "pastel") && !puede(c, "cat") ? noEsta(E2("Los ajustes los cambia quien lleva el menú", "Whoever manages the menu changes the settings"), E2("Pídele acceso al dueño.", "Ask the owner for access.")) : x.vista === "ajustes" ? ajustes(c, P) : x.vista === "pastel" ? (x.id === "nuevo" ? (c.d.soloVer ? ajustes(c, P) : pastel(c, null)) : p ? pastel(c, p) : noEsta(E2("Ese pastel no existe", "That cake does not exist")))
    : x.vista === "ver" || x.vista === "no" ? (!x.m ? noEsta(E2("Ese pedido de precio no existe", "That price request does not exist")) : x.vista === "no" && abierta(x.m) && !c.d.soloVer ? noPuedo(c, x.m) : ver(c, x.m)) : lista(c, P);
  return { blocks, ed: null };
}
