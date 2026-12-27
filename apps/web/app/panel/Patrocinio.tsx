"use client";
/* C-002 · Panel › Cobros y plan › Patrocinio (canvas tolatino-master+, «Página de categoría (variantes)» › «Cómo compra el negocio su patrocinio»;
   Panel v2 patBlocks): 1 Elegir (vista previa, puestos libres, 1 semana / 1 mes, empieza hoy u otra fecha) → 2 Revisar y pagar (dónde, fechas, qué se
   muestra, total, tarjeta guardada, renovar solo APAGADO de entrada) → 3 Activo (hasta cuándo, vistas / entraron / pedidos, recibo, terminar antes,
   renovar). Sin puestos: cuándo se libera uno, reservar desde esa fecha y «Avísame si se libera antes». Cualquier negocio (Free o Pro).
   El servidor decide precio, fechas y puestos (lib/patrocinio.ts); aquí solo se elige y se muestra. Dentro de las apps de las tiendas solo se ve el
   estado (sin precio, sin comprar, sin encender la renovación), como Pro.
   0175 · Si el banco pide 3-D Secure al pagar, se abre la hoja del banco (c.ver, como «Volver a Pro») y, al confirmar, se vuelve a mandar lo mismo
   con la misma clave. «Cancelar reserva» pide la devolución de todo (lo dice antes de confirmar como un intento: devolverYDecir dice después lo que pasó); los recibos muestran las devoluciones. */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { Consulta, FilaPat, PatPanel } from "@/lib/patrocinio";
import { subCobros } from "./cobro-espera";
import { TarjetaAlta } from "../(app)/c/[slug]/Patrocinados";
import { patAceptarPrecio, patAvisame, patComprar, patPuestos, patPuestosRenovar, patRenovarSolo, patTerminar } from "./acciones-patrocinio";
import type { Ctx } from "./Panel";
import type { Res } from "./acciones";
import { conRed } from "@/lib/con-red";
import { abrirLlave, type Llave } from "@/lib/llave-pantalla"; // Seguridad · S-65
import { dosIdiomas } from "@/lib/dos-idiomas";

export type PatData = PatPanel;
const MES = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")]; };
const MES_L = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("Enero", "January"), E2("Febrero", "February"), E2("Marzo", "March"), E2("Abril", "April"), E2("Mayo", "May"), E2("Junio", "June"), E2("Julio", "July"), E2("Agosto", "August"), E2("Septiembre", "September"), E2("Octubre", "October"), E2("Noviembre", "November"), E2("Diciembre", "December")]; };
import { usd as $ } from "@/lib/dinero-comun";
const $c = (c: number) => (c % 100 ? $(c) : `$${c / 100}`);
/* «17 nov» / «Nov 17» de un día AAAA-MM-DD. */
export const dia = (d: string, es: boolean) => { const [, m, x] = d.split("-").map(Number); return es ? `${x} ${MES(es)[m! - 1]!}` : `${MES(es)[m! - 1]!} ${x}`; };
/* El día de un instante en la zona de la ciudad. */
export const diaDe = (iso: string, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
export const rango = (a: string, b: string, es: boolean) => { const [, ma] = a.split("-"), [, mb] = b.split("-"); return ma === mb ? (es ? `${a.slice(8).replace(/^0/, "")} – ${dia(b, es)}` : `${dia(a, es)} – ${b.slice(8).replace(/^0/, "")}`) : `${dia(a, es)} – ${dia(b, es)}`; };
/* AAAA-MM-DD + 7 días o + 1 mes (lo mismo que hace el servidor con la fecha; aquí solo para el rótulo). */
const sumar = (d: string, k: "week" | "month") => { const [y, m, x] = d.split("-").map(Number); const t = k === "week" ? new Date(Date.UTC(y!, m! - 1, x! + 7)) : new Date(Date.UTC(y!, m!, Math.min(x!, new Date(Date.UTC(y!, m! + 1, 0)).getUTCDate()))); return t.toISOString().slice(0, 10); };   // la clave del intento (un cobro por clave): también sin https (lib/uuid.ts)

/* Los puestos en puntos (6 de 6): llenos en tinta, libres en gris. */
export function Puestos({ t, libres, total }: { t: string; libres: number; total: number }) {
  return (
    <div data-puestos={`${libres}/${total}`} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "12px 14px", borderRadius: 14, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)" }}>
      <span style={{ font: "700 13.5px Manrope,sans-serif" }}>{t}</span>
      <span aria-hidden style={{ display: "flex", gap: 5 }}>{Array.from({ length: total }, (_, i) => <span key={i} style={{ width: 9, height: 9, borderRadius: 99, background: i < total - libres ? "var(--tl-ink)" : "rgba(11,14,18,.14)" }} />)}</span>
    </div>);
}

