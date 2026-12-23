"use client";
/* 9al-7 (BQ; plan docs/diseno/plan/alcohol.md §4.5; maqueta app/diseno-alcohol/AlcoholAdmin.tsx › Reglas, ReglaNueva, Direcciones) · Catálogo › Alcohol:
   las reglas por tipo de licencia (límites por clase, qué se entrega, opciones, marca del abogado) y las direcciones donde no se entrega alcohol, por código
   postal. Cada cambio es una versión nueva o una zona nueva con motivo, y vale solo cuando OTRA persona del equipo lo confirma (alcohol_confirmaciones).
   Las horas de la versión nueva parten de las de la versión vigente (su editor por día queda para la revisión del abogado: LAUNCH). */
import * as UI from "@tolatino/ui";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useState, type ComponentType, type ReactNode } from "react";
import type { AlcCatalogo, Propuesta } from "@/lib/admin-alcohol";
import { CLASES_ALCOHOL, CLASE_ALCOHOL_NOMBRE, ZONAS_ALCOHOL, ZONA_ALCOHOL, horaDeMinuto, mlAOz, type ClaseAlcohol } from "@/lib/alcohol-comun";
import type { ReglaAlcohol } from "@/lib/alcohol-reglas";
import { alcCatalogoConfirmar, alcPropuestaCancelar, reglaProponer, zonaProponer, zonaRetirarProponer } from "./acciones-alcohol";
import type { ResAdm } from "./acciones-colas";
import type { Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";
import { enteroDe, leerEntero, malEscrito, tecleo } from "@/lib/numero-escrito";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A = UI as unknown as Record<"AdminNote" | "DenseTable", ComponentType<any>>;

export function CatalogoAlcohol({ d, puede, desk, setConf, run, historial }: { d: AlcCatalogo; puede: boolean; desk: boolean; setConf: (c: Confirmar) => void; run: (f: () => Promise<ResAdm>) => void; historial: ReactNode }) {
  const { E2 } = useE2(), en = E2("", "x") === "x";
  const [vista, setVista] = useState<"reglas" | "zonas">("reglas"), [editando, setEditando] = useState<ReglaAlcohol | null>(null);
  const tipoL = (k: string) => { const t = d.tipos.find((x) => x.key === k); return t ? E2(t.t.es, t.t.en) : k; };
  const tramo = (t: [number, number] | null) => (t ? `${horaDeMinuto(t[0])} – ${horaDeMinuto(t[1])}` : E2("Cerrado", "Closed"));
  const cuando = (iso: string) => new Date(iso).toLocaleString(en ? "en-US" : "es-US", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
  const sinAbogado = d.reglas.some((r) => !r.abogado);
  const si = (v: unknown) => (v ? E2("sí", "yes") : E2("no", "no"));
  const zonaL = (k: unknown) => { const z = ZONA_ALCOHOL[String(k) as keyof typeof ZONA_ALCOHOL]; return z ? E2(z.es, z.en) : String(k); };
  /* El paso 2 muestra lo que cambia: antes (la versión vigente o la zona) → después (lo propuesto), con la marca del abogado. */
  const antesDespues = (p: Propuesta): string[] => {
    const x = p.payload as { tipo?: string; ml?: Record<string, unknown>; entrega?: unknown; transportista?: boolean; ramp?: boolean; soloTarjeta?: boolean; unPedidoActivo?: boolean; abogado?: boolean; nombre?: string; zips?: unknown; zona?: string };
    if (p.kind === "regla_version") {
      const r = d.reglas.find((y) => y.tipo === x.tipo), L: string[] = [];
      for (const k of CLASES_ALCOHOL) { const a = r ? r.ml[k] : null, b = Number(x.ml?.[k]); if (a !== b) L.push(`${E2(CLASE_ALCOHOL_NOMBRE[k].es, CLASE_ALCOHOL_NOMBRE[k].en)}: ${a ?? "—"} → ${b} ml`); }
      const ent = Array.isArray(x.entrega) ? (x.entrega as ClaseAlcohol[]) : [], nom = (l: ClaseAlcohol[]) => (l.length ? l.map((k) => E2(CLASE_ALCOHOL_NOMBRE[k]?.es ?? k, CLASE_ALCOHOL_NOMBRE[k]?.en ?? k)).join(", ") : E2("nada", "nothing"));
      if (!r || [...r.entrega].sort().join() !== [...ent].sort().join()) L.push(`${E2("Entrega", "Delivers")}: ${r ? nom(r.entrega) : "—"} → ${nom(ent)}`);
      for (const [k, t] of [["transportista", E2("Licencia de transportista", "Transporter license")], ["ramp", "RAMP"], ["soloTarjeta", E2("Solo con tarjeta", "Card only")], ["unPedidoActivo", E2("Un pedido a la vez", "One order at a time")], ["abogado", E2("Confirmado por el abogado", "Confirmed by the lawyer")]] as const)
        if (!r || !!r[k] !== !!x[k]) L.push(`${t}: ${r ? si(r[k]) : "—"} → ${si(x[k])}`);
      return L.length ? L : [E2("Sin cambios frente a la versión vigente", "No changes from the current version")];
    }
    if (p.kind === "zona_agregar") return [`${E2("Nueva", "New")}: ${String(x.nombre ?? "")} · ${zonaL((p.payload as { tipo?: string }).tipo)} · ${Array.isArray(x.zips) ? (x.zips as string[]).join(", ") : ""}`];
    const z = d.zonas.find((y) => y.id === String(x.zona));
    return [`${E2("Se retira", "Retired")}: ${z ? `${z.nombre} · ${z.zips.join(", ")}` : String(x.zona ?? "")}`];
  };
  const confirmar = (p: Propuesta) => setConf({ titulo: E2("Confirmar · paso 2 de 2", "Confirm · step 2 of 2"), sub: `${E2("Antes → después", "Before → after")}: ${antesDespues(p).join(" · ")}. ${E2(`Lo propuso ${p.quien}: «${p.motivo ?? ""}». Al confirmar, rige ya.`, `Proposed by ${p.quien}: “${p.motivo ?? ""}”. Once confirmed, it applies now.`)}`,
    cta: E2("Confirmar", "Confirm"), ini: E2("Revisé el antes y el después", "I reviewed the before and after"), nota: "interna", hacer: (m) => alcCatalogoConfirmar(p.id, m) });
  const prop: Bloque[] = d.propuestas.length ? [{ type: "group", k: E2("ESPERAN A OTRA PERSONA", "WAITING FOR ANOTHER PERSON") }, { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : undefined, items: d.propuestas.map((p) => ({
    key: p.id, icon: p.kind === "regla_version" ? "law" : "pin", t: p.kind === "regla_version" ? E2(`Versión nueva · ${tipoL(String(p.payload.tipo))}`, `New version · ${tipoL(String(p.payload.tipo))}`) : p.kind === "zona_agregar" ? E2(`Zona nueva · ${String(p.payload.nombre)}`, `New area · ${String(p.payload.nombre)}`) : E2("Retirar una zona", "Retire an area"),
    s: `${antesDespues(p).join(" · ")} — ${p.quien} · ${cuando(p.at)}${p.motivo ? ` · ${p.motivo}` : ""}`, tag: p.mia ? E2("TUYA", "YOURS") : E2("PASO 2", "STEP 2"), tone: "action", compact: true, chev: false,
    acts: puede ? [...(!p.mia ? [{ l: E2("Confirmar", "Confirm"), v: "primary", onClick: () => confirmar(p) }] : []),
      { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => setConf({ titulo: E2("¿Por qué se cancela?", "Why is it cancelled?"), nota: "interna", hacer: (m) => alcPropuestaCancelar(p.id, m) }) }] : undefined })) }] : [];

  if (editando) return <ReglaNueva r={editando} tipo={tipoL(editando.tipo)} onBack={() => setEditando(null)} setConf={setConf} />;
  const B: Bloque[] = [
    { type: "chips", items: [{ l: E2("Reglas", "Rules"), v: vista === "reglas" ? "selected" : "filter", onClick: () => setVista("reglas") }, { l: E2("Direcciones sin alcohol", "No-alcohol addresses"), v: vista === "zonas" ? "selected" : "filter", onClick: () => setVista("zonas") }] },
    ...prop,
  ];
  if (vista === "reglas") {
    if (sinAbogado) B.splice(1, 0, { type: "note", tone: "warn", icon: "warning", t: E2("Hay reglas con valores de fábrica sin confirmar por el abogado. Ninguna regla se enciende en producción sin esa confirmación.", "Some rules have factory values not confirmed by the lawyer. No rule goes live in production without that confirmation.") });
    B.push({ type: "rows", k: E2("REGLAS VIGENTES · PENSILVANIA", "CURRENT RULES · PENNSYLVANIA"), cols: desk ? "repeat(2,minmax(0,1fr))" : undefined, items: d.reglas.map((r) => ({
      key: r.id, icon: "law", t: tipoL(r.tipo),
      s: `${E2("Lun", "Mon")} ${tramo(r.horas["1"])} · ${E2("Dom", "Sun")} ${tramo(r.horasDomingo)} · ${CLASES_ALCOHOL.map((k) => `${E2(CLASE_ALCOHOL_NOMBRE[k].es, CLASE_ALCOHOL_NOMBRE[k].en)} ${r.ml[k] ? `${mlAOz(r.ml[k])} oz` : "0"}`).join(" · ")} · ${r.entrega.length ? E2(`Entrega: ${r.entrega.map((k) => CLASE_ALCOHOL_NOMBRE[k].es).join(", ")}`, `Delivers: ${r.entrega.map((k) => CLASE_ALCOHOL_NOMBRE[k].en).join(", ")}`) : E2("No entrega", "No delivery")}`,
      tag: r.abogado ? E2("CONFIRMADA", "CONFIRMED") : E2("SIN CONFIRMAR", "UNCONFIRMED"), tone: r.abogado ? "signal" : "pro", compact: true, chev: false,
      acts: puede ? [{ l: E2("Nueva versión", "New version"), v: "secondary", onClick: () => setEditando(r) }] : undefined })) });
  } else {
    B.push({ type: "rows", k: E2("DONDE NO SE ENTREGA ALCOHOL", "WHERE ALCOHOL IS NOT DELIVERED"), cols: desk ? "repeat(2,minmax(0,1fr))" : undefined, items: d.zonas.length ? d.zonas.map((z) => ({
      key: z.id, icon: "pin", t: z.nombre, s: `${E2(ZONA_ALCOHOL[z.tipo as keyof typeof ZONA_ALCOHOL]?.es ?? z.tipo, ZONA_ALCOHOL[z.tipo as keyof typeof ZONA_ALCOHOL]?.en ?? z.tipo)} · ${z.zips.join(", ") || E2("polígono", "polygon")} · ${z.motivo}`,
      tag: z.activa ? E2("ACTIVA", "ACTIVE") : E2("RETIRADA", "RETIRED"), tone: z.activa ? "danger" : "neutral", compact: true, chev: false,
      acts: puede && z.activa ? [{ l: E2("Retirar", "Retire"), v: "secondary", onClick: () => setConf({ titulo: E2(`Retirar ${z.nombre}`, `Retire ${z.nombre}`), sub: E2("Otra persona del equipo lo confirma.", "Another team member confirms it."), nota: "interna", hacer: (m) => zonaRetirarProponer(z.id, m) }) }] : undefined })) : [{ key: "0", icon: "pin", t: E2("Sin zonas", "No areas"), compact: true, chev: false }] });
  }
  return (
    <>
      <PanelBloques bloques={B} />
      {vista === "zonas" && puede ? <ZonaNueva d={d} setConf={setConf} /> : null}
      <A.AdminNote tone="ink" icon="lock">{E2("Cada cambio vale solo cuando otra persona del equipo lo confirma. Los pedidos ya pagados guardan la regla con la que se vendieron. Nada se sobrescribe.", "Each change counts only when another team member confirms it. Orders already paid keep the rule they were sold under. Nothing is overwritten.")}</A.AdminNote>
      <PanelBloques bloques={[{ type: "group", k: E2("HISTORIAL RECIENTE", "RECENT HISTORY") }]} />
      {historial}
    </>);
}

/* Una versión nueva: los límites por clase (en ml de cada pedido), qué se entrega, las opciones y la marca del abogado, con motivo. */
function ReglaNueva({ r, tipo, onBack, setConf }: { r: ReglaAlcohol; tipo: string; onBack: () => void; setConf: (c: Confirmar) => void }) {
  const { E2 } = useE2();
  const [ml, setMl] = useState<Record<ClaseAlcohol, string>>({ cerveza: String(r.ml.cerveza), vino: String(r.ml.vino), rtd: String(r.ml.rtd), licor: String(r.ml.licor) });
  const [ent, setEnt] = useState<ClaseAlcohol[]>(r.entrega), [o, setO] = useState({ transportista: r.transportista, ramp: r.ramp, soloTarjeta: r.soloTarjeta, unPedidoActivo: r.unPedidoActivo, abogado: false });
  const nums = CLASES_ALCOHOL.every((k) => enteroDe(ml[k]) <= 60000);
  const fila = (key: keyof typeof o, icon: string, t: string, s: string) => ({ key, icon, t, s, compact: true, tgOn: o[key], onTg: () => setO({ ...o, [key]: !o[key] }) });
  const B: Bloque[] = [
    { type: "head", onBack, eye: E2("CATÁLOGO · ALCOHOL · REGLAS", "CATALOG · ALCOHOL · RULES"), t: E2(`Nueva versión · ${tipo}`, `New version · ${tipo}`), s: E2("Parte de la versión vigente. Los pedidos ya pagados siguen con la regla con la que se vendieron. Otra persona del equipo la confirma.", "Starts from the current version. Orders already paid keep the rule they were sold under. Another team member confirms it.") },
    ...CLASES_ALCOHOL.map((k): Bloque => ({ type: "field", k: E2(`${CLASE_ALCOHOL_NOMBRE[k].es.toUpperCase()} · MÁXIMO POR PEDIDO`, `${CLASE_ALCOHOL_NOMBRE[k].en.toUpperCase()} · MAX PER ORDER`), val: ml[k], onChange: (v: string) => setMl({ ...ml, [k]: tecleo(v) }), im: "numeric", suf: "ml", max: 9, help: malEscrito(E2, ml[k], leerEntero) ?? (enteroDe(ml[k]) >= 0 ? `${mlAOz(enteroDe(ml[k]))} oz` : undefined )})),
    { type: "chips", k: E2("QUÉ SE ENTREGA", "WHAT IS DELIVERED"), items: CLASES_ALCOHOL.map((k) => ({ l: E2(CLASE_ALCOHOL_NOMBRE[k].es, CLASE_ALCOHOL_NOMBRE[k].en), v: ent.includes(k) ? "selected" : "filter", onClick: () => setEnt(ent.includes(k) ? ent.filter((x) => x !== k) : [...ent, k]) })) },
    { type: "rows", k: E2("OPCIONES", "OPTIONS"), items: [
      fila("transportista", "truck", E2("Exige licencia de transportista", "Requires a transporter license"), E2("Para entregar", "To deliver")),
      fila("ramp", "shield", E2("Exige constancia RAMP", "Requires a RAMP certificate"), E2("Quien entrega", "Whoever delivers")),
      fila("soloTarjeta", "card", E2("Solo con tarjeta", "Card only"), E2("Sin efectivo", "No cash")),
      fila("unPedidoActivo", "bag", E2("Un pedido con alcohol a la vez", "One alcohol order at a time"), E2("Por persona", "Per person"))] },
    { type: "rows", k: E2("CONFIRMACIÓN LEGAL", "LEGAL CONFIRMATION"), items: [fila("abogado", "law", E2("Confirmado por el abogado", "Confirmed by the lawyer"), E2("Sin esta marca la versión queda «sin confirmar» y no se enciende en producción.", "Without this mark the version stays “unconfirmed” and does not go live in production."))] },
    { type: "acts", items: [{ l: E2("Proponer la versión", "Propose the version"), v: "primary", icon: "check", off: !nums, onClick: () => nums && setConf({ titulo: E2(`Versión nueva · ${tipo}`, `New version · ${tipo}`), sub: E2("Qué cambia y por qué (de 3 a 200 letras). Otra persona del equipo la confirma.", "What changes and why (3 to 200 characters). Another team member confirms it."), nota: "interna",
      hacer: (m) => reglaProponer({ tipo: r.tipo, horas: r.horas, horasDomingo: r.horasDomingo, ml: Object.fromEntries(CLASES_ALCOHOL.map((k) => [k, enteroDe(ml[k])])), entrega: ent, ...o }, m) }) }, { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: onBack }] },
  ];
  return <PanelBloques bloques={B} />;
}

/* Una zona nueva por códigos postales (sin mapa: el polígono queda para cuando haga falta). */
function ZonaNueva({ d, setConf }: { d: AlcCatalogo; setConf: (c: Confirmar) => void }) {
  const { E2 } = useE2();
  const [ciudad, setCiudad] = useState<string | null>(d.ciudades.length === 1 ? d.ciudades[0]!.id : null), [tipo, setTipo] = useState<string>("municipio_seco"), [nombre, setNombre] = useState(""), [zips, setZips] = useState("");
  const lista = zips.split(/[\s,]+/).filter(Boolean), ok = nombre.trim().length >= 2 && lista.length > 0 && lista.every((z) => /^\d{5}$/.test(z));
  const B: Bloque[] = [
    { type: "group", k: E2("AGREGAR UNA ZONA", "ADD AN AREA") },
    { type: "chips", k: E2("CIUDAD", "CITY"), items: [...(d.ciudades.length > 1 ? [{ l: E2("Todo el estado", "Whole state"), v: ciudad === null ? "selected" : "filter", onClick: () => setCiudad(null) }] : []), ...d.ciudades.map((c) => ({ l: c.nombre, v: ciudad === c.id ? "selected" : "filter", onClick: () => setCiudad(c.id) }))] },
    { type: "chips", k: E2("TIPO", "TYPE"), items: ZONAS_ALCOHOL.map((k) => ({ l: E2(ZONA_ALCOHOL[k].es, ZONA_ALCOHOL[k].en), v: tipo === k ? "selected" : "filter", onClick: () => setTipo(k) })) },
    { type: "field", k: E2("NOMBRE", "NAME"), val: nombre, onChange: setNombre, max: 120 },
    { type: "field", k: E2("CÓDIGOS POSTALES", "ZIP CODES"), val: zips, onChange: (v: string) => setZips(v.replace(/[^\d,\s]/g, "").slice(0, 600)), im: "numeric", ph: "18201, 18202", help: E2("De 5 números, separados por coma.", "5 digits, separated by commas."), max: 600 },
    { type: "acts", items: [{ l: E2("Proponer la zona", "Propose the area"), v: "primary", icon: "plus", off: !ok, onClick: () => ok && setConf({ titulo: E2(`Zona nueva · ${nombre}`, `New area · ${nombre}`), sub: E2("Otra persona del equipo la confirma.", "Another team member confirms it."), nota: "interna", hacer: (m) => zonaProponer({ ciudad, tipo, nombre, zips: lista }, m) }) }] },
  ];
  return <PanelBloques bloques={B} />;
}
