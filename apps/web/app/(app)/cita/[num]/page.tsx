import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { MomentoAvisos } from "@/app/_cascara/HojaPermiso";
import { idioma } from "@/lib/idioma";
import { citaVista } from "@/lib/citas";
import { cuentaCita } from "@/lib/cita-cuenta-db";
import { presupuestoDeCita } from "@/lib/solicitudes";
import { vencerCitas } from "@/lib/citas-flujo";
import { Estado } from "./Estado";
import { zonasDeOperacion } from "@/lib/zona-servidor";
import { conSiglas, pegaSigla, sigla } from "@/lib/zona";
import { SiglaHora } from "@/lib/sigla-hora";
import { misTarjetas, modoDeOperacion } from "@/lib/cobros";
import { llave } from "@/lib/llaves-proveedores";
import { FranjaSeFue } from "@/app/(app)/FranjaSeFue";
import { cancelaCita } from "@/lib/puede-cancelar";
import { planPagadaDe } from "@/lib/como-cambia";
import { paradaVista } from "@/lib/salud-parada";
import { urgenciaVista } from "@/lib/urgencia-otra";
import { txAcceso } from "@/lib/acceso-db";
import { visitaDelPlan } from "@/lib/plan-botones";
import { seguridadDe } from "@/lib/seguridad-cita";
import { NoMeSientoSeguro } from "./NoMeSientoSeguro";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { db } from "@/lib/db";
import { CARA_NEG } from "@/lib/foto-se-ve";
import { yoMarco } from "../../cuenta/yo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu cita · To'Latino", "Your appointment · To'Latino");

/* APP-NEG-CITA (prototipo citaVals): la cita de la persona. Solo la ve quien la pidió. */
export default async function Page({ params, searchParams }: { params: Promise<{ num: string }>; searchParams: Promise<{ cambio?: string }> }) {
  const [{ num }, lang, u, sp, limpio] = await Promise.all([params, idioma(), yo(), searchParams, clienteLimpio()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/cita/${num}`)}`);
  if (/^C-\d{1,10}$/.test(num)) await vencerCitas({ userId: u.id, numero: num });
  const c = await citaVista(u.id, num);
  if (!c) notFound();
  if (c.salud?.parada) await paradaVista(u.id, num); // DO-3 · la abrió: ya no hay que llamarle
  // 4d: si el negocio cobra con tarjeta, el cliente elige con cuál se retiene lo que aprueba.
  const modo = await modoDeOperacion(num); // 9 dic (modo por cuenta) · el de la cuenta del negocio
  const pago = c.est?.dinero.tarjeta && modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: await misTarjetas(u.id, modo) } : null;
  const urg = c.rubro ? await urgenciaVista(u.id, num) : null; // null si no nació de una urgencia
  const presu = !urg && (c.st === "no" || c.st === "cx") ? await presupuestoDeCita(u.id, num) : null; // HGR-20 · el presupuesto del que salió, para elegir a otro
  // H-3 · «No me siento seguro»: solo las visitas de Hogar, y solo mientras dura (lo decide el servidor).
  const seg = c.rubro === "hogar" ? await seguridadDe(u.id, num) : null;
  // KG · La visita de un plan que ya se pagó: «Cancelar» lo dice y ofrece escribir o pedir ayuda.
  // KG + JP · Y de dónde sale su dinero, para decir lo que pasa antes de tocar y lo que pasó después (plan-botones › visitaDelPlan).
  const vp = c.plan ? await txAcceso({ usuario: u.id }, (q) => visitaDelPlan(q, num)) : null, pagada = planPagadaDe(c, vp);
  // 8c · El momento útil para ofrecer los avisos en este teléfono (una vez; nunca al abrir la app por primera vez).
  const cuenta = await cuentaCita({ usuario: u.id }, num); // HGR-14 · la misma cuenta que ve el negocio
  // El dibujo nuevo: el marco de Mi cuenta y la foto pública del negocio (su logo o, si no tiene, la primera).
  const [yoM, cara] = limpio ? await Promise.all([yoMarco(u, lang === "es"), c.negocio.foto ? null : db().query<{ f: string | null }>(`select ${CARA_NEG("b")} as f from businesses b where b.id = $1`, [c.negocio.id]).then((r) => r.rows[0]?.f ?? null)]) : [null, null];
  // OA · Plazos y horas ya escritas salen con la sigla del negocio cuando la persona vive con otro reloj.
  const z = await zonasDeOperacion(num, u.id), s = sigla(new Date(`${c.ymd}T12:00:00Z`), z.tz, z.yo), S = <T extends string | null | undefined>(h: T) => pegaSigla(h, s);
  const cz = conSiglas(c, z.tz, z.yo);
  const urgS = urg && { ...urg, cita: urg.cita && { ...urg.cita, hora: S(urg.cita.hora), desde: S(urg.cita.desde) } };
  const cv = { ...cz, eta: cz.eta && { ...cz.eta, hora: S(cz.eta.hora) }, prog: cz.prog.map((x) => ({ ...x, hora: S(x.hora) })), noLlego: cz.noLlego && { ...cz.noLlego, ...(cz.noLlego.desde ? { desde: S(cz.noLlego.desde) } : {}) }, salud: cz.salud && { ...cz.salud, ...(cz.salud.segHasta ? { segHasta: S(cz.salud.segHasta) } : {}) } };
  return <SiglaHora s={s}><Estado z={z} limpio={limpio} yoM={yoM} cara={cara} pagada={pagada} vp={vp} cuenta={cuenta} seguridad={seg ? <NoMeSientoSeguro limpio={limpio} numero={num} s={seg} es={lang === "es"} /> : null} franja={<FranjaSeFue persona={u.id} numero={num} cancela={cancelaCita(c) && !pagada} es={lang === "es"} limpio={limpio} />} c={cv} yo={[u.first_name, u.last_name].filter(Boolean).join(" ")} es={lang === "es"} cambio={sp.cambio === "1"} pago={pago} urg={urgS} presu={presu} /><MomentoAvisos es={lang === "es"} /></SiglaHora>;
}
