import { requerir } from "@/lib/admin";
import { corridasYCobros, costosDelMes, nombresCiudades, pagosFallidos } from "@/lib/admin-reparto-9w";
import { PagosYCostos } from "../../Reparto9w";

/* 9w-9b · Repartidores › Pagos y costos: la corrida de cada lunes, los «Cobrar ahora» por día, los pagos fallidos y lo estimado del mes (Connect y llamadas). Ver: «Transacciones › ver». */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("tx", "ver");
  const sp = await searchParams, despues = sp.despues ?? null, semana = sp.corridas ?? null, dia = sp.cobros ?? null;
  // 9w-12j2 · Lo del dinero del repartidor que espera a Stripe (sus alertas abiertas), con las mismas acciones que Planes › Ingresos (Transacciones › aprobar).
  // 9w-12n1 · Y el pago con varias transferencias en Stripe («Revertir lo que sobra») y lo que sobró que no cerró.
  const [p, c, ciu, cc, at, va] = await Promise.all([pagosFallidos(s, despues), costosDelMes(s), nombresCiudades(), corridasYCobros(s, { semana, dia }),
    import("@/lib/dinero-alertas").then((A) => A.alertasDinero(s, true, null, 20, 14, "repartidor")), import("@/lib/revision-pasarela").then((R) => R.pagosConVarios(s))]);
  return <PagosYCostos varios={va} atascos={at.filas} masAtascos={at.sigue} dinero={s.puede("tx", "aprobar")} fallidos={p.filas} mas={p.mas} despues={despues} ciu={ciu} enCamino={p.enCamino} costos={c} puedeConfig={s.role === "admin"} corridas={cc?.corridas ?? []} cobros={cc?.cobros ?? []} masCorridas={cc?.masCorridas ?? null} masCobros={cc?.masCobros ?? null} cursores={{ corridas: semana, cobros: dia }} />;
}
