"use client";
/* 30 dic (MG) · Iglesias, ayuda y funerarias en la página nueva: la pregunta de cada tipo, los horarios al día, las filas, la hoja y «Pedir información». El gancho (useFe) es el de Fe.tsx. */
import Link from "next/link";
import { mayu } from "@tolatino/ui/limpio-cliente";
import { ayudaDiasTexto, ayudaHoyTexto, DIA_FE, fechaFeTexto, horaFe, LANG_FE, PAGO_ALLA, REGLAS_FUN, respuestaFe, serviciosPorFecha, type ServicioFe } from "@/lib/fe-comun";
import { fechaCorta, usdI } from "@/lib/inscripciones-comun";
import type { FeV } from "../Fe";
import { enFrase } from "./Comun";
import { Caja, HojaSvc, PestServicio, Renglon, type FilaD } from "./PestServicio";
import { Cabeza, coma, fechaLarga, Gru, Kaj, Leg, Lista, Pil, punto } from "./ServInsc";

const hora = (min: number) => horaFe(min % 1440).replace(/^(\d+) /, "$1:00 ");
/* Los servicios que siguen: el primero, con su fecha, es el que calcula el servidor (sabe de vacaciones y cierres). Los demás de esa semana van por su día («Domingo»); solo lo especial lleva fecha. */
function proximas(v: FeV): (ServicioFe & { fijo: boolean })[] {
  const { fp } = v, p = fp.proximo;
  if (!p) return [];
  const esP = (x: ServicioFe) => x.ymd === p.ymd && x.min === p.min && x.kind === p.kind && x.label.es === p.label.es;
  const L = serviciosPorFecha(fp.horarios, fp.fechas, fp.hoy, fp.ahora), i = L.findIndex(esP);
  return [{ ...p, fijo: true }, ...L.slice(i + 1).filter((x) => i >= 0 && x.dias <= p.dias + 6).map((x) => ({ ...x, fijo: x.especial }))];
}
function Botones({ v }: { v: FeV }) {
  const { E2 } = v;
  if (!v.transmision && !v.fp.velorios) return null;
  return <div className="lcs-ops">
    {!v.transmision ? null : /^https?:\/\//i.test(v.transmision) ? <a className="lc-b2" href={v.transmision} target="_blank" rel="noopener noreferrer">{E2("Ver la transmisión", "Watch the livestream")}</a>
      : <button type="button" className="lc-b2" onClick={() => window.open(v.transmision!, "_blank", "noopener,noreferrer")}>{E2("Ver la transmisión", "Watch the livestream")}</button>}
    {/* Ig-7 · Solo el enlace: ningún nombre queda en el HTML de la ficha. */}
    {v.fp.velorios ? <Link className="lc-b2" href={`/aviso/negocio/${v.fp.negocio.id}`} prefetch={false}>{E2("Avisos de velorio", "Funeral notices")}</Link> : null}
  </div>;
}
function Misas({ v }: { v: FeV }) {
  const { E2, fp, es, nm } = v, L = proximas(v), k = fp.kind;
  /* Las fechas especiales que no caben en esa lista (más adelante, o «ese día no hay»). */
  const F = fp.fechas.filter((x) => !L.some((y) => y.especial && y.ymd === x.ymd && y.min === x.min)).slice(0, 6);
  if (!L.length && !F.length) return <Botones v={v} />;
  const al = v.alDia && fp.confirmado ? v.alDia.replace(fechaCorta(fp.confirmado, es), fechaLarga(fp.confirmado, es)) : v.alDia;
  const que = (x: ServicioFe) => { const l = nm(LANG_FE[x.lang]), n = nm(x.label); return `${!n || (!x.especial && /español|ingl[ée]s|spanish|english/i.test(n)) ? l : `${n}, ${es ? l.toLowerCase() : l}`}${x.fin ? E2(`, termina a las ${horaFe(x.fin % 1440)}`, `, ends at ${horaFe(x.fin % 1440)}`) : ""}`; };
  return <Kaj t={k === "misa" ? E2("Próximas misas", "Upcoming masses") : k === "grupo" ? E2("Próximas reuniones", "Upcoming meetings") : E2("Próximos servicios", "Upcoming services")} x={al ? punto(al) : ""} pantalla="Iglesia · horarios al día">
    {L.map((x, i) => <Gru key={`${x.ymd}|${x.min}|${i}`} t={`${mayu(DIA_FE(es)[x.dow]![1])}${x.fijo ? ` ${x.dias > 7 ? E2(`${fechaLarga(x.ymd, true)}`, fechaLarga(x.ymd, false)) : Number(x.ymd.slice(8))}` : ""}, ${hora(x.min)}`} s={que(x)} />)}
    {F.map((x) => { const [n, ...r] = fechaFeTexto(x, es).split(" · "); return <Gru key={x.id} t={n!} s={r.join(", ")} />; })}
    <Botones v={v} /></Kaj>;
}
function Ayuda({ v }: { v: FeV }) {
  const { E2, fp, es } = v, hoy = ayudaHoyTexto(fp, es, fp.ahora), id = fp.resp.papeles;
  const L = (["despensa", "ropa"] as const).map((q) => ({ q, d: ayudaDiasTexto(fp, q, es) })).filter((x) => x.d || (x.q === "despensa" && fp.despensa));
  if (!L.length) return null;
  const papeles = id === "no" ? E2("Sin papeles ni seguro social", "No papers or SSN") : id ? (respuestaFe(fp.resp, "papeles", es) ?? "").replace(/\.$/, "") : "";
  return <Kaj t={E2("Ayuda gratis", "Free help")} pantalla="Iglesia · ayuda gratis">
    {L.map((x, i) => <Gru key={x.q} t={x.q === "despensa" ? E2("Despensa de comida", "Food pantry") : E2("Ropa", "Clothing")} s={fp.agotado && x.q === "despensa" ? [hoy.v, hoy.s].filter(Boolean).join(". ") : x.d ? mayu(x.d) : [hoy.v, hoy.s].filter(Boolean).join(". ")} ojo={fp.agotado && x.q === "despensa"}
      mas={papeles} b={v.turnos && !i ? E2("Turno", "Turn") : undefined} al={v.turnos && !i ? v.irTurno : undefined} fuerte />)}
    {v.turnos ? <Leg>{E2("El turno es para no hacer fila. Sin turno te atienden igual.", "A turn is so you skip the line. Without one you are helped just the same.")}</Leg> : null}</Kaj>;
}
/* Lo primero del Resumen: las próximas misas (o cultos) y la ayuda gratis. */
export const MisasDeFe = ({ v }: { v: FeV; ir: (tab: string) => void }) => <><Misas v={v} /><Ayuda v={v} /></>;

