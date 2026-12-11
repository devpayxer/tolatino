import { requerir } from "@/lib/admin";
import { ciudadesDrive, leerEstadoVivo, leerTabLibro, libroDrive, operacionVivoDrive } from "@/lib/drive-admin";
import { DriveLibro, DriveVivo } from "../../DriveAdmin";

/* 9dd-8 · Super Admin › Transacciones › DoorDash: la operación en vivo (pedidos con Drive por estado, con «Cancelar en DoorDash» y «Volver a pedir Dasher») y el
   dinero (libro, recobros, créditos y lo que está en soporte). Ver: «Transacciones › ver»; cancelar y volver a pedir, «Transacciones › aprobar» (lo vuelve a exigir
   la puerta de lib/drive-staff.ts). Filtros y cursor en la URL. */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("tx", "ver");
  const sp = await searchParams, ciudades = await ciudadesDrive(s);
  const ciudad = ciudades.find((c) => c.id === sp.ciudad)?.id ?? null, despues = sp.despues ?? null;
  if (sp.tab === "libro" || sp.tab === "recobros" || sp.tab === "creditos" || sp.tab === "soporte") {
    const tab = leerTabLibro(sp.tab), d = await libroDrive(s, { ciudad, tab, despues });
    if (!d) return <p>—</p>;
    return <DriveLibro ciudades={ciudades} ciudad={ciudad} tab={tab} d={d} puedeDinero={s.puede("tx", "aprobar")} />;
  }
  const estado = leerEstadoVivo(sp.estado), d = await operacionVivoDrive(s, { ciudad, estado, despues });
  if (!d) return <p>—</p>;
  return <DriveVivo ciudades={ciudades} ciudad={ciudad} estado={estado} d={d} />;
}
