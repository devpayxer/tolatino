import { notFound } from "next/navigation";
import { requerir } from "@/lib/admin";
import { colasVisibles } from "@/lib/admin-colas";
import { licenciasLicorVencen } from "@/lib/admin-alcohol";
import { nombresCiudades } from "@/lib/admin-reparto-9w";
import { LicoresPorVencer } from "../../PapelesVencen";

/* 9al-7 · Colas › Licencias › licencias de licor por vencer. Lo ve quien ve la cola de Licencias (lic), de sus ciudades. */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ despues?: string }> }) {
  const s = await requerir("colas", "ver");
  if (!colasVisibles(s).includes("lic")) notFound();
  const sp = await searchParams;
  const [{ filas, mas }, ciu] = await Promise.all([licenciasLicorVencen(s, 30, typeof sp.despues === "string" ? sp.despues : null), nombresCiudades()]);
  return <LicoresPorVencer ciu={ciu} filas={filas} mas={mas} />;
}
