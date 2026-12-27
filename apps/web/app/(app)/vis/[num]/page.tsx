import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { visVista } from "@/lib/visitas-inm";
import { VisEstado } from "./VisEstado";
import { FranjaSeFue } from "@/app/(app)/FranjaSeFue";
import { cancelaVisita } from "@/lib/puede-cancelar";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu visita · To'Latino", "Your visit · To'Latino");

/* APP-NEG-EDU-ESTADO con visit (D-…). Solo la ve quien la pidió; la dirección exacta de la propiedad llega aquí cuando la confirman. */
export default async function Page({ params, searchParams }: { params: Promise<{ num: string }>; searchParams?: Promise<{ cambio?: string }> }) {
  const [{ num }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/vis/${num}`)}`);
  const x = await visVista(u.id, num);
  if (!x) notFound();
  return <VisEstado franja={<FranjaSeFue persona={u.id} numero={num} cancela={cancelaVisita(x)} es={lang === "es"} />} x={x} es={lang === "es"} cambio={sp?.cambio === "1"} />;
}
