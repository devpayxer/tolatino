import { conBusqueda } from "@/lib/busqueda";
import { requerir } from "@/lib/admin";
import { conteoCodigosBloqueados, conteoEnvios, leerFiltroEnvios, listaEnvios, nombreDelFiltro, nombresCiudades } from "@/lib/admin-reparto-9w";
import { EnviosLista } from "../../Reparto9w";

/* 9w-9b · ADM-TX › Envíos y Mandao: la lista (número en la URL, cursor para «Ver más»); cada fila abre su detalle. Solo las ciudades del rol.
   9w-12r2 · También por repartidor (?repartidor=<id de la persona>, el del 360°).
   9w-12q2 · Filtros por la URL: estado del tramo («Nadie lo tomó» incluido), servicio, ciudad (solo las del rol) y negocio. */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("tx", "ver");
  const sp = conBusqueda("/admin/transacciones/envios", await searchParams, s.id), q = (sp.q ?? "").trim().slice(0, 24), antes = /^\d{1,18}$/.test(sp.antes ?? "") ? sp.antes! : null, f = leerFiltroEnvios(sp);
  // COD (QA de Mandao) · Cuántos envíos tienen ahora el código de entrega bloqueado (el chip «Código bloqueado» los junta).
  const [l, ciu, cuenta, quien, codigo] = await Promise.all([listaEnvios(s, q || null, antes, f), nombresCiudades(), conteoEnvios(s), f.repartidor ? nombreDelFiltro(s, f.repartidor) : null, conteoCodigosBloqueados(s)]);
  return <EnviosLista ciu={ciu} filas={l.filas} mas={l.mas} q={q} antes={antes} f={f} quien={quien} cuenta={{ ...cuenta, codigo }} ciudades={s.cities.length ? s.cities : Object.keys(ciu).sort()} />;
}
