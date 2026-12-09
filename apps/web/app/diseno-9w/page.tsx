import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ENTORNO } from "@/lib/entorno";
import { RECHAZOS, avisoAntecedentes } from "@/lib/repartidor-papeles";
import { Maqueta } from "./Maqueta";
import { PANTALLAS } from "./pantallas";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "9w · pantallas compuestas", robots: { index: false, follow: false } };

/* 9w-p1 · /diseno-9w?p=<pantalla>&l=en · las pantallas compuestas de 9w para que el fundador las apruebe con capturas (sin conectar, datos de ejemplo).
   NUNCA en producción (404 allí) ni con datos reales: no lee la cuenta ni el negocio de nadie; solo el texto del aviso y los motivos de rechazo, que son de la plataforma.
   Sin `p` lista las pantallas. */
export default async function Page({ searchParams }: { searchParams: Promise<{ p?: string; l?: string }> }) {
  if (ENTORNO === "produccion") notFound();
  const sp = await searchParams, es = sp.l !== "en";
  if (!sp.p) return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: 24, fontFamily: "Manrope,sans-serif" }}>
      <h1 style={{ fontSize: 24, fontWeight: 800 }}>9w · pantallas compuestas</h1>
      <ul style={{ lineHeight: 2 }}>{PANTALLAS.map((x) => <li key={x.id}><a href={`?p=${x.id}`}>{x.id}</a> · {x.es}</li>)}</ul>
    </main>);
  const av = await avisoAntecedentes().catch(() => null);
  return <Maqueta id={sp.p} es={es} aviso={av ?? { version: "fcra-2026-12-borrador", texto: { es: "", en: "" } }} rechazos={Object.fromEntries(Object.entries(RECHAZOS).map(([k, v]) => [k, { es: v.es, en: v.en }]))} />;
}
