import { requerir } from "@/lib/admin";
import { colaAjustes, FILTROS_AJUSTES, type FiltroAjustes } from "@/lib/admin-ajustes";
import { AjustesTx } from "../../AjustesTx";

/* 9w-12j3 · ADM-TX › Ajustes por aprobar: la cola global de los ajustes al saldo que pasaron el tope del día de quien los pidió (cursor en la URL; ?r= un
   repartidor, el enlace del aviso). Solo las ciudades del rol; ver con «Transacciones › ver», decidir con «Transacciones › aprobar» (otra persona). */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("tx", "ver");
  const sp = await searchParams, f = (FILTROS_AJUSTES.includes(sp.f as FiltroAjustes) ? sp.f : "pendientes") as FiltroAjustes;
  const d = await colaAjustes(s, f, /^\d{1,18}$/.test(sp.antes ?? "") ? sp.antes! : null, sp.r ?? null);
  if (!d) return null;
  return <AjustesTx d={d} f={f} />;
}
