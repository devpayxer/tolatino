import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { inscVista } from "@/lib/inscripciones";
import { InscEstado } from "./InscEstado";
import { FranjaSeFue } from "@/app/(app)/FranjaSeFue";
import { cancelaInsc } from "@/lib/puede-cancelar";
import { titulo } from "@/lib/titulo";
import { zonasDeOperacion } from "@/lib/zona-servidor";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu inscripción · To'Latino", "Your enrollment · To'Latino");

/* APP-NEG-EDU-ESTADO: una inscripción (I-…). Solo la ve quien la pidió (con los datos de su niño, si los hay). */
export default async function Page({ params, searchParams }: { params: Promise<{ num: string }>; searchParams?: Promise<{ bajo?: string }> }) {
  const [{ num }, lang, u] = await Promise.all([params, idioma(), yo()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/insc/${num}`)}`);
  const x = await inscVista(u.id, num);
  if (!x) notFound();
  return <InscEstado z={await zonasDeOperacion(num, u.id)} bajo={(await searchParams)?.bajo === "1"} franja={<FranjaSeFue persona={u.id} numero={num} cancela={cancelaInsc(x)} es={lang === "es"} />} x={x} es={lang === "es"} />;
}
