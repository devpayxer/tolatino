import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { cestaFogon, ventaVista } from "@/lib/fogon-cliente";
import { Venta } from "./Venta";

export const dynamic = "force-dynamic";

/* F-3 · La página de la venta con fecha (dibujos fogon-venta y fogon-carrito). Sin cuenta se mira. */
export async function generateMetadata({ params }: { params: Promise<{ enlace: string }> }): Promise<Metadata> {
  const [{ enlace }, lang] = await Promise.all([params, idioma()]);
  const v = await ventaVista(enlace, null);
  if (!v) return {};
  const t = (lang === "es" ? v.titulo.es : v.titulo.en || v.titulo.es), title = `${t} · ${v.negocio.nombre}`;
  return { title, openGraph: { title, ...(v.foto ? { images: [v.foto] } : {}) } };
}

export default async function Page({ params, searchParams }: { params: Promise<{ enlace: string }>; searchParams?: Promise<{ vencido?: string }> }) {
  const [{ enlace }, lang, u, sp, limpio] = await Promise.all([params, idioma(), yo(), searchParams, clienteLimpio()]);
  const todo = await ventaVista(enlace, u?.id ?? null);
  if (!todo) notFound();
  const { id: _id, ...v } = todo; // el número de la venta no viaja
  return <Venta v={v} cesta={u ? await cestaFogon(u.id, enlace) : null} es={lang === "es"} vencido={sp?.vencido === "1"} limpio={limpio} />;
}
