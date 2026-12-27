"use client";
/* F-3 · Prender un Fogón en tres pasos (dibujos panel-fogon-1, -2 y -3). Un solo formulario (c.form): «Atrás» no pierde nada. Al pasar del 2 al 3 se guarda el borrador y la dirección pasa a ?venta=.
   Lo que el formulario no enseña (cantidades compartidas, cajas, cantidades por día, horas por día) se conserva al guardar. */
import { fotoFondo, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { leerEntero, usd } from "@/lib/dinero-comun";
import { diaLargo, horaPared, horaTexto, masDias } from "@/lib/encargos-comun";
import type { VentaIn } from "@/lib/fogon-panel";
import type { PlatoFogon } from "@/lib/fogon-panel-lee";
import { fotoDe, subirFoto } from "@/lib/subir-foto";
import { fogonGuardar, fogonPrender } from "./acciones-fogon";
import { abrirPrender, diaChip, diaNum, dos, enZona, grupo, juntos, mayus, mesCorto, momento, type FogData, type Lista } from "./Fogon";
import type { Ctx } from "./Panel";

type Prod = VentaIn["productos"][number];
type Forma = { es: string; en: string; nota: string; notaEn: string; foto: string | null; ahora: boolean; abre: { d: string; h: string }; cierra: { d: string; h: string }; dias: string[]; desde: string; hasta: string; horasT: boolean;
  recoge: boolean; lleva: boolean; tope: number; cap: number; capT: boolean; prods: Prod[] };

function base(c: Ctx, f: FogData): Forma {
  const g = f.guardada?.v, otra = !!f.de && !f.venta, tz = c.d.hoy.tz, ya = enZona(new Date(), tz), vacio = { d: "", h: "" };
  if (!g) return { es: "", en: "", nota: "", notaEn: "", foto: null, ahora: true, abre: vacio, cierra: vacio, dias: [], desde: "10:00", hasta: "14:00", horasT: false, recoge: true, lleva: false, tope: 0, cap: 0, capT: false, prods: [] };
  const d0 = g.dias[0], ahora = otra || `${g.abre.d} ${g.abre.h}` <= `${ya.d} ${ya.h}`;
  return { es: g.titulo.es, en: g.titulo.en, nota: g.nota?.es ?? "", notaEn: g.nota?.en ?? "", foto: g.foto ?? null, ahora, abre: ahora ? vacio : g.abre, cierra: otra ? vacio : g.cierra, dias: otra ? [] : g.dias.map((d) => d.fecha),
    desde: d0?.desde ?? "10:00", hasta: d0?.hasta ?? "14:00", horasT: false, recoge: g.recoge !== false, lleva: !!g.lleva, tope: g.topePersona ?? 0, cap: d0?.capHora ?? 0, capT: false,
    prods: g.productos.map((p) => (otra ? { ...p, porDia: [] } : p)) };
}

/* Lo que se manda a guardar. */
function venta(c: Ctx, f: FogData, v: Forma): VentaIn {
  const g = f.guardada?.v, dias = [...v.dias].sort(), d0 = g?.dias[0];
  return {
    titulo: { es: v.es, en: v.en }, nota: { es: v.nota, en: v.notaEn }, foto: v.foto, abre: v.ahora ? enZona(new Date(), c.d.hoy.tz) : v.abre, cierra: v.cierra,
    privada: g?.privada, antesHora: g?.antesHora, antesMenu: g?.antesMenu, antesQuedan: g?.antesQuedan, relojMin: g?.relojMin, topePersona: v.tope || null, recoge: v.recoge, lleva: v.lleva,
    dias: dias.map((fecha) => {
      const s = f.venta ? g?.dias.find((d) => d.fecha === fecha) : undefined, m = s ?? d0;
      return { fecha, desde: s && !v.horasT ? s.desde : v.desde, hasta: s && !v.horasT ? s.hasta : v.hasta, cada: v.capT ? 30 : m?.cada ?? 30, capHora: s && !v.capT ? s.capHora : v.cap || null, antesMin: m?.antesMin, prepMin: m?.prepMin };
    }),
    grupos: g?.grupos, productos: v.prods.map((p) => ({ ...p, porDia: p.porDia?.filter((x) => dias.includes(x.fecha)) })),
  };
}

const paso = (t: string, v: string, onM: () => void, onP: () => void, s?: string): Bloque => ({ type: "step", t, v, s, onM, onP });
const media = (h: string, d: 1 | -1) => horaTexto(Math.min(1410, Math.max(0, (Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))) + d * 30)));

