/* ADM-7 · Lo que no existe o no es de esa cuenta, dentro del marco de la app. */
import { NoExiste } from "@/app/_cascara/Caida";
import { idioma } from "@/lib/idioma";

export default async function NoEncontrado() { return <NoExiste es={(await idioma()) === "es"} dentro />; }
