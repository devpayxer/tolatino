"use client";
/* 9al-7 (BQ; maqueta app/diseno-alcohol/AlcoholAdmin.tsx › U360 y QuitarAlcohol) · Usuario 360 › Alcohol: sus declaraciones de edad (solo el resultado y la
   fecha: nunca la fecha de nacimiento), las revisiones de identificación de sus pedidos (solo el resultado: nunca datos de la identificación) y
   «Quitar el alcohol a esta cuenta» con motivo y apelación (salvo orden legal), o devolverlo. Lo demás de la cuenta sigue igual. El servidor vuelve a exigir
   el permiso (usr:retirar) y que no sea su propia cuenta (app/admin/acciones-alcohol.ts › alcCuenta). */
import * as UI from "@tolatino/ui";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import type { ComponentType } from "react";
import { useRouter } from "next/navigation";
import type { AlcPersona } from "@/lib/admin-alcohol";
import { MOTIVO_CUENTA, MOTIVO_REANUDAR, RESULTADO_ID_CORTO } from "@/lib/admin-alcohol-comun";
import { alcCuenta } from "./acciones-alcohol";
import type { Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";
import { fechaCasa, fechaConSigla } from "@/lib/zona";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A = UI as unknown as Record<"AdminNote", ComponentType<any>>;

export function U360Alcohol({ a, corto, desk, puede, setConf }: { a: AlcPersona; corto: string; desk: boolean; puede: boolean; setConf: (c: Confirmar) => void }) {
  const { E2 } = useE2(), en = E2("", "x") === "x", router = useRouter();
  const mas = (k: "dec" | "rev", v: string) => router.push(`/admin/usuarios/${encodeURIComponent(a.uid)}?tab=alc&${k}=${v}`);
  const DIA_HORA: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" };
  const cuando = (iso: string) => fechaCasa(iso, !en, DIA_HORA), cuandoLugar = (iso: string, tz: string) => fechaConSigla(iso, !en, tz, DIA_HORA);
  const motivos = (L: Record<string, { es: string; en: string }>) => Object.entries(L).map(([k, v]) => ({ k, l: E2(v.es, v.en) }));
  const b = a.bloqueo;
  const B: Bloque[] = [
    b ? { type: "note", tone: "danger", icon: "ban", t: E2(`Esta cuenta no puede pedir alcohol desde el ${cuando(b.at)} (${b.quien}). Motivo: ${MOTIVO_CUENTA[b.motivo]?.es ?? b.motivo}. ${b.texto} ${b.apelable ? "Puede apelar." : "Sin apelación (orden legal)."}`, `This account can’t order alcohol since ${cuando(b.at)} (${b.quien}). Reason: ${MOTIVO_CUENTA[b.motivo]?.en ?? b.motivo}. ${b.texto} ${b.apelable ? "Can appeal." : "No appeal (legal order)."}`) }
      : { type: "note", tone: "info", icon: "shield", t: E2("Puede pedir alcohol si declara 21 o más y muestra su identificación al recibir. Nunca se guarda su fecha de nacimiento ni su identificación.", "Can order alcohol if they state 21 or older and show ID on receipt. Their date of birth and ID are never stored.") },
    { type: "rows", k: E2("DECLARACIONES DE EDAD", "AGE STATEMENTS"), cols: desk ? "repeat(2,minmax(0,1fr))" : undefined, items: a.declaraciones.length ? a.declaraciones.map((d, i) => ({
      key: `d${i}`, icon: "calendar", t: d.resultado === "ok" ? E2("Declaró 21 o más", "Stated 21 or older") : E2("Declaró menos de 21", "Stated under 21"), s: `${cuandoLugar(d.at, a.tz)} · ${d.contexto === "checkout" ? E2("al pagar", "at checkout") : E2("en su cuenta", "in their account")}`,
      tag: d.resultado === "ok" ? "21+" : E2("MENOR", "UNDER 21"), tone: d.resultado === "ok" ? "signal" : "danger", compact: true, chev: false })) : [{ key: "0", icon: "calendar", t: E2("No ha declarado su edad", "Has not stated their age"), compact: true, chev: false }] },
    ...(a.masDec ? [{ type: "acts" as const, items: [{ l: E2("Ver más declaraciones", "See more statements"), v: "secondary", onClick: () => mas("dec", a.masDec!) }] }] : []),
    { type: "rows", k: E2("REVISIONES DE IDENTIFICACIÓN", "ID CHECKS"), cols: desk ? "repeat(2,minmax(0,1fr))" : undefined, items: a.revisiones.length ? a.revisiones.map((r, i) => ({
      key: `r${i}`, icon: "shield", t: `${r.negocio ?? E2("Negocio", "Business")}${r.numero ? ` · #${r.numero}` : ""}`, s: `${cuandoLugar(r.at, r.tz)} · ${r.donde === "puerta" ? E2("en la puerta", "at the door") : r.donde === "mostrador" ? E2("en el mostrador", "at the counter") : E2("en la mesa", "at the table")}`,
      tag: E2(RESULTADO_ID_CORTO[r.resultado]?.es ?? r.resultado, RESULTADO_ID_CORTO[r.resultado]?.en ?? r.resultado).toUpperCase(), tone: r.resultado === "ok" ? "signal" : "danger", compact: true, chev: false })) : [{ key: "0", icon: "shield", t: E2("Sin revisiones de identificación", "No ID checks"), compact: true, chev: false }] },
    ...(a.masRev ? [{ type: "acts" as const, items: [{ l: E2("Ver más revisiones", "See more checks"), v: "secondary", onClick: () => mas("rev", a.masRev!) }] }] : []),
  ];
  if (puede) B.push({ type: "acts", items: [b
    ? { l: E2("Devolver el alcohol a esta cuenta", "Give alcohol back to this account"), v: "action", icon: "check", onClick: () => setConf({ titulo: E2(`Devolver el alcohol a ${corto}`, `Give alcohol back to ${corto}`), sub: E2("Puede volver a pedir artículos 21+. Recibe un aviso.", "They can order 21+ items again. They get a notice."),
        elegir: { label: E2("MOTIVO", "REASON"), items: motivos(MOTIVO_REANUDAR) }, cta: E2("Devolver y avisar", "Give back and notify"), nota: "persona", hacer: (m, e) => alcCuenta(a.uid, false, e ?? "", m) }) }
    : { l: E2("Quitar el alcohol a esta cuenta", "Remove alcohol from this account"), v: "danger", icon: "ban", onClick: () => setConf({ titulo: E2("Quitar el alcohol a esta cuenta", "Remove alcohol from this account"),
        sub: E2("Esta cuenta ya no podrá pedir artículos 21+. Lo demás de la cuenta sigue igual. La persona recibe un aviso con el motivo y puede apelar; una persona del equipo revisa la apelación. «Orden legal» no se apela.", "This account will no longer be able to order 21+ items. Everything else stays the same. The person gets a notice with the reason and can appeal; a team member reviews the appeal. “Legal order” can’t be appealed."),
        elegir: { label: E2("MOTIVO", "REASON"), items: motivos(MOTIVO_CUENTA) }, peligro: true, cta: E2("Quitar alcohol y avisar", "Remove alcohol and notify"), nota: "persona", hacer: (m, e) => alcCuenta(a.uid, true, e ?? "", m) }) }] });
  return (
    <>
      <PanelBloques bloques={B} />
      {a.historial.length > 1 ? <A.AdminNote tone="ink" icon="folder">{a.historial.map((h) => `${cuando(h.at)} · ${h.quien} · ${h.pausado ? E2("quitó", "removed") : E2("devolvió", "gave back")}`).join(" — ")}</A.AdminNote> : null}
    </>);
}
