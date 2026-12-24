import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { apuntes, equiposDe, esId, garantiasVivas, historialCasa, hoyDe, miCasa, tiposEquipo } from "@/lib/mi-casa";
import { recordatoriosCasa } from "@/lib/recordatorios-casa";
import { yoMarco } from "../../yo";
import { Casa } from "./Casa";

export const metadata: Metadata = { title: "Mi casa · To'Latino" };
export const dynamic = "force-dynamic";

/* USR-CASA (Hogar H-7): recordatorios, equipos, garantías vivas, historial con sus recibos y «Lo hice yo». La casa de otra persona no existe (404). */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, u] = await Promise.all([params, yo()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent(`/cuenta/casas/${esId(id) ? id : ""}`)}`);
  const c = await miCasa(u.id, id);
  if (!c) notFound();
  const es = (await idioma()) === "es";
  const [T, E, R, G, H, S, me, hoy] = await Promise.all([tiposEquipo(), equiposDe(u.id, c.id), recordatoriosCasa(u.id, c.id), garantiasVivas(u.id, c.id), historialCasa(u.id, c.id), apuntes(u.id, c.id), yoMarco(u, es), hoyDe(u.id)]);
  if (!H || !S) notFound();
  return <Casa es={es} hoy={hoy} yo={me} c={c} tipos={T} equipos={E} recs={R} gars={G} hist={H} serv={S} />;
}
