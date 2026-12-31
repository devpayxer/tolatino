"use client";
/* DO-3 · Doctores: tu próxima cita, en una que ya terminó. El consultorio dijo cuándo volver: la fecha, pedirla cuando la app ya deja, y quitarla. */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState, type ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { refrescar } from "@/lib/nativo/senal";
import type { ProximaCliente } from "@/lib/salud-proxima-comun";
import { proximaNo } from "./acciones";
import dynamic from "next/dynamic";

const ProximaLimpia = dynamic(() => import("./limpio/Piezas").then((m) => m.ProximaLimpia), { loading: () => null });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button } = UI as unknown as Record<"Button", ComponentType<any>>;
export function ProximaCita({ numero, volver, href, es, limpio = false }: { limpio?: boolean; numero: string; volver: ProximaCliente; href: string; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null);
  const dia = new Date(`${volver.fecha}T12:00:00Z`).toLocaleDateString(es ? "es-US" : "en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const quitar = async () => { setOcupado(true); setError(null); const r = await proximaNo(numero).catch(() => null); setOcupado(false); if (r?.ok) refrescar(router); else setError(r ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Intenta otra vez.", "Could not do it. Try again.")); };
  if (limpio) return <ProximaLimpia es={es} volver={volver} dia={dia} error={error} ocupado={ocupado} quitar={() => void quitar()} pedir={() => router.push(href)} />;
  return (
    <div data-pieza="proxima-cita" className="rounded-[18px] border border-ink/[.07] bg-white p-4">
      <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("TU PRÓXIMA CITA", "YOUR NEXT VISIT")}</div>
      <div className="mt-2 text-pretty text-[13px] font-semibold leading-[1.5] text-ink/75">{E2(`Te piden volver alrededor del ${dia}.`, `They ask you to come back around ${dia}.`)}{volver.ya ? "" : volver.aviso ? E2(" Te avisamos cuando ya puedas pedirla.", " We let you know when you can request it.") : ""}</div>
      {error && <div role="alert" className="mt-2 text-[12.5px] font-semibold text-danger">{error}</div>}
      <div className="mt-3 flex gap-2">
        {volver.ya && <Button icon="calendar" block onClick={() => router.push(href)}>{E2("Pedir la cita", "Request the visit")}</Button>}
        <Button variant="secondary" block disabled={ocupado} onClick={() => void quitar()}>{volver.aviso ? E2("No me avises", "Do not remind me") : E2("Quitar", "Remove")}</Button>
      </div>
    </div>
  );
}