/* El calendario del panel (el de Eventos): de hoy a 60 días. */
function calendario(c: Ctx, sel: string[], elegir: (d: string) => void): Bloque {
  const { E2 } = c, hoy = c.d.hoy.fecha, fin = masDias(hoy, 60), mo = Number(c.ui.fgMes ?? 0);
  const y0 = Number(hoy.slice(0, 4)), m0 = Number(hoy.slice(5, 7)) - 1, p = new Date(Date.UTC(y0, m0 + mo, 1)), y = p.getUTCFullYear(), m = p.getUTCMonth();
  const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), lead = (p.getUTCDay() + 6) % 7, mesesMax = (Number(fin.slice(0, 4)) - y0) * 12 + Number(fin.slice(5, 7)) - 1 - m0;
  const days: Extract<Bloque, { type: "cal" }>["days"] = Array.from({ length: lead }, () => ({ n: "", off: true }));
  for (let i = 1; i <= dim; i++) {
    const iso = `${y}-${String(m + 1).padStart(2, "0")}-${String(i).padStart(2, "0")}`, off = iso < hoy || iso > fin, on = sel.includes(iso);
    days.push({ n: String(i), off, bg: on ? "var(--tl-ink)" : "transparent", fg: on ? "var(--tl-white)" : off ? "rgba(11,14,18,.22)" : "var(--tl-ink)", ring: iso === hoy && !on ? "inset 0 0 0 1.5px rgba(11,14,18,.55)" : "none", fw: on || iso === hoy ? 800 : 600, dot: "transparent",
      label: diaLargo(iso)[c.es ? "es" : "en"], onClick: () => { if (!off) elegir(iso); } });
  }
  while (days.length % 7) days.push({ n: "", off: true });
  const mes = mayus(new Intl.DateTimeFormat(c.es ? "es-US" : "en-US", { timeZone: "UTC", month: "long", year: "numeric" }).format(p));
  return { type: "cal", month: mes, prevOff: mo <= 0, nextOff: mo >= mesesMax, onPrev: () => c.setUi({ fgMes: mo - 1 }), onNext: () => c.setUi({ fgMes: mo + 1 }), wd: c.es ? ["L", "M", "X", "J", "V", "S", "D"] : ["M", "T", "W", "T", "F", "S", "S"], days,
    s: sel.length ? undefined : E2("Elige el día.", "Pick the day.") };
}

