import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { miApartado } from "@/lib/puestos";
import { yoMarco } from "../../../cuenta/yo";
import { Apartado } from "./Apartado";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tu apartado · To'Latino", robots: { index: false, follow: false } };

/* P-3 · Lo que la persona apartó en un puesto. Solo lo ve quien lo apartó. */
export default async function Page({ params }: { params: Promise<{ num: string }> }) {
  const [{ num }, u, lang] = await Promise.all([params, yo(), idioma()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent(`/puesto/apartado/${num}`)}`);
  const [a, me] = await Promise.all([miApartado(u.id, num), yoMarco(u, lang === "es")]);
  if (!a) notFound();
  return <Apartado es={lang === "es"} a={a} yo={me} />;
}
