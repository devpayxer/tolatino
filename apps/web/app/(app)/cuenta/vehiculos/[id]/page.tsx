import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { esId, historial, mio, servicios, solicitudesDe } from "@/lib/vehiculos";
import { retirosMios } from "@/lib/vehiculos-retiros";
import { recordatoriosDe } from "@/lib/recordatorios-veh";
import { yoMarco } from "../../yo";
import { Historial } from "./Historial";
import { titulo } from "@/lib/titulo";

export const generateMetadata = titulo("Historial del vehículo · To'Latino", "Vehicle history · To'Latino");
export const dynamic = "force-dynamic";

/* USR-VEHICULO (Mi cuenta › Mis vehículos › un vehículo; mandato D de Auto, D-2): sus citas por cursor (con millaje de entrada, garantía, lo aprobado
   y lo recomendado pendiente), «Lo hice yo», lo que pidió para él y los retiros para su modelo y año. Un vehículo de otra persona no existe (404). */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, u] = await Promise.all([params, yo()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent(`/cuenta/vehiculos/${esId(id) ? id : ""}`)}`);
  const v = await mio(u.id, id);
  if (!v) notFound();
  const es = (await idioma()) === "es";
  const [H, S, P, R, me, RC] = await Promise.all([historial(u.id, v.id), servicios(u.id, v.id), solicitudesDe(u.id, v.id),
    retirosMios([v]).catch(() => ({ cargados: false, porCarro: {} as Record<string, never[]> })), yoMarco(u, es), recordatoriosDe(u.id, v.id)]);
  if (!H || !S || !P || !RC) notFound();
  return <Historial es={es} yo={me} v={v} hist={H} serv={S} sols={P} retiros={R.porCarro[v.id] ?? []} cruza={v.make !== "otra"} recs={RC} />;
}
