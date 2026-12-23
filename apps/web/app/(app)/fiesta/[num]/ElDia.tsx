"use client";
/* El día de la fiesta, para el cliente (FI-1a, P2): «No han llegado» · «Ya está todo bien» · cancelar y que vuelva todo · que lo revise el equipo · «Sí estaba» · «Sí, terminó». Compuesto con la
   tarjeta y los botones de «Tu fiesta». Qué se puede lo dice el servidor (lib/fiestas-dia.ts › puedeEl); cancelar pide un segundo toque. */
import * as UI from "@tolatino/ui";
import { useState, type ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { DiaVista, QueDia } from "@/lib/fiestas-dia";
import type { FiestaVista } from "@/lib/fiestas-reservas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button } = UI as unknown as Record<"Button", ComponentType<any>>;

export function ElDia({ x, h, es, ocupado, hacer }: { x: FiestaVista; h: DiaVista; es: boolean; ocupado: boolean; hacer: (que: QueDia, ok: string) => Promise<void> }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), B = x.negocio.nombre, [seguro, setSeguro] = useState(false);
  const pagado = x.pago.st === "captured" || x.pago.st === "partially_refunded" || x.pago.st === "held";
  const vence = h.noEstabaVence ? new Date(h.noEstabaVence).toLocaleString(es ? "es-US" : "en-US", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: x.tz }) : "";
  const t = h.decidido ? [E2("El equipo ya lo revisó", "The team has reviewed it"), E2("Su respuesta está en la ayuda de esta fiesta.", "Their answer is in this party’s help request.")]
    : h.enCaso && h.cancelar ? [E2("El equipo ya lo sabe", "The team already knows"), E2("Nadie ha marcado que llegó. También puedes cancelar tú, y pedimos la devolución de todo lo que pagaste en la app.", "Nobody has marked that they arrived. You can also cancel yourself, and we request a refund of everything you paid in the app.")]
    : h.enCaso ? [E2("El equipo lo está revisando", "The team is reviewing it"), E2("Vemos lo que dijo cada uno y te escribimos. Tu depósito no se mueve mientras tanto.", "We look at what each of you said and write to you. Your deposit does not move in the meantime.")]
    : h.siEstaba ? [E2(`${B} dice que no estabas`, `${B} says you were not there`), E2(`Si sí estabas, dilo antes de ${vence} y lo revisa el equipo. Si no contestas, se cierra con su política de cancelación.`, `If you were there, say so before ${vence} and the team will review it. If you do not answer, it closes under their cancellation policy.`)]
      : h.resp === "no_voy" ? [E2(`${B} dijo que no va`, `${B} said they are not coming`), pagado ? E2("Cancela y pedimos la devolución de todo lo que pagaste en la app.", "Cancel and we request a refund of everything you paid in the app.") : E2("Puedes cancelar. No se cobra nada.", "You can cancel. Nothing is charged.")]
        : h.tarde ? [E2("Le avisamos que no han llegado", "We told them nobody has arrived"), h.revisar ? E2("El negocio marcó que ya llegó. Si no los ves, lo revisa el equipo.", "The business marked that it arrived. If you do not see them, the team will review it.")
          : h.cancelar ? E2("Ya puedes cancelar, y pedimos la devolución de todo lo que pagaste en la app.", "You can cancel now, and we request a refund of everything you paid in the app.")
            : `${h.resp === "voy" ? E2("Contestaron que van en camino. ", "They replied they are on the way. ") : ""}${h.llego && h.llego !== "lejos" ? E2("Marcaron que ya llegaron.", "They marked that they arrived.") : E2(`Si no llegan a los ${h.plazos.cancela} minutos de la hora, puedes cancelar y vuelve todo lo pagado en la app.`, `If they are not there ${h.plazos.cancela} minutes after the start, you can cancel and get back everything paid in the app.`)}`]
          : h.terminar ? [E2("¿Terminó tu fiesta?", "Is your party over?"), E2("Ciérrala si todo salió bien.", "Close it if everything went well.")]
            : h.noHaLlegado ? [h.lugarFijo ? E2("¿El salón está cerrado u ocupado?", "Is the venue closed or taken?") : E2("¿No han llegado?", "Nobody there yet?"), E2("Avísales desde aquí. Queda la hora guardada.", "Let them know from here. The time is saved.")] : null;
  if (!t) return null;
  return (
    <div data-screen-label="Fiesta · el día" className="grid gap-2.5 rounded-[18px] border border-ink/[.07] bg-white p-4">
      <div><div className="text-[13.5px] font-bold">{t[0]}</div><p className="m-0 mt-1 text-pretty text-[12.5px] leading-[1.55] text-ink/70">{t[1]}</p></div>
      {h.siEstaba && <Button block icon="check" disabled={ocupado} onClick={() => void hacer("siestaba", E2("Listo: lo revisa el equipo", "Done: the team will review it"))}>{E2("Sí estaba", "I was there")}</Button>}
      {h.terminar && <Button block icon="check" disabled={ocupado} onClick={() => void hacer("termino", E2("Listo: fiesta terminada", "Done: party closed"))}>{E2("Sí, terminó", "Yes, it’s over")}</Button>}
      {h.noHaLlegado && <Button block variant={h.terminar ? "secondary" : undefined} icon="clock" disabled={ocupado} onClick={() => void hacer(h.lugarFijo ? "cerrado" : "nollego", E2("Listo: ya les avisamos", "Done: we let them know"))}>{h.lugarFijo ? E2("Está cerrado u ocupado", "It is closed or taken") : E2("No han llegado", "Nobody has arrived")}</Button>}
      {h.revisar && <Button block icon="help" disabled={ocupado} onClick={() => void hacer("revisar", E2("Listo: lo revisa el equipo", "Done: the team will review it"))}>{E2("No están: que lo revise el equipo", "They are not here: ask the team")}</Button>}
      {h.cancelar && <Button block icon="close" disabled={ocupado} onClick={() => (seguro ? void hacer("cancelar", E2("Listo: cancelada", "Done: cancelled")) : setSeguro(true))}>{seguro ? E2("Sí, cancelar la fiesta", "Yes, cancel the party") : E2("Cancelar porque no llegaron", "Cancel because they did not come")}</Button>}
      {h.yaLlego && <Button block variant="secondary" icon="check" disabled={ocupado} onClick={() => void hacer("yallego", E2("Qué bueno", "Good to hear"))}>{E2("Ya está todo bien", "Everything is fine now")}</Button>}
    </div>);
}
