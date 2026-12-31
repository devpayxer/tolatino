"use client";
/* 30 dic (MF) · La puerta del selector de ciudad y de la ciudad que viene, versión nueva: se bajan (con su hoja) solo con cliente.limpio encendido. */
import dynamic from "next/dynamic";

export const CiudadNueva = dynamic(() => import("./Ciudad").then((m) => m.CiudadNueva));
export const ProntoNuevo = dynamic(() => import("./CiudadPronto").then((m) => m.ProntoNuevo));