export function prenderBloques(c: Ctx, f: FogData): Bloque[] {
  const { E2, es, d } = c, P = f.panel;
  const F = c.form<Forma>(`fogon:${c.ui.fgN ?? 0}:${f.venta ?? (f.de ? `d${f.de}` : "new")}`, base(c, f)), v = F.d, n = Number(c.ui.fgPaso ?? 1);
  const subir = () => c.pickFiles(false, async (fs) => {
    const r = await subirFoto(fotoDe("item", fs[0]!));
    if (r.ok && r.url) F.set({ foto: r.url }); else c.toast(r.mensaje ? r.mensaje[es ? "es" : "en"] : E2("No se pudo subir la foto.", "Couldn’t upload the photo."));
  });
  const irA = (k: number) => { c.setUi({ fgPaso: k, fgEd: null, fgQ: null, fgMas: null, fgFoto: false }); window.scrollTo({ top: 0 }); };
  const cabeza = (t: string): Bloque => ({ type: "head", onBack: () => (n > 1 ? irA(n - 1) : c.nav(`/panel/${d.id}/fogon`)), eye: E2(`PRENDER UN FOGÓN · PASO ${n} DE 3`, `START A FOGÓN · STEP ${n} OF 3`), t });
  const sig = (l: string, onClick: () => void, variante: "primary" | "secondary" = "primary", icon?: string): Bloque => ({ type: "acts", pt: "4px", items: [{ l, v: variante, icon, off: c.pending, onClick }] });
  const dias = [...v.dias].sort(), corto = (x: string) => diaChip(c, x);
  if (f.venta && !f.guardada) return [cabeza(E2("Esa venta no existe", "That sale does not exist"))];
  if (f.guardada && f.venta && f.guardada.estado !== "borrador") return [cabeza(E2("Esta venta ya está publicada", "This sale is already published")), sig(E2("Volver a Fogón", "Back to Fogón"), () => c.nav(`/panel/${d.id}/fogon`))];

  /* ── Paso 1: cuándo y dónde ── */
  if (n === 1) {
    const ed = c.ui.fgEd as string | null | undefined, abrirEd = (k: string) => c.setUi({ fgEd: ed === k ? null : k, fgMes: 0 });
    const cuando = (m: { d: string; h: string }) => (m.d ? `${mayus(diaLargo(m.d)[es ? "es" : "en"])}, ${horaPared(m.h)}` : E2("Elige el día y la hora", "Pick the day and time"));
    const diaHora = (k: "abre" | "cierra", h0: string): Lista => ed !== k ? [] : [calendario(c, v[k].d ? [v[k].d] : [], (x) => F.set({ [k]: { d: x, h: v[k].h || h0 } })),
      v[k].d ? paso(E2("Hora", "Time"), horaPared(v[k].h), () => F.set({ [k]: { d: v[k].d, h: media(v[k].h, -1) } }), () => F.set({ [k]: { d: v[k].d, h: media(v[k].h, 1) } })) : null];
    const proximos = Array.from({ length: 6 }, (_, i) => masDias(d.hoy.fecha, i + 1)), chips = [...new Set([...proximos, ...dias])].sort();
    const dia = (x: string) => F.set({ dias: v.dias.includes(x) ? v.dias.filter((y) => y !== x) : v.dias.length < 14 ? [...v.dias, x] : v.dias });
    const izq: Lista = [
      { type: "field", k: E2("TÍTULO", "TITLE"), val: v.es, max: 80, onChange: (x) => F.set({ es: x, en: "" }) },
      { type: "photos", k: E2("FOTO", "PHOTO"), count: `${v.foto ? 1 : 0}/1`, cols: 3, items: v.foto ? [{ key: "p", bg: fotoFondo(v.foto, 360), on: !!c.ui.fgFoto, onClick: () => c.setUi({ fgFoto: !c.ui.fgFoto }) }] : [], addL: E2("Agregar foto", "Add photo"), onAdd: v.foto ? undefined : subir,
        selActs: v.foto && c.ui.fgFoto ? [{ l: E2("Cambiar", "Change"), icon: "image", onClick: subir }, { l: E2("Quitar", "Remove"), icon: "trash", onClick: () => { F.set({ foto: null }); c.setUi({ fgFoto: false }); } }] : undefined },
      { type: "field", k: E2("TEXTO CORTO", "SHORT TEXT"), area: true, rows: 3, val: v.nota, max: 500, onChange: (x) => F.set({ nota: x, notaEn: "" }) },
    ];
    const seguir = () => {
      const falta = v.es.trim().length < 2 ? E2("Ponle un título a la venta.", "Give the sale a title.") : !v.ahora && !v.abre.d ? E2("Di qué día y a qué hora abren.", "Say which day and time it opens.")
        : !v.cierra.d ? E2("Di qué día y a qué hora cierran.", "Say which day and time it closes.") : !v.dias.length ? E2("Elige al menos un día de entrega.", "Pick at least one handover day.")
        : !v.recoge && !v.lleva ? E2("Elige cómo lo reciben: pasan por él o se lo llevas.", "Choose how they get it: pickup or delivery.") : null;
      if (falta) c.toast(falta); else irA(2);
    };
    const der: Lista = [
      { type: "chips", k: E2("ABREN LOS PEDIDOS", "ORDERS OPEN"), items: [{ l: E2("Ahora", "Now"), v: v.ahora ? "selected" : "filter", onClick: () => { F.set({ ahora: true }); c.setUi({ fgEd: null }); } }, { l: E2("Día y hora", "Day and time"), v: v.ahora ? "filter" : "selected", onClick: () => { F.set({ ahora: false }); c.setUi({ fgEd: "abre", fgMes: 0 }); } }] },
      v.ahora ? null : { type: "rows", items: [{ key: "a", icon: "clock", t: E2("Abren los pedidos", "Orders open"), s: cuando(v.abre), onClick: () => abrirEd("abre") }] },
      ...(v.ahora ? [] : diaHora("abre", "09:00")),
      { type: "rows", items: [{ key: "c", icon: "clock", t: E2("Cierran los pedidos", "Orders close"), s: cuando(v.cierra), onClick: () => abrirEd("cierra") }] },
      ...diaHora("cierra", "18:00"),
      { type: "chips", k: E2("DÍAS DE ENTREGA", "HANDOVER DAYS"), items: [...chips.map((x) => ({ l: corto(x), v: v.dias.includes(x) ? "selected" : "filter", onClick: () => dia(x) })), { l: E2("Otro día", "Another day"), v: ed === "otro" ? "selected" : "filter", onClick: () => abrirEd("otro") }] },
      ed === "otro" ? calendario(c, v.dias, dia) : null,
      { type: "rows", items: [
        { key: "h", icon: "calendar", t: E2("Horario de entrega", "Handover hours"), s: E2(`${horaPared(v.desde)} a ${horaPared(v.hasta)}`, `${horaPared(v.desde)} to ${horaPared(v.hasta)}`), onClick: () => abrirEd("horas") }] },
      ...(ed === "horas" ? [paso(E2("Desde", "From"), horaPared(v.desde), () => F.set({ desde: media(v.desde, -1), horasT: true }), () => F.set({ desde: media(v.desde, 1), horasT: true })),
        paso(E2("Hasta", "Until"), horaPared(v.hasta), () => F.set({ hasta: media(v.hasta, -1), horasT: true }), () => F.set({ hasta: media(v.hasta, 1), horasT: true }))] : []),
      { type: "rows", items: [
        { key: "r", icon: "bag", t: E2("Recogen en tu local", "Pickup at your place"), tgOn: v.recoge, onTg: () => F.set({ recoge: !v.recoge }) },
        P.entrega.puede || v.lleva ? { key: "e", icon: "truck", t: E2("Entrega con tu repartidor", "Delivery with your driver"), s: E2(`${usd(P.entrega.envio)} por entrega`, `${usd(P.entrega.envio)} per delivery`), tgOn: v.lleva, onTg: () => F.set({ lleva: !v.lleva }) }
          : { key: "e", icon: "truck", t: E2("Entrega con tu repartidor", "Delivery with your driver"), s: P.entrega.por ? (es ? P.entrega.por.es : P.entrega.por.en) : undefined, dim: true }] },
      sig(E2("Seguir", "Continue"), seguir),
    ];
    return dos(c, [cabeza(E2("Cuándo y dónde", "When and where"))], izq, der, "minmax(0,1fr) minmax(0,1fr)");
  }

  const platos = new Map((f.platos ?? []).map((p) => [p.id, p]));
  const nom = (p?: PlatoFogon) => (p ? (es ? p.n.es : p.n.en || p.n.es) : E2("Ya no está en tu menú", "No longer on your menu"));
  const precio = (p: Prod) => p.precio ?? platos.get(p.item)?.cents ?? 0;
  const conFoto = (p?: PlatoFogon) => (p?.foto ? { img: fotoFondo(p.foto, 360), imgW: "64px" } : { icon: "restaurant" });
  /* Cuánto hay a la venta: lo suelto, y lo que comparte una cantidad no pasa de ella. */
  const quedan = new Map((f.guardada?.v.grupos ?? []).map((g) => [g.k, g.hay]));
  const aVenta = [...v.prods].sort((a, b) => precio(b) - precio(a)).map((p) => {
    if (p.suelto === false) return { q: 0, p };
    if (!p.grupo || !quedan.has(p.grupo)) return { q: p.hay, p };
    const usa = p.usa ?? 1, q = Math.min(p.hay, Math.floor(quedan.get(p.grupo)! / usa)); quedan.set(p.grupo, quedan.get(p.grupo)! - q * usa); return { q, p };
  });
  const total = aVenta.reduce((t, x) => t + x.q, 0), todo = aVenta.reduce((t, x) => t + x.q * precio(x.p), 0);

  /* ── Paso 2: qué vendes ── */
  if (n === 2) {
    const poner = (item: string, hay: number) => F.set({ prods: hay < 0 ? v.prods.filter((p) => p.item !== item) : v.prods.map((p) => (p.item === item ? { ...p, hay: Math.min(100000, hay) } : p)) });
    const fila = (p: Prod): Fila => { const m = platos.get(p.item); return { key: p.item, ...conFoto(m), t: nom(m), s: m?.no ? (es ? m.no.es : m.no.en) : usd(precio(p)), dim: !!m?.no, chev: false,
      qv: p.hay, onQm: () => poner(p.item, p.hay - 1), onQp: () => poner(p.item, p.hay + 1), onClick: () => c.setUi({ fgQ: c.ui.fgQ === p.item ? null : p.item }) }; };
    const izq: Lista = [grupo(E2("PRODUCTOS · CUÁNTAS HAY", "ITEMS · HOW MANY"))];
    const ed = v.prods.findIndex((p) => p.item === c.ui.fgQ);
    if (ed < 0) izq.push(v.prods.length ? { type: "rows", items: v.prods.map(fila) } : null);
    else {
      const p = v.prods[ed]!;
      izq.push({ type: "rows", items: v.prods.slice(0, ed + 1).map(fila) },
        { type: "field", k: `${E2("CUÁNTAS HAY", "HOW MANY")} · ${nom(platos.get(p.item)).toUpperCase()}`, val: String(p.hay), im: "numeric", max: 6, onChange: (x) => { const r = leerEntero(x, { cero: true }); if (r.ok) poner(p.item, r.v); else if (!x.trim()) poner(p.item, 0); } },
        ed + 1 < v.prods.length ? { type: "rows", items: v.prods.slice(ed + 1).map(fila) } : null);
    }
    const resto = (f.platos ?? []).filter((m) => !v.prods.some((p) => p.item === m.id)), abierto = (c.ui.fgMas as boolean | null | undefined) ?? !v.prods.length;
    if (abierto && resto.length) izq.push({ type: "rows", k: E2("TU MENÚ", "YOUR MENU"), items: resto.map((m): Fila => ({ key: m.id, ...conFoto(m), t: nom(m), s: m.no ? (es ? m.no.es : m.no.en) : usd(m.cents), dim: !!m.no, chev: false,
      ...(m.no ? {} : { onClick: () => { F.set({ prods: [...v.prods, { item: m.id, hay: 1 }] }); c.setUi({ fgMas: true }); } }) })) });
    const cat = d.kind === "owner" || d.partes.includes("all") || d.partes.includes("cat");
    izq.push({ type: "acts", items: [{ l: E2("Agregar del menú", "Add from menu"), v: "secondary", icon: "restaurant", off: !resto.length, onClick: () => c.setUi({ fgMas: !abierto }) },
      ...(cat ? [{ l: E2("Producto nuevo", "New item"), v: "secondary", icon: "plus", onClick: () => c.nav(`/panel/${d.id}/vendes/menu`) }] : [])] });
    const seguir = () => {
      if (!v.prods.length) { c.toast(E2("Agrega al menos un producto de tu menú.", "Add at least one item from your menu.")); return; }
      void c.run(() => fogonGuardar(d.id, f.venta, venta(c, f, v)), undefined, (r: { id?: string }) => { irA(3); if (r.id !== f.venta) c.nav(`/panel/${d.id}/fogon/nuevo?venta=${r.id}`); });
    };
    const der: Lista = [
      grupo(E2("TOPES", "LIMITS")),
      paso(E2("Por persona", "Per person"), String(v.tope), () => F.set({ tope: Math.max(0, v.tope - 1) }), () => F.set({ tope: Math.min(500, v.tope + 1) }), E2("0 = sin tope", "0 = no limit")),
      paso(E2("Pedidos cada media hora", "Orders every half hour"), String(v.cap), () => F.set({ cap: Math.max(0, v.cap - 1), capT: true }), () => F.set({ cap: Math.min(500, v.cap + 1), capT: true }), E2("0 = sin tope", "0 = no limit")),
      { type: "kv", cols: 2, items: [{ k: E2("A LA VENTA", "FOR SALE"), v: String(total) }, { k: E2("SI VENDES TODO", "IF IT ALL SELLS"), v: usd(todo) }] },
      sig(E2("Seguir", "Continue"), seguir),
    ];
    return dos(c, [cabeza(E2("Qué vendes", "What you sell"))], izq, der);
  }

  /* ── Paso 3: revisa y prende ── */
  const d1 = dias[0] ?? d.hoy.fecha, desdeP = v.prods.length ? Math.min(...v.prods.filter((p) => p.suelto !== false).map(precio)) : 0;
  const cliente: Lista = [
    grupo(E2("ASÍ LO VE TU CLIENTE", "WHAT YOUR CUSTOMER SEES")),
    { type: "evrow", items: [{ key: "v", img: v.foto ? fotoFondo(v.foto, 360) : undefined, bm: mesCorto(c, d1), bd: diaNum(d1), m: `FOGÓN · ${d.name.toUpperCase()}`, t: v.es,
      s: v.cierra.d ? E2(`Pide hasta el ${momento(c, v.cierra)}`, `Order by ${momento(c, v.cierra)}`) : "", l: E2("DESDE", "FROM"), r: Number.isFinite(desdeP) ? usd(desdeP) : "" }] },
    { type: "rows", items: v.prods.filter((p) => p.suelto !== false).map((p): Fila => { const m = platos.get(p.item); return { key: p.item, ...conFoto(m), t: nom(m), r: usd(precio(p)), compact: true, chev: false }; }) },
  ];
  const horas = `${horaPared(v.desde).replace(":00", "")} ${E2("a", "to")} ${horaPared(v.hasta).replace(":00", "")}`.replace(/ (AM|PM)/g, "\u00a0$1");
  const pct = (bp: number) => `${bp / 100}%`;
  const prender = () => { if (f.venta) void c.run(() => fogonPrender(d.id, f.venta!), E2("Fogón prendido.", "Fogón started."), () => { c.setUi({ fgPaso: 1 }); c.nav(`/panel/${d.id}/fogon`); }); else abrirPrender(c); };
  const izq: Lista = [
    { type: "kv", cols: 2, items: [
      { k: E2("ABREN LOS PEDIDOS", "ORDERS OPEN"), v: v.ahora ? E2("Ahora", "Now") : v.abre.d ? mayus(momento(c, v.abre, true)) : "" }, { k: E2("CIERRAN LOS PEDIDOS", "ORDERS CLOSE"), v: v.cierra.d ? mayus(momento(c, v.cierra, true)) : "" }, { k: E2("ENTREGA", "HANDOVER"), v: `${mayus(juntos(c, dias.map((x) => corto(x).toLowerCase())))}, ${horas}` },
      { k: E2("CÓMO", "HOW"), v: v.recoge && v.lleva ? E2("Recoger y entrega", "Pickup and delivery") : v.lleva ? E2("Entrega", "Delivery") : E2("Recoger", "Pickup") }, { k: E2("A LA VENTA", "FOR SALE"), v: String(total) },
      { k: E2("POR PERSONA", "PER PERSON"), v: v.tope ? E2(`Hasta ${v.tope}`, `Up to ${v.tope}`) : E2("Sin tope", "No limit") }, { k: E2("CADA MEDIA HORA", "EVERY HALF HOUR"), v: v.cap ? E2(`${v.cap} ${v.cap === 1 ? "pedido" : "pedidos"}`, `${v.cap} ${v.cap === 1 ? "order" : "orders"}`) : E2("Sin tope", "No limit") }] },
    { type: "rows", items: [
      ...(P.comision.fogon < P.comision.normal ? [{ key: "com", icon: "dollar", t: E2(`Tu comisión es ${pct(P.comision.fogon)} en vez de ${pct(P.comision.normal)}`, `Your fee is ${pct(P.comision.fogon)} instead of ${pct(P.comision.normal)}`), chev: false }] : []),
      { key: "cob", icon: "wallet", t: E2("Se cobra al pedir", "Charged when ordered"), s: E2("Lo recibes al día siguiente de entregar.", "You get it the day after handover."), chev: false },
      ...(P.libres != null ? [{ key: "lib", icon: "info", t: E2(`Con el plan gratis te quedan ${P.libres} pedidos este mes.`, `On the free plan you have ${P.libres} orders left this month.`), chev: false }] : [])] },
    ...(c.desk ? [] : cliente),
    sig(E2("Prender Fogón", "Start Fogón"), prender, "primary", "hot"),
  ];
  return dos(c, [cabeza(E2("Revisa y prende", "Review and start"))], izq, c.desk ? cliente : []);
}
