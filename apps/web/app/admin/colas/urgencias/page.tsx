import { requerir } from "@/lib/admin";
import { urgenciasAdmin, URG_SUBS } from "@/lib/admin-urgencias";
import { nombresCiudades } from "@/lib/admin-reparto-9w";
import { UrgenciasAdmin } from "../../ColasUrgencias";
import { caidasAdmin } from "@/lib/urgencia-reclamo";

/* E-2 · Colas › Urgencias de Auto: las de los últimos 7 días de las ciudades del rol, las más nuevas primero, por cursor. ?sub= grúas, auxilio o cerrajero ·
   ?nadie=1 solo las que nadie tomó a tiempo · ?despues= el cursor. La ve Colas › ver (el servidor lo exige igual). Sin persona, vehículo ni lugar. */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("colas", "ver");
  const sp = await searchParams;
  const sub = (URG_SUBS as readonly string[]).includes(sp.sub ?? "") ? sp.sub! : null, nadie = sp.nadie === "1";
  const [l, nombres, caidas] = await Promise.all([urgenciasAdmin(s, { cursor: typeof sp.despues === "string" ? sp.despues : null, sub, nadie }), nombresCiudades(), caidasAdmin(s, null)]);
  return <UrgenciasAdmin filas={l?.filas ?? []} sigue={l?.sigue ?? null} nombres={nombres} sub={sub} nadie={nadie} caidas={caidas} />;
}
