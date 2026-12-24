import { notFound, redirect } from "next/navigation";
import { accesoPanel } from "@/lib/panel";
import { idioma } from "@/lib/idioma";
import { yo } from "@/lib/cuenta";
import { misArchivos } from "@/lib/datos/exportar";
import { valor } from "@/lib/config";
import { hayLlaveParaConfirmar } from "@/lib/llaves/llaves";
import { Exportar } from "./Exportar";
import { titulo } from "@/lib/titulo";

import { zonaDeNegocio } from "@/lib/zona-servidor";

export const generateMetadata = titulo("Exportar los datos del negocio · To'Latino", "Export business data · To'Latino");
export const dynamic = "force-dynamic";

/* 9d · DASH-EXPORTAR · Panel › Más › Exportar los datos del negocio: lo que el panel ya muestra, en un ZIP (solo el dueño lo pide y lo baja). */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await yo();
  if (!me) redirect(`/entrar?volver=${encodeURIComponent(`/panel/${id}/exportar`)}`);
  const acc = await accesoPanel(id);
  if (!acc) notFound();
  const lang = await idioma();
  const [archivos, dias, llave] = acc.kind === "owner" ? await Promise.all([misArchivos(me.id, acc.negocio.id), valor("export_cada_dias"), hayLlaveParaConfirmar(me.id)]) : [[], 7, false];
  return <Exportar es={lang === "es"} tz={await zonaDeNegocio(acc.negocio.id)} negocio={{ id: acc.negocio.id, name: acc.negocio.name }} dueno={acc.kind === "owner"} tel={me.phone} archivos={archivos} dias={dias}
    pruebas={process.env.TOLATINO_SMS_MODO === "pruebas"} llave={llave} />;
}
