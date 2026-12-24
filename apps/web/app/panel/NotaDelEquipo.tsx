"use client";
/* 24 dic (S-93) · Vista del equipo: el pedido, la cita o la solicitud abierta trae una nota del cliente. Se dice que la hay; el texto no viaja hasta que
   esta persona escribe por qué la necesita (lib/nota-negocio.ts, queda en la auditoría). Se va al cambiar de detalle. InfoCard, Button y ReasonConfirm del sistema. */
import { useState, useTransition, type ComponentType } from "react";
import * as UI from "@tolatino/ui";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { conRedAdm } from "@/lib/con-red";
import type { NotaNegocio } from "@/lib/nota-negocio";
import { verNotaNegocio } from "../admin/acciones-sistema";
import { hojaEt } from "../admin/idioma-admin";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { InfoCard, Button, ReasonConfirm } = UI as unknown as Record<"InfoCard" | "Button" | "ReasonConfirm", ComponentType<any>>;

export function NotaDelEquipo({ es, negocio, nota }: { es: boolean; negocio: string; nota: NotaNegocio }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [abierto, setAbierto] = useState(false), [motivo, setMotivo] = useState(""), [texto, setTexto] = useState<string | null>(null), [error, setError] = useState(""), [pend, start] = useTransition();
  const plantillas = [E2("El cliente escribió a Soporte por este pedido.", "The customer wrote to Support about this order."), E2("El negocio pidió ayuda con esta nota.", "The business asked for help with this note.")];
  const leer = () => start(async () => {
    const r = await conRedAdm(() => verNotaNegocio(negocio, nota.det, motivo), !es, { repetible: true });
    if (r.ok) { setTexto(r.nota); setAbierto(false); setError(""); } else setError("msg" in r ? r.msg[es ? "es" : "en"] : r.mensaje);
  });
  return (
    <div data-nota-equipo={texto === null ? "tapada" : "abierta"} className="mt-2">
      {abierto ? (
        <div className="rounded-card border border-line bg-white">
          <ReasonConfirm {...hojaEt(E2)} desk={false} title={E2("Leer la nota del cliente", "Read the customer’s note")} sub={E2("Tu motivo queda en la auditoría con tu nombre.", "Your reason stays in the audit log with your name.")}
            templates={plantillas.map((t) => ({ label: t, on: motivo === t, onClick: () => setMotivo(t) }))} reason={motivo} onReason={(e: { target: { value: string } } | string) => setMotivo(typeof e === "string" ? e : e.target.value)}
            cta={pend ? E2("Abriendo…", "Opening…") : E2("Leer la nota", "Read the note")} disabled={motivo.trim().length < 10 || pend} onConfirm={() => { if (motivo.trim().length >= 10 && !pend) leer(); }} onBack={() => setAbierto(false)} />
          {error ? <p role="alert" className="px-4 pb-3 text-[12.5px] font-semibold text-danger">{error}</p> : null}
        </div>
      ) : (
        <InfoCard label={E2("HAY UNA NOTA PARA EL NEGOCIO", "THERE’S A NOTE FOR THE BUSINESS")} padding="11px 14px">
          {texto !== null ? <div className="whitespace-pre-wrap break-words text-[13px] leading-[1.45] text-ink">«{texto}»</div>
            : nota.delicada ? <div className="text-pretty text-[13px] leading-[1.45] text-ink">{E2("Es de algo privado (salud, trámites, niños o fe): solo la lee el negocio.", "It’s about something private (health, legal matters, children or faith): only the business reads it.")}</div>
              : <div className="flex"><Button size="sm" variant="secondary" onClick={() => setAbierto(true)}>{E2("Leer con motivo", "Read with a reason")}</Button></div>}
        </InfoCard>
      )}
    </div>
  );
}
