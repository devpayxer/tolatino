"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { entradaLugar } from "@/lib/lugar-auto";
import { pedirEm, type EmIn } from "@/lib/solicitudes";

/* Pedir ayuda de emergencia: a todos los Pro 24/7 que hacen ese trabajo y llegan a tu casa (Hogar) o a donde está tu carro (Auto, con el lugar,
   el vehículo y el destino del remolque). No se cobra nada al pedir. El servidor valida cada campo (lib/solicitudes.ts pedirEm). */
type Bi = { es: string; en: string };
export async function pedirEmergencia(f: EmIn): Promise<{ ok: true; numero: string } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  const x = (f && typeof f === "object" ? f : {}) as Partial<EmIn>;
  return pedirEm(u.id, { ek: String(x.ek ?? ""), nota: typeof x.nota === "string" ? x.nota : "", acceso: typeof x.acceso === "string" ? x.acceso : "", cuando: String(x.cuando ?? ""),
    fotos: Array.isArray(x.fotos) ? x.fotos.map(String) : [], clave: String(x.clave ?? ""), lugar: entradaLugar(x.lugar), veh: typeof x.veh === "string" ? x.veh : null, dest: typeof x.dest === "string" ? x.dest : null });
}
