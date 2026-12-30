"use client";
/* 30 dic (MF) · La puerta de Buscar nuevo (página y desplegable de computadora): se baja aparte, con su hoja, y solo con cliente.limpio encendido. */
import dynamic from "next/dynamic";

export const BuscarNuevo = dynamic(() => import("./Buscar").then((m) => m.BuscarNuevo));
export const DesplegableNuevo = dynamic(() => import("./Desplegable").then((m) => m.DesplegableNuevo));
