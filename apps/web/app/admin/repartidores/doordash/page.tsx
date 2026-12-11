import { requerir } from "@/lib/admin";
import { ciudadesDrive, vistaDriveCiudad } from "@/lib/drive-admin";
import { DriveCiudad } from "../../DriveAdmin";

/* 9dd-8 · Super Admin › Repartidores › DoorDash: los límites de cada ciudad (versionados, con motivo), la conexión con «Probar», «DoorDash para cocinas de casa» y los
   negocios en pausa. Ver: «Planes › ver»; lo que cambia lo vuelve a exigir cada acción. La ciudad sale de la URL; sin ella, la primera abierta que el rol ve. */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("plan", "ver");
  const sp = await searchParams, ciudades = await ciudadesDrive(s);
  const elegida = ciudades.find((c) => c.id === sp.ciudad) ?? ciudades.find((c) => c.abierta) ?? ciudades[0];
  const v = elegida ? await vistaDriveCiudad(s, elegida.id) : null;
  if (!elegida || !v) return <p>—</p>;
  return <DriveCiudad ciudades={ciudades} v={v} />;
}
