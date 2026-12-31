"use client";
/* APP-NOTIF · la bandeja: cada aviso con su título, el texto, hace cuánto y a dónde lleva (el pedido, la reservación, la
   solicitud). Los nuevos salen con NUEVO. Compuesta con las piezas del marco de Mi cuenta (anotado en REVISION). */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { refrescar } from "@/lib/nativo/senal";
import { useAvisosVivo } from "@/lib/avisos-vivo-cliente";
import { avisoAbrir, avisosLeerTodo } from "./acciones";
import { recApagar, recAplazar, recReservar } from "../cuenta/vehiculos/acciones";
import type { misAvisos } from "@/lib/avisos";
import { Marco, useCuentaUi, type Bloque, type Yo } from "../cuenta/Marco";
import { recCasaApagar, recCasaAplazar, recCasaBuscar, recCasaHecho } from "../cuenta/casas/acciones";
import { useAhora } from "@/lib/ahora";
import { dosIdiomas } from "@/lib/dos-idiomas";

type D = Awaited<ReturnType<typeof misAvisos>>;
const IC: Record<string, string> = { ord_sin_cobro: "card", biz_ord_sin_cobro: "card", biz_rsv_tarde: "clock", cobro_hecho: "card", cobro_no: "card", cobro_solto: "card", cobro_otra: "card", cobro_tienda: "card", biz_cobro_hecho: "card", biz_cobro_no: "card", biz_otra_tarjeta: "card", lay_espera: "card", lay_no_cobro: "card", ord_ok: "bag", ord_no: "bag", ord_exp: "bag", ord_ready: "bag", ord_way: "truck", rsv_ok: "calendar", rsv_alt: "calendar", rsv_no: "calendar", rsv_otra: "calendar", rsv_prop: "calendar", rsv_prop_ret: "calendar", rsv_biz_cx: "calendar", biz_rsv_prop_ok: "calendar", biz_rsv_prop_no: "calendar", biz_rsv_cx: "calendar", biz_rsv_prop_fin: "calendar", job_reply: "brief", help_reply: "help", help_done: "help", mod_hide: "shield", biz_req: "store", biz_help: "help", biz_job: "brief",
  com_comment: "chat", com_reply: "chat", com_mention: "users", com_react: "heart", com_best: "star", com_votes_10: "heart", com_follow: "users", veh_recordatorio: "car", veh_retiro: "warning", casa_recordatorio: "home" };
/* D-4 · El aviso de un recordatorio del carro lleva sus botones (Carfax Car Care): Reservar, Ya lo hice (abre la página del vehículo y pide el millaje),
   En 2 semanas y No me avises. El id y el ciclo salen del enlace del aviso que guardó el servidor; el servidor vuelve a comprobar todo con la sesión. */
