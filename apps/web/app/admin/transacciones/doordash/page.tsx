import { requerir } from "@/lib/admin";
import { ciudadesDrive, leerEstadoVivo, leerTabLibro, libroDrive, operacionVivoDrive } from "@/lib/drive-admin";
import { diaConciliacion, vistaConciliacion } from "@/lib/drive-conciliacion";
import { DriveConciliacion, DriveLibro, DriveVivo } from "../../DriveAdmin";

/* 9dd-8 · Super Admin › Transacciones › DoorDash: la operación en vivo (pedidos con Drive por estado, con «Cancelar en DoorDash» y «Volver a pedir Dasher») y el
   dinero (libro, recobros, créditos y lo que está en soporte). Ver: «Transacciones › ver»; cancelar y volver a pedir, «Transacciones › aprobar» (lo vuelve a exigir
   la puerta de lib/drive-staff.ts). Filtros y cursor en la URL. */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("tx", "ver");
  const sp = await searchParams, ciudades = await ciudadesDrive(s);
  const ciudad = ciudades.find((c) => c.id === sp.ciudad)?.id ?? null, despues = sp.despues ?? null;
  if (sp.tab === "conciliacion") {
    // 9dd-9 · la conciliación diaria contra el reporte de DoorDash: la lista de días y, con «dia» y «dc», ese día con sus diferencias.
    const v = await vistaConciliacion(s, { ciudad, despues });
    if (!v) return <p>—</p>;
    const dia = sp.dia && sp.dc ? await diaConciliacion(s, sp.dia, sp.dc, despues) : null;
    return <DriveConciliacion ciudades={ciudades} ciudad={ciudad} v={v} dia={dia} />;
  }
  if (sp.tab === "libro" || sp.tab === "recobros" || sp.tab === "creditos" || sp.tab === "soporte") {
    const tab = leerTabLibro(sp.tab), d = await libroDrive(s, { ciudad, tab, despues });
    if (!d) return <p>—</p>;
    return <DriveLibro ciudades={ciudades} ciudad={ciudad} tab={tab} d={d} puedeDinero={s.puede("tx", "aprobar")} />;
  }
  const estado = leerEstadoVivo(sp.estado), d = await operacionVivoDrive(s, { ciudad, estado, despues });
  if (!d) return <p>—</p>;
  return <DriveVivo ciudades={ciudades} ciudad={ciudad} estado={estado} d={d} />;
}
