/* ADM-7 · Un negocio oculto, suspendido, cerrado o que nunca existió: el mismo texto para todos (no se cuenta por qué). */
import { NoExiste } from "@/app/_cascara/Caida";
import { idioma } from "@/lib/idioma";

export default async function NoEncontrado() { return <NoExiste es={(await idioma()) === "es"} negocio dentro />; }
