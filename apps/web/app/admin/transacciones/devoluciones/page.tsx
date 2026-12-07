import { requerir } from "@/lib/admin";
import { colaDevolucionesFirma, FILTROS_DEV_FIRMA, type FiltroDevFirma } from "@/lib/admin-devoluciones";
import { DevolucionesFirmaTx } from "../../DevolucionesFirmaTx";

/* 9w-12r1 · ADM-TX › Devoluciones por aprobar: las devoluciones de un envío que pasan lo que el equipo devuelve sin segunda firma (cursor en la URL). Solo las
   ciudades del rol; ver con «Transacciones › ver», decidir con «Transacciones › aprobar» (otra persona del equipo). */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("tx", "ver");
  const sp = await searchParams, f = (FILTROS_DEV_FIRMA.includes(sp.f as FiltroDevFirma) ? sp.f : "pendientes") as FiltroDevFirma;
  const d = await colaDevolucionesFirma(s, f, /^\d{1,18}$/.test(sp.antes ?? "") ? sp.antes! : null);
  if (!d) return null;
  return <DevolucionesFirmaTx d={d} f={f} />;
}
