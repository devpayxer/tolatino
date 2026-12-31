"use client";
/* 30 dic (MF) · La puerta de las pantallas nuevas del cliente: cada una se baja aparte (con su hoja) y solo cuando cliente.limpio está encendido. Con él apagado no pesa nada. */
import dynamic from "next/dynamic";

export const InicioNuevo = dynamic(() => import("./Inicio").then((m) => m.InicioNuevo));
export const NegociosNuevo = dynamic(() => import("./Negocios").then((m) => m.NegociosNuevo));
export const ListaNueva = dynamic(() => import("./Lista").then((m) => m.ListaNueva));
export const MapaNuevo = dynamic(() => import("./Mapa").then((m) => m.MapaNuevo));
export const MapaEnLista = dynamic(() => import("./Mapa").then((m) => m.MapaEnLista));
export const PieNuevo = dynamic(() => import("./Pie").then((m) => m.PieNuevo));
export const FogonesFila = dynamic(() => import("./OtroDia").then((m) => m.FogonesFila));
export const EnMarcha = dynamic(() => import("./OtroDia").then((m) => m.EnMarcha));
