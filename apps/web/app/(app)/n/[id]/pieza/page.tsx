import { clienteLimpio } from "@/lib/cliente-limpio";
import { notFound, redirect } from "next/navigation";
import { valor } from "@/lib/config";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { oficiosPublico } from "@/lib/oficios-publico";
import { askServicio } from "@/lib/catalogo-sub";
import { candidatosPz } from "@/lib/solicitudes";
import { admiteLlanta, admitePz } from "@/lib/solicitudes-comun";
import { Pieza } from "./Pieza";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Preguntar por una pieza · To'Latino", "Ask about a part · To'Latino");

/* C-2a · «Preguntar por una pieza»: llega desde la hoja de un servicio de piezas (?s=servicio). Ver no pide cuenta; mandar sí. Sin interruptor
   (sol_pz) la pantalla lo dice y no ofrece negocios; el servidor vuelve a decidir al enviar. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string }> }) {
  const [{ id }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  const op = await oficiosPublico(id, u?.id ?? null);
  if (!op) notFound();
  const s = op.servicios.find((x) => x.id === sp.s);
  if (!op.can || op.cotOff || op.rubro !== "auto" || !s || !(admitePz({ cta: s.cta }) || admiteLlanta(s.a))) redirect(`/n/${id}?tab=svc`);
  const [cands, pide, maxN, plazoH, valeH] = await Promise.all([op.solOff.pz ? Promise.resolve([]) : candidatosPz(u?.id ?? null, id, s.id), askServicio(id, s.id), valor("sol_pq_n"), valor("sol_pz_h"), valor("sol_pz_vale_h")]);
  return <Pieza op={op} svcId={s.id} cands={cands} es={lang === "es"} yo={!!u} maxN={Math.max(1, Math.min(3, maxN))} pide={pide} plazoH={plazoH} valeH={valeH} apagado={op.solOff.pz} limpio={await clienteLimpio()} />;
}
