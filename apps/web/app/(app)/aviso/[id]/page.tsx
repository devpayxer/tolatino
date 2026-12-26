import type { Metadata } from "next";
import { cache } from "react";
import { yo } from "@/lib/cuenta";
import { BASE_URL } from "@/lib/correo";
import { idioma } from "@/lib/idioma";
import { loGuardo, velorioPublico } from "@/lib/velorio";
import { cuandoVel } from "@/lib/velorio-comun";
import { Aviso, AvisoNoEsta } from "./Aviso";

export const dynamic = "force-dynamic";
const leer = cache(velorioPublico);
/* Ig-7 · /aviso/[id]. Fuera de buscadores de fábrica (aquí y en la cabecera de next.config.ts); solo la familia lo cambia, y entonces la dirección lleva ?buscar=1
   y decide el entorno (el layout raíz: fuera de producción, noindex siempre).
   Escondido, cerrado o de otro: el mismo título neutro, sin nombre ni imagen. La foto va en la vista previa solo si la familia lo autorizó y está aprobada. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const [{ id }, lang] = await Promise.all([params, idioma()]), es = lang === "es", v = await leer(id);
  const NO = { index: false, follow: false, noarchive: true, noimageindex: true };
  if (!v) return { title: es ? "Aviso · To'Latino" : "Notice · To'Latino", robots: NO };
  const url = `${BASE_URL()}/aviso/${v.id}${v.busca ? "?buscar=1" : ""}`, title = es ? `Aviso de velorio · ${v.nombre}` : `Funeral notice · ${v.nombre}`;
  const description = v.cancelado ? (es ? "Se canceló." : "Canceled.") : v.servicios.length ? cuandoVel(v.servicios.find((s) => s.dia >= v.hoy) ?? v.servicios[v.servicios.length - 1]!, es) : "";
  return { title: `${title} · To'Latino`, description, ...(v.busca ? { alternates: { canonical: url } } : { robots: NO }),
    openGraph: { title, description, type: "website", url, images: v.comparteFoto ? [{ url: `${BASE_URL()}/api/aviso/foto/${v.id}` }] : [] } };
}
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, lang, u] = await Promise.all([params, idioma(), yo()]), es = lang === "es", v = await leer(id);
  if (!v) return <AvisoNoEsta es={es} />;
  return <Aviso v={v} es={es} url={`${BASE_URL()}/aviso/${v.id}`} guardado={u ? await loGuardo(v.id, u.id) : false} />;
}
