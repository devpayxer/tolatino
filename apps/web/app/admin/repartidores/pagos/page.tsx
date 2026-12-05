import { requerir } from "@/lib/admin";
import { costosDelMes, pagosFallidos } from "@/lib/admin-reparto-9w";
import { PagosYCostos } from "../../Reparto9w";

/* 9w-9b · Repartidores › Pagos y costos: los pagos fallidos y lo estimado del mes (Connect y llamadas). Ver: «Transacciones › ver». */
export const dynamic = "force-dynamic";
export default async function Page() {
  const s = await requerir("tx", "ver");
  const [p, c] = await Promise.all([pagosFallidos(s), costosDelMes(s)]);
  return <PagosYCostos fallidos={p.filas} enCamino={p.enCamino} costos={c} puedeConfig={s.role === "admin"} />;
}
