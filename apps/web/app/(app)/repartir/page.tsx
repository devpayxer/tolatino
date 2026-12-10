import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await idioma()) === "es" ? "Reparte con To'Latino" : "Deliver with To'Latino", robots: { index: false } };
}

/* 9w-10 · /repartir: la dirección pública para empezar el alta del repartidor independiente (la que va en el sitio, en un enlace o en un código QR). No tiene pantalla
   propia: con sesión pasa a la app del Repartidor (que enseña «Reparte como independiente» solo si el interruptor de su ciudad está encendido; apagado, no
   hay alta y la app lo dice); sin sesión pide entrar y vuelve. Nada se decide aquí. */
export default async function Page() {
  const u = await yo();
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/repartidor")}`);
  redirect("/repartidor");
}
