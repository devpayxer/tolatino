"use client";
/* 23 dic (Hogar H-1b, reglas 6 y 7) · Antes de enviar una solicitud de cita: hasta cuándo contesta el negocio y si quizá no alcance. Lo calcula la base (plazoDeCita); aquí
   solo se dice. vigente: se pide otra hora para una cita ya confirmada, que sigue en pie si no contestan. Vuelve a preguntar cuando cambia la hora elegida y cada minuto, para que no quede vieja en la pantalla. */
import * as UI from "@tolatino/ui";
import { useEffect, useState, type ComponentType } from "react";
import { plazoDeCita } from "../n/[id]/acciones-cita";
import type { PlazoCita } from "@/lib/plazo-negocio";
import { plazoFrase, sueleContestar } from "@/lib/plazo-txt";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon } = UI as unknown as Record<"Icon", ComponentType<any>>;

export function PlazoAntes({ negocio, i, m, cambiar, vigente, quien, resp, es }: { negocio: string; i: number; m: number | null; cambiar?: string | null; vigente?: boolean; quien: string; resp?: number | null; es: boolean }) {
  const [p, setP] = useState<PlazoCita | null>(null);
  const [latido, setLatido] = useState(0);
  useEffect(() => { const t = setInterval(() => setLatido((x) => x + 1), 60000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (m == null) { setP(null); return; }
    let vivo = true;
    void plazoDeCita(negocio, i, m, cambiar).then((x) => { if (vivo) setP(x); }).catch(() => undefined);
    return () => { vivo = false; };
  }, [negocio, i, m, cambiar, latido]);
  if (!p || m == null) return null;
  return (
    <div data-plazo={p.poco ? "poco" : p.abierto ? "abierto" : "fuera"} className={`flex items-start gap-2.5 rounded-2xl px-3.5 py-3 ${p.poco ? "bg-pro/[.14]" : "bg-action/[.07]"}`}>
      <span className="grid flex-none pt-px"><Icon name={p.poco ? "warning" : "clock"} size={16} color={p.poco ? "var(--tl-pro-ink)" : "var(--tl-action)"} /></span>
      <span className={`min-w-0 text-pretty text-[12.5px] font-semibold leading-[1.5] ${p.poco ? "text-pro-ink" : "text-action-hover"}`}>{plazoFrase(p, quien, es, vigente)}{p.abierto && !p.poco && resp ? ` ${sueleContestar(resp, es)}` : ""}</span>
    </div>
  );
}
