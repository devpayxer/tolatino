"use client";
/* USR-TURNOS · Mis turnos (Ig-6). Compuesta con el marco y las filas de Mi cuenta, como Mis seguros. */
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { horaFe } from "@/lib/fe-comun";
import { fechaCorta } from "@/lib/inscripciones-comun";
import { refrescar } from "@/lib/nativo/senal";
import { personasTexto, type MiTurno, type PuedoVolver } from "@/lib/turnos-comun";
import { Marco, useCuentaUi, type Bloque, type Yo } from "../Marco";
import { turnoCancelar } from "./acciones";

export function MisTurnos({ es, yo, turnos, volver }: { es: boolean; yo: Yo; turnos: MiTurno[]; volver: PuedoVolver[] }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), ui = useCuentaUi(), [ocupado, start] = useTransition();
  const EST = { vivo: [E2("APARTADO", "BOOKED"), "action"], llego: [E2("LLEGASTE", "ARRIVED"), "open"], cancelado: [E2("CANCELADO", "CANCELED"), "neutral"], cerrado: [E2("EL LUGAR CERRÓ", "PLACE CLOSED"), "neutral"], vencido: [E2("YA PASÓ", "PAST"), "neutral"] } as const;
  const cancelar = (t: MiTurno) => ui.setHoja({ title: E2("¿Cancelar este turno?", "Cancel this turn?"), sub: E2("Otra persona podrá usar ese lugar.", "Someone else will be able to use that spot."), yes: E2("Cancelar turno", "Cancel turn"), peligro: true,
    onYes: () => start(async () => { const r = await turnoCancelar(t.id).catch(() => ({ ok: false })); ui.toast(r.ok ? E2("Turno cancelado.", "Turn canceled.") : E2("No se pudo cancelar. Recarga la página.", "Could not cancel. Reload the page.")); refrescar(router); }) });
  const blocks: (Bloque | false)[] = [
    turnos.length ? { type: "rows", rows: turnos.map((t) => ({ key: t.id, ic: "calendar", al: "flex-start" as const, t: `${fechaCorta(t.ymd, es)} · ${horaFe(t.min)}`, tag: [EST[t.estado][0], EST[t.estado][1]] as [string, string],
      s: [t.nombre, t.direccion, t.apodo, personasTexto(t.cuantos, es)].filter(Boolean).join(" · "),
      acts: t.estado === "vivo" && !ocupado ? [[E2("Ver el lugar", "See the place"), "secondary", () => router.push(`/n/${t.negocio}`)], [E2("Cancelar", "Cancel"), "secondary", () => cancelar(t)]] as [string, string, () => void][] : undefined })) }
      : { type: "empty", ic: "calendar", t: E2("No tienes turnos", "You have no turns"), s: E2("Cuando un lugar los da, el botón «Apartar turno» sale en su página. Sin turno te atienden igual.", "When a place offers them, the “Book a turn” button shows on its page. You are helped without a turn too.") },
    volver.length > 0 && { type: "rows", rows: volver.map((v) => ({ key: v.negocio, ic: "clock", t: v.nombre, s: [v.vuelve ? E2(`Puedes volver desde el ${fechaCorta(v.vuelve, es)}`, `You can come back from ${fechaCorta(v.vuelve, es)}`) : "", v.primero ? E2("Por 24 horas eliges primero el próximo día", "For 24 hours you pick first for the next day") : ""].filter(Boolean).join(" · ") })) },
    { type: "note", tone: "info", ic: "lock", s: E2("Solo tú ves de quién son estos turnos. Se borran a los 7 días del turno y, si pides borrar tu cuenta, en ese momento.", "Only you see whose turns these are. They are erased 7 days after the turn and, if you ask to delete your account, right then.") },
  ];
  return <Marco es={es} code="USR-TURNOS" back="/cuenta" t={E2("Mis turnos", "My turns")} s={E2("UNO A LA VEZ, GRATIS", "ONE AT A TIME, FREE")} blocks={blocks} yo={yo} ui={ui} />;
}
