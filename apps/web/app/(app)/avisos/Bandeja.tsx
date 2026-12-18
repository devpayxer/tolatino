"use client";
/* APP-NOTIF · la bandeja: cada aviso con su título, el texto, hace cuánto y a dónde lleva (el pedido, la reservación, la
   solicitud). Los nuevos salen con NUEVO. Compuesta con las piezas del marco de Mi cuenta (anotado en REVISION). */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { refrescar } from "@/lib/nativo/senal";
import { useAvisosVivo } from "@/lib/avisos-vivo-cliente";
import { avisoAbrir, avisosLeerTodo } from "./acciones";
import type { misAvisos } from "@/lib/avisos";
import { Marco, useCuentaUi, type Bloque, type Yo } from "../cuenta/Marco";
import { useAhora } from "@/lib/ahora";
import { dosIdiomas } from "@/lib/dos-idiomas";

type D = Awaited<ReturnType<typeof misAvisos>>;
const IC: Record<string, string> = { ord_ok: "bag", ord_no: "bag", ord_ready: "bag", ord_way: "truck", rsv_ok: "calendar", rsv_alt: "calendar", rsv_no: "calendar", job_reply: "brief", help_reply: "help", help_done: "help", mod_hide: "shield", biz_req: "store", biz_help: "help", biz_job: "brief",
  com_comment: "chat", com_reply: "chat", com_mention: "users", com_react: "heart", com_best: "star", com_votes_10: "heart", com_follow: "users" };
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
  const todo = () => { setLeidos(new Set(d.filas.map((x) => x.id))); void avisosLeerTodo().then((r) => { if (!r.ok) ui.toast(E2("No se pudo. Prueba de nuevo.", "Could not do it. Try again.")); else refrescar(router); }); };
  const fila = (x: D["filas"][number]) => { const leido = x.leido || leidos.has(x.id); return { key: x.id, ic: IC[x.tpl] ?? "bell", ibg: leido ? "rgba(11,14,18,.05)" : undefined, ifg: leido ? "rgba(11,14,18,.6)" : undefined, al: "flex-start" as const,
    t: x.title, tag: leido ? null : [E2("NUEVA", "NEW"), "action"] as [string, string], s: hace(x.at), x: x.body, chev: !!x.href, on: () => abrir(x) }; };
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
