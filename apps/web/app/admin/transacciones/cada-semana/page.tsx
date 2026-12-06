import { requerir } from "@/lib/admin";
import { listaCadaSemana, nombresCiudades } from "@/lib/admin-reparto-9w";
import { CadaSemanaLista } from "../../Reparto9w";

/* 9w-12l2 · ADM-TX › Envíos y Mandao › «Cada semana»: los Mandaos repetidos de las ciudades del rol (cursor para «Ver más»); pausar o terminar con motivo. */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("tx", "ver");
  const sp = await searchParams, estado = ["active", "paused", "ended"].includes(sp.estado ?? "") ? sp.estado! : null, antes = /^\d{1,18}$/.test(sp.antes ?? "") ? sp.antes! : null;
  const [l, ciu] = await Promise.all([listaCadaSemana(s, estado, antes), nombresCiudades()]);
  return <CadaSemanaLista ciu={ciu} filas={l.filas} mas={l.mas} estado={estado} antes={antes} puede={s.puede("tx", "aprobar")} />;
}
