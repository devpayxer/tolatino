import { notFound } from "next/navigation";
import { requerir } from "@/lib/admin";
import { colasVisibles } from "@/lib/admin-colas";
import { avisosAceptados } from "@/lib/derechos";
import { DerechosAdmin } from "../../DerechosAdmin";

/* 24 dic (carril Confianza, pieza 2) · Colas › Derechos de autor: dar de alta un aviso que llegó por carta o correo, y los aceptados (levantar o cerrar). */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ n?: string; despues?: string }> }) {
  const s = await requerir("colas", "ver"), sp = await searchParams;
  if (!colasVisibles(s).includes("dmca")) notFound();
  const l = await avisosAceptados(s.cities, sp.n ?? null, sp.despues ?? null);
  return <DerechosAdmin filas={l.filas} mas={l.mas} puede={s.puede("colas", "aprobar")} n={sp.n ?? ""} />;
}
