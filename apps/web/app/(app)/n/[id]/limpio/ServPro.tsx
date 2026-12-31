"use client";
/* 30 dic (MG) · Profesionales en la página nueva. El precio dice el total: honorario y gobierno aparte. El gancho (usePro) y las reglas son los de Pro.tsx. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { licenciaDice, precioPro, soloSiGanas, usd } from "@/lib/pro-comun";
import { desdeOpciones, gruposPro } from "@/lib/pro-opciones";
import { prDatos, type Pr } from "../Pro";
import type { FichaNueva } from "../FichaNueva";
import type { ComponentProps } from "react";
import { enLinea, Incluye, juntar, Kaj, Kv, Lista, PieServ, Pil } from "./ExtraServ";
import { Aviso, Caja, Elegir, HojaSvc, PestServicio, Precio, type FilaD } from "./PestServicio";

const lang = (es: boolean, k: string) => ({ es: ["Español", "Spanish"], en: ["English", "English"], pt: ["Português", "Portuguese"], ht: ["Kreyòl", "Haitian Creole"] } as Record<string, [string, string]>)[k]?.[es ? 0 : 1] ?? k;

type Ley = ComponentProps<typeof FichaNueva>["f"]["ley"];
/* «Prepara impuestos. Tramita el ITIN.» → una línea por frase, sin el punto. */
const frases = (t: string) => t.split(/(?<=[\p{Ll}\d)%]\.)\s+(?=\p{Lu})/u).map((x) => x.replace(/\.\s*$/, "").trim()).filter(Boolean);
/* Lo primero del Resumen: lo que puede hacer por ti, lo que no puede y sus licencias, con la página de la licencia a un toque. */
export function PuedePro({ v, ley }: { v: Pr; ley: Ley; ir: (tab: string) => void }) {
  const { E2, pp, nm } = v, router = useRouter();
  /* Con `ley.rev`, el servidor dice primero «Por verificar: …»: va de subtítulo, no como algo que puede hacer. */
  const L = frases(ley ? ley.texto ?? "" : pp.lic ? nm(pp.lic.puede) : ""), aviso = L.filter((x) => /^(Por verificar|To be verified):/.test(x)), puede = L.filter((x) => !aviso.includes(x));
  const no = frases(ley ? ley.cant ?? (ley.enlace ? "" : ley.titulo) : pp.cant ? nm(pp.cant) : "");
  const rev = ley ? !!ley.rev : false, lic: { t: string; s: string; ok: boolean }[] = [];
  const pon = (t: string, s: string, ok: boolean) => { if (t && !lic.some((x) => x.t === t && (x.s === s || !s))) lic.push({ t, s, ok }); };
  if (ley?.enlace) pon(ley.titulo, "", !rev); else if (pp.lic) pon(nm(pp.lic.titulo), "", true);
  pp.gente.forEach((p) => { if (p.lic) pon(nm(p.lic), p.nombre, true); });
  if (!puede.length && !no.length && !lic.length && !v.legal) return null;
  return <div className="lcs-pz" data-screen-label="Resumen · puede hacerlo por ley">
    {puede.length || no.length ? <Kaj t={puede.length ? E2("Lo que puede hacer por ti", "What they can do for you") : E2("Lo que no puede", "What they cannot do")} x={aviso.length ? `${aviso.join(". ")}.` : undefined}>
      {puede.length ? <Lista L={puede} /> : null}{puede.length && no.length ? <h3>{E2("Lo que no puede", "What they cannot do")}</h3> : null}{no.length ? <Lista L={no} no /> : null}</Kaj> : null}
    {lic.length || v.legal ? <Kaj t={lic.length ? E2("Sus licencias", "Their licenses") : undefined}>
      {lic.map((x) => { const y = <><span><b>{x.t}</b>{x.s ? <small>{x.s}</small> : null}</span><Pil ok={x.ok}>{x.ok ? E2("Verificada", "Verified") : E2("En revisión", "Under review")}</Pil></>;
        return ley?.enlace ? <button key={x.t + x.s} type="button" className="lcs-gru" onClick={() => router.push(`/n/${pp.negocio.id}/licencia`)}>{y}<Ic n="sig" s={20} /></button> : <div key={x.t + x.s} className="lcs-gru">{y}</div>; })}
      {v.legal ? <p className="lc-gris lcs-leg">{juntar(lic.length ? "" : nm(licenciaDice(pp).dice), E2("Nadie te garantiza un resultado.", "No one can guarantee a result."))}</p> : null}</Kaj> : null}
  </div>;
}
/* Una fila como el modelo: qué es y el precio con lo que hay que saber de él; toda la fila abre la hoja (allí van «Pedir la cita», «Llamar» y «Cómo llegar»). */
export const filaPro = (v: Pr) => (it: Pr["top"][number]): FilaD => { const { E2, pp, nm, es } = v, s = desdeOpciones(pp.servicios.find((x) => x.id === it.id)!), P = precioPro(s, es, pp.h.kind), des = nm(s.desc), nota = P.s ? enLinea(P.s) : "";
  return { id: it.id, nombre: it.name, foto: it.foto, precio: s.gov > 0 && s.k === "fijo" ? E2(`${P.l} en total`, `${P.l} in total`) : s.gx ? E2(`${P.l}, más la tarifa del gobierno`, `${P.l}, plus the government fee`) : P.l,
    desc: des ? juntar(des, s.k === "pct" || (s.k === "cons" && s.cred) ? nota : "") : enLinea(it.meta), al: () => v.abrir(it.id) }; };
