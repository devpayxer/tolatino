import { notFound } from "next/navigation";
import { verEnlace } from "@/lib/fogon-enlace";
import { idioma } from "@/lib/idioma";
import { PedidoMano } from "./PedidoMano";

export const dynamic = "force-dynamic";
export const metadata = { title: "To'Latino", robots: { index: false, follow: false } };

/* F-3 · El enlace que manda el negocio para pagar un pedido hecho a mano. Antes de entrar se ve qué es y cuánto falta; sin nombres ni direcciones. */
export default async function Page({ params }: { params: Promise<{ t: string }> }) {
  const [{ t }, lang] = await Promise.all([params, idioma()]);
  const x = await verEnlace(t);
  if (!x) notFound();
  return <PedidoMano t={t} x={x} es={lang === "es"} />;
}