/* «Hasta el 17 de nov · DÍA 3 DE 7» con su barra. */
export function Hasta({ t, m, pct }: { t: string; m: string; pct: number }) {
  return (
    <div style={{ padding: 16, borderRadius: 17, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", display: "flex", flexDirection: "column", gap: 12 }}>
      <div><div style={{ font: "800 22px/1.15 Sora,sans-serif", letterSpacing: "-.03em" }}>{t}</div><div style={{ marginTop: 6, font: "600 10.5px 'JetBrains Mono',monospace", letterSpacing: ".06em", color: "rgba(11,14,18,.6)" }}>{m}</div></div>
      <div style={{ height: 6, borderRadius: 99, background: "rgba(11,14,18,.08)", overflow: "hidden" }}><div style={{ width: `${Math.round(pct)}%`, height: "100%", background: "var(--tl-ink)" }} /></div>
    </div>);
}

/* La fila de Patrocinio en Tu página y en Cobros y plan (Panel v2 patRow). 29 nov (0247) · banco: su renovación espera la confirmación del banco de quien la
   paga (lo decide el servidor: patResumen). */
export function patFila(c: Ctx, r: { hasta: string; estado: string; banco?: boolean } | null): Fila {
  const { E2, es } = c, h = r ? dia(diaDe(r.hasta, c.d.hoy.tz), es) : "";
  if (r?.banco) return { icon: "star", t: E2("Patrocinio", "Sponsorship"), s: E2("La renovación espera la confirmación del banco.", "The renewal is waiting for the bank to confirm it."), tag: E2("ESPERA AL BANCO", "AWAITING THE BANK"), tone: "action", onClick: () => c.go("pay", "patrocinio") };
  return { icon: "star", t: E2("Patrocinio", "Sponsorship"), s: r ? (r.estado === "activo" ? E2(`Activo hasta el ${h}`, `Active until ${h}`) : E2("Reservado", "Booked")) : E2("Sal en Patrocinados de tu categoría.", "Show up in Sponsored in your category."),
    tag: r ? (r.estado === "activo" ? E2("ACTIVO", "ACTIVE") : E2("RESERVADO", "BOOKED")) : null, tone: "signal", onClick: () => c.go("pay", "patrocinio") };
}
/* 29 nov (LAUNCH 9q «La renovación sola de un patrocinio», 0247) · La renovación que espera al banco de quien la paga (v.banco, lo decide el servidor): lo que
   pasa mientras tanto (no sale en Patrocinados), hasta cuándo sale si la confirma y que si no, no se cobra nada y no se renueva. Quien la pagó la confirma
   desde aquí (la hoja de /pago/verificar, la misma del aviso); cualquiera con Cobros puede «No renovar» (se cierra en el acto: el servidor cancela el intento
   y dice lo que pasó). Lo comparte el patrocinio de un evento (PatrocinioEvento). */
export function renovBanco(c: Ctx, v: { id: string; banco: NonNullable<FilaPat["banco"]> }, tz: string, noRenovar: () => Promise<Res>): Bloque[] {
  const { E2, es, ui, setUi } = c, b = v.banco, horas = Math.max(1, Math.round((Date.parse(b.vence) - c.ahora) / 3600000)), hn = b.hasta ? dia(diaDe(b.hasta, tz), es) : null;
  const out: Bloque[] = [{ type: "note", tone: "warn", icon: "card", t: b.mio
    ? E2(`Tu banco pide confirmar la renovación de ${$(b.monto)}. Confírmala en las próximas ${horas} h${hn ? ` y sales en Patrocinados hasta el ${hn}` : ""}. Mientras tanto no sales; si no la confirmas, no se cobra nada y el patrocinio no se renueva.`,
      `Your bank asks you to confirm the ${$(b.monto)} renewal. Confirm it within the next ${horas} h${hn ? ` and you show in Sponsored until ${hn}` : ""}. Until then you do not show; if you do not confirm, nothing is charged and the sponsorship does not renew.`)
    : E2(`El banco de quien pagó el patrocinio pide confirmar la renovación de ${$(b.monto)}: le mandamos el aviso con el enlace. Si la confirma en las próximas ${horas} h${hn ? `, sales en Patrocinados hasta el ${hn}` : ""}; mientras tanto no sales, y si no la confirma, no se cobra nada y el patrocinio no se renueva.`,
      `The bank of whoever paid for the sponsorship asks them to confirm the ${$(b.monto)} renewal: we sent them the notice with the link. If they confirm it within the next ${horas} h${hn ? `, you show in Sponsored until ${hn}` : ""}; until then you do not show, and if they do not confirm, nothing is charged and the sponsorship does not renew.`) }];
  if (ui.patNoRenovar === v.id) {
    out.push({ type: "note", tone: "danger", icon: "warning", t: E2("Si no la renuevas, no se cobra nada y el patrocinio termina. Puedes comprar otro cuando quieras.", "If you do not renew it, nothing is charged and the sponsorship ends. You can buy another anytime.") });
    out.push({ type: "acts", items: [
      { l: E2("Sí, no renovar", "Yes, do not renew"), v: "danger", off: c.pending, onClick: () => c.run(noRenovar, (r: { aviso?: { es: string; en: string } }) => r?.aviso ? (es ? r.aviso.es : r.aviso.en) : E2("Renovación apagada.", "Renewal off."), () => setUi({ patNoRenovar: null })) },
      { l: E2("No", "No"), v: "secondary", onClick: () => setUi({ patNoRenovar: null }) }] });
  } else out.push({ type: "acts", items: [
    ...(b.mio ? [{ l: E2("Confirmar con mi banco", "Confirm with my bank"), v: "primary", onClick: () => c.nav(`/pago/verificar?pi=${encodeURIComponent(b.pi)}`) }] : []),
    { l: E2("No renovar", "Do not renew"), v: "secondary", onClick: () => setUi({ patNoRenovar: v.id }) }] });
  return out;
}
/* Seguridad · S-48 · El precio subió y la renovación sola está encendida: no se renueva a ese precio sin el OK de quien lo paga. Lo usa también PatrocinioEvento. */
export const renovSube = (v: { renovar: boolean; precio: number; renovOk: number | null }, hoy: number) => v.renovar && hoy > Math.max(v.precio, v.renovOk ?? 0);
export function subioBloques(c: Ctx, v: { precio: number; renovOk: number | null; paga: boolean }, hoy: number, hasta: string, aceptar: () => Promise<Res>): Bloque[] {
  const { E2 } = c, antes = $(Math.max(v.precio, v.renovOk ?? 0));
  return [{ type: "note", tone: "warn", icon: "card", t: v.paga
    ? E2(`El precio subió de ${antes} a ${$(hoy)}. Si no lo aceptas, tu patrocinio termina el ${hasta} y no se cobra nada.`, `The price went up from ${antes} to ${$(hoy)}. If you do not accept it, your sponsorship ends on ${hasta} and nothing is charged.`)
    : E2(`El precio subió de ${antes} a ${$(hoy)}. Lo tiene que aceptar quien pagó el patrocinio; si no, termina el ${hasta} y no se cobra nada.`, `The price went up from ${antes} to ${$(hoy)}. Whoever paid for the sponsorship has to accept it; if not, it ends on ${hasta} and nothing is charged.`) },
    ...(v.paga ? [{ type: "acts", items: [{ l: E2(`Aceptar ${$(hoy)}`, `Accept ${$(hoy)}`), v: "primary", off: c.pending, onClick: () => c.run(aceptar, E2(`Listo: se renueva por ${$(hoy)} el ${hasta}, si hay puesto.`, `Done: it renews for ${$(hoy)} on ${hasta}, if there is a slot.`)) }] } as Bloque] : [])];
}
/* «No se renovó» con lo que pasó cuando esperaba al banco (renovNo, lo decide el servidor): para la lista de los que ya pasaron. */
export const renovNoTxt = (E2: Ctx["E2"], k: FilaPat["renovNo"]) => k === "vencida" ? E2("no se renovó: no se confirmó con el banco a tiempo, no se cobró nada", "did not renew: not confirmed with the bank in time, nothing was charged")
  : k === "banco_no" ? E2("no se renovó: el banco no confirmó el cobro, no se cobró nada", "did not renew: the bank did not confirm the charge, nothing was charged")
  : k === "apagada" ? E2("no se renovó: se apagó la renovación antes de confirmarla, no se cobró nada", "did not renew: the renewal was turned off before confirming it, nothing was charged")
  : k === "no_sigue" ? E2("no se renovó: dejó de estar publicado antes de confirmarla, no se cobró nada", "did not renew: it stopped being published before it was confirmed, nothing was charged") : null;

export function patBloques(c: Ctx, x: PatData | undefined): Bloque[] {
  const { E2, es, ui, setUi, d } = c;
  if (!x) return [{ type: "empty", icon: "star", t: E2("Patrocinio", "Sponsorship"), s: E2("No se pudo cargar. Vuelve a intentarlo.", "Could not load. Try again.") }];
  const N = x.negocio, tz = N.tz, catL = es ? N.catL.es : N.catL.en, donde = `${catL} · ${N.ciudadN}`, eye = donde.toUpperCase();
  const volver = () => c.go("pay", subCobros(d));
  const head = (t: string, onBack = volver, eyeL = eye): Bloque => ({ type: "head", eye: eyeL, t, onBack });
  const muestra = x.previa?.video ? E2("Tu video de presentación", "Your intro video") : E2("Tu foto de portada", "Your cover photo");
  const P = x.precios, precio = (k: "week" | "month") => (k === "week" ? P.week : P.month), durL = (k: "week" | "month") => (k === "week" ? E2("1 semana", "1 week") : E2("1 mes", "1 month"));
  const cadaL = (k: "week" | "month") => (k === "week" ? E2("Renovar cada semana", "Renew every week") : E2("Renovar cada mes", "Renew every month"));
  const out: Bloque[] = [];
  const previa = (): Bloque | null => (x.previa ? { type: "pieza", el: <div style={{ display: "flex", justifyContent: "center" }}><TarjetaAlta b={x.previa} es={es} chica /></div> } : null);
  const recibos = (): Bloque => ({ type: "rows", k: E2("RECIBOS", "RECEIPTS"), items: x.recibos.length ? x.recibos.map((r, i): Fila => (r.razon === "devolucion"
      ? { key: String(i), icon: "card", t: `${E2("Devolución", "Refund")} · ${$(r.monto)}`, s: `${dia(diaDe(r.at, tz), es)} · ${r.tarjeta} · ${E2(`${r.dias ?? 0} ${r.dias === 1 ? "día" : "días"} sin usar`, `${r.dias ?? 0} unused ${r.dias === 1 ? "day" : "days"}`)}`, chev: false, compact: true }
      : { key: String(i), icon: "card", t: `${E2("Patrocinio", "Sponsorship")} · ${$(r.monto)}`, s: `${dia(diaDe(r.at, tz), es)} · ${r.tarjeta}${r.razon === "renovacion" ? E2(" · renovación", " · renewal") : ""}`, chev: false, compact: true }))
    : [{ icon: "card", t: E2("Todavía no hay recibos.", "No receipts yet."), chev: false, compact: true }] });

  /* ── Dentro de las apps: solo el estado (sin precio ni compra) ── */
  if (!c.compraPro) {
    out.push(head(E2("Patrocinio", "Sponsorship")));
    const v = x.vivo ?? x.siguiente;
    // 0247 · Sin precio ni compra dentro de las apps: solo el estado de la renovación que espera al banco.
    if (v?.banco) out.push({ type: "note", tone: "warn", icon: "card", t: E2("La renovación de tu patrocinio espera la confirmación del banco de quien lo pagó. Mientras tanto no sales en Patrocinados.", "Your sponsorship renewal is waiting for the bank of whoever paid for it to confirm. Until then you do not show in Sponsored.") });
    if (v) out.push({ type: "pieza", el: <Hasta t={v.estado === "activo" ? E2(`Hasta el ${dia(diaDe(v.hasta, tz), es)}`, `Until ${dia(diaDe(v.hasta, tz), es)}`) : E2(`Empieza el ${dia(diaDe(v.desde, tz), es)}`, `Starts ${dia(diaDe(v.desde, tz), es)}`)} m={v.estado === "activo" ? E2(`DÍA ${v.dia} DE ${v.dias}`, `DAY ${v.dia} OF ${v.dias}`) : E2("RESERVADO", "BOOKED")} pct={v.estado === "activo" ? (v.dia / v.dias) * 100 : 0} /> },
      { type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [{ k: E2("VISTAS", "VIEWS"), v: v.vistas.toLocaleString("en-US") }, { k: E2("ENTRARON", "VISITS"), v: v.entraron.toLocaleString("en-US") }, { k: E2("PEDIDOS", "ORDERS"), v: v.pedidos.toLocaleString("en-US") }] });
    else out.push({ type: "empty", icon: "star", t: E2("Sin patrocinio ahora", "No sponsorship now"), s: E2("Tu negocio sale en su lugar de siempre en la lista de tu categoría.", "Your business shows in its usual place in your category list.") });
    return out;
  }

  /* ── 3 · Activo (y lo reservado que sigue) ── */
  const vivo = x.vivo, sig = x.siguiente;
  if ((vivo || sig) && !ui.patPaso) {
    const v = (vivo ?? sig)!, act = v.estado === "activo", hasta = dia(diaDe(v.hasta, tz), es), desde = dia(diaDe(v.desde, tz), es);
    out.push({ type: "head", eye, t: E2("Patrocinio", "Sponsorship"), onBack: volver });
    // 0247 · El período terminó y la renovación espera al banco de quien la paga: eso, en vez de «Ya sales» (no sale) y sin «Renovar otra semana» ni «Terminar
    // antes» (el servidor no deja comprar esas fechas dos veces).
    if (act && v.banco) {
      out.push({ type: "rows", items: [{ icon: "star", t: E2("La renovación espera al banco", "The renewal is waiting for the bank"), s: donde, tag: E2("ESPERA AL BANCO", "AWAITING THE BANK"), tone: "action", chev: false }] });
      out.push({ type: "pieza", el: <Hasta t={E2(`Terminó el ${hasta}`, `Ended ${hasta}`)} m={E2(`${v.dias} DÍAS · RENOVACIÓN POR CONFIRMAR`, `${v.dias} DAYS · RENEWAL TO CONFIRM`)} pct={100} /> });
      out.push(...renovBanco(c, { id: v.id, banco: v.banco }, tz, () => patRenovarSolo(d.id, v.id, false)));
      out.push({ type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [{ k: E2("VISTAS", "VIEWS"), v: v.vistas.toLocaleString("en-US") }, { k: E2("ENTRARON", "VISITS"), v: v.entraron.toLocaleString("en-US") }, { k: E2("PEDIDOS", "ORDERS"), v: v.pedidos.toLocaleString("en-US") }] });
      if (ui.patRecibo) out.push(recibos());
      out.push({ type: "acts", items: [{ l: ui.patRecibo ? E2("Ocultar recibo", "Hide receipt") : E2("Ver recibo", "See receipt"), v: "secondary", onClick: () => setUi({ patRecibo: !ui.patRecibo }) }] });
      return out;
    }
    out.push({ type: "rows", items: [{ icon: "star", t: act ? E2("Ya sales en Patrocinados", "You show in Sponsored") : E2(`Reservado desde el ${desde}`, `Booked from ${desde}`), s: donde, tag: act ? E2("ACTIVO", "ACTIVE") : E2("RESERVADO", "BOOKED"), tone: act ? "signal" : "action", chev: false }] });
    out.push({ type: "pieza", el: <Hasta t={act ? E2(`Hasta el ${hasta}`, `Until ${hasta}`) : E2(`Empieza el ${desde}`, `Starts ${desde}`)} m={act ? E2(`DÍA ${v.dia} DE ${v.dias}`, `DAY ${v.dia} OF ${v.dias}`) : E2(`${v.dias} DÍAS · HASTA EL ${hasta.toUpperCase()}`, `${v.dias} DAYS · UNTIL ${hasta.toUpperCase()}`)} pct={act ? (v.dia / v.dias) * 100 : 0} /> });
    out.push({ type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [{ k: E2("VISTAS", "VIEWS"), v: v.vistas.toLocaleString("en-US") }, { k: E2("ENTRARON", "VISITS"), v: v.entraron.toLocaleString("en-US") }, { k: E2("PEDIDOS", "ORDERS"), v: v.pedidos.toLocaleString("en-US") }] });
    const hoyR = precio(v.dur === "month" ? "month" : "week"), sube = !(sig && vivo) && renovSube(v, hoyR);
    if (sube) out.push(...subioBloques(c, v, hoyR, hasta, () => patAceptarPrecio(d.id, v.id, { total: hoyR })));
    out.push({ type: "rows", items: [
      { icon: "card", t: E2("Pagaste", "You paid"), s: `${$(v.precio)}${v.tarjeta ? ` · ${v.tarjeta}` : ""}`, chev: false, compact: true },
      { icon: "clock", t: v.dur === "month" ? E2("Renovar cada mes", "Renew every month") : E2("Renovar cada semana", "Renew every week"),
        s: sube ? E2(`Falta tu OK al precio nuevo: ${$c(hoyR)}`, `Waiting for your OK on the new price: ${$c(hoyR)}`) : v.renovar ? E2(`${$c(precio(v.dur === "month" ? "month" : "week"))} el ${hasta}, si hay puesto`, `${$c(precio(v.dur === "month" ? "month" : "week"))} on ${hasta}, if there is a slot`) : E2("Apagada", "Off"),
        tgOn: v.renovar, onTg: () => c.run(() => patRenovarSolo(d.id, v.id, !v.renovar), v.renovar ? E2("Renovación apagada.", "Renewal off.") : E2("Se renueva solo si hay puesto.", "It renews if there is a slot.")) },
    ] });
    if (sig && vivo) out.push({ type: "note", tone: "info", icon: "calendar", t: E2(`Ya tienes el siguiente: desde el ${dia(diaDe(sig.desde, tz), es)} hasta el ${dia(diaDe(sig.hasta, tz), es)}.`, `You already have the next one: from ${dia(diaDe(sig.desde, tz), es)} to ${dia(diaDe(sig.hasta, tz), es)}.`) });
    if (ui.patRecibo) out.push(recibos());
    if (ui.patTerminar === v.id) {
      out.push({ type: "note", tone: "danger", icon: "warning", t: act ? E2("Dejas de salir en Patrocinados ahora mismo. Lo pagado no se devuelve.", "You stop showing in Sponsored right now. What you paid is not refunded.") : E2(`Se cancela la reserva y pedimos la devolución de los ${$(v.precio)} completos a tu tarjeta; aquí ves cuando salga.`, `The booking is canceled and we request a refund of the full ${$(v.precio)} to your card; you see here when it goes through.`) });
      out.push({ type: "acts", items: [{ l: act ? E2("Sí, terminar", "Yes, end it") : E2("Sí, cancelar", "Yes, cancel"), v: "danger", off: c.pending, onClick: () => c.run(() => patTerminar(d.id, v.id),
        (r: { devuelto?: number; devolucion?: "en_camino" | "fallida"; aDevolver?: number }) => r?.devuelto ? E2(`Reserva cancelada. Te devolvemos ${$(r.devuelto)} a tu tarjeta.`, `Booking canceled. We are refunding ${$(r.devuelto)} to your card.`)
          : r?.devolucion === "fallida" ? E2(`Reserva cancelada. La devolución de ${$(r.aDevolver ?? 0)} no salió: el equipo de To’Latino ya tiene el aviso para hacerla.`, `Booking canceled. The ${$(r.aDevolver ?? 0)} refund did not go through: the To’Latino team already has the alert to make it.`)
          : r?.devolucion === "en_camino" ? E2(`Reserva cancelada. La devolución de ${$(r.aDevolver ?? 0)} va en camino: te avisamos cuando salga.`, `Booking canceled. The ${$(r.aDevolver ?? 0)} refund is on its way: we will let you know when it goes out.`)
          : E2("Patrocinio terminado.", "Sponsorship ended."), () => setUi({ patTerminar: null })) },
        { l: E2("No", "No"), v: "secondary", onClick: () => setUi({ patTerminar: null }) }] });
    } else {
      const otra = !(sig && vivo), kk = v.dur === "month" ? "month" : "week";
      out.push({ type: "acts", items: [
        ...(otra ? [{ l: kk === "week" ? E2(`Renovar otra semana · ${$c(P.week)}`, `Renew another week · ${$c(P.week)}`) : E2(`Renovar otro mes · ${$c(P.month)}`, `Renew another month · ${$c(P.month)}`), v: "primary",
          onClick: () => { const de = diaDe(v.hasta, tz); setUi({ patPaso: 2, patDur: kk, patDesde: de, patRenDe: v.id, patClave: abrirLlave("patrocinio", d.id), patRen: false, patLib: null }); void patPuestosRenovar(d.id, v.id, kk).then((r) => setUi({ patLib: { k: `${kk}:${de}`, c: r } })); } }] : []),
        { l: ui.patRecibo ? E2("Ocultar recibo", "Hide receipt") : E2("Ver recibo", "See receipt"), v: "secondary", onClick: () => setUi({ patRecibo: !ui.patRecibo }) },
        { l: act ? E2("Terminar antes", "End early") : E2("Cancelar reserva", "Cancel booking"), v: "secondary", onClick: () => setUi({ patTerminar: v.id }) },
      ] });
    }
    return out;
  }

  /* ── Elegir / Sin puestos (paso 1) ── */
  const dur: "week" | "month" = ui.patDur === "month" ? "month" : "week";
  const desdeSel: string = typeof ui.patDesde === "string" ? ui.patDesde : "hoy";
  const consulta: Consulta = desdeSel === "hoy" ? x.libres[dur] : (ui.patLib && ui.patLib.k === `${dur}:${desdeSel}` ? (ui.patLib.c as Consulta) : null);
  // Al elegir otra fecha o la otra duración, el servidor dice cuántos puestos quedan esas fechas.
  const consultar = (du: "week" | "month", de: string) => {
    if (de === "hoy") return;
    // Las dos duraciones de esa fecha (las dos filas dicen sus fechas); la elegida es la que manda en los puestos.
    void Promise.all([patPuestos(d.id, "week", de), patPuestos(d.id, "month", de)]).then(([w, m]) => setUi({ patLib: { k: `${du}:${de}`, c: du === "week" ? w : m }, patLibs: { [`week:${de}`]: w, [`month:${de}`]: m } }));
  };
  const fechasDe = (k: "week" | "month") => { const q = desdeSel === "hoy" ? x.libres[k] : ((ui.patLibs?.[`${k}:${desdeSel}`] as Consulta | undefined) ?? null); return q ? rango(q.desde, q.hasta, es) : desdeSel !== "hoy" ? dia(desdeSel, es) : "—"; };
  const sinPuestos = !!consulta && consulta.libres === 0;
  // Sin puestos: las fechas que se muestran son las de la reserva (desde el día que se libera uno).
  const desdeLibre = (k: "week" | "month") => { const q = x.libres[k]; return sinPuestos && desdeSel === "hoy" && q?.libre ? rango(q.libre, sumar(q.libre, k), es) : null; };

  if (!ui.patPaso || ui.patPaso === 1) {
    out.push(head(E2("Patrocinio", "Sponsorship")));
    if (x.espera) out.push({ type: "note", tone: "ok", icon: "bell", t: E2("Te avisamos cuando se libere un puesto en tu categoría.", "We will let you know when a slot opens in your category.") });
    if (!sinPuestos) {
      const pv = previa();
      if (pv) out.push(pv);
      if (consulta) out.push({ type: "pieza", el: <Puestos t={E2(`${consulta.libres} de ${consulta.puestos} puestos libres`, `${consulta.libres} of ${consulta.puestos} slots open`)} libres={consulta.libres} total={consulta.puestos} /> });
    } else {
      const libre = consulta.libre;
      out.push({ type: "pieza", el: <div style={{ padding: 16, borderRadius: 17, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", display: "flex", flexDirection: "column", gap: 12 }} data-sin-puestos="">
        <Puestos t={E2(`${consulta.puestos} de ${consulta.puestos} ocupados`, `${consulta.puestos} of ${consulta.puestos} taken`)} libres={0} total={consulta.puestos} />
        <div style={{ font: "800 22px/1.2 Sora,sans-serif", letterSpacing: "-.03em" }}>{libre ? E2(`Se libera uno el ${dia(libre, es)}`, `One opens on ${dia(libre, es)}`) : E2("Por ahora no hay puestos libres", "There are no open slots for now")}</div>
      </div> });
    }
    out.push({ type: "rows", k: E2("DURACIÓN", "DURATION"), items: (["week", "month"] as const).map((k): Fila => ({ key: k, sel: { on: dur === k, onClick: () => { setUi({ patDur: k, ...(desdeSel !== "hoy" && ui.patLibs?.[`${k}:${desdeSel}`] !== undefined ? { patLib: { k: `${k}:${desdeSel}`, c: ui.patLibs[`${k}:${desdeSel}`] } } : {}) }); if (ui.patLibs?.[`${k}:${desdeSel}`] === undefined) consultar(k, desdeSel); } },
      t: durL(k), s: desdeLibre(k) ?? fechasDe(k), r: $c(precio(k)), bd: dur === k ? "1.5px solid var(--tl-ink)" : undefined, onClick: () => { setUi({ patDur: k, ...(desdeSel !== "hoy" && ui.patLibs?.[`${k}:${desdeSel}`] !== undefined ? { patLib: { k: `${k}:${desdeSel}`, c: ui.patLibs[`${k}:${desdeSel}`] } } : {}) }); if (ui.patLibs?.[`${k}:${desdeSel}`] === undefined) consultar(k, desdeSel); }, chev: false })) });
    out.push({ type: "chips", k: E2("EMPIEZA", "STARTS"), items: [
      { l: E2("Hoy", "Today"), v: desdeSel === "hoy" ? "selected" : "filter", onClick: () => setUi({ patDesde: "hoy", patCal: false }) },
      { l: desdeSel !== "hoy" ? dia(desdeSel, es) : E2("Otra fecha", "Another date"), v: desdeSel !== "hoy" ? "selected" : "filter", onClick: () => setUi({ patCal: !ui.patCal }) },
    ] });
    if (ui.patCal) out.push(calendario(c, x, desdeSel, (de) => { setUi({ patDesde: de, patCal: false }); consultar(dur, de); }));
    if (!sinPuestos) out.push({ type: "acts", items: [{ l: E2(`Continuar · ${$c(precio(dur))}`, `Continue · ${$c(precio(dur))}`), v: "primary", off: !consulta, onClick: () => setUi({ patPaso: 2, patClave: abrirLlave("patrocinio", d.id), patRen: false, patRenDe: null }) }] });
    else {
      const libre = consulta.libre, puede = !!libre && libre <= consulta.max;
      out.push({ type: "acts", items: [
        ...(puede ? [{ l: E2(`Reservar desde el ${libre!.slice(8).replace(/^0/, "")} · ${$c(precio(dur))}`, `Book from the ${libre!.slice(8).replace(/^0/, "")} · ${$c(precio(dur))}`), v: "primary", onClick: () => { setUi({ patDesde: libre, patPaso: 2, patClave: abrirLlave("patrocinio", d.id), patRen: false, patRenDe: null }); consultar(dur, libre!); } }] : []),
        ...(x.espera ? [] : [{ l: E2("Avísame si se libera antes", "Notify me if one opens sooner"), v: "ghost", icon: "bell", off: c.pending, onClick: () => c.run(() => patAvisame(d.id), E2("Listo: te avisamos cuando se libere un puesto.", "Done: we will let you know when a slot opens.")) }]),
      ] });
    }
    if (x.pasados.length) out.push({ type: "rows", k: E2("ANTES", "BEFORE"), items: x.pasados.slice(0, 5).map((p: FilaPat): Fila => ({ key: p.id, icon: "star", t: `${rango(diaDe(p.desde, tz), diaDe(p.hasta, tz), es)} · ${$(p.precio)}`,
      s: `${p.vistas} ${p.vistas === 1 ? E2("vista", "view") : E2("vistas", "views")} · ${p.entraron} ${p.entraron === 1 ? E2("entró", "visit") : E2("entraron", "visits")} · ${p.pedidos} ${p.pedidos === 1 ? E2("pedido", "order") : E2("pedidos", "orders")}${p.finKind === "admin" && p.finMotivo ? ` · ${E2("terminado por To’Latino", "ended by To’Latino")}: ${p.finMotivo}` : ""}${p.devuelto ? ` · ${E2("devuelto", "refunded")} ${$(p.devuelto)}` : ""}${renovNoTxt(E2, p.renovNo) ? ` · ${renovNoTxt(E2, p.renovNo)}` : ""}`,
      tag: p.estado === "cancelado" ? E2("CANCELADO", "CANCELED") : E2("TERMINADO", "ENDED"), tone: "neutral", chev: false, dim: true, compact: true })) });
    return out;
  }

  /* ── 2 · Revisar y pagar ── */
  const q = consulta, pm: string | null = (ui.patPm as string | null) ?? x.tarjetas.find((t) => t.def)?.pm ?? x.tarjetas[0]?.pm ?? null, tj = x.tarjetas.find((t) => t.pm === pm) ?? null;
  const renDe = (ui.patRenDe as string | null) ?? null;
  out.push(head(E2("Revisar y pagar", "Review and pay"), () => setUi({ patPaso: renDe ? 0 : 1, patRenDe: null }), E2("PATROCINIO", "SPONSORSHIP")));
  if (x.modo === "simulador") out.push({ type: "note", tone: "info", icon: "info", t: E2("Sandbox: el cobro va contra el simulador de To’Latino. Ninguna tarjeta real se cobra.", "Sandbox: the charge runs against To’Latino’s simulator. No real card is charged.") });
  out.push({ type: "kv", cols: 2, items: [
    { k: E2("DÓNDE", "WHERE"), v: donde },
    { k: E2("FECHAS", "DATES"), v: q ? `${rango(q.desde, q.hasta, es)} · ${dur === "week" ? E2("7 días", "7 days") : E2("1 mes", "1 month")}` : desdeSel !== "hoy" && !renDe ? dia(desdeSel, es) : "—" },
    { k: E2("SE MUESTRA", "SHOWS"), v: muestra },
    { k: "TOTAL", v: $(precio(dur)) },
  ] });
  out.push({ type: "rows", items: [tj ? { icon: "card", t: `${tj.marca.charAt(0).toUpperCase()}${tj.marca.slice(1)} ·· ${tj.ultimos4}`, s: E2(`Vence ${tj.vence}`, `Expires ${tj.vence}`), acts: [{ l: E2("Cambiar", "Change"), v: "secondary", onClick: () => setUi({ patHoja: true }) }] }
    : { icon: "card", t: E2("Agrega una tarjeta", "Add a card"), s: E2("Se guarda para cobrar el patrocinio.", "It is saved to charge the sponsorship."), onClick: () => setUi({ patHoja: true }) }] });
  out.push({ type: "rows", items: [{ t: cadaL(dur), s: ui.patRen ? E2(`${$c(precio(dur))} el ${q ? dia(q.hasta, es) : "—"}, si hay puesto`, `${$c(precio(dur))} on ${q ? dia(q.hasta, es) : "—"}, if there is a slot`) : E2("Apagada", "Off"), tgOn: !!ui.patRen, onTg: () => setUi({ patRen: !ui.patRen }) }] });
  // 3-D Secure: si el banco pide confirmar, la hoja del banco (c.ver) y, al confirmar, lo MISMO otra vez con la MISMA clave (un solo cobro).
  const compra = { dur, desde: renDe ? diaDe(x.vivo?.hasta ?? x.siguiente?.hasta ?? new Date().toISOString(), tz) : desdeSel, pm, renovar: !!ui.patRen, renovarDe: renDe, visto: { total: precio(dur) } };
  const pagar = (): void => void c.run(
    async () => { const r = await ((ui.patClave as Llave | null) ?? abrirLlave("patrocinio", d.id)).mandar((clave) => conRed(() => patComprar(d.id, { ...compra, clave }), { repetible: true }), (t) => ({ ok: false as const, mensaje: t }), true); if (!r.ok && c.ver(r, pagar)) return { ok: true, verificando: true } as Res; return r; },
    (r: { estado?: string; verificando?: boolean; aviso?: { es: string; en: string } }) => r?.verificando ? undefined : r?.aviso ? (es ? r.aviso.es : r.aviso.en) : r?.estado === "reservado" ? E2("Listo. Tu puesto quedó reservado.", "Done. Your slot is booked.") : E2("Listo. Ya sales en Patrocinados.", "Done. You now show in Sponsored."),
    (r: { verificando?: boolean }) => { if (!r?.verificando) setUi({ patPaso: 0, patDesde: "hoy", patLib: null, patRenDe: null, patClave: null }); });
  out.push({ type: "acts", items: [{ l: E2(`Pagar ${$(precio(dur))}`, `Pay ${$(precio(dur))}`), v: "action", off: !pm || c.pending || (!!renDe && !q) || (!!q && q.libres === 0 && !renDe), onClick: pagar }] });
  return out;
}

/* «Otra fecha»: el mes con los días que se pueden elegir (de hoy a patrocinio_dias_adelante). */
function calendario(c: Ctx, x: PatData, sel: string, elegir: (d: string) => void): Bloque {
  const { E2, es, ui, setUi } = c;
  const hoy = x.hoy, max = x.libres.week?.max ?? hoy;
  const [hy, hm] = hoy.split("-").map(Number), off = Number(ui.patMes ?? 0);
  const y = hy! + Math.floor((hm! - 1 + off) / 12), m = (hm! - 1 + off) % 12;
  const pad = (n: number) => String(n).padStart(2, "0");
  const primero = new Date(Date.UTC(y, m, 1)).getUTCDay(), dias = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), lead = (primero + 6) % 7;
  const maxOff = (Number(max.slice(0, 4)) - hy!) * 12 + (Number(max.slice(5, 7)) - hm!);
  const days = [...Array.from({ length: lead }, () => ({ n: "", off: true })), ...Array.from({ length: dias }, (_, i) => {
    const k = `${y}-${pad(m + 1)}-${pad(i + 1)}`, fuera = k < hoy || k > max, on = k === sel;
    return { n: String(i + 1), off: fuera, label: dia(k, es), bg: on ? "var(--tl-ink)" : undefined, fg: on ? "var(--tl-white)" : undefined, fw: on ? 800 : undefined, onClick: fuera ? undefined : () => elegir(k) };
  })];
  return { type: "cal", month: `${MES_L(es)[m]!} ${y}`, prevOff: off <= 0, nextOff: off >= maxOff, onPrev: () => setUi({ patMes: off - 1 }), onNext: () => setUi({ patMes: off + 1 }),
    wd: es ? ["L", "M", "M", "J", "V", "S", "D"] : ["M", "T", "W", "T", "F", "S", "S"], days, s: E2(`Hasta ${x.precios.diasAdelante} días adelante.`, `Up to ${x.precios.diasAdelante} days ahead.`) };
}
