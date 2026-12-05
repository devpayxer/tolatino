import { notFound } from "next/navigation";
import { requerir } from "@/lib/admin";
import { expedienteDisputa } from "@/lib/admin-disputas";
import { ExpedienteDisputa } from "../../../Reparto9w";

/* 9w-12i4 · ADM-TX › Disputas › el expediente del tramo (plan §3.7): cotización, pasos con hora, fotos y lo aceptado. Solo lectura; «Transacciones › ver». */
export const dynamic = "force-dynamic";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await requerir("tx", "ver");
  const x = await expedienteDisputa(s, (await params).id);
  if (!x) notFound();
  return <ExpedienteDisputa x={x} />;
}
