"use client";
/* 30 dic (MF) · La puerta de «Pasar mi negocio» en la app nueva: el código, los frenos, los plazos y el estado son los de ../Pasar.tsx; la vista se baja aparte, solo con cliente.limpio. */
import dynamic from "next/dynamic";
import { Pasar, type PropsPasar } from "../Pasar";

const Vista = dynamic(() => import("./Vista").then((m) => m.VistaPasar));
export const PasarNuevo = (p: PropsPasar) => <Pasar {...p} Vista={Vista} />;
