"use client";
/* La puerta de las pantallas nuevas de El Compa: la lógica es la de siempre (CompaVecino y EnlaceCompa) y el aspecto nuevo se baja aparte, solo con cliente.limpio. */
import dynamic from "next/dynamic";

export const CompaNuevo = dynamic(() => import("./Vista").then((m) => m.CompaLc));
export const EnlaceNuevo = dynamic(() => import("./Vista").then((m) => m.EnlaceLc));
