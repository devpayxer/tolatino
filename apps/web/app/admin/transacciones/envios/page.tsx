import { requerir } from "@/lib/admin";
import { listaEnvios, nombresCiudades } from "@/lib/admin-reparto-9w";
import { EnviosLista } from "../../Reparto9w";

/* 9w-9b · ADM-TX › Envíos y Mandao: la lista (número en la URL, cursor para «Ver más»); cada fila abre su detalle. Solo las ciudades del rol. */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("tx", "ver");
  const sp = await searchParams, q = (sp.q ?? "").trim().slice(0, 24), antes = /^\d{1,18}$/.test(sp.antes ?? "") ? sp.antes! : null;
  const [l, ciu] = await Promise.all([listaEnvios(s, q || null, antes), nombresCiudades()]);
  return <EnviosLista ciu={ciu} filas={l.filas} mas={l.mas} q={q} antes={antes} />;
}
