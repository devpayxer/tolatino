"use client";
/* La puerta de la vista nueva de «Publica tu negocio»: la lógica es la de ../Publica.tsx; la vista se baja aparte, solo con cliente.limpio. */
import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { Publica, type VistaPublica } from "../Publica";
import { Dibujos } from "./dib";

const Vista = dynamic(() => import("./Vista").then((m) => m.PublicaVista));

export const PublicaNueva = ({ v, dib }: { v: VistaPublica; dib: Record<string, ReactNode> }) => <Dibujos.Provider value={dib}><Publica v={v} Vista={Vista} /></Dibujos.Provider>;
