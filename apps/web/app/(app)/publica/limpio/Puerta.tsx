"use client";
/* La puerta de la vista nueva de «Publica tu negocio»: la lógica es la de ../Publica.tsx; la vista se baja aparte, solo con cliente.limpio. */
import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { Publica, type VistaPublica } from "../Publica";
import { Dibujos, Nombres } from "./dib";

const Vista = dynamic(() => import("./Vista").then((m) => m.PublicaVista));

export const PublicaNueva = ({ v, dib, nombres }: { v: VistaPublica; dib: Record<string, ReactNode>; nombres: { id: string; l: string }[] }) => <Dibujos.Provider value={dib}><Nombres.Provider value={nombres}><Publica v={v} Vista={Vista} /></Nombres.Provider></Dibujos.Provider>;
