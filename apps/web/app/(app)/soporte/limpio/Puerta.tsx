"use client";
/* La puerta de las pantallas nuevas de Soporte: la lógica es la de siempre (un solo archivo por pantalla) y la vista nueva se baja aparte, solo con cliente.limpio. */
import dynamic from "next/dynamic";
import { Soporte, type PropsSoporte, type VistasSoporte } from "../Soporte";
import { Reportar, type PropsReportar } from "../reportar/Reportar";
import { Discriminacion, type PropsDiscri } from "../discriminacion/Discriminacion";

const VISTAS: VistasSoporte = { Pagina: dynamic(() => import("./Soporte").then((m) => m.PaginaVista)), Nuevo: dynamic(() => import("./Soporte").then((m) => m.NuevoVista)), Caso: dynamic(() => import("./Soporte").then((m) => m.CasoVista)) };
const Rep = dynamic(() => import("./Reportar").then((m) => m.ReportarVista)), Dis = dynamic(() => import("./Discriminacion").then((m) => m.DiscriVista));

export const SoporteNuevo = (p: PropsSoporte) => <Soporte {...p} Vista={VISTAS} />;
export const ReportarNuevo = (p: PropsReportar) => <Reportar {...p} Vista={Rep} />;
export const DiscriNuevo = (p: PropsDiscri) => <Discriminacion {...p} Vista={Dis} />;
export const SinAccesoNuevo = dynamic(() => import("./Soporte").then((m) => m.SinAccesoVista));
