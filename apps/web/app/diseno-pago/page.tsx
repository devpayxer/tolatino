import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ENTORNO } from "@/lib/entorno";
import { Maqueta } from "./Maqueta";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pago · pantallas compuestas", robots: { index: false, follow: false } };

/* /diseno-pago?p=pago|hoja&e=<estado>&l=en · El pago de una reserva y la hoja de la tarjeta, COMPUESTOS para que el fundador los apruebe con capturas:
   sin conectar y con datos de ejemplo. Mismo patrón que /diseno-alcohol. NUNCA en producción (404 allí, antes de leer nada). */
export default async function Page({ searchParams }: { searchParams: Promise<{ p?: string; e?: string; l?: string }> }) {
  if (ENTORNO === "produccion") notFound();
  const sp = await searchParams;
  return <Maqueta p={sp.p ?? "pago"} e={sp.e ?? ""} es={sp.l !== "en"} />;
}
