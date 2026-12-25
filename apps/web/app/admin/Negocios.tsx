"use client";
/* ADM-NEG · lista (Super Admin.dc.html secNeg / bizList): buscar, categoría, plan, estado, más filtros y orden.
   Tabla densa en escritorio, filas en el teléfono, paginador. Los filtros viven en la URL; el servidor filtra. */
import { direccionDe } from "@/app/_buscar/ir";
import { useE2 } from "./idioma-admin";
import * as UI from "@tolatino/ui";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import type { FiltrosNeg } from "@/lib/admin-negocios";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { exportarNegocios, invitarReclamar } from "./acciones-negocios";
import type { CxNegFila, ParDup, ReclamoFila, SinDueno } from "@/lib/admin-negocios-dup";
import { motivoCxNegTexto } from "@/lib/pedido-cancelar-comun";
import { filasDup } from "./DupFila";

import { tec } from "@/lib/tec";
import { useAhora } from "@/lib/ahora";
import { cxEnRojo } from "@/lib/cancelaciones-umbral";
import type { LejosPrecio, PasoPrecio, SaltoPrecio } from "@/lib/admin-precios";
import { usd } from "@/lib/dinero-comun";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A = UI as unknown as Record<"DenseTable" | "AdminList" | "Pager" | "Icon" | "Button", ComponentType<any>>;
type Fila = { id: string; name: string; cat: string; cat_en: string; cat_id: string; subs: string | null; subs_en: string | null; plan: string; trial: boolean; verified: boolean; rating: number | null; reviews: number; perfil: number; estado: string; cover: string | null };
type EF = (es: string, en: string) => string;
const EST = (E2: EF): Record<string, [string, string]> => ({ activo: [E2("ACTIVO", "ACTIVE"), "neutral"], temp: [E2("CERRADO TEMPORAL", "TEMPORARILY CLOSED"), "action"], oculto: [E2("OCULTO", "HIDDEN"), "danger"], susp: [E2("SUSPENDIDO", "SUSPENDED"), "danger"], cerrado: [E2("CERRADO", "CLOSED"), "danger"] });
const estadoDe = (r: Fila, E2: EF) => (r.estado === "activo" && r.verified ? [E2("VERIFICADO", "VERIFIED"), "signal"] : EST(E2)[r.estado] ?? EST(E2).activo!);

