"use client";
/* 30 dic (MG) · La puerta de la página nueva del negocio: se baja aparte, con su hoja, y solo con cliente.limpio encendido. */
import dynamic from "next/dynamic";

export const FichaLimpia = dynamic(() => import("./FichaLimpia").then((m) => m.FichaLimpia), { loading: () => null });
