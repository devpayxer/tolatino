import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misPuestos } from "@/lib/puestos";
import { ListaPuestos } from "./Puesto";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mi puesto · To'Latino", robots: { index: false, follow: false } };

/* P-3 · Los puestos que lleva la persona y el código de invitación. */
export default async function Page() {
  const [u, lang] = await Promise.all([yo(), idioma()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/puesto")}`);
  return <ListaPuestos es={lang === "es"} puestos={await misPuestos(u.id)} />;
}
