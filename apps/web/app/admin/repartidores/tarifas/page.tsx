import { requerir } from "@/lib/admin";
import { ciudadesDeTarifas, LIMITES_TARIFA, tarifaParaEditar } from "@/lib/reparto-tarifas";
import { pagaParaEditar } from "@/lib/reparto-paga";
import { Tarifas } from "../../Tarifas";

/* 9w-9 · Super Admin › Repartidores › Tarifas: la tarifa de los independientes por ciudad (Tarifas-Admin.dc.html). Ver: «Planes › ver»; cambiar: «Planes › aprobar»
   (lo vuelven a exigir las acciones). La ciudad sale de la URL; sin ella, la primera abierta que el rol puede ver. */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("plan", "ver");
  const sp = await searchParams, ciudades = await ciudadesDeTarifas(s);
  const elegida = ciudades.find((c) => c.id === sp.ciudad) ?? ciudades.find((c) => c.abierta) ?? ciudades[0];
  const [vista, paga] = elegida ? await Promise.all([tarifaParaEditar(s, elegida.id), pagaParaEditar(s, elegida.id)]) : [null, null];
  if (!elegida || !vista) return <p>—</p>;
  return <Tarifas ciudades={ciudades} vista={vista} limites={LIMITES_TARIFA} paga={paga} />;
}
