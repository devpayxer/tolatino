import { requerir } from "@/lib/admin";
import { antecedentesPorDecidir, nombresCiudades } from "@/lib/admin-reparto-9w";
import { valor } from "@/lib/config";
import { AntecedentesPorDecidir } from "../../Reparto9w";

/* 9w-9b · Confianza › Antecedentes: lo que espera una decisión del equipo (solo estado y fechas; nunca el reporte). */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("conf", "ver");
  const sp = await searchParams;
  const [l, ciu] = await Promise.all([antecedentesPorDecidir(s, sp.despues ?? null), nombresCiudades()]);
  return <AntecedentesPorDecidir filas={l.filas} mas={l.mas} ciu={ciu} puedeDecidir={s.puede("conf", "aprobar")} puedeRetirar={s.puede("conf", "retirar")} dias={await valor("antecedentes_espera_dias")} />;
}
