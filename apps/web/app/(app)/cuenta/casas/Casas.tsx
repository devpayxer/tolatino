"use client";
/* USR-CASAS · Mi casa (Hogar H-7). Comparado (regla 4): Thumbtack (el perfil de la casa se llena una vez y cada pro llega sabiendo) y Centriq (la casa con sus equipos y lo que toca).
   Compuesto con los bloques de Mi cuenta (Marco), como Mis vehículos. */
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ANIO, CALEF, CALENT, DUENO, EDAD, MASCOTAS, metaCasa, TIPO } from "@/lib/casa-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { HojaForma } from "../limpio/HojaForma";
import { useLimpio } from "../limpio/Interruptor";
import { Casa } from "./[id]/Casa";
import type { ComponentProps } from "react";
import type { MiCasa } from "@/lib/mi-casa";
import { refrescar } from "@/lib/nativo/senal";
import { Marco, useCuentaUi, type Bloque, type Campo, type Yo } from "../Marco";
import { casaElegir, casaGuardar, casaQuitar } from "./acciones";
import { faltaDeCasa } from "../../n/[id]/Oficios";

type F = Record<"address" | "kind" | "tenure" | "beds" | "baths" | "sqft" | "year" | "pets" | "heat" | "heatAge" | "wh" | "whAge" | "access", string>;
const deCasa = (c: MiCasa | null, dir: string): F => ({ address: c?.address ?? dir, kind: c?.kind ?? "", tenure: c?.tenure ?? "", beds: c?.beds != null ? String(c.beds) : "", baths: c?.baths != null ? String(c.baths) : "", sqft: c?.sqft ? String(c.sqft) : "",
  year: c?.year ?? "", pets: c?.pets ?? "", heat: c?.heat ?? "", heatAge: c?.heatAge ?? "", wh: c?.wh ?? "", whAge: c?.whAge ?? "", access: c?.access ?? "" });

