import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { mios, historial, servicios, solicitudesDe } from "@/lib/vehiculos";
import type { Retiro } from "@/lib/retiros";
import { recordatoriosDe } from "@/lib/recordatorios-veh";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { IconoCliente } from "@tolatino/ui/limpio-iconos";
import { retirosMios } from "@/lib/vehiculos-retiros";
import { yoMarco } from "../yo";
import { Vehiculos } from "./Vehiculos";
import { titulo } from "@/lib/titulo";

export const generateMetadata = titulo("Mis vehículos · To'Latino", "My vehicles · To'Latino");
export const dynamic = "force-dynamic";

/* USR-VEHICULOS (Mi cuenta › Mis vehículos; mandato D de Auto, D-2): tarjetas, agregar, editar, quitar, predeterminado, millaje con un toque y cuántos
   retiros hay para su modelo y año. Todo con el user_id de la sesión (lib/vehiculos.ts). */
export default async function Page({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const u = await yo();
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/cuenta/vehiculos")}`);
  const es = (await idioma()) === "es";
  const L = await mios(u.id);
  const [R, me] = await Promise.all([retirosMios(L).catch(() => ({ cargados: false, porCarro: {} })), yoMarco(u, es)]);
  const retiros: Record<string, number> = {};
  for (const [k, x] of Object.entries(R.porCarro)) retiros[k] = x.length;
  if (await clienteLimpio()) { // el dibujo nuevo junta la lista y el vehículo que se está viendo
    const sp = await searchParams, v = L.find((x) => x.id === sp.v) ?? L.find((x) => x.def) ?? L[0];
    const [H, S, P, RC] = v ? await Promise.all([historial(u.id, v.id), servicios(u.id, v.id), solicitudesDe(u.id, v.id), recordatoriosDe(u.id, v.id)]) : [null, null, null, null];
    return <Vehiculos es={es} yo={me} vehs={L} retiros={retiros} dib={<IconoCliente k="autos" n={64} />} det={v && H && S && P && RC ? { v, hist: H, serv: S, sols: P, retiros: (R.porCarro as Record<string, Retiro[]>)[v.id] ?? [], cruza: v.make !== "otra", recs: RC } : null} />;
  }
  return <Vehiculos es={es} yo={me} vehs={L} retiros={retiros} />;
}
