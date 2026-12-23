/* ADM-7 · Un enlace malo, en el idioma de la persona y con a dónde seguir (antes, «404 This page could not be found.»). */
import { NoExiste } from "@/app/_cascara/Caida";
import { idioma } from "@/lib/idioma";

export default async function NoEncontrado() { return <NoExiste es={(await idioma()) === "es"} />; }
