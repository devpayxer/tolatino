"use client";
/* 30 dic (MF) · La puerta de «Pasar mi negocio» en la app nueva: el código, los frenos, los plazos y el estado son los de ../Pasar.tsx; la vista se baja aparte, solo con cliente.limpio. */
import dynamic from "next/dynamic";
import { useCallback } from "react";
import { Pasar, type CtxPasar, type PropsPasar } from "../Pasar";

const V = dynamic(() => import("./Vista").then((m) => m.VistaPasar));
export function PasarNuevo({ foto, que, ...p }: PropsPasar & { foto: string | null; que: string }) {
  const Vista = useCallback((c: CtxPasar) => <V {...c} foto={foto} que={que} />, [foto, que]);
  return <Pasar {...p} Vista={Vista} />;
}
