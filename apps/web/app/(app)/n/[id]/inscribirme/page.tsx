import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misTarjetas, modoDeNegocio } from "@/lib/cobros";
import { bookingInsc } from "@/lib/inscripciones";
import { Inscribirme } from "./Inscribirme";
import { llave } from "@/lib/llaves-proveedores";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Inscribirme · To'Latino", "Sign up · To'Latino");

/* APP-NEG-EDU-INSCRIPCION (neg-edu-flow.js bookVals L29–55): llega desde la hoja del curso con ?svc= (y ?grupo= o ?banda= desde una
   oferta de la lista de espera). 1 Para quién → 2 Grupo → 3 Revisa y envía. Ver no pide cuenta; enviar sí. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ svc?: string; grupo?: string; banda?: string }> }) {
  const [{ id }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  if (!sp.svc || !/^\d{1,18}$/.test(sp.svc)) redirect(`/n/${id}?tab=svc`);
  const b = await bookingInsc(id, sp.svc, u?.id ?? null);
  if (!b) notFound();
  // Iglesias con Free recibe solicitudes (10 al mes, §6 #6; 4ie); Educación, Niños y Deporte, con Pro.
  if ((b.llama || (b.free && b.rubro !== "fe")) || b.noRecibe) redirect(`/n/${id}?tab=svc`); // Seguridad · S-36 · la ficha dice por qué no recibe
  if (b.cerrado) redirect(`/n/${id}?tab=svc`); // la ficha dice por qué y a dónde llamar
  const modo = await modoDeNegocio(id); // 9 dic (modo por cuenta) · el de la cuenta del negocio
  const pago = modo !== "apagado" && b.mat > 0 ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: u ? await misTarjetas(u.id, modo) : [] } : null;
  const g0 = sp.grupo && /^\d{1,18}$/.test(sp.grupo) ? sp.grupo : null, b0 = sp.banda && /^\d{1,18}$/.test(sp.banda) ? sp.banda : null;
  return <Inscribirme b={b} es={lang === "es"} pago={pago} yo={!!u} grupo0={g0} banda0={b0} />;
}
