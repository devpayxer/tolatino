import { clienteLimpio } from "@/lib/cliente-limpio";
import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misTarjetas, modoDeNegocio } from "@/lib/cobros";
import { oficiosPublico } from "@/lib/oficios-publico";
import { opcionesPlan } from "@/lib/planes";
import { Plan } from "./Plan";
import { llave } from "@/lib/llaves-proveedores";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Empezar el plan · To'Latino", "Start the plan · To'Latino");

/* APP-NEG-HOGAR-PLAN: llega desde la hoja de un servicio «plan» (?s=servicio). Los días y fechas salen del horario del
   negocio (el servidor decide). Ver no pide cuenta; empezar sí. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string }> }) {
  const [{ id }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  const op = await oficiosPublico(id, u?.id ?? null);
  if (!op) notFound();
  const s = op.servicios.find((x) => x.id === sp.s);
  const o = s && s.k === "plan" ? await opcionesPlan(id, s.id) : null;
  if (!op.can || op.rubro !== "hogar" || !s || !o) redirect(`/n/${id}?tab=svc`);
  const modo = await modoDeNegocio(id); // 9 dic (modo por cuenta) · el de la cuenta del negocio
  const pago = modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: u ? await misTarjetas(u.id, modo) : [] } : null;
  return <Plan limpio={await clienteLimpio()} op={op} svcId={s.id} o={o} es={lang === "es"} yo={!!u} pago={pago} />;
}
