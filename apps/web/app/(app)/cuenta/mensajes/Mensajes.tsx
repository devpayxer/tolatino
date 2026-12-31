"use client";
/* USR-MENSAJES (diseño «To'Latino Mi cuenta» · msgsV): nota de privacidad, una fila por negocio (NUEVO si hay algo sin
   leer, el contexto y el último mensaje) y el acceso a los mensajes con vecinos (Comunidad › Mensajes, 5c). */
import { useRouter } from "next/navigation";
import { RefrescoVivo } from "@/app/_vivo/RefrescoVivo";
import type { Hilo } from "@/lib/mensajes";
import { Marco, useCuentaUi, type Bloque, type Yo } from "../Marco";
import { diaCorto, diaL, horaDe } from "../fechas";
import { useAhora } from "@/lib/ahora";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { useLimpio, useRotulo } from "../limpio/Interruptor";
import type { ReactNode } from "react";

/* Los avisos del sistema se guardan en los dos idiomas («es · en»): se muestra el de la pantalla. */
export const sistema = (t: string, es: boolean) => (es ? t.split(" · ")[0]! : t.split(" · ")[1] ?? t);
export function cuando(iso: string, es: boolean, ahora: number, tz: string) {
  const min = Math.floor((ahora - new Date(iso).getTime()) / 60000);
  if (min < 1) return es ? "AHORA" : "NOW";
  if (min < 60) return es ? `HACE ${min} MIN` : `${min} MIN AGO`;
  if (min < 24 * 60) return es ? `HACE ${Math.floor(min / 60)} H` : `${Math.floor(min / 60)} H AGO`;
  return `${diaCorto(iso, tz, es)} · ${horaDe(iso, tz, es)}`.toUpperCase();
}

export function Mensajes({ dib, d, es, yo, pagina }: { dib?: ReactNode; d: { hilos: Hilo[]; mas: string | null }; es: boolean; yo: Yo; pagina: boolean }) {
  const ahora = useAhora(); // 9b-1 · «hace N min»: el mismo ahora en el servidor y en la hidratación (lib/ahora.tsx)
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const u = useRotulo(), limpio = useLimpio();
  const router = useRouter(), ui = useCuentaUi();
  const T = d.hilos, nuevos = T.filter((t) => t.unread).length;
  const B: Bloque[] = [
    { type: "note", tone: "info", ic: "lock", s: E2("Aquí hablas con los negocios: les escribes desde su página, tu pedido o tu reservación. Tu número no se comparte.", "Here you talk with businesses: write to them from their page, your order or your booking. Your number is never shared.") },
    T.length ? { type: "rows", rows: T.map((t) => ({
      key: t.id, forma: "cir" as const, ph: t.foto, ini: t.nombre.slice(0, 1), t: t.nombre, tag: t.unread ? [E2("NUEVO", "NEW"), "action"] as [string, string] : null,
      s: `${u((t.ctx ? (es ? t.ctx.es : t.ctx.en) : E2("Consulta general", "General question")))} · ${cuando(t.at, es, ahora, yo.tz)}${t.borra ? u(E2(` · SE BORRA EL ${diaCorto(t.borra, yo.tz, es)}`, ` · DELETED ON ${diaCorto(t.borra, yo.tz, es)}`)) : ""}`,
      x: `${t.lastFrom === "user" ? E2("Tú: ", "You: ") : t.lastFrom === "auto" ? E2("Respuesta automática: ", "Auto-reply: ") : ""}${t.lastFrom === "system" || t.last === "Foto · Photo" ? sistema(t.last ?? "", es) : t.last ?? ""}`, chev: true,
      on: () => router.push(`/cuenta/mensajes/${t.negocio}?de=msj`),
    })) } : { type: "empty", dib, ic: "chat", t: pagina ? E2("No hay más", "No more") : E2("Sin mensajes", "No messages"), s: E2("Cuando le escribas a un negocio, la conversación sale aquí.", "When you write to a business, the conversation shows here."), cta: pagina ? E2("Volver al principio", "Back to the top") : E2("Buscar negocios", "Find businesses"), onCta: () => router.push(pagina ? "/cuenta/mensajes" : "/negocios") },
    d.mas ? { type: "more", l: E2("Ver más antiguas", "See older"), on: () => router.push(`/cuenta/mensajes?antes=${encodeURIComponent(d.mas!)}`) } : null,
    { type: "rows", rows: [{ key: "vec", ic: "users", t: E2("Mensajes con vecinos", "Messages with neighbors"), s: E2("EN LA COMUNIDAD · SOLO CON QUIEN TE SIGUE", "IN THE COMMUNITY · ONLY WITH PEOPLE WHO FOLLOW YOU"), chev: true, on: () => router.push("/comunidad/mensajes") }] },
  ].filter(Boolean) as Bloque[];
  if (limpio) return <><RefrescoVivo k="chat" /><Marco es={es} code="USR-MENSAJES" t={E2("Mensajes", "Messages")} s="" yo={yo} ui={ui} blocks={[
    { type: "note", s: E2("Con los negocios. Nadie ve tu número.", "With businesses. Nobody sees your number.") },
    T.length ? { type: "rows", rows: T.map((t) => { const dd = diaL(t.at, yo.tz, es, ahora); return { key: t.id, forma: "cir" as const, una: true, ph: t.foto, ini: t.nombre.slice(0, 1), t: t.nombre, tag: t.unread ? [E2("Nuevo", "New"), "action"] as [string, string] : null, fijo: t.unread ? undefined : dd === E2("Hoy", "Today") ? horaDe(t.at, yo.tz, es) : dd,
      lin: [`${t.lastFrom === "user" ? E2("Tú: ", "You: ") : ""}${t.lastFrom === "system" || t.last === "Foto · Photo" ? sistema(t.last ?? "", es) : t.last ?? ""}`, t.borra ? E2(`Se borra el ${diaCorto(t.borra, yo.tz, true)}`, `Deleted on ${diaCorto(t.borra, yo.tz, false)}`) : null], on: () => router.push(`/cuenta/mensajes/${t.negocio}?de=msj`) }; }) }
      : { type: "empty", dib, ic: "chat", t: pagina ? E2("No hay más", "No more") : E2("Sin mensajes", "No messages"), s: E2("Cuando le escribas a un negocio, la conversación sale aquí.", "When you write to a business, the conversation shows here."), cta: pagina ? E2("Volver al principio", "Back to the top") : E2("Ver negocios", "See businesses"), onCta: () => router.push(pagina ? "/cuenta/mensajes" : "/negocios") },
    ...B.filter((b) => b.type === "more"),
    { type: "rows", rows: [{ key: "vec", ic: "users", forma: "cir", t: E2("Mensajes con vecinos", "Messages with neighbors"), lin: [E2("Solo con quien te sigue, en Comunidad", "Only with people who follow you, in Community")], chev: true, on: () => router.push("/comunidad/mensajes") }] }]} /></>;
  return <><RefrescoVivo k="chat" /><Marco es={es} code="USR-MENSAJES" t={E2("Mensajes", "Messages")} s={nuevos ? `${nuevos} ${E2(nuevos === 1 ? "NUEVO" : "NUEVOS", "NEW")}` : E2("CON LOS NEGOCIOS", "WITH BUSINESSES")} blocks={B} yo={yo} ui={ui} /></>;
}
