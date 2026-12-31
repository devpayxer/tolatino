"use client";
/* La puerta del Centro de ayuda nuevo: la lógica es la de siempre y la vista nueva se baja aparte, solo con cliente.limpio. */
import dynamic from "next/dynamic";
import { CentroAyuda, type PropsCentro } from "../CentroAyuda";
import { ArticuloAyuda, type PropsArticulo } from "../[slug]/ArticuloAyuda";

const Centro = dynamic(() => import("./Centro").then((m) => m.CentroVista)), Art = dynamic(() => import("./Articulo").then((m) => m.ArticuloVista));
export const CentroNuevo = (p: PropsCentro) => <CentroAyuda {...p} Vista={Centro} />;
export const ArticuloNuevo = (p: PropsArticulo) => <ArticuloAyuda {...p} Vista={Art} />;
