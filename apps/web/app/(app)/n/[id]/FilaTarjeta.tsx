"use client";
/* C-11a · «Fila de hoy» en la ficha: cuántos hay delante y la espera aproximada; toca y se anota (como la espera en vivo de Yelp Waitlist). Sale solo si el restaurante la tiene
   encendida, o si la persona ya está en ella. */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { FilaPublica } from "@/lib/fila-hoy";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Tag } = UI as unknown as Record<"Icon" | "Tag", ComponentType<any>>;
export function esperaTxt(es: boolean, grupos: number, espera: number): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!grupos) return E2("Sin espera ahora", "No wait right now");
  return `${grupos} ${grupos === 1 ? E2("grupo delante", "group ahead") : E2("grupos delante", "groups ahead")} · ${E2(`unos ${espera} min`, `about ${espera} min`)}`;
}
export function FilaTarjeta({ fila, negocio, es }: { fila: FilaPublica | null | undefined; negocio: string; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), m = fila?.mia;
  if (!fila) return null;
  const s = m ? (m.st === "waiting" ? (m.delante ? esperaTxt(es, m.delante, m.espera) : E2("Eres el siguiente grupo", "Your group is next")) : m.st === "called" ? E2("Tu mesa está lista: di si vas", "Your table is ready: say if you are coming") : E2("Te esperan en la entrada", "They expect you at the door"))
    : fila.recibe ? esperaTxt(es, fila.grupos, fila.espera) : fila.porque === "pausa" ? E2("En pausa por ahora", "Paused for now") : E2("Abre cuando abra el restaurante", "Opens when the restaurant opens");
  return (
    <button type="button" data-screen-label="Ficha · fila de hoy" onClick={() => router.push(`/n/${negocio}/fila`)} className={`flex w-full items-center gap-3 rounded-[18px] bg-white px-4 py-3.5 text-left ${m ? "border-[1.5px] border-ink" : "border border-ink/[.07]"}`}>
      <span className="grid size-[38px] flex-none place-items-center rounded-[12px] bg-ink/5"><Icon name="users" size={17} /></span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2"><span className="text-[13.5px] font-bold leading-[1.3]">{m ? E2("Estás en la fila", "You are on the list") : E2("Fila de hoy", "Today's list")}</span>{m && m.st !== "waiting" ? <Tag tone="signal">{E2("MESA LISTA", "TABLE READY")}</Tag> : null}</span>
        <span className="mt-[3px] block text-[12px] font-medium leading-[1.45] text-ink/60">{s}</span>
      </span>
      <Icon name="chevronRight" size={16} color="rgba(11,14,18,.35)" />
    </button>
  );
}