const REC = /^\/cuenta\/vehiculos\/([0-9a-f-]{36})\?rec=([0-9a-f-]{36})&c=(\d{1,9})$/;
const REC_CASA = /^\/cuenta\/casas\/[0-9a-f-]{36}\?rec=([0-9a-f-]{36})&c=(\d{1,9})$/;
export function Bandeja({ d, es, yo, pagina }: { d: D; es: boolean; yo: Yo; pagina: boolean }) {
  const ahora = useAhora(); // 9b-1 · «hace N min»: el mismo ahora en el servidor y en la hidratación (lib/ahora.tsx)
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), ui = useCuentaUi();
  const hace = (iso: string) => { const m = (ahora - new Date(iso).getTime()) / 60_000; return m < 1 ? E2("AHORA", "NOW") : m < 60 ? E2(`HACE ${Math.floor(m)} MIN`, `${Math.floor(m)} MIN AGO`) : m < 1440 ? E2(`HACE ${Math.floor(m / 60)} H`, `${Math.floor(m / 60)} H AGO`) : E2(`HACE ${Math.floor(m / 1440)} D`, `${Math.floor(m / 1440)} D AGO`); };
  /* 18 dic · Como Facebook: «Nuevas» (sin leer) y «Anteriores». Tocar uno lo marca leído (el servidor) y lleva justo a lo suyo (el comentario: #c<id>);
     «Marcar todo como leído». Lo que llega con la bandeja abierta entra solo (useAvisosVivo). */
  const [leidos, setLeidos] = useState<Set<string>>(new Set());
  useAvisosVivo((n) => { if (n > 0) refrescar(router); });
  const abrir = (x: D["filas"][number]) => {
    setLeidos((L) => new Set(L).add(x.id));
    void avisoAbrir(x.id).then((r) => { const h = r.ok ? r.href : x.href; if (h) router.push(h); }).catch(() => { if (x.href) router.push(x.href); });
  };
  const sinSenal = () => ui.toast(E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection."));
  /* 23 dic (Hogar H-7) · El de la casa, con los mismos botones; en vez de reservar, busca quién lo hace. */
  const recCasa = (x: D["filas"][number]): [string, string, () => void][] | undefined => {
    const m = x.tpl === "casa_recordatorio" && x.href ? REC_CASA.exec(x.href) : null;
    if (!m) return undefined;
    const id = m[1]!, ciclo = Number(m[2]), fin = (ok: boolean, si: string, siEn: string) => { setLeidos((L) => new Set(L).add(x.id)); void avisoAbrir(x.id); ui.toast(ok ? E2(si, siEn) : E2("Ese recordatorio ya cambió.", "That reminder already changed.")); refrescar(router); };
    return [[E2("Buscar quien lo haga", "Find someone"), "primary", () => { void recCasaBuscar(id).then((r) => { if (r.ok && r.href) router.push(r.href); else fin(false, "", ""); }).catch(sinSenal); }],
      [E2("Ya lo hice", "Done"), "secondary", () => { void recCasaHecho(id, ciclo).then((r) => fin(r.ok, "Listo: empieza de nuevo desde hoy.", "Done: it starts again from today.")).catch(sinSenal); }],
      [E2("En 2 semanas", "In 2 weeks"), "secondary", () => { void recCasaAplazar(id, ciclo).then((r) => fin(r.ok, "Te lo recordamos en 2 semanas.", "We will remind you in 2 weeks.")).catch(sinSenal); }],
      [E2("No me avises", "Stop"), "secondary", () => { void recCasaApagar(id).then((r) => fin(r.ok, "No te avisamos más de esto.", "We will not remind you about this anymore.")).catch(sinSenal); }]];
  };
  const rec = (x: D["filas"][number]): [string, string, () => void][] | undefined => {
    const m = x.tpl === "veh_recordatorio" && x.href ? REC.exec(x.href) : null;
    if (!m) return undefined;
    const id = m[2]!, ciclo = Number(m[3]), hecho = (ok: boolean, si: string, siEn: string) => { setLeidos((L) => new Set(L).add(x.id)); void avisoAbrir(x.id); ui.toast(ok ? E2(si, siEn) : E2("Ese recordatorio ya cambió.", "That reminder already changed.")); refrescar(router); };
    return [[E2("Reservar", "Book"), "primary", () => { void recReservar(id).then((r) => { if (r.ok && r.href) router.push(r.href); else hecho(false, "", ""); }).catch(sinSenal); }],
      [E2("Ya lo hice", "Done"), "secondary", () => { setLeidos((L) => new Set(L).add(x.id)); void avisoAbrir(x.id); router.push(`${x.href}&hecho=1`); }],
      [E2("En 2 semanas", "In 2 weeks"), "secondary", () => { void recAplazar(id, ciclo).then((r) => hecho(r.ok, "Te lo recordamos en 2 semanas.", "We will remind you in 2 weeks.")).catch(sinSenal); }],
      [E2("No me avises", "Stop"), "secondary", () => { void recApagar(id).then((r) => hecho(r.ok, "No te avisamos más de esto.", "We will not remind you about this anymore.")).catch(sinSenal); }]];
  };
  const todo = () => { setLeidos(new Set(d.filas.map((x) => x.id))); void avisosLeerTodo().then((r) => { if (!r.ok) ui.toast(E2("No se pudo. Prueba de nuevo.", "Could not do it. Try again.")); else refrescar(router); }).catch(() => { setLeidos(new Set()); sinSenal(); }); };
  const fila = (x: D["filas"][number]) => { const leido = x.leido || leidos.has(x.id); return { key: x.id, ic: IC[x.tpl] ?? "bell", ibg: leido ? "rgba(11,14,18,.05)" : undefined, ifg: leido ? "rgba(11,14,18,.6)" : undefined, al: "flex-start" as const,
    t: x.title, tag: leido ? null : [E2("NUEVA", "NEW"), "action"] as [string, string], s: hace(x.at), x: x.body, chev: !!x.href, on: () => abrir(x), acts: rec(x) ?? recCasa(x) }; };
  const B: Bloque[] = [];
  const nuevas = d.filas.filter((x) => !x.leido && !leidos.has(x.id)), anteriores = d.filas.filter((x) => x.leido || leidos.has(x.id));
  if (!d.filas.length) B.push({ type: "empty", ic: "bell", t: E2("No tienes notificaciones", "No notifications yet"), s: E2("Aquí te avisamos cuando acepten tu pedido, confirmen tu mesa, respondan tu solicitud o alguien comente o le guste lo que publicas en la Comunidad.", "We let you know here when your order is accepted, your table is confirmed, your request gets a reply or someone comments on or likes what you post in the Community.") });
  if (nuevas.length) B.push({ type: "sec", t: E2("Nuevas", "New"), fs: "14px", mt: "4px", a: E2("Marcar todo como leído", "Mark all as read"), onA: todo }, { type: "rows", rows: nuevas.map(fila) });
  if (anteriores.length) B.push({ type: "sec", t: E2("Anteriores", "Earlier"), fs: "14px", mt: nuevas.length ? "8px" : "4px" }, { type: "rows", rows: anteriores.map(fila) });
  if (d.sig) B.push({ type: "more", l: E2("Ver más", "See more"), on: () => router.push(`/avisos?antes=${d.sig}`) });
  if (pagina) B.push({ type: "more", l: E2("Volver a las más recientes", "Back to the latest"), on: () => router.push("/avisos") });
  B.push({ type: "note", tone: "info", ic: "bell", s: E2("Qué te llega por teléfono lo eliges en Mi cuenta › Avisos.", "Choose what reaches your phone in My account › Notifications."), a: E2("Avisos", "Notifications"), onA: () => router.push("/cuenta/avisos") });
  return <Marco es={es} code="APP-NOTIF" back="/cuenta" t={E2("Notificaciones", "Notifications")} s={E2("PEDIDOS, RESERVAS, SOLICITUDES Y COMUNIDAD", "ORDERS, BOOKINGS, REQUESTS AND COMMUNITY")} blocks={B} yo={yo} ui={ui} />;
}
