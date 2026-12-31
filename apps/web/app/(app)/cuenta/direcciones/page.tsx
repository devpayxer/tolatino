import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { misDirecciones, zonaDe } from "@/lib/direcciones";
import { idioma } from "@/lib/idioma";
import { ubicacion } from "@/lib/ubicacion";
import { rutaPropia } from "@/lib/volver";
import { yoMarco } from "../yo";
import { Direcciones } from "./Direcciones";
import { titulo } from "@/lib/titulo";

export const generateMetadata = titulo("Direcciones · To'Latino", "Addresses · To'Latino");
export const dynamic = "force-dynamic";

/* USR-DIRECCIONES (Mi cuenta › Direcciones): las direcciones de entrega de la persona. */
export default async function Page({ searchParams }: { searchParams: Promise<{ volver?: string }> }) {
  const [u, sp] = await Promise.all([yo(), searchParams]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/cuenta/direcciones")}`);
  const es = (await idioma()) === "es";
  const [dirs, zona, me, loc] = await Promise.all([misDirecciones(u.id), zonaDe(u.id), yoMarco(u, es), ubicacion(u)]);
  // ?volver= regresa a donde estaba (p. ej. el pago): solo rutas propias.
  const volver = rutaPropia(sp.volver);
  return <Direcciones es={es} yo={me} dirs={dirs} zona={zona} volver={volver} centro={[loc.lat, loc.lng]} />;
}
