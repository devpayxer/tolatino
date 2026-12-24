import { idioma } from "@/lib/idioma";
import { metadatos, PaginaLegal } from "../_legal/PaginaLegal";
import { FormularioAviso } from "./FormularioAviso";

export const dynamic = "force-dynamic";
/* 9e · /dmca — pública, sin sesión, ES y EN. El texto sale de docs/legal/us/dmca.{es,en}.md (y la adenda del estado); nunca de aquí.
   24 dic · Debajo, el formulario del aviso (también sin sesión). */
export const generateMetadata = metadatos("dmca");
export default async function Page({ searchParams }: { searchParams: Promise<{ l?: string }> }) {
  const [sp, lang] = await Promise.all([searchParams, idioma()]);
  return <PaginaLegal clave="dmca" searchParams={searchParams}><FormularioAviso es={(sp.l === "en" || sp.l === "es" ? sp.l : lang) !== "en"} /></PaginaLegal>;
}
