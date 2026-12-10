import { requerir } from "@/lib/admin";
import { equipoPuerta, extraIncidencia, notasDeIncidencias, resumenIncidencias } from "@/lib/puerta-admin";
import { colaIncidencias, incidenciaAdmin } from "@/lib/puerta-flujo";
import { PuertaIncidencias } from "../../../PuertaIncidencias";

/* 9a-adm · Super Admin › Eventos y boletos › Incidencias de puerta: ?estado=nueva|en_revision|esperando_negocio|resuelta (sin él, las abiertas) · ?antes = cursor · ?id = una incidencia.
   Permiso evt:ver; las ciudades del equipo (y la del selector del encabezado). La cola es por plazo y por cursor (lib/puerta-flujo.ts). */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("evt", "ver");
  const sp = await searchParams;
  const estado = ["nueva", "en_revision", "esperando_negocio", "resuelta"].includes(String(sp.estado)) ? String(sp.estado) : null;
  const id = typeof sp.id === "string" && /^\d{1,18}$/.test(sp.id) ? sp.id : null;
  const antes = typeof sp.antes === "string" && /^\d{13,17}\|\d{1,18}$/.test(sp.antes) ? sp.antes : null;
  const cola0 = await colaIncidencias(s, estado, antes);
  const [cola, notas, res, det, extra, eq] = await Promise.all([Promise.resolve(cola0), notasDeIncidencias(cola0.filas.map((x) => x.id)), resumenIncidencias(s), id ? incidenciaAdmin(s, id) : Promise.resolve(null),
    id ? extraIncidencia(s, id) : Promise.resolve(null), id && s.puede("evt", "aprobar") ? equipoPuerta(s, id) : Promise.resolve([])]);
  return <PuertaIncidencias filas={cola.filas} siguiente={cola.siguiente} notas={notas} estado={estado} res={res} detalle={det} extra={extra} equipo={eq} yo={s.id} puede={{ aprobar: s.puede("evt", "aprobar") }} id={id} hayDetalle={!!id} />;
}
