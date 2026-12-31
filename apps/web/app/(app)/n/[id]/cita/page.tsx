import { cambioTarde } from "@/lib/cambio-cita";
import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { citasPublica, citaVista, idCita, personasAlCambiar } from "@/lib/citas";
import { paginaCambiar } from "@/lib/cambio-cita";
import { misTarjetas, modoDeNegocio } from "@/lib/cobros";
import { askServicio, edadMinima, subsDeNota } from "@/lib/catalogo-sub";
import { notaEjemplo } from "@/lib/nota-ejemplo";
import { db } from "@/lib/db";
import { misDirecciones } from "@/lib/direcciones";
import { dirsCarro } from "@/lib/lugar-auto";
import { Booking } from "./Booking";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { llave } from "@/lib/llaves-proveedores";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu cita · To'Latino", "Your booking · To'Latino");

/* APP-NEG-BOOKING (prototipo bookVals): Día y hora → Detalles → Revisa y envía. Llega desde la hoja del servicio con lo
   elegido en la dirección (?s=servicio&o=opciones&a=extras&con=persona). Ver las horas no pide cuenta; enviar sí. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string; o?: string; a?: string; con?: string; cambiar?: string; i?: string; h?: string }> }) {
  const [{ id }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  // «Cambiar» desde Tu cita: el mismo servicio, opciones, extras y persona de esa cita.
  const cv = u && sp.cambiar && /^C-\d{1,10}$/.test(sp.cambiar) ? await citaVista(u.id, sp.cambiar) : null;
  if (cv?.rubro) redirect(paginaCambiar(cv.negocio.id, cv.numero, cv.rubro)); // Auto y Hogar se cambian en su propia reserva
  if (cv?.salud) redirect(paginaCambiar(cv.negocio.id, cv.numero, "salud"));
  if (cv?.pro) redirect(`/cita/${cv.numero}`);
  const cambiar = cv && cv.negocio.id === id && (cv.st === "pend" || cv.st === "ok") ? cv : null;
  if (sp.cambiar && !cambiar) redirect(u ? `/cita/${sp.cambiar}` : `/entrar?volver=${encodeURIComponent(`/n/${id}/cita?cambiar=${sp.cambiar}`)}`);
  const op = u && cambiar ? await idCita(u.id, cambiar.numero) : null, cp = await citasPublica(id, u?.id ?? null, op);
  if (!cp) notFound();
  if (cambiar) { sp.s = cambiar.svcId ?? undefined; sp.o = cambiar.optIdx; sp.a = cambiar.addIds.join(","); sp.con = cambiar.mid ?? undefined; }
  const s = cp.servicios.find((x) => x.id === sp.s);
  if ((!cp.can && !(cambiar && (cp.off === "tope" || cp.off === "radio"))) || !s) redirect(`/n/${id}?tab=svc`);
  const opts: Record<string, number> = {};
  for (const par of String(sp.o ?? "").split(",")) { const m = /^([0-2])-([0-4])$/.exec(par); if (m && s.opts[Number(m[1])]?.o[Number(m[2])]) opts[m[1]!] = Number(m[2]); }
  if (s.opts.some((_, gi) => opts[String(gi)] == null)) redirect(`/n/${id}?tab=svc`);
  const adds = String(sp.a ?? "").split(",").filter((a) => cp.extras.some((x) => x.id === a)).slice(0, 10);
  // BEL-3 · Al cambiar una cita, solo quien la puede tomar con el mismo precio y depósito. BEL-2 · Si la persona pedida ya no está, no se cambia por otra: se vuelve a elegir (con vacío).
  const otras = op ? await personasAlCambiar(id, s.id, op) : null;
  const hacen = cp.gente.filter((p) => s.hacen.some((h) => h.id === p.id) && (!otras || otras.van.includes(p.id)));
  const con = hacen.some((p) => p.id === sp.con) ? sp.con! : sp.con && sp.con !== "any" ? "" : cp.model === "chair" ? null : "any";
  if (con === null) redirect(`/n/${id}?tab=svc`);
  const modo = await modoDeNegocio(id); // 9 dic (modo por cuenta) · el de la cuenta del negocio
  const pago = u && modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: await misTarjetas(u.id, modo) } : modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: [] } : null;
  // S-1 · Lo que pide el perfil de la subcategoría de este servicio, sus preguntas y la edad mínima; al cambiar de hora no se vuelve a preguntar.
  const [pide, edadMin, subs] = cambiar ? [null, 0, []] : await Promise.all([askServicio(id, s.id), edadMinima(id, [s.id, ...adds]), subsDeNota(id, s.id)]);
  // BEL-4 · A domicilio: sus direcciones, cada una con si queda en la zona del negocio (sin el punto). Al cambiar una cita, su lugar no se toca.
  const dirs = cp.dom && u && !cambiar ? await dirsCarro(db(), u.id, id, await misDirecciones(u.id)) : [];
  return (
    <Booking limpio={await clienteLimpio()} cp={cp} dirs={dirs} svcId={s.id} pide={pide} edadMin={edadMin} ejemplo={notaEjemplo(subs)} mascota={subs.includes("NEG-TIENDA-46")} inicial={{ opts, adds, con, ...(cambiar ? {} : diaHora(sp.i, sp.h)) }} es={lang === "es"} pago={pago}
      yo={u?.first_name ? { nombre: [u.first_name, u.last_name].filter(Boolean).join(" "), tel: u.phone } : null}
      cambiar={cambiar ? { numero: cambiar.numero, st: cambiar.st as "pend" | "ok", dep: cambiar.dep, i: cambiar.i, m: cambiar.m, total: cambiar.total, dur: cambiar.dur, para: cambiar.para, nombre: cambiar.nombre, edad: cambiar.edad, nota: cambiar.nota ?? "", van: otras?.van ?? [], noVan: otras?.noVan ?? [], dom: cambiar.dom, lugar: cambiar.lugar ? `${cambiar.lugar.texto}${cambiar.lugar.ref ? ` · ${cambiar.lugar.ref}` : ""}` : null, nino: cambiar.para === "kid", tarde: cambioTarde({ status: cambiar.st === "ok" ? "confirmed" : "pending", mins: cambiar.mins }, cambiar.cxh) } : null} />
  );
}

/* C-005 · La ficha nueva manda el día (0 = hoy … 13) y la hora (minutos desde medianoche) que la persona eligió; aquí solo se leen
   si tienen forma de día y hora. Si la hora ya no está libre, Booking la quita y se elige otra (el servidor decide al enviar). */
function diaHora(i?: string, h?: string): { i?: number; h?: number } {
  const d = /^\d{1,2}$/.test(i ?? "") ? Number(i) : NaN, m = /^\d{1,4}$/.test(h ?? "") ? Number(h) : NaN;
  return Number.isInteger(d) && d >= 0 && d <= 13 && Number.isInteger(m) && m >= 0 && m < 1440 ? { i: d, h: m } : {};
}
