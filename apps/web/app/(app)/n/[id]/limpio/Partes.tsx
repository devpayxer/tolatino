"use client";
/* 30 dic (MG) · Las pestañas de la página nueva que no venden: Equipo, Horario, Antes de ir y Relacionados. Los datos son los de lib/ficha.ts. */
import { Foto } from "@tolatino/ui";
import { bajito, Ic, mayu, Verificado } from "@tolatino/ui/limpio-cliente";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MiniMapa } from "@/app/_dir/MiniMapa";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { contarToque } from "@/lib/contar-toque";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { ficha } from "@/lib/ficha";
import { Cara, enFrase } from "./Comun";

export type F = NonNullable<Awaited<ReturnType<typeof ficha>>> & { guardado: boolean };
export type Persona = { id: string; name: string; short: string; role: string; prox: string; como: string; foto: string | null; owner: boolean; silla: number | null; desde?: string; nada?: string };

export function Equipo({ gente, es, cita, silla }: { gente: Persona[]; es: boolean; cita: ((id: string) => void) | null; silla: ((n: number) => void) | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return <div data-screen-label="Ficha · equipo">{gente.map((p) => <div key={p.id} className="lcn-eqf" data-persona={p.id}><Cara foto={p.foto} nombre={p.name} /><span><b>{p.name}</b>{p.role ? <small>{p.role}</small> : null}{p.desde ? <small>{p.desde}</small> : null}{p.nada ? <small>{p.nada}</small> : null}{p.prox ? <small className="lc-abi" style={{ color: "var(--tl-lim-verde-tinta)" }}>{p.prox}</small> : null}{p.como ? <small>{p.como}</small> : null}</span>
    {cita || (silla && p.silla != null) ? <span className="lcn-eqb">{cita ? <button type="button" className="lc-b2" aria-label={`${E2("Hacer cita con", "Book with")} ${p.short}`} onClick={() => cita(p.id)}>{E2("Hacer cita", "Book")}</button> : null}{silla && p.silla != null ? <button type="button" className="lc-lnk" style={{ justifyContent: "center" }} aria-label={`${E2("Ver la página de", "See the page of")} ${p.short}`} onClick={() => silla(p.silla!)}>{E2("Ver su página", "See profile")}</button> : null}</span> : null}</div>)}</div>;
}

const DIAS = (E2: (a: string, b: string) => string) => [E2("Lunes", "Monday"), E2("Martes", "Tuesday"), E2("Miércoles", "Wednesday"), E2("Jueves", "Thursday"), E2("Viernes", "Friday"), E2("Sábado", "Saturday"), E2("Domingo", "Sunday")];
const fecha = (x: string, es: boolean) => x.replace(/\d{4}-\d{2}-\d{2}/g, (d) => new Intl.DateTimeFormat(es ? "es-US" : "en-US", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`))).replace(" – ", E2a(es));
const E2a = (es: boolean) => (es ? " al " : " to ");
export function Horario({ f, es, estado, llegar }: { f: F; es: boolean; estado: string; llegar: (() => void) | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), c = f.horario.data.hpChanges.filter((x) => x.text), falta = f.horario.data.hpCountdown;
  return <div data-screen-label="Ficha · horario">
    <p className={f.abierto ? "lc-abi" : "lc-cer"}>{estado}</p>{falta && f.horario.nextLabel ? <p className="lc-gris">{f.horario.nextLabel} {falta}</p> : null}
    <dl className="lcn-sem">{f.semana.map((w, i) => <div key={w.d + i} data-hoy={w.hoy ? "" : undefined}><dt>{DIAS(E2)[i]}{w.hoy ? E2(", hoy", ", today") : ""}</dt><dd>{w.v.split(" · ").map((x) => <span key={x} style={{ display: "block" }}>{x.replace(" – ", E2(" a ", " to "))}</span>)}</dd></div>)}</dl>
    <h3>{E2("Días distintos", "Different days")}</h3>{c.length ? <dl className="lcn-sem">{c.map((x) => <div key={x.dateLong + x.name}><dt>{mayu(fecha(x.dateLong, es))}{x.name ? <small>{x.name}</small> : null}</dt><dd className={x.text === E2("Cerrado", "Closed") ? "lc-cer" : ""}>{x.text.replace(/ – /g, E2(" a ", " to ")).replace(/ · /g, ", ")}</dd></div>)}</dl> : <p className="lc-gris">{E2("Ningún cambio en los próximos días.", "No changes coming up.")}</p>}
    <h3>{f.direccion ? E2("Cómo llegar", "Directions") : E2("Dónde va", "Where they go")}</h3>
    {f.lat != null && f.lng != null ? <div className="lcn-map"><MiniMapa centro={[f.lat, f.lng]} zona={!f.direccion} z={f.direccion ? 16 : 14} etiqueta={f.direccion ? E2("Cómo llegar", "Directions") : E2("Dónde va", "Service area")} al={llegar ?? undefined} /></div> : null}
    <div className="lcn-dir"><span><b>{f.direccion ?? f.zona}</b><small>{f.direccion ? [mayu(bajito(f.ciudad)) + `, ${f.estadoUS}`, f.dist !== "—" ? E2(`a ${f.dist}`, `${f.dist} away`) : ""].filter(Boolean).join(", ") : E2("Va a tu casa", "Comes to you")}</small></span>{llegar ? <button type="button" className="lc-b2" onClick={llegar}><Ic n="giro" s={19} />{E2("Cómo llegar", "Directions")}</button> : null}</div>
    {f.amen.length ? <><h3>{f.direccion ? E2("Lo que tiene", "What it has") : E2("Cómo trabaja", "How they work")}</h3><ul className="lcn-ame">{f.amen.map((a) => <li key={a.l}><Ic n="ok" s={18} />{a.l}</li>)}</ul></> : null}
  </div>;
}

export function Antes({ f, es, dep, cxh }: { f: F; es: boolean; dep: string; cxh: number }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [o, setO] = useState(dep ? -1 : 0), R: [string, string, boolean][] = dep ? [
    [E2("Llegas a tu cita", "You show up"), E2("Se descuenta", "Taken off the total"), true], [E2("El negocio rechaza o no responde a tiempo", "The business declines or does not reply in time"), E2("Se libera", "Released"), true],
    [E2(`Cancelas con ${cxh} horas o más`, `You cancel ${cxh} hours or more ahead`), E2("Se libera", "Released"), true], [E2(`Cancelas con menos de ${cxh} horas o no llegas`, `You cancel under ${cxh} hours or do not show`), `${E2("Se cobra", "Charged")} ${dep}`, false]] : [];
  return <div data-screen-label="Ficha · antes de ir">
    {dep ? <div className="lcn-dep"><h3>{E2(`Tu depósito de ${dep}`, `Your ${dep} deposit`)}</h3><dl>{R.map(([k, v, si]) => <div key={k}><dt>{k}</dt><dd className={si ? "lc-abi" : "lc-cer"}>{v}</dd></div>)}</dl><p className="lc-gris">{E2("Se retiene en tu tarjeta; no se cobra hasta que pase algo de esta lista.", "Held on your card; nothing is charged until something on this list happens.")}</p></div> : null}
    {f.faqs.map((q, i) => <div key={q.q} className="lcn-faq" data-si={o === i ? "" : undefined}><button type="button" aria-expanded={o === i} onClick={() => setO(o === i ? -1 : i)}><b>{q.q}</b><Ic n="abajo" s={20} /></button>{o === i ? <p>{q.a}</p> : null}</div>)}
  </div>;
}

export function Relacionados({ f, es }: { f: F; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), grupos = [...new Set(f.relacionados.map((x) => x.grupo))];
  return <div data-screen-label="Ficha · relacionados">{grupos.map((g) => <section key={g}><h3>{mayu(bajito(g))}</h3><div className="lcn-relp">{f.relacionados.filter((x) => x.grupo === g).map((x) => {
    const l = x.movil ? (x.telefono ? () => { contarToque(x.id, "call", "relacionados"); location.href = `tel:${x.telefono}`; } : null) : x.lat != null && x.lng != null ? () => { contarToque(x.id, "directions", "relacionados"); abrirComoLlegar({ lat: x.lat!, lng: x.lng! }); } : null;
    return <div key={x.id} className="lcn-rel"><span data-f="">{x.foto ? <Foto src={x.foto} alt="" ancho={96} /> : <Ic n="tienda" s={34} />}</span><div>
      <button type="button" data-relacionado={x.id} onClick={() => router.push(`/n/${x.id}`)}><span className="lc-tn"><b>{x.nombre}</b>{x.verificado ? <Verificado l={E2("Verificado", "Verified")} /> : null}</span><span className="lc-td">{enFrase(x.meta).replace(/^★ — \(0\)/, E2("Nuevo", "New"))}</span><span className={x.abierto ? "lc-abi" : "lc-cer"}>{x.abierto ? E2("Abierto", "Open") : E2("Cerrado", "Closed")}</span>{x.nota ? <span className="lc-td">«{x.nota}»</span> : null}{x.chips.length ? <span className="lc-td">{x.chips.join(", ")}</span> : null}</button>
      <div className="lcn-relb"><button type="button" className="lc-b2" aria-label={`${x.cta}: ${x.nombre}`} onClick={() => router.push(`/n/${x.id}`)}>{x.cta}</button>{l ? <button type="button" className="lc-b2" aria-label={`${x.movil ? E2("Llamar a", "Call") : E2("Cómo llegar a", "Directions to")} ${x.nombre}`} onClick={l}>{x.movil ? E2("Llamar", "Call") : E2("Cómo llegar", "Directions")}</button> : null}</div>
    </div></div>; })}</div></section>)}</div>;
}
