import { redirect } from "next/navigation";
import { requerir } from "@/lib/admin";
import { idioma } from "@/lib/idioma";
import { accionesNegocio, puertaAdmin } from "@/lib/puerta-admin";
import { FILTROS_HIST, historial } from "@/lib/puerta-flujo";
import { PuertaAuditoria } from "../../../PuertaAuditoria";

/* 9a-adm · Super Admin › Eventos y boletos › Modo puerta › Auditoría de una fecha (solo lectura): ?fecha= (obligatoria) · ?res=entradas|salidas|rechazados|repetidos|no_entraron|manual|offline · ?puerta= · ?antes = cursor.
   Permiso evt:ver (exportar: evt:exportar, en la acción). La fecha se busca con las ciudades del equipo ANTES de leer nada; el historial es el de lib/puerta-flujo.ts, por cursor. */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("evt", "ver");
  const sp = await searchParams, f = typeof sp.fecha === "string" && /^\d{1,18}$/.test(sp.fecha) ? sp.fecha : null;
  if (!f) redirect("/admin/eventos/puerta");
  const d = await puertaAdmin(s, f);
  if (!d) redirect("/admin/eventos/puerta");
  const res = (FILTROS_HIST as readonly string[]).includes(String(sp.res)) ? String(sp.res) : null;
  const puerta = typeof sp.puerta === "string" && sp.puerta.length <= 30 ? sp.puerta : null;
  const antes = typeof sp.antes === "string" && /^\d{10,17}\|[0-9a-f-]{36}$/i.test(sp.antes) ? sp.antes : null;
  const es = (await idioma()) !== "en";
  const [h, acc] = await Promise.all([historial({ negocio: d.nid }, f, d.evento, { res, puerta, antes }, es), accionesNegocio(s, f)]);
  return <PuertaAuditoria d={d} hist={h.filas} siguiente={h.siguiente} conteo={h.conteo} res={res} puerta={puerta} acciones={acc} puede={{ exportar: s.puede("evt", "exportar") }} />;
}
