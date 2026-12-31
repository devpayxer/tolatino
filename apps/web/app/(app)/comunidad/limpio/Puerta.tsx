"use client";
/* 30 dic (MF) · La puerta de las pantallas nuevas de Comunidad: la lógica es la de siempre (un solo archivo por pantalla) y la vista nueva se baja aparte, solo con cliente.limpio. */
import dynamic from "next/dynamic";
import { Muro, type PropsMuro } from "../Muro";

const MuroVista = dynamic(() => import("./Muro").then((m) => m.MuroVista));
export const MuroNuevo = (p: PropsMuro) => <Muro {...p} Vista={MuroVista} />;
export const InvitadoNuevo = dynamic(() => import("./Invitado").then((m) => m.InvitadoVista));
