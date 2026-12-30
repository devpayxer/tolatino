"use client";
/* Ni-1 (24 dic) · «Borrar ya los datos de mi niño»: en Tu inscripción y en Tu cita, cuando ya terminó o no se dio. Una sola pieza para las dos; el servidor decide (lib/ninos-privado › borrarNinoYa). */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState, type ComponentType, type ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { refrescar } from "@/lib/nativo/senal";
import { borrarNinoAccion } from "./borrar-nino";
import { verAviso } from "@/lib/ver-aviso";

const Button = UI.Button as ComponentType<{ variant?: string; block?: boolean; disabled?: boolean; onClick?: () => void; children?: ReactNode }>;
export function BorrarNino({ numero, dias, es, limpio }: { numero: string; dias: number; es: boolean; limpio?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const [pide, setPide] = useState(false), [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null);
  const borrar = async () => {
    if (ocupado) return;
    setOcupado(true); setError(null);
    const r = await borrarNinoAccion(numero).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    if (r.ok) refrescar(router); else setError(es ? r.msg.es : r.msg.en);
  };
  const avisoT = E2(`Los datos de tu niño se borran solos a los ${dias} días de terminar. Si quieres, bórralos ya.`, `Your child’s data is deleted on its own ${dias} days after it ends. You can also delete it now.`);
  if (limpio) return (
    <div data-pieza="borrar-nino" className="lf-caja ci-caja">
      <p className="ci-nota">{avisoT}</p>
      {error && <p role="alert" ref={verAviso} className="lf-err">{error}</p>}
      {pide ? <div className="ci-pie"><button type="button" className="lc-b2" disabled={ocupado} onClick={() => setPide(false)}>{E2("No, volver", "No, go back")}</button><button type="button" className="lc-gde ci-gde" disabled={ocupado} onClick={() => void borrar()}>{E2("Sí, borrar", "Yes, delete")}</button></div>
        : <button type="button" className="lc-b2 ci-sec" onClick={() => setPide(true)}>{E2("Borrar los datos de mi niño", "Delete my child’s data")}</button>}
    </div>
  );
  return (
    <div data-pieza="borrar-nino" className="flex flex-col gap-2.5 rounded-[18px] border border-ink/[.07] bg-white p-4">
      <div className="text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">{avisoT}</div>
      {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold leading-[1.5] text-danger">{error}</div>}
      {pide ? (
        <div className="flex gap-2.5">
          <div className="grid min-w-0 flex-1"><Button block variant="secondary" disabled={ocupado} onClick={() => setPide(false)}>{E2("No, volver", "No, go back")}</Button></div>
          <div className="grid min-w-0 flex-1"><Button block disabled={ocupado} onClick={() => void borrar()}>{E2("Sí, borrar", "Yes, delete")}</Button></div>
        </div>
      ) : <div className="grid"><Button block variant="secondary" onClick={() => setPide(true)}>{E2("Borrar los datos de mi niño", "Delete my child’s data")}</Button></div>}
    </div>
  );
}
