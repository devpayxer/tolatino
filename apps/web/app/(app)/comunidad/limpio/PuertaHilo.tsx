"use client";
/* 30 dic (MF) · La puerta de la publicación y de Publicar en la app nueva: la lógica es la de siempre (p/[id]/Publicacion.tsx, p/[id]/Hilo.tsx y nuevo/Nuevo.tsx); la vista se baja aparte, solo con cliente.limpio. */
import dynamic from "next/dynamic";
import { Nuevo, type PropsNuevo } from "../nuevo/Nuevo";
import { Publicacion, type PropsPublicacion } from "../p/[id]/Publicacion";

const PublicacionVista = dynamic(() => import("./Hilo").then((m) => m.PublicacionVista));
const NuevoVista = dynamic(() => import("./Nuevo").then((m) => m.NuevoVista));
export const PublicacionNueva = (p: PropsPublicacion) => <Publicacion {...p} Vista={PublicacionVista} />;
export const NuevoLimpio = (p: PropsNuevo) => <Nuevo {...p} Vista={NuevoVista} />;
