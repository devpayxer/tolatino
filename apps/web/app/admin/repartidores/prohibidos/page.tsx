import { requerir } from "@/lib/admin";
import { prohibidosParaEditar } from "@/lib/reparto-prohibidos";
import { Prohibidos } from "../../Prohibidos";

/* 9w-12h3 · Super Admin › Repartidores › Lo que no se manda: la lista de prohibidos de Envíos y Mandao y el tope del valor declarado. Ver: «Planes › ver»; cambiar: «Planes › aprobar»
   de todas las ciudades (lo vuelve a exigir la acción). */
export const dynamic = "force-dynamic";
export default async function Page() {
  const s = await requerir("plan", "ver");
  const vista = await prohibidosParaEditar(s);
  if (!vista) return <p>—</p>;
  return <Prohibidos vista={vista} />;
}
