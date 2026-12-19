import { requerir } from "@/lib/admin";
import { cotizacionesAdmin } from "@/lib/admin-cotizaciones";
import { nombresCiudades } from "@/lib/admin-reparto-9w";
import { CotizacionesAdmin } from "../../ColasCotizaciones";

/* C-2a · Colas › Cotizaciones y piezas: las cotizaciones (Hogar y Auto) y las preguntas por una pieza de las ciudades del rol, las más nuevas primero, por cursor.
   La ciudad la filtra el selector del encabezado (s.cities, como todas las colas); ?despues= es el cursor. La ve Colas › ver; cerrar una solicitud lo hace Colas › aprobar (el servidor lo exige igual). */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("colas", "ver");
  const sp = await searchParams;
  const [l, nombres] = await Promise.all([cotizacionesAdmin(s, { cursor: typeof sp.despues === "string" ? sp.despues : null }), nombresCiudades()]);
  return <CotizacionesAdmin filas={l?.filas ?? []} sigue={l?.sigue ?? null} nombres={nombres} puedeCerrar={s.puede("colas", "aprobar")} />;
}
