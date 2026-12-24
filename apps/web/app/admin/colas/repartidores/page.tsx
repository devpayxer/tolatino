import { RETENER_PAPEL } from "@/lib/fotos-decision";
import { requerir } from "@/lib/admin";
import { documentosPorRevisar, RECHAZOS } from "@/lib/repartidor-papeles";
import { nombresCiudades } from "@/lib/admin-reparto-9w";
import { PapelesPorRevisar } from "../../Reparto9w";

/* 9w-9b · Colas › Repartidores: los documentos por revisar (licencia, seguro, registro) de los independientes, de las ciudades del rol, los más viejos primero. */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("dlv", "ver");
  const sp = await searchParams;
  const [l, ciu] = await Promise.all([documentosPorRevisar(s, sp.despues ?? null), nombresCiudades()]);
  return <PapelesPorRevisar ciu={ciu} filas={l.filas} mas={l.mas} puedeRevisar={s.puede("dlv", "aprobar")} rechazos={[...Object.entries(RECHAZOS).map(([k, v]) => ({ k, es: v.es, en: v.en })), RETENER_PAPEL]} />;
}
