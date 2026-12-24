import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { saludPublico } from "@/lib/salud-publico";
import { miLugar } from "@/lib/salud-fila";
import { titulo } from "@/lib/titulo";
import { Fila } from "./Fila";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu lugar en la fila · To'Latino", "Your place in line · To'Latino");

/* DO-4 · «Voy para allá» (Doctores): apartar un lugar en una clínica sin cita (?s=servicio) y seguir cómo va. Sin fila encendida y sin lugar propio, vuelve a la ficha. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string }> }) {
  const [{ id }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  const sa = await saludPublico(id, u?.id ?? null);
  if (!sa) notFound();
  const mio = u ? await miLugar(u.id, id) : null, vivo = mio && mio.st !== "gone" && mio.st !== "done";
  if (!sa.fila?.on && !mio) redirect(`/n/${id}?tab=svc`);
  const servicios = sa.servicios.filter((s) => s.k === "walk").map((s) => ({ id: s.id, name: s.name, trae: s.trae }));
  return <Fila es={lang === "es"} negocio={{ id: sa.negocio.id, nombre: sa.negocio.nombre, telefono: sa.negocio.telefono, direccion: sa.negocio.direccion }} on={!!sa.fila?.on} n={sa.fila?.n ?? 0} espera={sa.espera} servicios={servicios}
    svc0={servicios.some((s) => s.id === sp.s) ? sp.s! : servicios[0]?.id ?? null} mio={mio} vivo={!!vivo} yo={!!u?.first_name} />;
}
