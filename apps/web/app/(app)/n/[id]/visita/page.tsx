import { cotEnPausa } from "@/lib/solicitudes-comun";
import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misTarjetas, modoDeNegocio } from "@/lib/cobros";
import { oficiosPublico } from "@/lib/oficios-publico";
import { porMedida, unidadDe } from "@/lib/oficios-texto";
import { askServicio } from "@/lib/catalogo-sub";
import { misDirecciones } from "@/lib/direcciones";
import { dirsCarro } from "@/lib/lugar-auto";
import { db } from "@/lib/db";
import { preVigente, solicitudVista, precioVencido } from "@/lib/solicitudes";
import { citaVista } from "@/lib/citas";
import { paginaCambiar } from "@/lib/cambio-cita";
import { CambiarHora } from "./CambiarHora";
import { Visita } from "./Visita";
import { VisitaGarantia } from "./VisitaGarantia";
import { visitaDeGarantia } from "@/lib/visita-garantia";
import { llave } from "@/lib/llaves-proveedores";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu cita · To'Latino", "Your booking · To'Latino");

/* APP-NEG-AUTO-BOOKING y APP-NEG-HOGAR-BOOKING (diseño neg-auto-flow.js / neg-hogar-flow.js): llega desde la hoja del
   servicio con lo elegido (?s=servicio&o=opciones&a=extras&w=espera|deja&z=tamaño). Ver las horas no pide cuenta;
   enviar sí. Lo que no se reserva en línea (grúa, sin cita, emergencia, plan) vuelve a la ficha. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string; o?: string; a?: string; w?: string; z?: string; n?: string; u?: string; pre?: string; warr?: string; cambiar?: string }> }) {
  const [{ id }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  // 22 dic · «Cambiar» desde Tu cita: solo el día y la hora de ESA cita. Va antes de leer la ficha: cambia igual aunque el servicio ya no se venda.
  if (sp.cambiar) {
    if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/n/${id}/visita?cambiar=${sp.cambiar}`)}`);
    const cv = await citaVista(u.id, sp.cambiar);
    if (cv && !cv.rubro && !cv.pro) redirect(paginaCambiar(cv.negocio.id, cv.numero, cv.salud ? "salud" : null));
    // Lo que no cambia de hora vuelve a Tu cita, que dice por qué.
    if (!cv?.rubro || cv.negocio.id !== id || cv.noCambia || (cv.st !== "pend" && cv.st !== "ok") || cv.paso || cv.chg) redirect(`/cita/${encodeURIComponent(sp.cambiar)}`);
    return <CambiarHora limpio={await clienteLimpio()} c={cv} es={lang === "es"} />;
  }
  // 24 dic · «Que vuelva sin cargo» (?warr=H-…): sale de la cita original, no de la ficha: vale aunque el servicio ya no se venda o fuera una emergencia. Lo que no se puede, se dice aquí.
  if (sp.warr) {
    if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/n/${id}/visita?warr=${sp.warr}`)}`);
    const v = await visitaDeGarantia(db(), u.id, sp.warr, { negocio: id });
    if (!v.ok && v.cita) redirect(`/cita/${v.cita}`);
    const n = (await db().query<{ id: string; nombre: string; telefono: string | null }>(`select b.id, b.name as nombre, b.phone as telefono from businesses b join help_requests h on h.business_id = b.id where b.id = $1 and h.number = $2 and h.user_id = $3`, [id, sp.warr, u.id])).rows[0]; // solo con una solicitud suya en ese negocio
    if (!n) notFound();
    const g = v.ok ? v.g : null;
    return <VisitaGarantia limpio={await clienteLimpio()} neg={n} alto={v.ok ? null : v.msg} es={lang === "es"} g={g && { num: g.num, de: g.de, svc: g.svc, opts: g.opts.map((o) => o.o), adds: g.adds, auto: g.rubro === "auto", franja: g.dom, veh: g.veh, lugar: g.casa?.dir ?? (g.dom ? g.lugar : null), inq: g.casa?.tenure === "inq" }} />;
  }
  const op = await oficiosPublico(id, u?.id ?? null);
  if (!op) notFound();
  const s = op.servicios.find((x) => x.id === sp.s);
  if (!op.can || !op.atiende || !s || s.a?.walk || ["grua", "emer", "plan"].includes(s.k)) redirect(`/n/${id}?tab=svc`);
  // Va donde está el carro y el negocio todavía no puso su punto: no hay visita que reservar; su hoja lo dice y ofrece llamar o ir.
  if (op.sinPunto && s.a?.w === "dom") redirect(`/n/${id}?tab=svc&of=${s.id}`);
  // Un servicio con precio según la medida se pregunta primero: sin un pre-estimado no hay horas que enseñar (vuelve a su hoja, que lo dice).
  if (s.a?.pm && !sp.pre) redirect(`/n/${id}?tab=svc&of=${s.id}`);
  const opts: Record<string, number> = {};
  for (const par of String(sp.o ?? "").split(",")) { const m = /^([0-2])-([0-5])$/.exec(par); if (m && s.opts[Number(m[1])]?.o[Number(m[2])]) opts[m[1]!] = Number(m[2]); }
  // Sin elegir (o si las opciones cambiaron desde la cita anterior) vuelve a la hoja del servicio para elegir. La visita de garantía no elige nada: es el mismo trabajo, a $0.
  if (!sp.warr && s.opts.some((_, gi) => opts[String(gi)] == null)) redirect(`/n/${id}?tab=svc&of=${s.id}${sp.pre && /^[PQ]-\d{1,10}$/.test(sp.pre) ? `&pre=${sp.pre}` : ""}`);
  const adds = [...new Set(String(sp.a ?? "").split(",").filter((x) => /^[0-5]$/.test(x)).map(Number))].filter((i) => !!s.a?.x?.[i]);
  const w = sp.w === "espera" || sp.w === "deja" ? sp.w : null, z = /^[0-2]$/.test(sp.z ?? "") ? Number(sp.z) : null;
  const uS = unidadDe(s), mismaU = sp.u === undefined ? !porMedida(uS) : sp.u === uS; // H-2 · si el negocio cambió la unidad, el número de antes no vale (500 pie² no son 500 yardas)
  const nU = mismaU && /^[1-9]\d{0,4}$/.test(sp.n ?? "") ? Number(sp.n) : null; // la cantidad de una cita anterior («Reservar otra vez»); el servidor la valida al calcular
  const modo = await modoDeNegocio(id); // 9 dic (modo por cuenta) · el de la cuenta del negocio
  const pago = modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: u ? await misTarjetas(u.id, modo) : [] } : null;
  // 4e: con un pre-estimado o presupuesto vigente (P-/Q-), la cita lo lleva; la nota sale de lo que mandaste.
  const pre = u && sp.pre ? await preVigente(u.id, sp.pre, id, s.id) : null;
  // AUT-16 · La pantalla enseña el carro que se cotizó, no el principal de hoy (el servidor hace lo mismo al enviar).
  if (pre?.veh && op.rubro === "auto" && op.vehiculos.some((x) => x.id === pre.veh)) op.vehiculos = op.vehiculos.map((x) => ({ ...x, def: x.id === pre.veh })).sort((a, b) => Number(b.def) - Number(a.def));
  // HGR-60 · Y la casa que se cotizó, no la principal de hoy.
  if (pre?.casa && op.rubro === "hogar") op.casas = op.casas.filter((x) => x.id === pre.casa).map((x) => ({ ...x, def: true }));
  // H-1b (P3) · Con un pre-estimado que ya venció no se abre una reserva normal como si nada: vuelve a su pantalla, que lo dice y deja pedirlo otra vez.
  // AUT-23 · Lo mismo cuando venció solo el precio de este negocio y la solicitud sigue viva por el de otro.
  const sv0 = u && sp.pre && !pre ? await solicitudVista(u.id, sp.pre) : null;
  if (sv0 && precioVencido(sv0, id)) redirect(`/pre/${sp.pre}`);
  // S-107 (AUT-84) · Con las cotizaciones en pausa, lo que «Se cotiza» no se reserva: vuelve a la ficha, que ofrece llamar.
  if (cotEnPausa(s.k, op.cotOff, !!pre)) redirect(`/n/${id}?tab=svc&of=${s.id}`);
  // B3 · Lo que pide el perfil de la subcategoría de este servicio y las preguntas de su plantilla (null = sin perfil: el paso sigue como hoy).
  const pide = await askServicio(id, s.id);
  // Auto C1 · Servicio a domicilio (lo dice el servicio): la pantalla ofrece las direcciones guardadas, sin su punto (el servidor lo lee al enviar) y
  // sabiendo si quedan en la zona de ESTE negocio (enZona, la misma regla del envío): la que queda fuera se marca y no se elige.
  const dom = op.rubro === "auto" && s.a?.w === "dom", dirs = dom && u ? await dirsCarro(db(), u.id, id, await misDirecciones(u.id)) : [];
  // C-2b · Reserva con un traslado (pre tr): los dos lugares salen de la solicitud, solo para su dueña, y la pantalla los muestra sin editar (el servidor ignora cualquier lugar que llegue).
  const sv = u && pre?.mode === "tr" ? await solicitudVista(u.id, pre.num) : null, d = sv?.lugar?.dest ?? null;
  const rad = (g: number) => (g * Math.PI) / 180, mi = sv?.lugar && d ? Math.round(2 * 3958.8 * Math.asin(Math.sqrt(Math.sin(rad(d.lat - sv.lugar.lat) / 2) ** 2 + Math.cos(rad(sv.lugar.lat)) * Math.cos(rad(d.lat)) * Math.sin(rad(d.lng - sv.lugar.lng) / 2) ** 2)) * 10) / 10 : null;
  const trLugares = sv?.lugar && d ? { origen: `${sv.lugar.texto}${sv.lugar.ref ? ` · ${sv.lugar.ref}` : ""}`, destino: d.texto, millas: mi } : null;
  return <Visita limpio={await clienteLimpio()} op={op} svcId={s.id} inicial={{ opts, adds, w, z, n: nU }} es={lang === "es"} pago={pago} yo={!!u} pre={pre} pide={pide} dom={dom} dirs={dirs} trLugares={trLugares} />;
}
