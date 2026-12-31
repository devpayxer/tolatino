import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { oficiosPublico } from "@/lib/oficios-publico";
import { puedePre } from "@/lib/oficios-texto";
import { admitePq } from "@/lib/solicitudes-comun";
import { askServicio } from "@/lib/catalogo-sub";
import { misDirecciones } from "@/lib/direcciones";
import { dirsCarro } from "@/lib/lugar-auto";
import { db } from "@/lib/db";
import { PreEstimado } from "./PreEstimado";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Pre-estimado · To'Latino", "Pre-estimate · To'Latino");

/* APP-NEG-AUTO-PREEST / APP-NEG-HOGAR-PREEST: llega desde la hoja del servicio (?s=servicio). Solo para servicios sin precio
   cerrado (Auto «desde» y «se cotiza»; Hogar visita, por hora y por medida). Ver no pide cuenta; mandar sí. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string }> }) {
  const [{ id }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  const op = await oficiosPublico(id, u?.id ?? null);
  if (!op) notFound();
  const s = op.servicios.find((x) => x.id === sp.s);
  if (!op.can || op.cotOff || !s || !puedePre(op.rubro, s.k)) redirect(`/n/${id}?tab=svc`);
  // B3 · Lo que pide el perfil de la subcategoría de este servicio y las preguntas de su plantilla (null = sin perfil: como hoy).
  // Auto C1 · Servicio a domicilio (lo dice el servicio): la pantalla ofrece las direcciones guardadas, sin su punto (el servidor lo lee al enviar) y
  // sabiendo si quedan en la zona de ESTE negocio (enZona, la misma regla del envío): la que queda fuera se marca y no se elige.
  if (op.sinPunto && s.a?.w === "dom") redirect(`/n/${id}?tab=svc&of=${s.id}`); // va donde está el carro y el negocio todavía no puso su punto
  const pide = await askServicio(id, s.id);
  // 25 dic · Un traslado se cotiza con sus dos lugares y su fecha: «Cotizar» abre el mismo formulario que «Pedir a hasta 3», con este negocio elegido. Con esa función apagada, el de siempre.
  if (op.rubro === "auto" && pide?.ask.pq === "traslado" && !op.solOff.pq && admitePq(op.rubro, s.k, { cta: s.cta })) redirect(`/n/${id}/presupuestos?s=${s.id}`);
  const dom = op.rubro === "auto" && s.a?.w === "dom", dirs = dom && u ? await dirsCarro(db(), u.id, id, await misDirecciones(u.id)) : [];
  return <PreEstimado limpio={await clienteLimpio()} op={op} svcId={s.id} es={lang === "es"} yo={!!u} pide={pide} dom={dom} dirs={dirs} />;
}
