"use client";
/* La puerta de «Elige otra tarjeta» con el dibujo nuevo: se baja solo con cliente.limpio encendido. */
import dynamic from "next/dynamic";

export const OtraTarjetaLimpia = dynamic(() => import("./OtraTarjeta").then((m) => m.OtraTarjetaVista), { loading: () => null });
