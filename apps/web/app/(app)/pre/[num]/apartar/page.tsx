import { redirect } from "next/navigation";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { opcionesPieza } from "@/lib/apartados";
import { ApartarPieza } from "./ApartarPieza";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Apartar la pieza · To'Latino", "Hold the part · To'Latino");

/* C-2a · «Apartar con este»: cuándo pasas por la pieza que respondió un negocio. El precio, los días y las horas salen del servidor
   (opcionesPieza); si la respuesta ya no se puede apartar, se vuelve a la solicitud. */
export default async function Page({ params, searchParams }: { params: Promise<{ num: string }>; searchParams: Promise<{ n?: string }> }) {
  const [{ num }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/pre/${num}`)}`);
  const o = await opcionesPieza(u.id, num, String(sp.n ?? ""));
  if (!o) redirect(`/pre/${num}`);
  // La app nueva la aparta en una hoja, encima de sus respuestas.
  if (await clienteLimpio()) redirect(`/pre/${num}?apartar=${encodeURIComponent(o.negocio.id)}`);
  return <ApartarPieza o={o} es={lang === "es"} />;
}