/* «Donativo sugerido, $50», «Donativo voluntario», «$3,500 en total». */
const precioFe = (v: FeV, s: FeV["fp"]["servicios"][number], hoy: string) => (s.don ? (s.cents ? v.E2(`Donativo sugerido, ${usdI(s.cents)}`, `Suggested donation, ${usdI(s.cents)}`) : v.E2("Donativo voluntario", "Voluntary donation")) : s.forma === "tot" && s.cents ? v.E2(`${usdI(s.cents)} en total`, `${usdI(s.cents)} total`) : hoy);
/* La funeraria (precio por escrito, repatriación) y la consejería (988, si es privado) responden arriba lo que la ley o la seguridad piden decir; no está en otra parte de la página. */
const preg = (t: string) => enFrase(t).replace(/^¿\p{Ll}/u, (c) => c.toUpperCase());
function Primero({ v }: { v: FeV }) {
  const { E2 } = v;
  return <>{v.top ? <div className="lcs-resp"><Caja pantalla="Ficha · iglesia · lo que importa" t={preg(v.top.k)} v={v.top.v} s={v.top.s || null} />{v.top2 ? <Caja pantalla="Ficha · iglesia · lo segundo" t={preg(v.top2.k)} v={coma(v.top2.v)} s={coma(v.top2.s) || null} /> : null}</div> : null}
    {v.paises.length > 0 ? <Caja t={E2("Repatriación, días que tarda", "Repatriation, days it takes")}>{v.paises.map((x) => <Renglon key={x.id} a={x.t} />)}</Caja> : null}</>;
}
const sellosFe = (v: FeV): [string, string][] => v.fp.sellos.map((s) => ["verified", `${v.nm(s.titulo)}${s.numero ? `, ${s.etiqueta} ${s.numero}` : ""}`]);
export const filaFe = (v: FeV) => (it: FeV["primeros"][number]): FilaD => ({ id: it.id, nombre: coma(it.name), desc: it.desc, meta: v.pro ? undefined : it.meta, precio: precioFe(v, v.fp.servicios.find((x) => x.id === it.id)!, it.price), foto: it.foto, al: it.btn ? () => v.abrir(it.id) : undefined });
export function FeTabL({ v, desk }: { v: FeV; desk: boolean }) {
  const { E2, fp, pro } = v, k = fp.kind, S = fp.servicios;
  const fila = filaFe(v);
  return <div className="lcs-its"><PestServicio pantalla={desk ? "Ficha · iglesia · desktop" : "Ficha · iglesia"} es={v.es} notas={pro && S.length ? sellosFe(v) : v.notes} secs={v.secs.map((s) => ({ title: s.title, items: s.items.map(fila) }))}
    vacio={E2("Todavía no publica sus servicios en To’Latino: pregúntalos a la oficina.", "No services posted on To’Latino yet: ask the office.")}
    arriba={k === "fun" || k === "consejo" || !pro ? <Primero v={v} /> : null}
    despues={<>{k === "ayuda" && v.turnos ? <Ayuda v={v} /> : null}<Misas v={v} /><Leg>{k !== "fun" && S.some((x) => x.don) ? E2("El donativo es voluntario. Si no puedes, no se cobra.", "Donations are voluntary. If you cannot, there is no charge.") : `${v.linea}${k === "fun" ? ` ${E2("Lo que va aparte (terreno del cementerio, flores) se dice antes de firmar.", "What is extra (cemetery plot, flowers) is stated before you sign.")}` : ""}`}</Leg></>} /></div>;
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
  const cta = info ? { l: E2("Pedir información", "Ask for info"), go: () => { v.cerrar(); v.setContacto(true); } }
    : v.pide(s) ? { l: it.btn, go: () => { v.cerrar(); v.acc.pedir(v.pedirHref(s.id)); } } : { l: E2("Entendido", "Got it"), go: v.cerrar };
  /* Lo que el lugar contestó y vale para quien va: si hay que ser miembro y que no preguntan el estatus. */
  const dice = info || s.forma === "pcaja" ? "" : (["miembro", "estatus"] as const).map((q) => respuestaFe(fp.resp, q, es)).filter(Boolean).map((t, i) => (i || !/^(No|Yes|Sí)(?![\p{L}\p{N}])/u.test(t!) ? t : `${E2("¿Hay que ser miembro?", "Do you have to be a member?")} ${t}`)).join(" ");
  const foto = s.foto ?? fp.negocio.foto;
  return (
    <HojaSvc es={es} pantalla="Servicio · iglesia" t={coma(it.name)} foto={foto} cerrar={v.cerrar}
      pie={{ cta: cta.l, al: cta.go }}>
      <Cabeza d={it.desc} p={precioFe(v, s, it.price)} s={it.meta ? enFrase(it.meta) : ""} />
      {s.grupos.length > 0 ? <div data-screen-label="Servicio · grupos"><h3>{E2("Grupos", "Groups")}</h3>{s.grupos.map((g) => <Gru key={g.id} t={coma(nm(g.label))} s={`${E2("Empieza el", "Starts")} ${fechaLarga(g.inicio, es)}`} b={<Pil ok={g.libres > 0}>{g.libres ? (g.libres === 1 ? E2("Queda 1", "1 left") : E2(`Quedan ${g.libres}`, `${g.libres} left`)) : E2("Lleno", "Full")}</Pil>} />)}</div> : null}
      <Lista t={E2("Incluye", "Includes")} L={s.inc.map((z) => nm(z))} />
      <Lista t={E2("Va aparte", "Extra")} L={s.no.map((z) => nm(z))} no />
      <Leg>{con}</Leg>
      {dice ? <Leg>{dice}</Leg> : null}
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
