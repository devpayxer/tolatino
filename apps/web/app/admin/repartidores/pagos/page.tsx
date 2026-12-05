import { requerir } from "@/lib/admin";
import { corridasYCobros, costosDelMes, nombresCiudades, pagosFallidos } from "@/lib/admin-reparto-9w";
import { PagosYCostos } from "../../Reparto9w";

/* 9w-9b · Repartidores › Pagos y costos: la corrida de cada lunes, los «Cobrar ahora» por día, los pagos fallidos y lo estimado del mes (Connect y llamadas). Ver: «Transacciones › ver». */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("tx", "ver");
  const sp = await searchParams, despues = sp.despues ?? null, semana = sp.corridas ?? null, dia = sp.cobros ?? null;
  const [p, c, ciu, cc] = await Promise.all([pagosFallidos(s, despues), costosDelMes(s), nombresCiudades(), corridasYCobros(s, { semana, dia })]);
  return <PagosYCostos fallidos={p.filas} mas={p.mas} despues={despues} ciu={ciu} enCamino={p.enCamino} costos={c} puedeConfig={s.role === "admin"} corridas={cc?.corridas ?? []} cobros={cc?.cobros ?? []} masCorridas={cc?.masCorridas ?? null} masCobros={cc?.masCobros ?? null} cursores={{ corridas: semana, cobros: dia }} />;
}
