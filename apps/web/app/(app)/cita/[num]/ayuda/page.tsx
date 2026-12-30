import { notFound, redirect } from "next/navigation";
import { ayudaDeCita } from "@/lib/ayuda-cita";
import { citaVista } from "@/lib/citas";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { AyudaCita } from "./AyudaCita";
import { hojaAyuda } from "@/app/(app)/soporte/compa/hoja-ayuda";
import Operacion from "../page";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Ayuda con la cita · To'Latino", "Appointment help · To'Latino");

/* APP-NEG-CITA-AYUDA y APP-NEG-CITA-AYUDA-ESTADO (diseño neg-cita-help.js, TLCitaHelp bhelp): si aún no hay solicitud,
   el formulario (motivo, qué pasó, fotos, qué quieres); si ya la hay, su estado. Solo quien pidió la cita. */
export default async function Page({ params, searchParams }: { params: Promise<{ num: string }>; searchParams: Promise<{ de?: string; estaba?: string }> }) {
  const [{ num }, lang, u, limpio] = await Promise.all([params, idioma(), yo(), clienteLimpio()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/cita/${num}/ayuda`)}`);
  const [c, a] = await Promise.all([citaVista(u.id, num), ayudaDeCita(u.id, num)]);
  if (!c || !a) notFound();
  // 24 dic (S-88) · «Sí estaba» ya dice qué pasó: va directo a la solicitud.
  if ((await searchParams).estaba) return <AyudaCita limpio={limpio} c={c} v={a} es={lang === "es"} estaba />;
  // S-104 · «Sí fui» también.
  if (a.momento === "sifui" && !a.a) return <AyudaCita limpio={limpio} c={c} v={a} es={lang === "es"} />;
  // 7d · El Compa primero: donde hoy se abre la «Ayuda con …», la hoja (2as) va antes, sobre la operación. Si no aplica (apagado, al tope, ya hay solicitud…) o falla: lo de siempre.
  const hoja = await hojaAyuda(u, num, (await searchParams).de, ["appointment"], () => <Operacion params={params} searchParams={Promise.resolve({})} />);
  if (hoja) return hoja;
  return <AyudaCita limpio={limpio} c={c} v={a} es={lang === "es"} />;
}
