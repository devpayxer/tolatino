import { requerir } from "@/lib/admin";
import { equipoPuerta, resumenIncidencias } from "@/lib/puerta-admin";
import { colaIncidencias, incidenciaAdmin, TIPOS_COLA } from "@/lib/puerta-flujo";
import { PuertaIncidencias } from "../../../PuertaIncidencias";

/* 9a-adm · Super Admin › Eventos y boletos › Incidencias de puerta: ?estado=nueva|en_revision|esperando_negocio|resuelta (sin él, las abiertas) · ?tipo=seguridad|duplicado|sin_conexion|devolucion|edad · ?antes = cursor · ?id = una incidencia.
   Permiso evt:ver; las ciudades del equipo (y la del selector del encabezado). La cola es por plazo y por cursor (lib/puerta-flujo.ts). */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("evt", "ver");
  const sp = await searchParams;
  const estado = ["nueva", "en_revision", "esperando_negocio", "resuelta"].includes(String(sp.estado)) ? String(sp.estado) : null;
  const tipo = (TIPOS_COLA as readonly string[]).includes(String(sp.tipo)) ? String(sp.tipo) : null;
  const id = typeof sp.id === "string" && /^\d{1,18}$/.test(sp.id) ? sp.id : null;
  const antes = typeof sp.antes === "string" && /^\d{13,17}\|\d{1,18}$/.test(sp.antes) ? sp.antes : null;
  const [cola, res, det, eq] = await Promise.all([colaIncidencias(s, estado, antes, tipo), resumenIncidencias(s), id ? incidenciaAdmin(s, id) : Promise.resolve(null),
    id && s.puede("evt", "aprobar") ? equipoPuerta(s, id) : Promise.resolve([])]);
  return <PuertaIncidencias filas={cola.filas} siguiente={cola.siguiente} estado={estado} tipo={tipo} res={res} detalle={det} equipo={eq} yo={s.id} puede={{ aprobar: s.puede("evt", "aprobar") }} id={id} hayDetalle={!!id} />;
}
