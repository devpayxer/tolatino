import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misNegocios } from "@/lib/panel";
import { miPuesto } from "@/lib/puestos";
import { Puesto } from "../Puesto";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mi puesto · To'Latino", robots: { index: false, follow: false } };

/* P-3 · Mi puesto: solo quien lo lleva hoy (el servidor lo decide; a otra persona no le existe). */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, u, lang] = await Promise.all([params, yo(), idioma()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent(`/puesto/${id}`)}`);
  const p = await miPuesto({ vendedor: u.id }, id);
  if (!p) notFound();
  const paginas = (await misNegocios(u.id)).filter((n) => n.kind === "owner").map((n) => ({ id: n.id, name: n.name }));
  return <Puesto es={lang === "es"} p={p} paginas={paginas} />;
}
