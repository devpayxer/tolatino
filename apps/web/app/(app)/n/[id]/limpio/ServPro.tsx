"use client";
/* 30 dic (MG) · Profesionales en la página nueva. El precio dice el total: honorario y gobierno aparte. El gancho (usePro) y las reglas son los de Pro.tsx. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { precioPro, soloSiGanas, usd } from "@/lib/pro-comun";
import { desdeOpciones, gruposPro } from "@/lib/pro-opciones";
import type { Pr } from "../Pro";
import { enFrase } from "./Comun";
import { Aviso, Caja, Elegir, HojaSvc, PestServicio, Precio, Puntos, Renglon, type FilaD } from "./PestServicio";

const lang = (es: boolean, k: string) => ({ es: ["Español", "Spanish"], en: ["English", "English"], pt: ["Português", "Portuguese"], ht: ["Kreyòl", "Haitian Creole"] } as Record<string, [string, string]>)[k]?.[es ? 0 : 1] ?? k;

export function PrTabL({ v, desk }: { v: Pr; desk: boolean }) {
  const { E2, pp } = v;
  const fila = (it: Pr["top"][number]): FilaD => {
    const base = { id: it.id, nombre: it.name, meta: it.meta, precio: it.price, foto: it.foto };
    if (it.walk) return { ...base, cta: E2("Cómo llegar", "Directions"), al: v.llegar, ver: () => v.abrir(it.id) };
    if (pp.sinNadie) return { ...base, cta: E2("Llamar", "Call"), al: pp.negocio.telefono ? v.llamar : () => v.abrir(it.id), ver: pp.negocio.telefono ? () => v.abrir(it.id) : undefined };
    return { ...base, cta: it.pide ? E2("Escoger", "Choose") : E2("Ver", "See"), al: () => v.abrir(it.id) };
  };
  return <PestServicio pantalla={desk ? "Ficha · servicios · desktop" : "Ficha · servicios"} es={v.es} notas={v.notes} secs={v.secs.map((s) => ({ title: s.title, items: s.items.map(fila) }))} />;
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
  const cta = walk ? E2("Cómo llegar", "Directions") : llamar ? (pp.negocio.telefono ? s.una ? E2("Llama para tu cita", "Call for your appointment") : E2("Llama para tu consulta", "Call for your consultation") : s.una ? E2("Pide tu cita en la oficina", "Ask at the office for an appointment") : E2("Pide tu consulta en la oficina", "Ask at the office")) : E2("Elegir hora", "Choose a time");
  const go = () => { if (walk) return v.llegar(); if (llamar) return v.llamar(); const q = new URLSearchParams({ s: s.id }); if (con !== "any") q.set("c", con); router.push(`/n/${pp.negocio.id}/tramite?${q.toString()}`); };
  return (
    <HojaSvc es={es} pantalla="Servicio · Profesionales" t={nm(s.name)} foto={s.foto ?? pp.negocio.foto} cerrar={v.cerrar} pie={{ k: s.gx ? E2("Sin la tarifa del gobierno", "Without the government fee") : E2("Total", "Total"), v: P.l, cta, al: go, ic: walk ? "pin" : llamar ? "phone" : "calendar" }}>
      <Precio v={P.l} s={P.s ? enFrase(P.s) : null} />
      {nm(s.desc) ? <p className="lc-gris">{nm(s.desc)}</p> : null}
      {s.k === "fijo" && s.gov > 0 ? (
        <Caja t={E2("El total", "The total")} pantalla="Servicio · el total">
          <Renglon a={E2(`Honorario de ${pp.negocio.nombre}`, `${pp.negocio.nombre} fee`)} b={usd(s.cents)} />
          <Renglon a={E2("Tarifa del gobierno (se paga aparte, a la agencia)", "Government fee (paid separately, to the agency)")} b={usd(s.gov)} />
          <Renglon a={<b>Total</b>} b={`${s.desde ? E2("Desde ", "From ") : ""}${usd(s.cents + s.gov)}`} />
        </Caja>) : null}
      {s.gx ? <Aviso ic="law" t={E2("Este precio no incluye la tarifa del gobierno. Se paga aparte, a la agencia: la oficina te dice cuánto es.", "This price does not include the government fee. It is paid separately, to the agency: the office tells you how much.")} /> : null}
      {s.una ? <Aviso ic="calendar" t={E2("Cita de una vez: ese día se hace y lo pagas en la oficina.", "One-time appointment: it is done that day and you pay at the office.")} /> : null}
      {soloSiGanas(s, pp.h.kind) ? <Aviso ic="dollar" t={E2(`Cobra el ${s.cents / 100} % solo si ganas. Si no ganas, no pagas nada.`, `Charges ${s.cents / 100}% only if you win. If you do not win, you pay nothing.`)} /> : null}
      {s.k === "cons" && s.cred ? <Aviso ic="dollar" t={E2("Si contratas el servicio, la consulta se descuenta del total.", "If you hire the service, the consultation is credited to the total.")} /> : null}
      {grupos.length > 0 ? <Caja t={walk || llamar ? E2("Opciones", "Options") : E2("Lo eliges al pedir", "You choose when booking")} pantalla="Servicio · opciones">{grupos.map((g) => <p key={g.t.es}><b>{nm(g.t)}:</b> {g.o.map((o) => `${nm(o.n)}${o.p ? ` (${o.p > 0 ? "+" : "−"}${usd(Math.abs(o.p))})` : ""}`).join(", ")}</p>)}</Caja> : null}
      {s.no.length > 0 ? <Caja t={E2("Lo que no incluye", "What it does not include")}><Puntos ok={false} L={s.no.map((z) => nm(z))} /></Caja> : null}
      {!walk && gente.length > 0 ? <Elegir t={E2("¿Con quién?", "With whom?")} nombre="pro" L={[{ id: "any", t: E2("Cualquiera", "Anyone"), s: E2("El primero libre", "First available") }, ...gente.map((p) => ({ id: p.id, t: p.nombre, s: [p.lic ? nm(p.lic) : "", p.langs.map((l) => lang(es, l)).join(", ")].filter(Boolean).join(", ") }))].map((o) => ({ ...o, on: con === o.id, al: () => setCon(o.id) }))} /> : null}
      {v.legal ? <Aviso ic="shield" t={E2("Nadie te garantiza un resultado. Si alguien te lo promete, desconfía.", "No one can guarantee a result. If someone promises one, be wary.")} tono="aviso" /> : null}
    </HojaSvc>
  );
}
