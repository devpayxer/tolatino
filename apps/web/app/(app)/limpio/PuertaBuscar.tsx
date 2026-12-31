"use client";
/* 30 dic (MF) · La puerta de Buscar nuevo : se baja aparte, con su hoja, y solo con cliente.limpio encendido. */
import dynamic from "next/dynamic";

export const BuscarNuevo = dynamic(() => import("./Buscar").then((m) => m.BuscarNuevo));
