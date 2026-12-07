import { requerir } from "@/lib/admin";
import { papelesPausados, papelesPorVencer } from "@/lib/papeles-admin";
import { nombresCiudades } from "@/lib/admin-reparto-9w";
import { PapelesPausados, PapelesPorVencer } from "../../../PapelesVencen";

/* 9w-12q2 · Colas › Repartidores › vencimientos: «Por vencer» (30 días) y «Pausados por papeles». Mismo permiso que la cola de papeles (Repartidores › ver). */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("dlv", "ver");
  const sp = await searchParams, ciu = await nombresCiudades();
  if (sp.vista === "pausados") { const l = await papelesPausados(s, sp.despues ?? null); return <PapelesPausados ciu={ciu} filas={l.filas} mas={l.mas} />; }
  const l = await papelesPorVencer(s, sp.despues ?? null);
  return <PapelesPorVencer ciu={ciu} filas={l.filas} mas={l.mas} />;
}
