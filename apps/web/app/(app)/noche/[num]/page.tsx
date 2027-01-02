import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { nocheVista } from "@/lib/noche-reservas";
import { NocheEstado } from "./NocheEstado";
import { FranjaSeFue } from "@/app/(app)/FranjaSeFue";
import { cancelaNoche } from "@/lib/puede-cancelar";
import { titulo } from "@/lib/titulo";
import { zonasDeOperacion } from "@/lib/zona-servidor";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu noche · To'Latino", "Your night · To'Latino");

/* APP-NEG-NOCHE-ESTADO: una lista o una mesa (N-…). Solo la ve quien la pidió (el código de la puerta es solo suyo). */
export default async function Page({ params }: { params: Promise<{ num: string }> }) {
  const [{ num }, lang, u] = await Promise.all([params, idioma(), yo()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/noche/${num}`)}`);
  const x = await nocheVista(u.id, num);
  if (!x) notFound();
  return <NocheEstado z={await zonasDeOperacion(num, u.id)} franja={<FranjaSeFue persona={u.id} numero={num} cancela={cancelaNoche(x)} es={lang === "es"} />} x={x} es={lang === "es"} />;
}
