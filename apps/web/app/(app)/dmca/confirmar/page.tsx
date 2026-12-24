import type { Metadata } from "next";
import { idioma } from "@/lib/idioma";
import { Confirmar } from "./Confirmar";

export const metadata: Metadata = { title: "Confirma tu correo · To'Latino", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";
/* 24 dic · El enlace del acuse de un aviso de derechos de autor: abrirlo NO confirma (los antivirus abren los enlaces); confirma el botón. */
export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const [sp, lang] = await Promise.all([searchParams, idioma()]);
  return <Confirmar t={typeof sp.t === "string" ? sp.t.slice(0, 80) : ""} es={lang !== "en"} />;
}
