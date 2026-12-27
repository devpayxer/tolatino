import { requerir } from "@/lib/admin";
import { puertaAdmin, puertasAdmin } from "@/lib/puerta-admin";
import { telefonosAdmin } from "@/lib/puerta-aparatos";
import { PuertaAdmin } from "../../PuertaAdmin";

/* 6g · Super Admin › Eventos y boletos › Modo puerta (solo lectura, salvo los teléfonos de la puerta, S-67): ?fecha= abre una puerta. Permiso evt:ver; las ciudades del equipo. */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("evt", "ver");
  const sp = await searchParams, f = typeof sp.fecha === "string" && /^\d{1,18}$/.test(sp.fecha) ? sp.fecha : null;
  const [L, d, tels] = await Promise.all([puertasAdmin(s), f ? puertaAdmin(s, f) : Promise.resolve(null), telefonosAdmin(s)]);
  return <PuertaAdmin lista={L} d={d} telefonos={tels} aprueba={s.puede("evt", "aprobar")} />;
}
