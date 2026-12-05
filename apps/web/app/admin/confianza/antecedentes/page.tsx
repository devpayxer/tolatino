import { requerir } from "@/lib/admin";
import { antecedentesPorDecidir } from "@/lib/admin-reparto-9w";
import { valor } from "@/lib/config";
import { AntecedentesPorDecidir } from "../../Reparto9w";

/* 9w-9b · Confianza › Antecedentes: lo que espera una decisión del equipo (solo estado y fechas; nunca el reporte). */
export const dynamic = "force-dynamic";
export default async function Page() {
  const s = await requerir("conf", "ver");
  return <AntecedentesPorDecidir filas={await antecedentesPorDecidir(s)} puedeDecidir={s.puede("conf", "aprobar")} dias={await valor("antecedentes_espera_dias")} />;
}
