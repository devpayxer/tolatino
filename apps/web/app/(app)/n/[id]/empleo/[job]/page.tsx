import { notFound } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { vacanteDetalle } from "@/lib/jobs";
import { Vacante } from "./Vacante";
import { zonaDeNegocio } from "@/lib/zona-servidor";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Vacante · To'Latino", "Opening · To'Latino");

/* APP-NEG-JOB (prototipo jobDetVals): la vacante con pago real por hora, lo que piden y ofrecen, tu solicitud y parecidas. */
export default async function Page({ params }: { params: Promise<{ id: string; job: string }> }) {
  const [{ id, job }, lang, u] = await Promise.all([params, idioma(), yo()]);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) notFound();
  const [v, tz] = await Promise.all([vacanteDetalle(id, job, u?.id ?? null, lang), zonaDeNegocio(id)]);
  if (!v) notFound();
  return <Vacante limpio={await clienteLimpio()} v={v} tz={tz} negocio={id} sesion={!!u} es={lang === "es"} />;
}
