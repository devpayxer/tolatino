"use client";
/* 30 dic (MG) · La puerta de la página nueva del negocio: se baja aparte, con su hoja, y solo con cliente.limpio encendido. */
import dynamic from "next/dynamic";

// 31 dic · Sin `loading`: con él Next envuelve la ficha en un Suspense y React, por su tamaño, la manda en dos partes (escondida hasta que el navegador la coloca).
export const FichaLimpia = dynamic(() => import("./FichaLimpia").then((m) => m.FichaLimpia));
