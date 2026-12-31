import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ENTORNO } from "@/lib/entorno";
import { Maqueta } from "./Maqueta";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Comida para otro día · pantallas compuestas", robots: { index: false, follow: false } };

/* F-1 y Fogón (KZ, LA, LD) · /diseno-fogon?p=<pantalla>&l=en · pantallas COMPUESTAS para que el fundador las apruebe con capturas: sin conectar, con datos de ejemplo. Mismo
   patrón que /diseno-alcohol. NUNCA en producción (404 allí, antes de leer nada): no lee la cuenta, el negocio ni la base. Sin `p` lista las pantallas. */
export default async function Page({ searchParams }: { searchParams: Promise<{ p?: string; l?: string }> }) {
  if (ENTORNO === "produccion") notFound();
  const sp = await searchParams;
  return <Maqueta id={sp.p ?? null} es={sp.l !== "en"} />;
}
