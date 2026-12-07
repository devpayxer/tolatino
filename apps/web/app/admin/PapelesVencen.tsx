"use client";
/* 9w-12q2 · Colas › Repartidores › «Por vencer» y «Pausados por papeles»: dos listas de lectura (por cursor) de los papeles de los independientes, con los
   bloques del sistema (PanelBloques, chips como Repartidores); ninguna pieza nueva. La fila abre el 360° de la persona, donde están sus papeles. */
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import type { PapelPorVencer, PausadoPorPapeles } from "@/lib/papeles-admin";
import { useAncho } from "./Colas";
import { cuandoDlv } from "./Repartidores";
import { useE2 } from "./idioma-admin";
import { fechaCorta } from "./Reparto9w";

type EF = (es: string, en: string) => string;
export const NOMBRE_PAPEL = (E2: EF): Record<string, string> => ({ license: E2("Licencia de conducir", "Driver’s license"), insurance: E2("Seguro del vehículo", "Vehicle insurance"), registration: E2("Registro del vehículo", "Vehicle registration") });
export const cuandoVence = (E2: EF, dias: number) => dias < 0 ? E2(`venció hace ${-dias} ${-dias === 1 ? "día" : "días"}`, `expired ${-dias} ${-dias === 1 ? "day" : "days"} ago`) : dias === 0 ? E2("vence hoy", "expires today") : E2(`vence en ${dias} ${dias === 1 ? "día" : "días"}`, `expires in ${dias} ${dias === 1 ? "day" : "days"}`);
const CAB = (E2: EF, router: ReturnType<typeof useRouter>, vista: "vencer" | "pausados", desk: boolean): Bloque[] => [
  { type: "head", eye: E2("COLAS", "QUEUES"), t: E2("Repartidores · vencimientos", "Drivers · expirations"), s: E2("Los papeles aprobados que vencen en 30 días, y quienes están en pausa por sus papeles. La fila abre su 360° para ver el detalle.", "Approved documents expiring within 30 days, and drivers paused for their paperwork. The row opens their 360° for the detail."), onBack: () => router.push("/admin/colas/repartidores"), h1: desk ? 26 : 22 },
  { type: "chips", items: [{ l: E2("Por vencer", "Expiring"), v: vista === "vencer" ? "selected" : "filter", onClick: () => router.push("/admin/colas/repartidores/vencimientos") }, { l: E2("Pausados por papeles", "Paused for paperwork"), v: vista === "pausados" ? "selected" : "filter", onClick: () => router.push("/admin/colas/repartidores/vencimientos?vista=pausados") }] } as Bloque,
];
export function PapelesPorVencer({ filas, mas, ciu = {} }: { filas: PapelPorVencer[]; mas: string | null; ciu?: Record<string, string> }) {
  const router = useRouter(), desk = useAncho() >= 1024, { E2 } = useE2(), en = E2("", "x") === "x", D = NOMBRE_PAPEL(E2);
  const B = CAB(E2, router, "vencer", desk);
  B.push(filas.length ? { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: filas.map((d): Fila => ({ key: d.id, icon: "image", t: `${D[d.tipo] ?? d.tipo} · ${d.nombre}`,
    s: [ciu[d.ciudad] ?? d.ciudad.toUpperCase(), E2(`vence ${fechaCorta(d.vence, en)}`, `expires ${fechaCorta(d.vence, en)}`)].join(" · "), tag: cuandoVence(E2, d.dias).toUpperCase(), tone: d.dias <= 7 ? "danger" : "action", chev: true,
    onClick: () => router.push(`/admin/repartidores/${d.persona}`) })) }
    : { type: "empty", icon: "check", t: E2("Nada por vencer", "Nothing expiring"), s: E2("Ningún papel aprobado vence en los próximos 30 días.", "No approved document expires in the next 30 days.") });
  if (mas) B.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => router.push(`/admin/colas/repartidores/vencimientos?despues=${encodeURIComponent(mas)}`) }] });
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}><PanelBloques bloques={B} h1={desk ? 26 : 22} /></div>;
}
export function PapelesPausados({ filas, mas, ciu = {} }: { filas: PausadoPorPapeles[]; mas: string | null; ciu?: Record<string, string> }) {
  const router = useRouter(), desk = useAncho() >= 1024, { E2 } = useE2(), en = E2("", "x") === "x";
  const B = CAB(E2, router, "pausados", desk);
  B.push(filas.length ? { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: filas.map((d): Fila => ({ key: d.persona, icon: "lock", t: d.nombre,
    s: [ciu[d.ciudad] ?? d.ciudad.toUpperCase(), d.motivo ? (en ? d.motivo.texto.en : d.motivo.texto.es) : null, E2(`cambió ${cuandoDlv(d.actualizado, en)}`, `changed ${cuandoDlv(d.actualizado, en)}`)].filter(Boolean).join(" · "), tag: E2("EN PAUSA", "PAUSED"), tone: "danger", chev: true,
    onClick: () => router.push(`/admin/repartidores/${d.persona}`) })) }
    : { type: "empty", icon: "check", t: E2("Nadie en pausa por papeles", "No one paused for paperwork"), s: E2("Quien se quede sin un papel vigente aparece aquí hasta que lo ponga al día.", "Anyone left without a current document shows here until they catch up.") });
  if (mas) B.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => router.push(`/admin/colas/repartidores/vencimientos?vista=pausados&despues=${encodeURIComponent(mas)}`) }] });
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}><PanelBloques bloques={B} h1={desk ? 26 : 22} /></div>;
}
