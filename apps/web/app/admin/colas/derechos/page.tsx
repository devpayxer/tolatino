import { notFound } from "next/navigation";
import { conBusqueda } from "@/lib/busqueda";
import { requerir } from "@/lib/admin";
import { colasVisibles } from "@/lib/admin-colas";
import { avisosAceptados } from "@/lib/derechos";
import { DerechosAdmin } from "../../DerechosAdmin";

/* 24 dic (carril Confianza, pieza 2) · Colas › Derechos de autor: dar de alta un aviso que llegó por carta o correo, y los aceptados (levantar o cerrar). */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ n?: string; b?: string; despues?: string }> }) {
  const s = await requerir("colas", "ver"), sp = conBusqueda("/admin/colas/derechos", await searchParams, s.id, "n");
  if (!colasVisibles(s).includes("dmca")) notFound();
  const l = await avisosAceptados(s, sp.n ?? null, sp.despues ?? null);
  return <DerechosAdmin filas={l.filas} mas={l.mas} puede={s.puede("colas", "aprobar")} n={sp.n ?? ""} />;
}
