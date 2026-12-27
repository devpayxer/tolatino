import { redirect } from "next/navigation";
import { cuentaDetenida, yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misPuertas } from "@/lib/puerta";
import { valor } from "@/lib/config";
import { Inicio } from "./Inicio";
import { PuertaCerrada } from "./Puerta";

export const dynamic = "force-dynamic";

/* /puerta · CHK-ONB: entrar con su cuenta → sus puertas de hoy y las próximas (como portero o como miembro del negocio con «evt») → elegir →
   nombre de la puerta → abrir. Sin equipo: el código que le dio el negocio (hueco #2, como el Repartidor). Compuesta con el sistema. */
export default async function Page() {
  const [u, lang] = await Promise.all([yo(), idioma()]);
  if (!u && (await cuentaDetenida())) return <PuertaCerrada es={lang === "es"} cuenta />; // S-129
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/puerta")}`);
  const [m, ventanaH, L] = await Promise.all([misPuertas(u.id), valor("puerta_ventana_h"), import("@/lib/puerta-aparatos")]);
  // S-67 · El dueño que perdió su único teléfono: ¿tiene una llave de acceso de antes?
  const ap = await L.aparatoDeAhora(), aparatos = await Promise.all(m.aparatos.map(async (x) => ({ ...x, llave: x.dueno && x.estado === "espera" && (await L.puedeConLlave(u, x.negocio, ap)) })));
  return <Inicio es={lang === "es"} nombre={u.first_name} tel={u.phone} puertas={m.puertas} abiertas={m.abiertas} equipos={m.equipos} aparatos={aparatos} ventanaH={ventanaH} />;
}
