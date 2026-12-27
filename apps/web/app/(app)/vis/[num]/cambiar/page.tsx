import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { titulo } from "@/lib/titulo";
import { horasVisCliente, visVista } from "@/lib/visitas-inm";
import { CambiarHora } from "./CambiarHora";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Cambiar la hora · To'Latino", "Change the time · To'Latino");

/* AUT-53 · Cambiar la hora de una visita, prueba de manejo, precalificación u oferta ya pedida (D-…), sin cancelar. Solo quien la pidió. La que ya terminó vuelve a su pantalla. */
export default async function Page({ params }: { params: Promise<{ num: string }> }) {
  const [{ num }, lang, u] = await Promise.all([params, idioma(), yo()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/vis/${num}/cambiar`)}`);
  const x = await visVista(u.id, num); // cierra antes lo que ya venció
  if (!x) notFound();
  const h = await horasVisCliente(u.id, num);
  if (!h) redirect(`/vis/${encodeURIComponent(num)}`);
  return <CambiarHora x={x} h={h} es={lang === "es"} />;
}