export function PrTabL({ v, desk }: { v: Pr; desk: boolean }) {
  return <div className="lcs-fotos"><PestServicio pantalla={desk ? "Ficha · servicios · desktop" : "Ficha · servicios"} es={v.es} secs={v.secs.map((s) => ({ title: s.title, items: s.items.map(filaPro(v)) }))}
    despues={<PieServ es={v.es} notas={v.notes.map(([, t]) => (/[.!?]$/.test(t) ? t : `${t}.`))} d={((d) => ({ ...d, facts: d.facts.filter(([ic]) => ic !== "ban" && !(ic === "law" && v.pp.lic)) }))(prDatos(v))} />} /></div>;
}

/* La hoja (prof: 1): precio, el total, lo que no incluye, ¿con quién? y el botón. */
export function PrHojaL({ v }: { v: Pr }) {
  const { pp, E2, es, nm } = v;
  const router = useRouter();
  const [elegida, setCon] = useState("any");
  if (!v.hoja) return null;
  const s0 = pp.servicios.find((x) => x.id === v.hoja);
  if (!s0) return null;
  const s = desdeOpciones(s0), grupos = gruposPro(s0);
  const P = precioPro(s, es, pp.h.kind), walk = s.k === "walk";
  const gente = pp.gente.filter((p) => s.toma.includes(p.id)), con = s.toma.includes(elegida) ? elegida : "any"; // la elegida en otro servicio no se arrastra
  const llamar = !walk && !s.toma.length;
  const cta = walk ? E2("Cómo llegar", "Directions") : llamar ? (pp.negocio.telefono ? s.una ? E2("Llama para tu cita", "Call for your appointment") : E2("Llama para tu consulta", "Call for your consultation") : s.una ? E2("Pide tu cita en la oficina", "Ask at the office for an appointment") : E2("Pide tu consulta en la oficina", "Ask at the office")) : E2("Pedir la cita", "Request the appointment");
  const go = () => { if (walk) return v.llegar(); if (llamar) return v.llamar(); const q = new URLSearchParams({ s: s.id }); if (con !== "any") q.set("c", con); router.push(`/n/${pp.negocio.id}/tramite?${q.toString()}`); };
  return (
    <HojaSvc es={es} pantalla="Servicio · Profesionales" t={nm(s.name)} foto={s.foto ?? pp.negocio.foto} cerrar={v.cerrar} pie={{ cta, al: go, ic: walk ? "pin" : llamar ? "phone" : "calendar" }}>
      {nm(s.desc) ? <p className="lcs-des">{nm(s.desc)}</p> : null}
      {s.k === "fijo" && s.gov > 0 ? <><Kv pantalla="Servicio · el total" L={[[E2("Honorario de la oficina", "Office fee"), usd(s.cents)], [E2("Tarifa del gobierno", "Government fee"), usd(s.gov)]]} total={[E2("El total", "The total"), P.l]} />
        <p className="lc-gris">{E2("La tarifa del gobierno se paga aparte, a la agencia.", "The government fee is paid separately, to the agency.")}</p></> : <Precio v={P.l} s={P.s ? enLinea(P.s) : null} />}
      {s.gx ? <Aviso ic="law" t={E2("Este precio no incluye la tarifa del gobierno. Se paga aparte, a la agencia: la oficina te dice cuánto es.", "This price does not include the government fee. It is paid separately, to the agency: the office tells you how much.")} /> : null}
      {s.una ? <Aviso ic="calendar" t={E2("Cita de una vez: ese día se hace y lo pagas en la oficina.", "One-time appointment: it is done that day and you pay at the office.")} /> : null}
      {soloSiGanas(s, pp.h.kind) ? <Aviso ic="dollar" t={E2(`Cobra el ${s.cents / 100} % solo si ganas. Si no ganas, no pagas nada.`, `Charges ${s.cents / 100}% only if you win. If you do not win, you pay nothing.`)} /> : null}
      {s.k === "cons" && s.cred ? <Aviso ic="dollar" t={E2("Si contratas el servicio, la consulta se descuenta del total.", "If you hire the service, the consultation is credited to the total.")} /> : null}
      {grupos.length > 0 ? <Caja t={walk || llamar ? E2("Opciones", "Options") : E2("Lo eliges al pedir", "You choose when booking")} pantalla="Servicio · opciones">{grupos.map((g) => <p key={g.t.es}><b>{nm(g.t)}:</b> {g.o.map((o) => `${nm(o.n)}${o.p ? ` (${o.p > 0 ? "+" : "−"}${usd(Math.abs(o.p))})` : ""}`).join(", ")}</p>)}</Caja> : null}
      <Incluye no t={s.k === "cons" ? E2("No puede", "Cannot do") : E2("Va aparte", "Not included")} L={s.no.map((z) => nm(z))} />
      {!walk && gente.length > 0 ? <Elegir t={E2("¿Con quién?", "With whom?")} nombre="pro" L={[{ id: "any", t: E2("Cualquiera", "Anyone"), s: E2("El primero libre", "First available") }, ...gente.map((p) => ({ id: p.id, t: p.nombre, s: [p.lic ? nm(p.lic) : "", p.langs.map((l) => lang(es, l)).join(", ")].filter(Boolean).join(", ") }))].map((o) => ({ ...o, on: con === o.id, al: () => setCon(o.id) }))} /> : null}
      {v.legal ? <Aviso ic="shield" t={E2("Nadie te garantiza un resultado. Si alguien te lo promete, desconfía.", "No one can guarantee a result. If someone promises one, be wary.")} tono="aviso" /> : null}
    </HojaSvc>
  );
}
