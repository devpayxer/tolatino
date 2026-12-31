"use client";
/* 30 dic (MF) · La puerta de «Un negocio para ti» en la app nueva: aceptar, rechazar y salir de la cuenta son los de ../Recibir.tsx; la vista se baja aparte, solo con cliente.limpio. */
import dynamic from "next/dynamic";
import { useCallback, type ReactNode } from "react";
import { Recibir, type CtxRecibir, type PropsRecibir } from "../Recibir";

const V = dynamic(() => import("./Vista").then((m) => m.VistaRecibir));
export type DibujosRcb = Record<"recibo" | "llego" | "pagina", ReactNode>;
/* Lo que ya sale en la página del negocio: solo llega si el enlace sirve para este teléfono. */
export type NegRcb = { foto: string | null; sello: boolean; resenas: number; siguen: number } | null;
export function RecibirNuevo({ dib, neg, ...p }: PropsRecibir & { dib: DibujosRcb; neg: NegRcb }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- los dibujos no cambian; si la función cambiara, la vista se montaría de nuevo y se perdería lo abierto
  const Vista = useCallback((c: CtxRecibir) => <V {...c} dib={dib} neg={neg} />, []);
  return <Recibir {...p} Vista={Vista} />;
}
