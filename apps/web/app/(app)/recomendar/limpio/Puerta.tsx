"use client";
/* 30 dic (MF) · La puerta de «Recomienda un negocio» en la app nueva: el borrador, lo que falta y el envío son los de ../Recomendar.tsx; la vista se baja aparte, solo con cliente.limpio. */
import dynamic from "next/dynamic";
import { useCallback, type ReactNode } from "react";
import type { YoCom } from "../../comunidad/Marco";
import { Recomendar, type CtxRecomendar, type VistaRec } from "../Recomendar";

const V = dynamic(() => import("./Vista").then((m) => m.VistaRecomendar));
export function RecomendarNuevo({ v, dib, com }: { v: VistaRec; dib: ReactNode; com: YoCom | null }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- el dibujo no cambia; si la función cambiara, la vista se montaría de nuevo a mitad de escribir
  const Vista = useCallback((c: CtxRecomendar) => <V {...c} dib={dib} com={com} />, []);
  return <Recomendar v={v} Vista={Vista} />;
}
