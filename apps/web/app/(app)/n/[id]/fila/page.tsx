import { clienteLimpio } from "@/lib/cliente-limpio";
import { notFound, redirect } from "next/navigation";
import { MomentoAvisos } from "@/app/_cascara/HojaPermiso";
import { yo } from "@/lib/cuenta";
import { filaPublica } from "@/lib/fila-hoy";
import { idioma } from "@/lib/idioma";
import { miLugar } from "@/lib/salud-fila";
import { saludPublico } from "@/lib/salud-publico";
import { titulo } from "@/lib/titulo";
import { Fila } from "./Fila";
import { FilaSalud } from "./FilaSalud";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Fila de hoy · To'Latino", "Today's line · To'Latino");

/* La fila de hoy de un negocio: la de una clínica sin cita (DO-4, lib/salud-fila.ts) o la de un restaurante (C-11a, lib/fila-hoy.ts). Cada una con su pantalla y sus reglas. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string }> }) {
  const [{ id }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  const es = lang === "es", sa = await saludPublico(id, u?.id ?? null);
  if (!sa) {
    // C-11a · Ver no pide cuenta; anotarse sí. El servidor decide si recibe, el lugar y la espera.
    const f = await filaPublica(id, u?.id ?? null);
    if (!f) notFound();
    return <><Fila limpio={await clienteLimpio()} f={f} id={id} es={es} />{f.mia ? <MomentoAvisos es={es} /> : null}</>;
  }
  // DO-4 · «Voy para allá»: apartar un lugar (?s=servicio) y seguir cómo va. Sin fila encendida y sin lugar propio, vuelve a la ficha.
  const mio = u ? await miLugar(u.id, id) : null, vivo = mio && mio.st !== "gone" && mio.st !== "done";
  if (!sa.fila?.on && !mio) redirect(`/n/${id}?tab=svc`);
  const servicios = sa.servicios.filter((s) => s.k === "walk").map((s) => ({ id: s.id, name: s.name, trae: s.trae }));
  return <FilaSalud limpio={await clienteLimpio()} es={es} negocio={{ id: sa.negocio.id, nombre: sa.negocio.nombre, telefono: sa.negocio.telefono, direccion: sa.negocio.direccion }} on={!!sa.fila?.on} n={sa.fila?.n ?? 0} espera={sa.espera} servicios={servicios}
    svc0={servicios.some((s) => s.id === sp.s) ? sp.s! : servicios[0]?.id ?? null} mio={mio} vivo={!!vivo} yo={!!u?.first_name} />;
}
