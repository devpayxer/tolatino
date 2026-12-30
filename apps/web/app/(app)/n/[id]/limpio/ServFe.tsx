"use client";
/* 30 dic (MG) · Iglesias, ayuda y funerarias en la página nueva: la pregunta de cada tipo, los horarios al día, las filas, la hoja y «Pedir información». El gancho (useFe) es el de Fe.tsx. */
import { fechaCorta } from "@/lib/inscripciones-comun";
import { PAGO_ALLA, REGLAS_FUN } from "@/lib/fe-comun";
import type { FeV } from "../Fe";
import { enFrase } from "./Comun";
import { Aviso, Caja, HojaSvc, PestServicio, Precio, Puntos, Renglon, type FilaD } from "./PestServicio";

/* Ig-4 · Fechas especiales, cuándo es la ayuda, «Horarios actualizados el…», el turno y la transmisión. */
function Horarios({ v }: { v: FeV }) {
  const { E2 } = v;
  if (!v.especiales.length && !v.dias.length && !v.alDia && !v.transmision && !v.paises.length && !v.turnos && !v.fp.velorios) return null;
  const lista = (t: string, L: string[]) => <Caja t={t}>{L.map((x) => <Renglon key={x} a={x} />)}</Caja>;
  return (
    <div data-screen-label="Iglesia · horarios al día" className="lcs-red">
      {v.especiales.length > 0 ? lista(E2("Fechas especiales", "Special dates"), v.especiales.map((x) => x.t)) : null}
      {v.paises.length > 0 ? lista(E2("Repatriación, días que tarda", "Repatriation, days it takes"), v.paises.map((x) => x.t)) : null}
      {v.dias.length > 0 ? lista(E2("Cuándo es la ayuda", "When help is given"), v.dias) : null}
      {v.turnos ? <div data-turnos="" className="lcs-red"><button type="button" className="lc-b1" onClick={v.irTurno}>{E2("Apartar turno", "Book a turn")}</button><small>{E2("Gratis y con un apodo. No es obligatorio: sin turno te atienden igual.", "Free, with a nickname. Not required: you are helped without a turn too.")}</small></div> : null}
      {v.transmision ? <button type="button" className="lc-b2" onClick={() => window.open(v.transmision!, "_blank", "noopener,noreferrer")}>{E2("Ver la transmisión", "Watch the livestream")}</button> : null}
      {/* Ig-7 · Solo el enlace: ningún nombre queda en el HTML de la ficha. */}
      {v.fp.velorios ? <button type="button" className="lc-b2" onClick={() => window.location.assign(`/aviso/negocio/${v.fp.negocio.id}`)}>{E2("Avisos de velorio", "Funeral notices")}</button> : null}
      {v.alDia ? <small>{v.alDia}</small> : null}
    </div>
  );
}
export function FeTabL({ v, desk }: { v: FeV; desk: boolean }) {
  const { E2 } = v;
  const fila = (it: FeV["primeros"][number]): FilaD => ({ id: it.id, nombre: it.name, desc: it.desc, meta: it.meta, precio: it.price, foto: it.foto, cta: it.btn || undefined, al: it.btn ? () => v.abrir(it.id) : undefined });
  return <PestServicio pantalla={desk ? "Ficha · iglesia · desktop" : "Ficha · iglesia"} es={v.es} notas={v.notes} secs={v.secs.map((s) => ({ title: s.title, items: s.items.map(fila) }))}
    vacio={E2("Todavía no publica sus servicios en To’Latino: pregúntalos a la oficina.", "No services posted on To’Latino yet: ask the office.")}
    arriba={<>{v.top ? <div className="lcs-resp"><Caja oscuro pantalla="Ficha · iglesia · lo que importa" t={enFrase(v.top.k)} v={v.top.v} s={v.top.s || null} />{v.top2 ? <Caja pantalla="Ficha · iglesia · lo segundo" t={enFrase(v.top2.k)} v={v.top2.v} s={v.top2.s || null} /> : null}</div> : null}<Horarios v={v} /></>} />;
}
export function FeHojaL({ v }: { v: FeV }) {
  const { fp, E2, nm, es } = v;
  if (!v.hoja) return null;
  const s = fp.servicios.find((x) => x.id === v.hoja);
  if (!s) return null;
  const it = v.item(s);
  const info = s.forma === "tot" || s.forma === "pieza";
  const con = s.forma === "tot" ? v.linea
    : s.forma === "pcaja" || s.forma === "pieza" ? nm(PAGO_ALLA)
    : v.pide(s) ? `${s.don ? E2("El donativo es sugerido: si no puedes, no se cobra. ", "The donation is suggested: if you cannot, there is no charge. ") : E2("Es gratis. ", "It is free. ")}${s.forma === "curso" ? E2("Te inscribes aquí y la oficina te confirma el lugar.", "Sign up here and the office confirms your spot.") : E2("Pides la fecha aquí y la oficina te la confirma.", "Ask for the date here and the office confirms it.")}`
    : `${E2("Es gratis y no hay que inscribirse: llegas a la hora. ", "It is free and there is no signup: just arrive on time. ")}${v.linea}`;
  const cta = info ? { l: E2("Pedir información", "Ask for info"), ic: "phone", go: () => { v.cerrar(); v.setContacto(true); } }
    : v.pide(s) ? { l: it.btn, ic: "calendar", go: () => { v.cerrar(); v.acc.pedir(v.pedirHref(s.id)); } } : { l: E2("Entendido", "Got it"), ic: "check", go: v.cerrar };
  const foto = s.foto ?? fp.negocio.foto;
  return (
    <HojaSvc es={es} pantalla="Servicio · iglesia" t={it.name} foto={foto} cerrar={v.cerrar}
      pie={{ k: s.forma === "tot" ? E2("Precio total", "Total price") : s.forma === "pcaja" ? E2("Precio de caja", "Register price") : s.forma === "pieza" ? E2("Precio de la pieza", "Item price") : s.don ? E2("Donativo sugerido", "Suggested donation") : E2("Costo", "Cost"), v: it.price, cta: cta.l, al: cta.go, ic: cta.ic }}>
      <Precio v={it.price} s={it.meta ? enFrase(it.meta) : null} />
      {it.desc ? <p className="lc-gris">{it.desc}</p> : null}
      {s.inc.length > 0 ? <Caja t={E2("Incluye", "Includes")}><Puntos L={s.inc.map((z) => nm(z))} /></Caja> : null}
      {s.no.length > 0 ? <Caja t={E2("Va aparte", "Extra")}><Puntos ok={false} L={s.no.map((z) => nm(z))} /></Caja> : null}
      {s.grupos.length > 0 ? <Caja t={E2("Grupos", "Groups")} pantalla="Servicio · grupos">{s.grupos.map((g) => <Renglon key={g.id} a={<><b>{nm(g.label)}</b><small>{`${E2("Empieza", "Starts")} ${fechaCorta(g.inicio, es)}`}</small></>} b={<span className="lcs-est" data-tono={g.libres ? "ok" : undefined}>{g.libres ? E2(`${g.libres} cupos`, `${g.libres} seats`) : E2("Lleno", "Full")}</span>} />)}</Caja> : null}
      <Aviso ic={v.conPrecio(s) ? "dollar" : "check"} t={con} />
    </HojaSvc>
  );
}
/* «Pedir información» de la funeraria: llamar, WhatsApp o escribir. Sin presión; no se cobra por preguntar. */
export function FeContactoL({ v }: { v: FeV }) {
  const { fp, E2, nm, es } = v;
  if (!v.contacto) return null;
  const tel = fp.negocio.telefono, wa = tel && fp.negocio.whatsapp ? `https://wa.me/${tel.replace(/\D/g, "")}` : null;
  const cerrar = () => v.setContacto(false);
  return (
    <HojaSvc es={es} pantalla="Funeraria · pedir información" t={E2("Pedir información", "Ask for info")} cerrar={cerrar}>
      <p className="lc-gris">{`${fp.negocio.nombre}. ${E2("Te dan el total por escrito antes de firmar.", "They give you the written total before you sign.")}`}</p>
      <Caja t={nm(REGLAS_FUN[1]![0])} s={nm(REGLAS_FUN[1]![1])} />
      <div className="lcs-red">
        {tel ? <button type="button" className="lc-b1" onClick={() => { cerrar(); v.acc.llamar(); }}>{E2("Llamar", "Call")}</button> : null}
        {wa ? <button type="button" className="lc-b2" onClick={() => window.open(wa, "_blank", "noopener")}>WhatsApp</button> : null}
        <button type="button" className={tel ? "lc-b2" : "lc-b1"} onClick={() => { cerrar(); v.acc.escribir(); }}>{E2("Escribir", "Message")}</button>
      </div>
    </HojaSvc>
  );
}
