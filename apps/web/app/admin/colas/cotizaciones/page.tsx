import { requerir } from "@/lib/admin";
import { cotizacionesAdmin, leerFiltroCot } from "@/lib/admin-cotizaciones";
import { subcategoriasAuto } from "@/lib/admin-urgencias";
import { nombresCiudades } from "@/lib/admin-reparto-9w";
import { CotizacionesAdmin } from "../../ColasCotizaciones";

/* C-2a · Colas › Cotizaciones y piezas: las cotizaciones (Hogar y Auto) y las preguntas por una pieza de las ciudades del rol, las más nuevas primero, por cursor.
   La ciudad la filtra el selector del encabezado (s.cities, como todas las colas); ?despues= es el cursor. La ve Colas › ver; cerrar una solicitud lo hace Colas › aprobar (el servidor lo exige igual). */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("colas", "ver");
  const sp = await searchParams;
  // E-2 · ?fam= familia · ?sub= subcategoría (o «sin») · ?vista=sin («Sin respuesta», lo que más lleva esperando primero).
  const filtro = leerFiltroCot(sp);
  const [l, nombres, subs] = await Promise.all([cotizacionesAdmin(s, filtro), nombresCiudades(), subcategoriasAuto()]);
  return <CotizacionesAdmin filas={l?.filas ?? []} sigue={l?.sigue ?? null} nombres={nombres} puedeCerrar={s.puede("colas", "aprobar")} subs={subs} filtro={{ fam: filtro.fam, sub: filtro.sub, vista: filtro.vista }} />;
}
