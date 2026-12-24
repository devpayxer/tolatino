import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { miAviso } from "@/lib/derechos";
import { idioma } from "@/lib/idioma";
import { yoMarco } from "../../yo";
import { Contestar } from "../Contestar";

export const metadata: Metadata = { title: "Aviso de derechos de autor · To'Latino", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
/* 24 dic (carril Confianza, pieza 2) · Mi cuenta › un aviso de derechos de autor sobre algo tuyo (o de tu negocio): qué ocultamos, quién lo dice y «Contestar». */
export default async function Page({ params }: { params: Promise<{ numero: string }> }) {
  const [u, lang, { numero }] = await Promise.all([yo(), idioma(), params]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/cuenta/derechos/${numero}`)}`);
  const es = lang !== "en", [me, a] = await Promise.all([yoMarco(u, es), miAviso(u.id, numero)]);
  return <Contestar es={es} yo={me} a={a} />;
}
