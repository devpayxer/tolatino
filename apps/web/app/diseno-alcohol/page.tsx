import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ENTORNO } from "@/lib/entorno";
import { Maqueta } from "./Maqueta";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Alcohol · pantallas compuestas", robots: { index: false, follow: false } };

/* Alcohol (9al-4, decisión BQ) · /diseno-alcohol?p=<pantalla>&l=en · las pantallas COMPUESTAS del bloque de alcohol (panel del negocio, Super Admin, cliente y
   repartidor) para que el fundador las apruebe con capturas: sin conectar, con datos de ejemplo. Mismo patrón que /diseno-puerta y /diseno-9w.
   NUNCA en producción (404 allí, antes de leer nada) ni con datos reales: no lee la cuenta, el negocio ni la base. Sin `p` lista las pantallas. */
export default async function Page({ searchParams }: { searchParams: Promise<{ p?: string; l?: string }> }) {
  if (ENTORNO === "produccion") notFound();
  const sp = await searchParams;
  return <Maqueta id={sp.p ?? null} es={sp.l !== "en"} />;
}