export function Negocios({ filas, siguiente, total, porCat, cab, f, cats, porPagina, puedeExportar = false, vista = "lista", cuentas = { dup: 0, rec: 0 }, dup = null, rec = null, cx = null, px = null, lx = null, hx = null, item = null, puedeEditar = false }: {
  filas: Fila[]; siguiente: string | null; puedeExportar?: boolean; total: number; porCat: Record<string, number>; cab: { n: number; pro: number; ver: number }; f: FiltrosNeg;
  cats: { id: string; s: string }[]; porPagina: number; vista?: string; cuentas?: { dup: number; rec: number; cx?: number; px?: number }; px?: { filas: SaltoPrecio[]; siguiente: string | null } | null; lx?: { filas: LejosPrecio[]; siguiente: string | null } | null; hx?: { salto: SaltoPrecio; pasos: PasoPrecio[]; lejos: LejosPrecio | null } | null; item?: string | null; puedeEditar?: boolean; cx?: { filas: CxNegFila[]; siguiente: string | null } | null;
  dup?: { filas: ParDup[]; siguiente: string | null } | null; rec?: { reclamos: ReclamoFila[]; sinDueno: SinDueno[]; sinDuenoTotal: number; siguiente: string | null } | null;
}) {
  const router = useRouter(), path = usePathname(), sp = useSearchParams(), { E2 } = useE2();
  const ahora = useAhora(); // 9n-8 · «hace N días» igual en el servidor y en la hidratación
  const w = useAncho(), desk = w >= 1024;
  const [q, setQ] = useState(f.q), [mas, setMas] = useState(f.mas.length > 0);
  useEffect(() => setQ(f.q), [f.q]); // ADM-14 · la caja sigue a la búsqueda de la dirección (volver atrás)
  const [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast();
  const ir = async (p: Record<string, string | null>) => { const u = new URLSearchParams(sp.toString()); if ("q" in p) u.delete("b"); for (const [k, v] of Object.entries(p)) { if (v) u.set(k, v); else u.delete(k); } if (!("pag" in p) && !("cur" in p)) { u.delete("cur"); u.delete("ant"); } const h = await direccionDe(path, u, "q", (m) => setToast(E2(m.es, m.en))); if (h) router.push(h); };
  const toggle = (k: "plan" | "est" | "mas", v: string) => { const l = f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v]; ir({ [k]: l.join(",") || null }); };
  const chips = (k: "plan" | "est" | "mas", label: string, items: [string, string][]): Bloque => ({ type: "chips", k: label, items: items.map(([v, l]) => ({ l, v: f[k].includes(v) ? "selected" : "filter", onClick: () => toggle(k, v) })) });
  const hayFiltro = !!(f.q || f.cat || f.plan.length || f.est.length || f.mas.length);
  const bloques: (Bloque | null)[] = [
    { type: "head", eye: E2("TODOS LOS NEGOCIOS", "ALL BUSINESSES"), t: E2("Negocios", "Businesses"), s: E2(`${cab.n} en tus ciudades · ${cab.pro} Pro · ${cab.n - cab.pro} Free · ${cab.ver} verificados`, `${cab.n} in your cities · ${cab.pro} Pro · ${cab.n - cab.pro} Free · ${cab.ver} verified`), h1: desk ? 26 : 22 },
    // 9n-8 · Las vistas del prototipo (secNeg): Lista · Posibles duplicados · Reclamos (el número es lo que falta por revisar o decidir).
    { type: "tabs", items: ([["lista", E2("Lista", "List"), 0], ["dup", E2("Posibles duplicados", "Possible duplicates"), cuentas.dup], ["rec", E2("Reclamos", "Claims"), cuentas.rec], ["cx", E2("Cancelaciones", "Cancellations"), cuentas.cx ?? 0], ["px", E2("Precios", "Prices"), cuentas.px ?? 0]] as const).map(([k, l, n]) => ({ l, n: n ? String(n) : undefined, on: vista === k,
      onClick: () => router.push(k === "lista" ? path : `${path}?vista=${k}`) })) },
  ];
  const despues: (Bloque | null)[] = [
    { type: "tabs", items: [{ l: E2("Todas", "All"), n: String(Object.values(porCat).reduce((a, b) => a + b, 0) || ""), on: !f.cat, onClick: () => ir({ cat: null }) }, ...cats.filter((c) => porCat[c.id]).map((c) => ({ l: c.s, n: String(porCat[c.id]), on: f.cat === c.id, onClick: () => ir({ cat: c.id }) }))] },
    chips("plan", "PLAN", [["pro", "Pro"], ["free", "Free"], ["prueba", E2("En prueba", "On trial")]]),
    chips("est", E2("ESTADO", "STATUS"), [["activo", E2("Activo", "Active")], ["temp", E2("Cerrado temporal", "Temporarily closed")], ["oculto", E2("Oculto", "Hidden")], ["susp", E2("Suspendido", "Suspended")], ["cerrado", E2("Cerrado", "Closed")]]),
    mas ? chips("mas", E2("MÁS", "MORE"), [["ver", E2("Verificado", "Verified")], ["nover", E2("Pro sin sello", "Pro without seal")], ["rep", E2("Con reportes", "With reports")], ["weak", E2("Perfil menos de 70 %", "Profile under 70%")], ["norev", E2("Sin reseñas", "No reviews")], ["noown", E2("Sin reclamar", "Unclaimed")], ["tx", E2("Con pedidos 30 d", "With orders 30 d")], ["inact", E2("Sin actividad 30 d", "No activity 30 d")], ["stripe", E2("Con cobros (Stripe)", "Takes payments (Stripe)")], ["nostripe", E2("Pro sin cobros", "Pro without payments")], ["lic", E2("Con licencia verificada", "Verified license")]]) : null,
    { type: "chips", k: E2("ORDENAR", "SORT"), items: ([["pro", E2("Pro primero", "Pro first")], ["top", E2("Mejor calificados", "Top rated")], ["new", E2("Más nuevos", "Newest")], ["rep", E2("Más reportes", "Most reports")], ["weak", E2("Perfil más débil", "Weakest profile")]] as const).map(([v, l]) => ({ l, v: f.orden === v ? "selected" : "filter", onClick: () => ir({ orden: v === "pro" ? null : v }) })) },
    { type: "acts", items: [
      { l: mas ? E2("Menos filtros", "Fewer filters") : `${E2("Más filtros", "More filters")}${f.mas.length ? ` (${f.mas.length})` : ""}`, icon: "grid", onClick: () => setMas(!mas) },
      ...(hayFiltro ? [{ l: E2("Quitar filtros", "Clear filters"), icon: "close", onClick: () => router.push(path) }] : []),
      ...(puedeExportar ? [{ l: E2("Exportar CSV", "Export CSV"), icon: "folder", onClick: () => exportar() }] : []),
    ] },
  ];
  // 9n-3 · Paginado por cursor: `cur` es donde empieza esta página y `ant` la pila de las anteriores («_» = el principio).
  const antes = f.ant.length * porPagina, a = total ? antes + 1 : 0, b = antes + filas.length;
  const pager = { label: `${a}–${b} · ${total}`, hasPrev: f.cur !== null,
    hasNext: !!siguiente, onPrev: () => { const x = f.ant[f.ant.length - 1]; ir({ cur: !x || x === "_" ? null : x, ant: f.ant.slice(0, -1).join("~") || null }); },
    onNext: () => ir({ cur: siguiente, ant: [...f.ant, f.cur ?? "_"].join("~") }) };
  const exportar = () => setConf({ titulo: E2("Exportar la lista a CSV", "Export the list to CSV"), sub: E2("Baja lo que ves con los filtros de ahora (hasta 20,000 filas). Queda en la auditoría con el motivo.", "Downloads what you see with the current filters (up to 20,000 rows). It stays in the audit log with the reason."), cta: E2("Exportar", "Export"),
    plantillas: [E2("Revisión de la ciudad", "City review"), E2("Pedido de finanzas", "Finance request"), E2("Reporte del mes", "Monthly report")],
    nota: "interna", hacer: async (m) => {
      const r = await exportarNegocios(Object.fromEntries(sp.entries()), m);
      if (r.ok && r.csv) { const url = URL.createObjectURL(new Blob([r.csv], { type: "text/csv;charset=utf-8" })), el = document.createElement("a"); el.href = url; el.download = r.nombre ?? "negocios.csv"; document.body.appendChild(el); el.click(); el.remove(); URL.revokeObjectURL(url); }
      return r; } });
  const deServicio = (x: Pick<SaltoPrecio, "biz" | "mod" | "item">) => `/n/${x.biz}${x.mod === "menu" ? `?plato=${x.item}` : x.mod === "shop" ? `?tab=shop&producto=${x.item}` : ""}`;
  const abrir = (id: string) => router.push(`/admin/negocios/${id}`);
  const hace = (iso: string) => { const d = Math.floor((ahora - new Date(iso).getTime()) / 86_400_000); return d < 1 ? E2("hoy", "today") : d === 1 ? E2("hace 1 día", "1 day ago") : E2(`hace ${d} días`, `${d} days ago`); };
  const pxLejos = !!lx, pxUrl = `${path}?vista=px${sp.get("de") === "lejos" ? "&de=lejos" : ""}`;
  const suyo = (m: string) => (m === "menu" ? E2("su menú", "its menu") : m === "shop" ? E2("su tienda", "its store") : E2("sus servicios", "its services"));
  const pxChips = { type: "chips" as const, items: ([["", E2("Cambiaron de golpe", "Changed at once")], ["lejos", E2("Muy por encima de lo suyo", "Far above their own")]] as const).map(([k, l]) => ({ l, v: (k === "lejos") === pxLejos ? "selected" as const : "filter" as const, onClick: () => router.push(`${path}?vista=px${k ? `&de=${k}` : ""}`) })) };
  const otraPag = (sig: string | null, base = `${path}?vista=${vista}`) => (sp.get("cur") || sig ? <A.Pager label="" hasPrev={!!sp.get("cur")} hasNext={!!sig} onPrev={() => router.push(base)} onNext={() => router.push(`${base}&cur=${encodeURIComponent(sig ?? "")}`)} /> : null);
  const vistaOtra = vista === "dup" && dup ? (
    <>
      <PanelBloques bloques={[{ type: "note", tone: "info", icon: "store", t: E2("Negocios con nombre casi igual en la misma ciudad. Si son sucursales vinculadas, no son duplicados. Fusionar entra a Cambios sensibles y lo aplica otra persona.", "Businesses with almost the same name in the same city. Linked branches are not duplicates. Merging goes to Sensitive changes and someone else applies it.") }]} />
      {dup.filas.length ? <A.AdminList rows={filasDup(dup.filas, { puede: puedeEditar, setConf, ir: (h) => router.push(h), E2 })} /> : <PanelBloques bloques={[{ type: "empty", icon: "check", t: E2("Sin duplicados", "No duplicates"), s: E2("Cuando dos negocios se parezcan, salen aquí.", "When two businesses look alike, they show here.") }]} />}
      {otraPag(dup.siguiente)}
    </>
  ) : vista === "rec" && rec ? (
    <>
      <PanelBloques bloques={[{ type: "note", tone: "info", icon: "shield", t: E2("Cuando alguien puso un negocio en la app sin ser el dueño, el dueño real lo reclama: le mandamos un código al teléfono del negocio o pedimos un documento. Al aprobarlo, el panel y los avisos pasan a esa persona.", "When someone added a business without being its owner, the real owner claims it: we text a code to the business phone or ask for a document. Once approved, the dashboard and notices go to that person.") },
        { type: "group", k: E2(`RECLAMOS POR DECIDIR · ${rec.reclamos.length}`, `CLAIMS TO DECIDE · ${rec.reclamos.length}`) }]} />
      {rec.reclamos.length ? <A.AdminList rows={rec.reclamos.map((x) => ({ icon: "shield", title: `${E2("Reclamo", "Claim")} · ${x.negocio}`, sub: `${x.quien ?? E2("Sin nombre", "No name")} · ${hace(x.at)}${x.tieneDueno ? E2(" · ya tiene dueño", " · already has an owner") : ""}`, tag: x.tieneDueno ? E2("CON DUEÑO", "HAS OWNER") : undefined, tone: "action", chevron: true, onClick: () => router.push(`/admin/colas?caso=${x.caso}`) }))} />
        : <PanelBloques bloques={[{ type: "note", tone: "ok", icon: "check", t: E2("Ninguno.", "None.") }]} />}
      <PanelBloques bloques={[{ type: "group", k: E2(`SIN RECLAMAR · ${rec.sinDuenoTotal}`, `UNCLAIMED · ${rec.sinDuenoTotal}`) }]} />
      {rec.sinDueno.length ? <A.AdminList rows={rec.sinDueno.map((x) => {
        const reciente = !!x.inv && ahora - new Date(x.inv).getTime() < 30 * 86_400_000;
        return { icon: "store", title: x.name, sub: `${E2(x.cat, x.cat_en || x.cat)} · ${E2("Sin dueño en To’Latino", "No owner on To’Latino")}${x.inv ? ` · ${E2("invitación enviada", "invite sent")} ${hace(x.inv)}` : ""}`, chevron: true, onClick: () => abrir(x.id),
          actions: puedeEditar && x.phone && !reciente ? [{ label: E2("Invitar a reclamar", "Invite to claim"), variant: "secondary", icon: "chat", onClick: () => setConf({ titulo: E2(`Invitar a ${x.name} a reclamar su página`, `Invite ${x.name} to claim their page`),
            sub: E2("Le llega un SMS al teléfono de su página con el enlace para reclamarla gratis. Una vez cada 30 días; respeta STOP y las horas de silencio.", "A text goes to the phone on their page with the link to claim it for free. Once every 30 days; respects STOP and quiet hours."), cta: E2("Enviar el SMS", "Send the text"),
            plantillas: [E2("Lo recomendaron vecinos", "Neighbors recommended it"), E2("Semilla de la apertura", "Launch seed"), E2("Pidió información", "Asked for information")], nota: "interna", hacer: (m) => invitarReclamar(x.id, m) }) }] : undefined };
      })} /> : <PanelBloques bloques={[{ type: "note", tone: "ok", icon: "check", t: E2("Todos los negocios de tus ciudades tienen dueño.", "Every business in your cities has an owner.") }]} />}
      {otraPag(rec.siguiente)}
    </>
  ) : vista === "cx" && cx ? (
    <>
      <PanelBloques bloques={[{ type: "note", tone: "info", icon: "info", t: E2("Negocios que cancelaron pedidos ya aceptados en los últimos 30 días, la tasa más alta primero. La tasa es de cuántos de sus pedidos aceptados canceló el propio negocio; el cliente siempre recibe todo su dinero de vuelta. Cada uno abre su 360° › Operación con el motivo de cada cancelación.", "Businesses that cancelled already accepted orders in the last 30 days, highest rate first. The rate is how many of their accepted orders the business itself cancelled; the client always gets all their money back. Each opens its 360° › Operations with the reason for every cancellation.") }]} />
      {cx.filas.length ? <A.AdminList rows={cx.filas.map((x) => { const mo = motivoCxNegTexto(x.m, x.t);
        return { icon: "store", title: x.name, sub: `${E2(`${x.n} de ${x.aceptados} aceptados`, `${x.n} of ${x.aceptados} accepted`)} · ${E2("último", "latest")}: ${E2(mo.es, mo.en)} · ${hace(x.at)}`, tag: `${x.tasa} %`, tone: cxEnRojo(x.tasa) ? "danger" : "action", chevron: true,
          onClick: () => router.push(`/admin/negocios/${x.id}?tab=oper`) }; })} />
        : <PanelBloques bloques={[{ type: "empty", icon: "check", t: E2("Sin cancelaciones", "No cancellations"), s: E2("Ningún negocio de tus ciudades canceló pedidos aceptados en 30 días.", "No business in your cities cancelled accepted orders in 30 days.") }]} />}
      {otraPag(cx.siguiente)}
    </>
  ) : vista === "px" && item ? (
    <>
      <PanelBloques bloques={!hx ? [{ type: "empty", icon: "search", t: E2("Sin historial de precio", "No price history"), s: E2("Ese servicio no cambió de precio o no es de tus ciudades.", "That service did not change price or is not in your cities.") }]
        : [{ type: "head", eye: hx.salto.negocio, t: E2(hx.salto.name.es, hx.salto.name.en || hx.salto.name.es), s: E2(`Hoy cuesta ${usd(hx.salto.hoy)}`, `Today it costs ${usd(hx.salto.hoy)}`), h1: 20 },
          ...(hx.lejos ? [{ type: "note" as const, tone: "warn" as const, icon: "dollar", t: E2(`Muy por encima de lo demás de ${suyo(hx.lejos.mod)}: la mitad de sus otros ${hx.lejos.n} precios no pasa de ${usd(hx.lejos.med)}. Puede estar bien; míralo.`, `Far above the rest of ${suyo(hx.lejos.mod)}: half of its other ${hx.lejos.n} prices are at or below ${usd(hx.lejos.med)}. It may be right; take a look.`) }] : []),
          { type: "group", k: E2("HISTORIAL DEL PRECIO", "PRICE HISTORY") },
          !hx.pasos.length ? { type: "empty", icon: "clock", t: E2("Sin cambios de precio", "No price changes"), s: E2("Desde el 24 de diciembre de 2026 su precio no ha cambiado.", "Its price has not changed since December 24, 2026.") }
            : { type: "rows", items: hx.pasos.map((x) => ({ key: x.id, icon: "dollar", t: `${usd(x.antes)} → ${usd(x.ahora)}`, s: hace(x.at), tag: x.salto ? E2("DIEZ VECES O MÁS", "TEN TIMES OR MORE") : undefined, tone: x.salto ? "danger" as const : undefined })) }]} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {hx?.salto.vivo && <A.Button size="md" variant="secondary" onClick={() => window.open(deServicio(hx.salto), "_blank")}>{E2("Ver el servicio", "See the service")}</A.Button>}
        {hx && <A.Button size="md" variant="secondary" onClick={() => abrir(hx.salto.biz)}>{E2("Abrir el negocio", "Open the business")}</A.Button>}
        <A.Button size="md" variant="secondary" onClick={() => router.push(pxUrl)}>{E2("Volver a la lista", "Back to the list")}</A.Button>
      </div>
    </>
  ) : vista === "px" && px ? (
    <>
      <PanelBloques bloques={[pxChips, { type: "note", tone: "info", icon: "info", t: E2(`Servicios, platos y artículos cuyo precio cambió diez veces o más de una vez, el más reciente primero, desde el 24 de diciembre de 2026. Suele ser un punto corrido (${usd(1275)} por ${usd(12750)}). Aquí solo se mira: el precio lo cambia el negocio. El número de la pestaña cuenta los últimos 7 días.`, `Services, dishes and items whose price changed ten times or more at once, latest first, since December 24, 2026. It is usually a misplaced decimal (${usd(1275)} for ${usd(12750)}). View only: the business changes the price. The number on the tab counts the last 7 days.`) }]} />
      {px.filas.length ? <A.AdminList rows={px.filas.map((x) => ({ icon: "dollar", title: `${E2(x.name.es, x.name.en || x.name.es)} · ${usd(x.antes)} → ${usd(x.ahora)}`, sub: `${x.negocio} · ${hace(x.at)}${x.hoy !== x.ahora ? ` · ${E2("ahora", "now")} ${usd(x.hoy)}` : ""}`,
        tag: x.hoy === x.ahora ? (x.vivo ? E2("SIGUE ASÍ", "STILL SO") : E2("NO SE VENDE", "NOT ON SALE")) : E2("YA CAMBIÓ", "CHANGED SINCE"), tone: x.hoy === x.ahora && x.vivo ? "danger" : "action", chevron: true, onClick: () => router.push(`${path}?vista=px&item=${x.item}`) }))} />
        : <PanelBloques bloques={[{ type: "empty", icon: "check", t: E2("Sin cambios grandes de precio", "No big price changes"), s: E2("Cuando un precio cambie diez veces o más, sale aquí.", "When a price changes ten times or more, it shows here.") }]} />}
      {otraPag(px.siguiente)}
    </>
  ) : vista === "px" && lx ? (
    <>
      <PanelBloques bloques={[pxChips, { type: "note", tone: "info", icon: "info", t: E2("Lo que hoy se vende a diez veces o más del precio de en medio de lo demás de su menú, su tienda o sus servicios. Puede estar bien (una reparación grande) o ser un punto corrido: míralo. Aquí no se cambia nada. No entran casas ni vehículos, ni negocios con menos de 5 precios.", "What sells today for ten times or more the middle price of the rest of its menu, store or services. It may be right (a big repair) or a misplaced decimal: take a look. Nothing changes here. Homes and vehicles are left out, and so are businesses with fewer than 5 prices.") }]} />
      {lx.filas.length ? <A.AdminList rows={lx.filas.map((x) => ({ icon: "dollar", title: `${E2(x.name.es, x.name.en || x.name.es)} · ${usd(x.hoy)}`, sub: `${x.negocio} · ${E2(`lo demás de ${suyo(x.mod)}, cerca de ${usd(x.med)}`, `the rest of ${suyo(x.mod)}, around ${usd(x.med)}`)}`,
        tag: E2(`${Math.floor(x.hoy / x.med)} VECES`, `${Math.floor(x.hoy / x.med)} TIMES`), tone: "action", chevron: true, onClick: () => router.push(`${path}?vista=px&de=lejos&item=${x.item}`) }))} />
        : <PanelBloques bloques={[{ type: "empty", icon: "check", t: E2("Nada fuera de lo suyo", "Nothing out of line"), s: lx.siguiente ? E2("En estos negocios no hay. Pasa a la página siguiente.", "None in these businesses. Go to the next page.") : E2("Cuando un precio esté muy por encima de lo demás de su negocio, sale aquí.", "When a price is far above the rest of its business, it shows here.") }]} />}
      {otraPag(lx.siguiente, `${path}?vista=px&de=lejos`)}
    </>
  ) : null;
  if (conf) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <ConfirmarMotivo c={conf} desk={desk} onBack={() => setConf(null)} onDone={(r) => { setConf(null); setToast(r.mensaje ?? E2("Listo.", "Done.")); }} />
      <Toast t={toast} desk={desk} />
    </div>);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Toast t={toast} desk={desk} />
      <PanelBloques bloques={bloques} h1={desk ? 26 : 22} />
      {vistaOtra ?? <>
      <form onSubmit={(e) => { e.preventDefault(); ir({ q: q.trim() || null }); }} style={{ position: "relative" }}>
        <span style={{ position: "absolute", left: 15, top: 14.5, display: "grid" }}><A.Icon name="search" size={17} color="rgba(11,14,18,.6)" /></span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={E2("Nombre, id, teléfono, dirección o subcategoría", "Name, id, phone, address or subcategory")} aria-label={E2("Buscar negocio", "Search business")}
          style={{ width: "100%", height: 46, boxSizing: "border-box", padding: "0 40px 0 42px", borderRadius: 14, border: "1.5px solid rgba(11,14,18,.14)", background: "var(--tl-white)", font: "600 14.5px Manrope,sans-serif", outline: "none" }} />
        {q ? <span role="button" aria-label={E2("Borrar", "Clear")} onClick={() => { setQ(""); ir({ q: null }); }} {...tec(() => { setQ(""); ir({ q: null }); })} style={{ position: "absolute", right: 12, top: 13, cursor: "pointer", display: "grid" }}><A.Icon name="close" size={18} color="rgba(11,14,18,.6)" /></span> : null}
      </form>
      <PanelBloques bloques={despues} />
      {!filas.length ? (
        <PanelBloques bloques={[{ type: "empty", icon: "store", t: E2("Ningún negocio con esos filtros", "No businesses with those filters"), s: E2("Quita un filtro o busca por otro nombre.", "Remove a filter or search another name.") }]} />
      ) : desk ? (
        <A.DenseTable columns="minmax(0,2.2fr) minmax(0,1.3fr) 70px 90px 70px 150px"
          head={[{ label: E2("NEGOCIO", "BUSINESS") }, { label: E2("CATEGORÍA", "CATEGORY") }, { label: "PLAN" }, { label: E2("RESEÑAS", "REVIEWS") }, { label: E2("PERFIL", "PROFILE"), align: "right" }, { label: E2("ESTADO", "STATUS") }]}
          rows={filas.map((r) => {
            const [tag, tone] = estadoDe(r, E2);
            return {
              opacity: ["oculto", "susp", "cerrado"].includes(r.estado) ? 0.6 : 1, onClick: () => abrir(r.id),
              cells: [
                { image: r.cover ?? undefined, initials: r.cover ? undefined : r.name.slice(0, 1), text: r.name, bold: true, sub: E2(r.subs ?? r.id, r.subs_en ?? r.subs ?? r.id) },
                { text: E2(r.cat, r.cat_en || r.cat) },
                { text: r.trial ? E2("Prueba", "Trial") : r.plan === "pro" ? "Pro" : "Free", color: r.plan === "pro" ? "var(--tl-action)" : "rgba(11,14,18,.6)", bold: r.plan === "pro" },
                r.reviews ? { text: `${r.rating?.toFixed(1) ?? "—"} ★`, sub: String(r.reviews) } : { text: E2("Nuevo", "New") },
                { text: `${r.perfil} %`, align: "right", color: r.perfil < 70 ? "var(--tl-pro-ink)" : undefined },
                { tag, tone },
              ],
            };
          })}
          page={pager} />
      ) : (
        <>
          <A.AdminList rows={filas.map((r) => {
            const [tag] = estadoDe(r, E2);
            return { image: r.cover ?? undefined, initials: r.cover ? undefined : r.name.slice(0, 1), title: r.name, sub: `${E2(r.cat, r.cat_en || r.cat)} · ${r.plan === "pro" ? "Pro" : "Free"}${r.verified ? E2(" · Verificado", " · Verified") : ""}`, tag: r.estado !== "activo" ? tag : undefined, tone: "danger", chevron: true, onClick: () => abrir(r.id) };
          })} />
          <A.Pager {...pager} />
        </>
      )}
      </>}
    </div>
  );
}
