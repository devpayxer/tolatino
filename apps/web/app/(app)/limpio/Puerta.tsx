"use client";
/* 30 dic (MF) · La puerta de las pantallas nuevas del cliente: cada una se baja aparte (con su hoja) y solo cuando cliente.limpio está encendido. Con él apagado no pesa nada. */
import dynamic from "next/dynamic";

export const InicioNuevo = dynamic(() => import("./Inicio").then((m) => m.InicioNuevo));
