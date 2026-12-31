import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { proPublico } from "@/lib/pro-publico";
import { Tramite } from "./Tramite";
import { askServicio } from "@/lib/catalogo-sub";
import { valor } from "@/lib/config";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu consulta · To'Latino", "Your consultation · To'Latino");

/* APP-NEG-PRO-BOOKING (neg-pro-flow.js): llega desde la hoja del servicio (?s=servicio&c=profesional). Ver horas no pide
   cuenta; enviar sí. Lo que no se pide en línea (sin cita, oficina sin citas) vuelve a la ficha. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string; c?: string }> }) {
  const [{ id }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  const pp = await proPublico(id);
  if (!pp) notFound();
  const s = pp.servicios.find((x) => x.id === sp.s);
  if (!s || !s.toma.length) redirect(`/n/${id}?tab=svc`);
  const con = sp.c && s.toma.includes(sp.c) ? sp.c : "any";
  // 9n-5 · A los cuántos días se borra la nota (Configuración · sp_notas_purga_dias).
  return <Tramite limpio={await clienteLimpio()} pp={pp} svcId={s.id} con0={con} pide={(await askServicio(id, s.id))?.preguntas ?? []} notaDias={await valor("sp_notas_purga_dias")} es={lang === "es"} yo={!!u} />;
}
