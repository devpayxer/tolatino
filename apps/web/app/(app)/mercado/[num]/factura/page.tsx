import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { facturaDe, renglones } from "@/lib/mayoreo-factura";
import { Factura } from "./Factura";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Factura · To'Latino", robots: { index: false, follow: false } };

/* P-3 · La factura en pantalla. ?negocio= la abre el mayorista desde su panel; sin él, quien hizo el pedido. */
export default async function Page({ params, searchParams }: { params: Promise<{ num: string }>; searchParams: Promise<{ negocio?: string }> }) {
  const [{ num }, q, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  const negocio = typeof q.negocio === "string" ? q.negocio : null;
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/mercado/${num}/factura`)}`);
  const f = await facturaDe(num, negocio);
  if (!f) notFound();
  const es = lang === "es";
  return <Factura r={renglones(f, es)} es={es} volver={negocio ? `/panel/${f.vendedor.id}/hoy?det=merc:${f.numero}` : `/mercado/${f.numero}`} pdf={`/mercado/${f.numero}/factura/pdf?l=${lang}${negocio ? `&negocio=${encodeURIComponent(negocio)}` : ""}`} />;
}
