import { notFound } from "next/navigation";
import { requerir } from "@/lib/admin";
import { envioDe, nombresCiudades } from "@/lib/admin-reparto-9w";
import { EnvioDetalle } from "../../../Reparto9w";

/* 9w-9b · ADM-TX › Envíos y Mandao › el detalle de un envío: sus tramos con la búsqueda, lo soltado antes de recoger, los cobros (Devolver) y las llamadas. */
export const dynamic = "force-dynamic";
export default async function Page({ params }: { params: Promise<{ numero: string }> }) {
  const s = await requerir("tx", "ver");
  const { numero } = await params;
  const [e, ciu] = await Promise.all([envioDe(s, decodeURIComponent(numero)), nombresCiudades()]);
  if (!e) notFound();
  return <EnvioDetalle e={e} ciu={ciu} />;
}
