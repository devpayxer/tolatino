"use client";
/* 30 dic (MF) · La puerta de «Recupera tu negocio» en la app nueva: el código, el documento, los plazos y el envío son los de ../Recuperar.tsx; la vista se baja aparte, solo con cliente.limpio. */
import dynamic from "next/dynamic";
import { useCallback, type ReactNode } from "react";
import { Recuperar, type CtxRecuperar, type PropsRecuperar } from "../Recuperar";

const V = dynamic(() => import("./Vista").then((m) => m.VistaRecuperar));
export type DibujosRec = Record<"recibo" | "llego" | "pagina", ReactNode>;
export function RecuperarNuevo({ dib, ...p }: PropsRecuperar & { dib: DibujosRec }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- los dibujos no cambian; si la función cambiara, la vista se montaría de nuevo y se perdería el foco
  const Vista = useCallback((c: CtxRecuperar) => <V {...c} dib={dib} />, []);
  return <Recuperar {...p} Vista={Vista} />;
}
