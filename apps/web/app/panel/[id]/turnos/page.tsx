import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { accesoPanel, puedeParte } from "@/lib/panel";
import { panelTurnos } from "@/lib/turnos";
import { PanelDeTurnos } from "./PanelDeTurnos";

export const metadata: Metadata = { title: "Turnos · To'Latino" };
export const dynamic = "force-dynamic";

/* Ig-6 · Panel › Turnos: los cupos, lo de hoy, cerrar el día y quién abre la lista. La lista no viene con la página: se pide aparte y queda anotado quién la abrió.
   La vista del equipo de To'Latino no entra aquí: solo accesoPanel, y panelTurnos rechaza a quien es del equipo aunque sea miembro. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, me = await yo();
  if (!me) redirect(`/entrar?volver=${encodeURIComponent(`/panel/${id}/turnos`)}`);
  const acc = await accesoPanel(id);
  if (!acc) notFound();
  const [lang, p] = await Promise.all([idioma(), panelTurnos(acc.negocio.id, me.id, acc.kind === "owner")]), cat = puedeParte(acc.partes, "cat");
  if (!p || (!cat && !p.miLista)) notFound();
  return <PanelDeTurnos es={lang === "es"} p={p} cat={cat} />;
}
