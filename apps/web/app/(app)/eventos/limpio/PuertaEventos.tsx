"use client";
/* 30 dic (MF) · La puerta de las pantallas nuevas de Eventos (cliente.limpio): la lógica es la de siempre (un archivo por pantalla) y la vista nueva se baja aparte. */
import dynamic from "next/dynamic";
import { EstaNoche } from "../esta-noche/EstaNoche";
import { FichaEvento } from "../[slug]/FichaEvento";
import { Publicar, type VistaPub } from "../publicar/Publicar";
import type { HistoriaEvt, FichaEvt } from "@/lib/evt-publico";

export const CarteleraVista = dynamic(() => import("./Cartelera").then((m) => m.CarteleraLimpia));
const NocheVista = dynamic(() => import("./EstaNoche").then((m) => m.EstaNocheLimpia));
const FichaVista = dynamic(() => import("./Ficha").then((m) => m.FichaLimpia));
export const FichaCanceladaNueva = dynamic(() => import("./Ficha").then((m) => m.FichaCancelada));
const PublicarVista = dynamic(() => import("./PublicarEvento").then((m) => m.PublicarLimpio));

export const EstaNocheNueva = (p: { es: boolean; ciudad: string; slides: HistoriaEvt[]; inicio: number }) => <EstaNoche {...p} Vista={NocheVista} />;
export const FichaNueva = (p: { f: FichaEvt; es: boolean; conSesion: boolean }) => <FichaEvento {...p} Vista={FichaVista} />;
export const PublicarNuevo = (p: { v: VistaPub }) => <Publicar {...p} Vista={PublicarVista} />;
