import { notFound } from "next/navigation";
import { requerir } from "@/lib/admin";
import { usuario360 } from "@/lib/admin-usuarios";
import { comunidad360 } from "@/lib/admin-vecinos";
import { monedas360, puntos360 } from "@/lib/admin-gam";
import { U360 } from "../../U360";

/* ADM-USR · 360° de una persona (pantalla completa, como el prototipo por defecto en Usuarios). ?tab= la pestaña. */
const TABS = new Set(["resumen", "act", "din", "seguridad", "confianza", "privacidad", "alc", "comunidad", "soporte", "compa"]);
const SUBS = new Set(["pub", "cm", "seg", "pym", "cup"]);
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; sub?: string; dec?: string; rev?: string }> }) {
  const s = await requerir("usr", "ver");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const u = await usuario360(s, id);
  if (!u) notFound();
  const tab = TABS.has(sp.tab ?? "") ? sp.tab! : "resumen";
  // Comunidad (5c): solo después de usuario360() (permiso y ciudad ya revisados).
  const [com, pts, mon] = tab === "comunidad" ? await Promise.all([comunidad360(s.id, u.id), puntos360(u.id), monedas360(u.id)]) : [null, null, null];
  // 6j · Actividad: boletos, RSVP y entradas (después de usuario360(): permiso y ciudad ya revisados).
  const act = tab === "act" ? await (await import("@/lib/evt-admin")).actividadEventos(u.id) : null;
  // 7b · Soporte: sus casos con To'Latino (quien ve Soporte).
  const sop = s.puede("sop", "ver") ? (tab === "soporte" ? await (await import("@/lib/soporte-equipo")).casosDe(s, { userId: u.id }) : []) : undefined;
  // 7i · El Compa: cifras y sus conversaciones sin texto (quien ve El Compa; el hilo, en la ficha anotada).
  const cpa = s.puede("compa", "ver") ? (tab === "compa" ? await (await import("@/lib/compa/admin-compa")).compaDeUsuario(s, u.id) : null) : undefined;
  // 9d · Privacidad: archivos, borrado y su purga por tabla, términos, avisos y fusiones (después de usuario360(): permiso y ciudad ya revisados).
  const pri = tab === "privacidad" ? await (await import("@/lib/datos/admin")).privacidad360(u.id) : null;
  // 9n-9 · Las cifras del encabezado (derivadas) y Dinero (solo quien ve transacciones, tx:ver; se lee solo en su pestaña).
  const U = await import("@/lib/admin-usuarios");
  const cif = await U.cifras360(u.id);
  const din = !s.puede("tx", "ver") ? undefined : tab === "din" ? await U.dinero360(u.id, s.id) : null;
  // 9al-7 · Alcohol: declaraciones de edad, revisiones de identificación y si puede pedir alcohol (se lee solo en su pestaña).
  const alc = tab === "alc" ? await (await import("@/lib/admin-alcohol")).alcoholDePersona(s, u.id, { dec: typeof sp.dec === "string" ? sp.dec : null, rev: typeof sp.rev === "string" ? sp.rev : null }) : null;
  // D-4 (mandato D de Auto, cambio 10) · Sus vehículos: placa y VIN (últimos 4) con usr:ver (el permiso que ya ve su teléfono) y nunca en solo lectura.
  const veh = tab === "resumen" ? await (await import("@/lib/vehiculos")).vehiculos360(u.id, !(await import("@/lib/vista-equipo")).soloLectura()) : [];
  const casas = tab === "resumen" ? await (await import("@/lib/mi-casa")).casas360(u.id) : []; // 23 dic (Hogar H-7)
  return <U360 veh={veh} casas={casas} alc={alc} alcPuede={s.puede("usr", "retirar") && !u.yoMismo} cif={cif} din={din} pri={pri} cpa={cpa} sop={sop} act={act} u={u} tab={tab} sub={SUBS.has(sp.sub ?? "") ? sp.sub! : "pub"} com={com} pts={pts} mon={mon} topeAjuste={s.role === "admin" ? 5000 : 500} topeMonedas={s.role === "admin" ? 1000 : 500} />;
}
