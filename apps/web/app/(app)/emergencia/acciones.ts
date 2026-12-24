"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { db } from "@/lib/db";
import { entradaLugar, lugarDe, type EntradaLugar } from "@/lib/lugar-auto";
import { vistoEm, type PrecioCambio } from "@/lib/urgencia-ronda";
import { EMER_AUTO, candidatosEm, paraLlamarEm, pedirEm, rubroEm, type EmIn, type ParaLlamar } from "@/lib/solicitudes";

/* Pedir ayuda de emergencia: a todos los Pro 24/7 que hacen ese trabajo y llegan a tu casa (Hogar) o a donde está tu carro (Auto, con el lugar,
   el vehículo y el destino del remolque). No se cobra nada al pedir. Si la salida subió desde que la persona la vio, no se manda: vuelve `precio` con el rango de ahora. El servidor valida cada campo (lib/solicitudes.ts pedirEm). */
type Bi = { es: string; en: string };
export async function pedirEmergencia(f: EmIn): Promise<{ ok: true; numero: string } | { ok: false; msg: Bi; llamar?: ParaLlamar[]; precio?: PrecioCambio }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  const x = (f && typeof f === "object" ? f : {}) as Partial<EmIn>;
  const ek = String(x.ek ?? ""), lugar = entradaLugar(x.lugar);
  const r = await pedirEm(u.id, { ek, nota: typeof x.nota === "string" ? x.nota : "", acceso: typeof x.acceso === "string" ? x.acceso : "",
    fotos: Array.isArray(x.fotos) ? x.fotos.map(String) : [], resp: Array.isArray(x.resp) ? x.resp.slice(0, 3).map(String) : [], clave: String(x.clave ?? ""), lugar, veh: typeof x.veh === "string" ? x.veh : null, dest: typeof x.dest === "string" ? x.dest : null, visto: vistoEm(x.visto) });
  if (r.ok || !r.directo) return r;
  // H-1b · No salió (nadie Pro llega o el tope del día): a quién llamar, con el mismo lugar que se pidió.
  return { ok: false, msg: r.msg, llamar: await llamarA(u.id, ek, lugar) };
}

/* H-1b · «LLAMA DIRECTO» desde la casa de la persona o, en Auto, desde donde está el carro. */
async function llamarA(userId: string, ek: string, lugar: EntradaLugar | null): Promise<ParaLlamar[]> {
  if (rubroEm(ek) !== "auto") return paraLlamarEm(userId, ek);
  const l = lugar ? await lugarDe(db(), userId, lugar) : null;
  return l?.ok ? paraLlamarEm(userId, ek, l.lugar) : [];
}
/* Auto: la pantalla la pide cuando ningún Pro llega para lo que eligió. Solo con cuenta. */
export async function llamarDirecto(ek: unknown, lugar: unknown): Promise<ParaLlamar[]> {
  if (!(await mismoOrigen())) return [];
  const u = await yo();
  return u ? llamarA(u.id, String(ek ?? ""), entradaLugar(lugar)) : [];
}

/* Auto · cuántos pueden ir y entre qué precios de salida, según dónde está el carro. Por tipo, SOLO { ek, n, lo, hi }: nunca nombres, ids ni ubicaciones de
   negocios (el servidor decide quién; la pantalla solo cuenta). Sin cuenta o con un lugar que no sirve, no hay respuesta. */
export type AlcanceEm = { ek: string; n: number; lo: number; hi: number };
export async function alcanceEmergencia(lugar: unknown): Promise<{ ok: true; por: AlcanceEm[] } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  const entrada = entradaLugar(lugar);
  if (!entrada) return { ok: false, msg: { es: "Dinos dónde está tu carro.", en: "Tell us where your car is." } };
  const l = await lugarDe(db(), u.id, entrada);
  if (!l.ok) return { ok: false, msg: l.msg };
  const por = await Promise.all(Object.keys(EMER_AUTO).map(async (ek) => {
    const P = (await candidatosEm(u.id, ek, l.lugar)).map((x) => x.salida);
    return { ek, n: P.length, lo: P.length ? Math.min(...P) : 0, hi: P.length ? Math.max(...P) : 0 };
  }));
  return { ok: true, por };
}
