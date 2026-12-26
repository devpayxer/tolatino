"use client";
/* E-3 · Lo que vendes › «Tu actividad por servicio» (Auto). Comparado (regla 4): Thumbtack Pro (informe por servicio y «cómo te comparas») y Tekmetric
   (Shop Index: tus cifras frente a la mediana de tu zona). Se toma de cada una: por servicio, lo que te llegó, lo que respondiste, lo que te eligieron y tu
   tiempo de respuesta frente a la mediana de tu ciudad; la comparación solo sale con suficientes negocios (sin contar el tuyo). Nada de personas ni de
   solicitudes sueltas: solo conteos y minutos. */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { ActividadPanel, FilaActividad } from "@/lib/panel-actividad";
import type { Ctx, Editor } from "./Panel";

type Sec = { blocks: (Bloque | null)[]; ed: Editor | null };
export const minTxt = (m: number, es: boolean) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} ${es ? "min" : "min"}`);

/* La fila de Lo que vendes que abre la pantalla. */
export function filaActividad(c: Ctx): Fila {
  return { icon: "clock", t: c.E2("Tu actividad por servicio", "Your activity by service"), s: c.E2("Solicitudes, respuestas, citas y tu tiempo frente a tu ciudad", "Requests, replies, bookings and your time against your city"),
    chev: true, onClick: () => c.go("mod", "actividad") };
}
function fila(c: Ctx, x: FilaActividad): Fila {
  const { E2, es } = c;
  const n = (k: number, u: string, up: string, v: string, vp: string) => E2(`${k} ${k === 1 ? u : up}`, `${k} ${k === 1 ? v : vp}`);
  const linea = [n(x.solicitudes, "solicitud", "solicitudes", "request", "requests"), x.respondidas === 1 ? E2("1 respondida", "1 replied") : E2(`${x.respondidas} respondidas`, `${x.respondidas} replied`),
    x.elegidas === 1 ? E2("1 elegida", "1 chosen") : E2(`${x.elegidas} elegidas`, `${x.elegidas} chosen`), ...(x.citas === null ? [] : [n(x.citas, "cita", "citas", "booking", "bookings")])].join(" · ");
  const tuyo = x.minResp != null ? E2(`Tu tiempo de respuesta: ${minTxt(x.minResp, es)}`, `Your reply time: ${minTxt(x.minResp, es)}`) : E2("Todavía no respondes aquí en estos días", "You have not replied here in these days");
  const ciudad = x.ciudad ? E2(`Mediana de tu ciudad: ${minTxt(x.ciudad.mediana, es)} (${x.ciudad.negocios} negocios)`, `Your city median: ${minTxt(x.ciudad.mediana, es)} (${x.ciudad.negocios} businesses)`)
    : E2("Mediana de tu ciudad: aún sin suficientes negocios para compararte", "Your city median: not enough businesses yet to compare you");
  const mejor = x.minResp != null && x.ciudad ? x.minResp <= x.ciudad.mediana : null;
  return { key: x.sub || "sin", icon: "wrench", t: es ? x.es : x.en, s: linea, m: `${tuyo} · ${ciudad}`, tag: mejor == null ? null : mejor ? E2("MÁS RÁPIDO", "FASTER") : E2("MÁS LENTO", "SLOWER"),
    tone: mejor ? "signal" : "ink" };
}
export function actividadBloques(c: Ctx, a: ActividadPanel | undefined): Sec {
  const { E2 } = c;
  const head: Bloque = { type: "head", eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: E2("Tu actividad por servicio", "Your activity by service"),
    s: E2(`Últimos ${a?.dias ?? 30} días. Cada servicio que se pide, contado por tipo.`, `Last ${a?.dias ?? 30} days. Every service that is requested, counted by type.`), onBack: () => c.go("mod") } as Bloque;
  if (!a) return { blocks: [head, { type: "note", tone: "info", icon: "lock", t: E2("Esta parte no está disponible para tu acceso.", "This part is not available for your access.") } as Bloque], ed: null };
  if (!a.filas.length) return { blocks: [head, { type: "note", tone: "info", icon: "clock", t: a.sinCitas ? E2("Todavía no hay solicitudes en estos días. Las citas las ve quien lleva el negocio.", "No requests yet in these days. Whoever runs the business can see the bookings.") : E2("Todavía no hay solicitudes ni citas en estos días. Cuando lleguen, las verás aquí por servicio.", "No requests or bookings yet in these days. When they arrive you will see them here by service.") } as Bloque], ed: null };
  const tot = a.filas.reduce((s, x) => ({ s: s.s + x.solicitudes, r: s.r + x.respondidas, e: s.e + x.elegidas, c: s.c + (x.citas ?? 0) }), { s: 0, r: 0, e: 0, c: 0 });
  return { blocks: [head,
    { type: "kpis", cols: "repeat(2,minmax(0,1fr))", items: [{ k: E2("SOLICITUDES", "REQUESTS"), v: String(tot.s) }, { k: E2("RESPONDIDAS", "REPLIED"), v: String(tot.r) }, { k: E2("ELEGIDAS", "CHOSEN"), v: String(tot.e) }, { k: E2("CITAS", "BOOKINGS"), v: a.filas.some((x) => x.citas === null) ? "—" : String(tot.c) }] } as Bloque,
    { type: "group", k: E2("POR SERVICIO", "BY SERVICE"), first: true } as Bloque, { type: "rows", items: a.filas.map((x) => fila(c, x)) } as Bloque,
    { type: "note", tone: "ink", icon: "shield", t: E2(`La mediana de tu ciudad solo se muestra con ${a.minNegocios} negocios o más, sin contar el tuyo. Nunca ves a otros negocios ni a las personas.`, `Your city median only shows with ${a.minNegocios} businesses or more, not counting yours. You never see other businesses or the people.`) } as Bloque], ed: null };
}
