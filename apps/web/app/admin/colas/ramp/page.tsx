import { RETENER_PAPEL } from "@/lib/fotos-decision";
import { requerir } from "@/lib/admin";
import { RECHAZOS_RAMP } from "@/lib/alcohol-entrega";
import { rampParaRevisar } from "@/lib/alcohol-ramp";
import { nombresCiudades } from "@/lib/admin-reparto-9w";
import { RampPorRevisar } from "../../ColasRamp";

/* 9al-13 · Colas › Constancias RAMP (alcohol): las que esperan revisión (las más viejas primero) y las aprobadas (las que vencen antes primero), de las
   ciudades del rol, por cursor. La ve Repartidores › ver; abre el archivo, aprueba, rechaza y revoca Repartidores › aprobar (el servidor lo exige igual). */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("dlv", "ver");
  const sp = await searchParams, vista = sp.vista === "aprobadas" ? "aprobadas" : "revision";
  const [l, ciu] = await Promise.all([rampParaRevisar(s, vista, typeof sp.despues === "string" ? sp.despues : null), nombresCiudades()]);
  return <RampPorRevisar vista={vista} ciu={ciu} filas={l.filas} mas={l.mas} puedeRevisar={s.puede("dlv", "aprobar")} rechazos={[...Object.entries(RECHAZOS_RAMP).map(([k, v]) => ({ k, es: v.es, en: v.en })), RETENER_PAPEL]} />;
}
