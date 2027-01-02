import { notFound, redirect } from "next/navigation";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { valor } from "@/lib/config";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { oficiosPublico } from "@/lib/oficios-publico";
import { abiertaPara, candidatosPq, conNota, clasesPedir, mismaClase } from "@/lib/solicitudes";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import { admitePq, TR_DIAS } from "@/lib/solicitudes-comun";
import { misDirecciones } from "@/lib/direcciones";
import { dirsCarro } from "@/lib/lugar-auto";
import { db } from "@/lib/db";
import { askServicio } from "@/lib/catalogo-sub";
import { Presupuestos } from "./Presupuestos";
import { PresupuestosAuto } from "./PresupuestosAuto";
import { titulo } from "@/lib/titulo";
import { zonaDeNegocio } from "@/lib/zona-servidor";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Pedir presupuesto · To'Latino", "Request an estimate · To'Latino");

/* APP-NEG-HOGAR-PRESUPUESTOS: llega desde la hoja de un servicio «presupuesto» (?s=servicio). Ver no pide cuenta; mandar sí. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string }> }) {
  const [{ id }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  const op = await oficiosPublico(id, u?.id ?? null);
  if (!op) notFound();
  const s = op.servicios.find((x) => x.id === sp.s);
  if (!op.can || op.cotOff || !s || !admitePq(op.rubro, s.k, { cta: s.cta })) redirect(`/n/${id}?tab=svc`);
  const limpio = await clienteLimpio();
  // La app nueva: la que ya tiene abierta para lo mismo y, en Auto, las clases de «Pedir un precio» con su dibujo.
  const ya = limpio ? await abiertaPara(u?.id ?? null, id, s.id) : null, DIB = { a3: "i-ac-taller", pz: "i-ac-piezas", gom: "i-ac-llantas", tras: "i-truck", flota: "i-ac-domicilio" } as const;
  const iguales = limpio && op.rubro === "auto" ? await mismaClase(id, s.id) : [];
  const clases = limpio && op.rubro === "auto" ? (await clasesPedir(id, s.id)).map((x) => ({ k: x.clase, dib: <DibujoCliente k={DIB[x.clase]} n={34} />, ir: `/n/${x.negocio}/${x.clase === "pz" || x.clase === "gom" ? "pieza" : "presupuestos"}?s=${x.svc}` })) : [];
  // C-2a · Auto: cotizar un trabajo a hasta N talleres (sol_pq_n, nunca más de 3). Con el interruptor apagado no hay lista y la pantalla lo dice; el servidor vuelve a decidir al enviar.
  if (op.rubro === "auto") {
    const [cands, pide, maxN] = await Promise.all([candidatosPq(u?.id ?? null, id, s.id).then((L) => (limpio ? conNota(L) : L)), askServicio(id, s.id), valor("sol_pq_n")]);
    // C-2b · Traslado: dos lugares («dónde está tu carro», las direcciones guardadas sin su punto) y la fecha de hoy a TR_DIAS días (hora de la ciudad). El servidor vuelve a decidir todo al enviar.
    const traslado = pide?.ask.pq === "traslado", dirs = traslado && u ? await dirsCarro(db(), u.id, id, await misDirecciones(u.id)) : [];
    const tz = await zonaDeNegocio(id), dia = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: tz }), hoy = new Date();
    const fechas = traslado ? { desde: dia(hoy), hasta: dia(new Date(hoy.getTime() + TR_DIAS * 864e5)) } : null;
    return <PresupuestosAuto key={s.id} ya={ya} clases={clases} iguales={iguales} op={op} svcId={s.id} cands={cands} es={lang === "es"} yo={!!u} plazoH={await valor("sol_pq_h")} maxN={Math.max(1, Math.min(3, maxN))} pide={pide} apagado={op.solOff.pq} limpio={limpio} dirs={dirs} fechas={fechas} />;
  }
  // H-2 · Hogar: lo mismo, con su tope (sol_hg_n), su interruptor y lo que pide el perfil de la subcategoría (fotos, preguntas, seguro).
  const [cands, pide, maxN, plazoH] = await Promise.all([candidatosPq(u?.id ?? null, id, s.id).then((L) => (limpio ? conNota(L) : L)), askServicio(id, s.id), valor("sol_hg_n"), valor("sol_pq_h")]);
  return <Presupuestos ya={ya} op={op} svcId={s.id} cands={cands} es={lang === "es"} yo={!!u} plazoH={plazoH} maxN={Math.max(1, Math.min(3, maxN))} pide={pide} apagado={op.solOff.pq} limpio={limpio} />;
}