export function Casas({ es, yo, casas, dirs, nueva, det }: { det?: Omit<ComponentProps<typeof Casa>, "es" | "yo"> | null; es: boolean; yo: Yo; casas: MiCasa[]; dirs: { id: string; t: string }[]; nueva: string | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), ui = useCuentaUi(), [ocupado, start] = useTransition(), limpio = useLimpio();
  const [edita, setEdita] = useState<MiCasa | null>(null), [f, setF] = useState<F | null>(() => (dirs.some((d) => d.id === nueva) && !casas.some((c) => c.address === nueva) ? deCasa(null, nueva!) : null)), [err, setErr] = useState("");
  const libres = dirs.filter((d) => !casas.some((x) => x.address === d.id)); // una casa por dirección: la que ya tiene casa se edita, no se agrega encima
  const abrir = (c: MiCasa | null) => {
    if (!c && !libres.length) return router.push(`/cuenta/direcciones/nueva?volver=${encodeURIComponent("/cuenta/casas")}`);
    setErr(""); setEdita(c); setF(deCasa(c, libres[0]?.id ?? "")); if (!limpio) window.scrollTo(0, 0);
  };
  const cerrar = () => { setF(null); setEdita(null); setErr(""); };
  const guardar = () => { if (!f || ocupado) return; start(async () => {
    const r = await casaGuardar({ address: f.address, kind: f.kind, tenure: f.tenure, beds: f.beds ? Number(f.beds) : null, baths: f.baths ? Number(f.baths) : null, sqft: f.sqft ? Number(f.sqft) : null, year: f.year || null, pets: f.pets || null,
      heat: f.heat || null, heatAge: f.heatAge || null, wh: f.wh || null, whAge: f.whAge || null, access: f.access || null, mantener: !!edita }).catch(() => null);
    if (!r?.ok) { setErr(r ? (es ? r.msg.es : r.msg.en) : E2("No se pudo guardar. Revisa tu conexión.", "Could not save. Check your connection.")); if (!limpio) window.scrollTo(0, 0); return; }
    cerrar(); ui.toast(E2("Casa guardada.", "Home saved.")); refrescar(router);
  }); };
  const usar = (c: MiCasa) => start(async () => { const r = await casaElegir(c.id).catch(() => null); if (r?.ok) { ui.toast(E2("Ahora es tu casa principal.", "Now your main home.")); refrescar(router); } else ui.toast(E2("No se pudo. Recarga la página.", "Could not do it. Reload the page.")); });
  const quitar = (c: MiCasa) => ui.setHoja({ title: E2("¿Quitar esta casa?", "Remove this home?"), sub: E2("Deja de salir al pedir un servicio y se apagan sus recordatorios. Las citas que ya tuviste no cambian.", "It no longer shows when you request a service and its reminders turn off. Your past bookings do not change."),
    yes: E2("Quitar", "Remove"), peligro: true, onYes: () => start(async () => { const r = await casaQuitar(c.id).catch(() => null);
      ui.toast(r?.ok ? E2("Casa quitada.", "Home removed.") : r ? (es ? r.msg.es : r.msg.en) : E2("No se pudo quitar. Recarga la página.", "Could not remove it. Reload the page.")); refrescar(router); }) });

  const pon = (k: keyof F, v: string) => { setF((x) => (x ? { ...x, [k]: v } : x)); setErr(""); };
  const ch = (k: keyof F, l: [string, string, string][]) => l.map(([v, a, b]) => ({ l: E2(a, b), on: f?.[k] === v, onClick: () => pon(k, f?.[k] === v ? "" : v) }));
  const campo = (k: keyof F, t: string, l: [string, string, string][], opcional = true, h?: string): Campo => ({ k: t, opt: opcional ? E2("OPCIONAL", "OPTIONAL") : undefined, v: "", onV: () => undefined, chips: ch(k, l), h });
  const n = (l: string[]): [string, string, string][] => l.map((x) => [x.replace("+", ""), x, x]);
  const form: (Bloque | false)[] = f ? [
    !!err && { type: "note", tone: "danger", ic: "warning", s: err, fallo: limpio },
    { type: "form", fields: [
      { k: E2("DIRECCIÓN", "ADDRESS"), v: "", onV: () => undefined, chips: edita ? [{ l: edita.dir, on: true, onClick: () => pon("address", edita.address) }] : libres.map((d) => ({ l: d.t, on: f.address === d.id, onClick: () => pon("address", d.id) })),
        h: edita ? E2("Para otra dirección, agrega otra casa.", "For another address, add another home.") : undefined },
      campo("kind", E2("TIPO", "TYPE"), TIPO, false), campo("tenure", E2("¿ERES DUEÑO?", "DO YOU OWN IT?"), DUENO, false),
      campo("beds", E2("CUARTOS", "BEDROOMS"), n(["1", "2", "3", "4", "5+"])), campo("baths", E2("BAÑOS", "BATHROOMS"), n(["1", "1.5", "2", "3+"])),
      { k: E2("PIES²", "SQ FT"), opt: E2("OPCIONAL", "OPTIONAL"), v: f.sqft, onV: (x) => pon("sqft", x.replace(/\D/g, "").slice(0, 5)), im: "numeric", ph: E2("Ej.: 1400", "E.g. 1400"), max: 5 },
      campo("year", E2("AÑO DE LA CASA", "YEAR BUILT"), ANIO), campo("pets", E2("MASCOTAS", "PETS"), MASCOTAS),
      campo("heat", E2("CALEFACCIÓN", "HEATING"), CALEF), campo("heatAge", E2("EDAD DE LA CALEFACCIÓN", "HEATING AGE"), EDAD),
      campo("wh", E2("CALENTADOR DE AGUA", "WATER HEATER"), CALENT), campo("whAge", E2("EDAD DEL CALENTADOR", "WATER HEATER AGE"), EDAD),
      { k: E2("DÓNDE ESTACIONAR Y CÓMO ENTRAR", "PARKING AND ACCESS"), opt: E2("OPCIONAL", "OPTIONAL"), v: f.access, onV: (x) => pon("access", x), max: 120, ph: E2("Ej.: entrada al lado, timbre no sirve", "E.g. side entrance, doorbell is broken") },
    ] },
    { type: "note", tone: "info", ic: "lock", s: E2("La dirección exacta solo la ve el negocio que confirma tu visita.", "Only the business that confirms your visit sees the exact address.") },
    !!faltaDeCasa(es, f.address, f.kind, f.tenure) && { type: "note", tone: "warn", ic: "info", s: faltaDeCasa(es, f.address, f.kind, f.tenure) },
    { type: "acts", btns: [[E2("Guardar casa", "Save home"), "primary", "check", guardar, ocupado || !f.address || !f.kind || !f.tenure], [E2("Volver", "Back"), "secondary", "chevronLeft", cerrar]], cols: "repeat(2,minmax(0,220px))" },
  ] : [];
  const lista: (Bloque | false)[] = [
    casas.length ? { type: "rows", rows: casas.map((c) => ({ key: c.id, ic: "home", al: "flex-start" as const, t: c.dir, chev: true, on: () => router.push(`/cuenta/casas/${c.id}`),
      tag: c.tocan ? [E2(`${c.tocan} ${c.tocan === 1 ? "YA TOCA" : "YA TOCAN"}`, `${c.tocan} DUE NOW`), "action"] as [string, string] : !c.viva ? [E2("SIN DIRECCIÓN", "NO ADDRESS"), "danger"] as [string, string] : c.def ? [E2("PRINCIPAL", "MAIN"), "neutral"] as [string, string] : null,
      s: metaCasa(c, es), x: !c.viva ? E2("Borraste esta dirección: ya no sale al pedir un servicio.", "You deleted this address: it no longer shows when you request a service.") : c.equipos ? E2(`${c.equipos} ${c.equipos === 1 ? "equipo guardado" : "equipos guardados"}.`, `${c.equipos} ${c.equipos === 1 ? "item" : "items"} saved.`) : undefined,
      acts: [...(c.viva ? [[E2("Editar", "Edit"), "secondary", () => abrir(c)] as [string, string, () => void]] : []), ...(c.def || !c.viva ? [] : [[E2("Usar esta", "Use this one"), "secondary", () => usar(c)] as [string, string, () => void]]), [E2("Quitar", "Remove"), "secondary", () => quitar(c)]] as [string, string, () => void][] })) }
      : { type: "empty", ic: "home", t: E2("Sin casa guardada", "No home saved"), s: E2("Guárdala una vez: cada negocio llega preparado, y aquí quedan sus equipos, sus garantías y lo que se le ha hecho.", "Save it once: each business comes prepared, and its equipment, warranties and past work stay here."),
        cta: libres.length ? E2("Agregar casa", "Add home") : E2("Agregar tu dirección", "Add your address"), onCta: () => abrir(null) },
    { type: "note", tone: "info", ic: "lock", s: E2("Tus casas, sus equipos y su historial son tuyos: el negocio solo ve la casa de su visita.", "Your homes, their equipment and history are yours: a business only sees the home for its own visit.") },
    casas.length > 0 && { type: "acts", btns: [[E2("Agregar casa", "Add home"), "primary", "plus", () => abrir(null)]], cols: "minmax(0,260px)" },
  ];
  if (limpio) {
    const agregar = { ic: "plus", l: E2("Agregar", "Add"), aria: E2("Agregar casa", "Add home"), on: () => abrir(null) }, v = det?.c;
    const tuyas: Bloque = { type: "rows", rows: casas.map((c) => { const si = c.id === v?.id, op: [string, string, () => void][] = [...(c.viva ? [["edit", E2("Editar", "Edit"), () => abrir(c)] as [string, string, () => void]] : []), ...(c.def || !c.viva ? [] : [["check", E2("Usar primero", "Use first"), () => usar(c)] as [string, string, () => void]]), ["close", E2("Quitar casa", "Remove home"), () => quitar(c)]];
      return { key: c.id, ic: "home", t: c.dir, tag: (!c.viva ? [E2("Sin dirección", "No address"), "danger"] : c.def ? [E2("Principal", "Main"), "action"] : null) as [string, string] | null, lin: [metaCasa(c, es).toLowerCase().replace(/ · /g, ", ").replace(/^./, (x) => x.toUpperCase()).replace(/\bi (?=own|rent)/, "I "), !c.viva ? E2("Borraste esta dirección", "You deleted this address") : null], chev: true,
        on: () => (si ? ui.setHoja({ title: E2("Opciones", "Options"), yes: "", onYes: () => undefined, opciones: op }) : router.push(`/cuenta/casas?c=${c.id}`)) }; }) };
    return (<>
      {det && v ? <Casa key={v.id} {...det} es={es} yo={yo} uiDe={ui} arriba={[tuyas]} act={agregar} />
        : <Marco es={es} code="USR-CASAS" back="/cuenta" t={E2("Mi casa", "My home")} s="" act={agregar} yo={yo} ui={ui} blocks={[casas.length ? tuyas : { type: "empty", ic: "home", t: E2("Sin casa guardada", "No home saved"), s: E2("Guárdala una vez y cada negocio llega preparado.", "Save it once and each business comes prepared."), cta: libres.length ? E2("Agregar casa", "Add home") : E2("Agregar tu dirección", "Add your address"), onCta: () => abrir(null) }]} />}
      {f ? <HojaForma es={es} t={edita ? E2("Editar casa", "Edit home") : E2("Agregar casa", "Add home")} cerrar={cerrar} bloques={form} /> : null}
    </>);
  }
  return <Marco es={es} code="USR-CASAS" back="/cuenta" t={E2("Mi casa", "My home")} s={f ? (edita ? E2("EDITAR CASA", "EDIT HOME") : E2("AGREGAR CASA", "ADD HOME")) : E2("SUS EQUIPOS, SUS GARANTÍAS Y LO QUE TOCA", "ITS EQUIPMENT, WARRANTIES AND WHAT IS DUE")}
    act={f ? undefined : { ic: "plus", l: E2("Agregar", "Add"), on: () => abrir(null) }} blocks={f ? form : lista} yo={yo} ui={ui} />;
}
