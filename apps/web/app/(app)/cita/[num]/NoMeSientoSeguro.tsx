"use client";
/* Hogar H-3 · La fila «No me siento seguro» y su hoja. La misma para quien pidió la visita y para quien la atiende (en su panel). Primero el 911; después, un toque y sin escribir,
   avisar a To'Latino. Nunca dice que la otra persona lo tocó, ni aquí ni en el panel. Comparado: Uber (el 911 arriba) y Airbnb (línea de seguridad). */
import { Button, Icon } from "@tolatino/ui";
import { useState } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { SeguridadCita } from "@/lib/seguridad-cita";
import { Hoja } from "../../eventos/Despues";
import { noMeSientoSeguro } from "./acciones-seguridad";
import { verAviso } from "@/lib/ver-aviso";
import dynamic from "next/dynamic";

const SeguridadLimpia = dynamic(() => import("./limpio/Piezas").then((m) => m.SeguridadLimpia), { loading: () => null });

export function NoMeSientoSeguro({ numero, s, es, limpio = false }: { limpio?: boolean; numero: string; s: SeguridadCita; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [abierta, setAbierta] = useState(false), [ocupado, setOcupado] = useState(false), [caso, setCaso] = useState(s.caso), [error, setError] = useState("");
  if (!s.puede && !caso) return null;
  const avisar = async () => {
    if (ocupado || caso) return;
    setOcupado(true); setError("");
    const r = await noMeSientoSeguro(numero).catch(() => null);
    setOcupado(false);
    if (r?.ok) setCaso(r.caso); else setError(r ? E2(r.mensaje.es, r.mensaje.en) : E2("No se pudo enviar. Si estás en peligro, llama al 911.", "It could not be sent. If you are in danger, call 911."));
  };
  if (limpio) return <SeguridadLimpia es={es} abierta={abierta} ocupado={ocupado} caso={caso} error={error} abrir={() => setAbierta(true)} cerrar={() => setAbierta(false)} avisar={() => void avisar()} />;
  return (
    <>
      <button type="button" data-screen-label="Cita · no me siento seguro" onClick={() => setAbierta(true)} className="flex w-full items-center gap-3 rounded-[17px] border border-line bg-white px-3.5 py-[13px] text-left">
        <span className="grid size-[42px] flex-none place-items-center rounded-xl bg-danger/[.08]"><Icon name="shield" size={20} color="var(--tl-danger)" /></span>
        <span className="min-w-0 flex-1"><span className="block text-[14px] font-bold leading-[1.3]">{E2("No me siento seguro", "I don’t feel safe")}</span>
          <span className="mt-0.5 block text-[12px] font-medium leading-[1.45] text-ink/60">{E2("Ayuda durante la visita. La otra persona no se entera.", "Help during the visit. The other person is not told.")}</span></span>
        <Icon name="chevronRight" size={16} color="var(--tl-ink)" />
      </button>
      {abierta && (
        <Hoja titulo={E2("No me siento seguro", "I don’t feel safe")} label="Cita · seguridad" onClose={() => setAbierta(false)} es={es}>
          <p className="mt-2 text-[13px] leading-[1.55] text-ink/70">{E2("Si hay peligro, sal del lugar si puedes y llama al 911. To’Latino no reemplaza a la policía ni a una ambulancia.", "If there is danger, leave if you can and call 911. To’Latino does not replace the police or an ambulance.")}</p>
          <a href="tel:911" className="mt-3 flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-danger text-[15px] font-bold text-white"><Icon name="phone" size={17} color="var(--tl-white)" />{E2("Llamar al 911", "Call 911")}</a>
          {caso
            ? <div role="status" className="mt-3 rounded-[14px] bg-open/[.14] px-3.5 py-3 text-[13px] font-semibold leading-[1.5] text-open-text">{E2(`To’Latino ya lo sabe. Tu caso es el ${caso} y lo sigues en Mi cuenta › Ayuda. No le avisamos a la otra persona.`, `To’Latino knows. Your case is ${caso}; follow it in My account › Help. We did not tell the other person.`)}</div>
            : <div className="mt-2.5 flex"><Button variant="secondary" size="lg" block disabled={ocupado} onClick={() => void avisar()}>{ocupado ? E2("Enviando…", "Sending…") : E2("Avisar a To’Latino", "Tell To’Latino")}</Button></div>}
          {error && <div role="alert" ref={verAviso} className="mt-2 text-[12.5px] font-semibold text-danger">{error}</div>}
          {!caso && <p className="mt-2.5 text-[12px] leading-[1.5] text-ink/60">{E2("No tienes que escribir nada. Una persona del equipo revisa tu caso primero que los demás. Es confidencial: no le avisamos a la otra persona.", "You don’t have to write anything. Someone on the team reviews your case ahead of others. It is confidential: we do not tell the other person.")}</p>}
        </Hoja>
      )}
    </>
  );
}
