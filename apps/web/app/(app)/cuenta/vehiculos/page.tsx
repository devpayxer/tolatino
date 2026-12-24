import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { mios } from "@/lib/vehiculos";
import { retirosMios } from "@/lib/vehiculos-retiros";
import { yoMarco } from "../yo";
import { Vehiculos } from "./Vehiculos";
import { titulo } from "@/lib/titulo";

export const generateMetadata = titulo("Mis vehículos · To'Latino", "My vehicles · To'Latino");
export const dynamic = "force-dynamic";

/* USR-VEHICULOS (Mi cuenta › Mis vehículos; mandato D de Auto, D-2): tarjetas, agregar, editar, quitar, predeterminado, millaje con un toque y cuántos
   retiros hay para su modelo y año. Todo con el user_id de la sesión (lib/vehiculos.ts). */
export default async function Page() {
  const u = await yo();
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/cuenta/vehiculos")}`);
  const es = (await idioma()) === "es";
  const L = await mios(u.id);
  const [R, me] = await Promise.all([retirosMios(L).catch(() => ({ cargados: false, porCarro: {} })), yoMarco(u, es)]);
  const retiros: Record<string, number> = {};
  for (const [k, x] of Object.entries(R.porCarro)) retiros[k] = x.length;
  return <Vehiculos es={es} yo={me} vehs={L} retiros={retiros} />;
}
