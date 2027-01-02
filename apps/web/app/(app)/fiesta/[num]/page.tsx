import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { fiestaVista } from "@/lib/fiestas-reservas";
import { FiestaEstado } from "./FiestaEstado";
import { FranjaSeFue } from "@/app/(app)/FranjaSeFue";
import { cancelaFiesta } from "@/lib/puede-cancelar";
import { titulo } from "@/lib/titulo";
import { zonasDeOperacion } from "@/lib/zona-servidor";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu fiesta · To'Latino", "Your party · To'Latino");

/* APP-NEG-FIESTA-CITA: una fiesta (F-…). Solo la ve quien la pidió. Al abrirla corre su barrido (vence, otra hora, terminó). */
export default async function Page({ params, searchParams }: { params: Promise<{ num: string }>; searchParams?: Promise<{ bajo?: string }> }) {
  const [{ num }, lang, u] = await Promise.all([params, idioma(), yo()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/fiesta/${num}`)}`);
  const x = await fiestaVista(u.id, num);
  if (!x) notFound();
  return <FiestaEstado z={await zonasDeOperacion(num, u.id)} bajo={(await searchParams)?.bajo === "1"} franja={<FranjaSeFue persona={u.id} numero={num} cancela={cancelaFiesta(x)} es={lang === "es"} />} x={x} es={lang === "es"} />;
}
