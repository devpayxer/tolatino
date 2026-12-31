"use client";
/* 30 dic (MF) · La puerta de las demás pantallas nuevas de Comunidad: la lógica es la de siempre y la vista nueva se baja aparte, solo con cliente.limpio. */
import dynamic from "next/dynamic";
import { Vecino, type PropsVecino } from "../v/[id]/Vecino";
import { Rango, type PropsRango } from "../rango/Rango";
import { TablaBarrio, type PropsTabla } from "../tabla/Tabla";
import { Monedas, type PropsMonedas } from "../monedas/Monedas";
import { Mensajes, type PropsMensajes } from "../mensajes/Mensajes";
import { Chat, type PropsChat } from "../mensajes/[id]/Chat";
import type { ReactNode } from "react";

const VecinoVista = dynamic(() => import("./Vecino").then((m) => m.VecinoVista));
const RangoVista = dynamic(() => import("./Rango").then((m) => m.RangoVista));
const TablaVista = dynamic(() => import("./Tabla").then((m) => m.TablaVista));
const MonedasVista = dynamic(() => import("./Monedas").then((m) => m.MonedasVista));
const MensajesVista = dynamic(() => import("./Mensajes").then((m) => m.MensajesVista));
const ChatVista = dynamic(() => import("./Chat").then((m) => m.ChatVista));

export const VecinoNuevo = (p: PropsVecino) => <Vecino {...p} Vista={VecinoVista} />;
export const RangoNuevo = (p: PropsRango & { dib?: ReactNode }) => <Rango {...p} Vista={RangoVista} />;
export const TablaNueva = (p: PropsTabla) => <TablaBarrio {...p} Vista={TablaVista} />;
export const MonedasNuevas = (p: PropsMonedas & { dib?: ReactNode }) => <Monedas {...p} Vista={MonedasVista} />;
export const MensajesNuevo = (p: PropsMensajes) => <Mensajes {...p} Vista={MensajesVista} />;
export const ChatNuevo = (p: PropsChat) => <Chat {...p} Vista={ChatVista} />;
export const HoyVecinoNuevo = dynamic(() => import("./Hoy").then((m) => m.HoyVecinoVista));
export const HoyPublicoNuevo = dynamic(() => import("./Hoy").then((m) => m.HoyPublicoVista));
