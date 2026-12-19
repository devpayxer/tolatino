import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { valor } from "@/lib/config";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { oficiosPublico } from "@/lib/oficios-publico";
import { candidatosPq } from "@/lib/solicitudes";
import { admitePq } from "@/lib/solicitudes-comun";
import { askServicio } from "@/lib/catalogo-sub";
import { Presupuestos } from "./Presupuestos";
import { PresupuestosAuto } from "./PresupuestosAuto";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Presupuesto a hasta 3 · To'Latino" };

/* APP-NEG-HOGAR-PRESUPUESTOS: llega desde la hoja de un servicio «presupuesto» (?s=servicio). Ver no pide cuenta; mandar sí. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string }> }) {
  const [{ id }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  const op = await oficiosPublico(id, u?.id ?? null);
  if (!op) notFound();
  const s = op.servicios.find((x) => x.id === sp.s);
  if (!op.can || op.cotOff || !s || !admitePq(op.rubro, s.k, { cta: s.cta })) redirect(`/n/${id}?tab=svc`);
  // C-2a · Auto: cotizar un trabajo a hasta N talleres (sol_pq_n, nunca más de 3). Con el interruptor apagado no hay lista y la pantalla lo dice; el servidor vuelve a decidir al enviar.
  if (op.rubro === "auto") {
    const [cands, pide, maxN] = await Promise.all([candidatosPq(u?.id ?? null, id, s.id), askServicio(id, s.id), valor("sol_pq_n")]);
    return <PresupuestosAuto op={op} svcId={s.id} cands={cands} es={lang === "es"} yo={!!u} plazoH={await valor("sol_pq_h")} maxN={Math.max(1, Math.min(3, maxN))} pide={pide} apagado={op.solOff.pq} />;
  }
  const cands = await candidatosPq(u?.id ?? null, id, s.id);
  return <Presupuestos op={op} svcId={s.id} cands={cands} es={lang === "es"} yo={!!u} plazoH={await valor("sol_pq_h")} />;
}
