"use client";
/* E-1 · Publica tu negocio para un taller de Auto (docs/diseno/plan/auto-e.md): las preguntas del perfil de sus especialidades (paso 2), los servicios
   sugeridos del Catálogo por especialidad, sin precio (paso 3), y «Lo que sigue» por familia al publicar. Compuesto con piezas del sistema de diseño
   (Chip, SelectBox, Tag, Icon, Button), como los pasos vecinos. Comparado (regla 4): Thumbtack Pro y Angi (el profesional marca los servicios que
   hace y pone su precio por tipo de trabajo; nada sale con un precio inventado) y RepairPal (la garantía del taller se ve en su página). */
import * as UI from "@tolatino/ui";
import { useState, type ComponentType } from "react";
import { MARCAS_TALLER, TIPOS_VEH } from "@/lib/catalogo-auto-comun";
import { GARANTIAS, marcadas, pide, PREG_ESP, SIGUE_PRECIO, SIGUE_PUNTO, sigueT, subsElegidas, sugeridosDe, TOPE_ALTA, ZONAS, type AutoAlta, type Sigue } from "@/lib/onb/alta-auto-comun";
import { espEtiqueta } from "@/lib/catalogo-auto-comun";
import { durL, needZone, opOf, type Borrador } from "./logica";
import { K } from "./PasosBC";
import { tec } from "@/lib/tec";
import { dosIdiomas } from "@/lib/dos-idiomas";

type N = "Icon" | "Button" | "Chip" | "SelectBox" | "Tag";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip, SelectBox, Tag } = UI as unknown as Record<N, ComponentType<any>>;
const MONO = "'JetBrains Mono',monospace";
type Up = (p: Partial<Borrador> | ((d: Borrador) => Partial<Borrador>)) => void;
const fila = { display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: "1px solid rgba(11,14,18,.08)" } as const;
const ayuda = { font: "500 12.5px/1.45 Manrope,sans-serif", color: "rgba(11,14,18,.6)" } as const;

/* Paso 2 · Datos de tu especialidad: solo lo que piden sus especialidades (biz_fields), con las listas cerradas del panel. */
/* Lo que recibe la vista nueva (limpio/Paso2.tsx). */
export type CtxAuto = {
  d: Borrador; es: boolean; P: ReturnType<typeof pide>; e: NonNullable<Borrador["esp"]>; t: NonNullable<Borrador["tool"]>; todas: boolean; verTodas: () => void; zona: boolean; garantia: number | null;
  setEsp: (k: string, v: boolean | string[]) => void; setTool: (p: Partial<NonNullable<Borrador["tool"]>>) => void;
};
export function PreguntasAuto({ d, up, es, auto, Vista }: { d: Borrador; up: Up; es: boolean; auto: AutoAlta | null; Vista?: ComponentType<CtxAuto> }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), S = subsElegidas(auto, d.subs), P = pide(S), e = d.esp ?? {}, t = d.tool ?? {};
  const [todas, setTodas] = useState(false);
  if (!auto || !S.length) return null;
  const setEsp = (k: string, v: boolean | string[]) => up((z) => ({ esp: { ...(z.esp ?? {}), [k]: v } }));
  const setTool = (p: Partial<NonNullable<Borrador["tool"]>>) => up((z) => ({ tool: { ...(z.tool ?? {}), ...p } }));
  const lista = (k: string, opts: [string, string][]) => { const arr = Array.isArray(e[k]) ? (e[k] as string[]) : []; return (
    <div key={k} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><span style={K}>{espEtiqueta(k, !es).toUpperCase()}</span><span style={{ ...K, color: "var(--tl-action)" }}>{arr.length ? arr.length + E2(" ELEGIDAS", " PICKED") : E2("TODAS", "ALL")}</span></div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>{opts.map(([v, l]) => { const on = arr.includes(v); return <Chip key={v} variant={on ? "selected" : "filter"} onClick={() => setEsp(k, on ? arr.filter((y) => y !== v) : arr.concat([v]))}>{l}</Chip>; })}</div>
    </div>); };
  const marcas = todas ? MARCAS_TALLER : MARCAS_TALLER.slice(0, 12);
  const si = (k: string, on: boolean, set: (v: boolean) => void, sub?: string) => (
    <div key={k} role="checkbox" aria-checked={on} onClick={() => set(!on)} {...tec(() => set(!on))} style={{ ...fila, cursor: "pointer" }}>
      <span style={{ display: "grid", flex: "none" }}><SelectBox on={on} /></span>
      <div style={{ flex: 1, minWidth: 0 }}><div style={{ font: "700 14px/1.3 Manrope,sans-serif" }}>{espEtiqueta(k, !es)}</div>{sub ? <div style={{ marginTop: 2, ...ayuda }}>{sub}</div> : null}</div>
    </div>);
  const zona = !needZone(opOf(d)) && P.has("zona"), warr = t.warr?.[0] ?? null;
  if (Vista) return <Vista {...{ d, es, P, e, t, todas, zona, setEsp, setTool }} garantia={warr} verTodas={() => setTodas(true)} />;
  return (
    <div data-screen-label="ONB-NEG-C1 · datos de tu especialidad" style={{ display: "flex", flexDirection: "column", gap: 18, marginTop: 6 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <span style={K}>{E2("DATOS DE TU ESPECIALIDAD", "YOUR SPECIALTY DETAILS")}</span>
        <span style={ayuda}>{E2("Con esto te llegan los clientes que sí atiendes. Lo cambias cuando quieras en tu panel.", "This brings you the customers you do serve. Change it anytime in your dashboard.")}</span>
      </div>
      {P.has("tipos_veh") ? lista("tipos_veh", Object.entries(TIPOS_VEH).map(([k, v]) => [k, es ? v.es : v.en])) : null}
      {P.has("marcas") ? <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>{lista("marcas", marcas)}{!todas ? <span role="button" onClick={() => setTodas(true)} {...tec(() => setTodas(true))} style={{ alignSelf: "flex-start", font: "700 13px Manrope,sans-serif", color: "var(--tl-action)", cursor: "pointer" }}>{E2(`Ver las ${MARCAS_TALLER.length} marcas`, `See all ${MARCAS_TALLER.length} makes`)}</span> : null}<span style={ayuda}>{E2("Sin marcas marcadas, atiendes todas.", "With none marked, you work on all.")}</span></div> : null}
      {P.has("garantia") ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={K}>{E2("GARANTÍA DEL TRABAJO", "WORK WARRANTY")}</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>{GARANTIAS.map(([m, mi]) => <Chip key={m} variant={warr === m ? "selected" : "filter"} onClick={() => setTool({ warr: [m, mi] })}>{E2(`${m} meses · ${mi.toLocaleString("en-US")} mi`, `${m} months · ${mi.toLocaleString("en-US")} mi`)}</Chip>)}</div>
          <span style={ayuda}>{E2("Sale en tu página: es de lo primero que mira quien lleva su carro.", "It shows on your page: it is one of the first things drivers look at.")}</span>
        </div>) : null}
      {zona ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={K}>{E2("¿HASTA DÓNDE VAS?", "HOW FAR DO YOU GO?")}</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>{ZONAS.map((z) => <Chip key={z} variant={t.zone === z ? "selected" : "filter"} onClick={() => setTool({ zone: z })}>{z} mi</Chip>)}</div>
        </div>) : null}
      <div>
        {P.has("h24") ? si("h24", t.h24 === true, (v) => setTool({ h24: v }), E2("Recibes urgencias de día y de noche. Te suenan a cualquier hora, también por mensaje de texto, y las apagas en un toque.", "You take emergencies day and night. They ring at any hour, by text too, and you turn them off in one tap.")) : null}
        {PREG_ESP.filter((k) => k !== "marcas" && k !== "tipos_veh" && P.has(k)).map((k) => si(k, e[k] === true, (v) => setEsp(k, v)))}
      </div>
    </div>
  );
}

/* Paso 3 · Tus servicios: los sugeridos de cada especialidad (Catálogo), marcados los primeros; el precio lo pone después en su panel. */
/* Lo que recibe la vista nueva (limpio/Paso3Auto.tsx). */
export type CtxD1Auto = {
  es: boolean; cargando: boolean; gen: boolean; total: number; cust: Borrador["cust"]; add: string; setAdd: (v: string) => void; addOk: boolean; agregar: () => void; tog: (id: string) => void; quitar: (i: number) => void;
  grupos: { id: string; nombre: string; filas: (ReturnType<typeof sugeridosDe>[number] & { on: boolean })[] }[];
};
export function PasoD1Auto({ d, up, es, auto, Vista }: { d: Borrador; up: Up; es: boolean; auto: AutoAlta | null; Vista?: ComponentType<CtxD1Auto> }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [add, setAdd] = useState("");
  if (!auto && Vista) return <Vista {...{ es, add, setAdd }} cargando gen={false} total={0} cust={[]} grupos={[]} addOk={false} agregar={() => {}} tog={() => {}} quitar={() => {}} />;
  if (!auto) return <div data-screen-label="ONB-NEG-D1 · lo que vendes" style={ayuda}>{E2("Cargando los servicios de tu especialidad…", "Loading your specialty’s services…")}</div>;
  // CA-5 · Otra categoría con el catálogo encendido: lo mismo, con palabras que sirven para servicios y productos.
  const gen = !!auto.cat && auto.cat !== "NEG-AUTO";
  const S = subsElegidas(auto, d.subs), L = sugeridosDe(auto, d.subs), on = new Set(marcadas(auto, d.subs, d.tpls)), cust = d.cust || [], lleno = on.size + cust.length >= TOPE_ALTA;
  const tog = (id: string) => up((z) => { const m = marcadas(auto, z.subs, z.tpls); return { tpls: m.includes(id) ? m.filter((x) => x !== id) : m.length + (z.cust || []).length >= TOPE_ALTA ? m : m.concat([id]) }; });
  const addOk = add.trim().length >= 2 && !lleno;
  const agregar = () => { if (!addOk) return; up((z) => ({ cust: (z.cust || []).concat([{ n: add.trim(), p: 0, u: "fijo", dur: 0 }]) })); setAdd(""); };
  const quitar = (i: number) => up((z) => ({ cust: z.cust.filter((_, j) => j !== i) }));
  if (Vista) return <Vista {...{ es, gen, cust, add, setAdd, addOk, agregar, tog, quitar }} cargando={false} total={on.size + cust.length} grupos={S.map((s) => ({ id: s.id, nombre: es ? s.es : s.en, filas: L.filter((t) => t.sub === s.id).map((t) => ({ ...t, on: on.has(t.id) })) }))} />;
  return (
    <div data-screen-label="ONB-NEG-D1 · lo que vendes" style={{ display: "flex", flexDirection: "column", gap: 14, animation: "oFade .2s ease-out" }}>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "12px 14px", borderRadius: 14, background: "var(--tl-paper)" }}>
        <Icon name="info" size={16} color="rgba(11,14,18,.6)" />
        <span style={{ font: "500 12.5px/1.45 Manrope,sans-serif", color: "rgba(11,14,18,.72)" }}>{gen ? E2("Marca lo que ofreces. En tu panel le pones el precio o lo marcas «Gratis»: hasta entonces no sale en tu página ni se vende.", "Check what you offer. In your dashboard you set the price or mark it “Free”: until then it does not show on your page or get sold.") : E2("Marca lo que haces. El precio lo pones en tu panel: hasta entonces el servicio no sale en tu página ni se reserva.", "Check what you do. You set the price in your dashboard: until then the service does not show on your page or get booked.")}</span>
      </div>
      <span style={K}>{on.size + cust.length}{E2(` MARCADOS · HASTA ${TOPE_ALTA}`, ` CHECKED · UP TO ${TOPE_ALTA}`)}</span>
      {S.map((s) => { const T = L.filter((t) => t.sub === s.id); return (
        <div key={s.id}>
          <div style={{ ...K, marginBottom: 2 }}>{(es ? s.es : s.en).toUpperCase()} · {T.length}</div>
          {!T.length ? <div style={{ padding: "8px 0", ...ayuda }}>{E2("Todavía no hay sugerencias para esta especialidad: agrega lo tuyo abajo.", "No suggestions for this specialty yet: add your own below.")}</div> : null}
          {T.map((t) => { const m = on.has(t.id); return (
            <div key={t.id} role="checkbox" aria-checked={m} onClick={() => tog(t.id)} {...tec(() => tog(t.id))} style={{ ...fila, cursor: "pointer" }}>
              <span style={{ display: "grid", flex: "none" }}><SelectBox on={m} /></span>
              <div style={{ flex: 1, minWidth: 0, opacity: m ? 1 : 0.55 }}>
                <div style={{ font: "700 14px/1.3 Manrope,sans-serif" }}>{es ? t.n[0] : t.n[1]}</div>
                {t.dur ? <div style={{ marginTop: 3, font: `700 9px/1.45 ${MONO}`, letterSpacing: ".08em", color: "rgba(11,14,18,.6)" }}>{durL(t.dur)}</div> : null}
                {t.permiso ? <div style={{ marginTop: 3, ...ayuda }}>{E2(`Necesitas: ${t.permiso[0]}.${m ? " Lo mandas a verificar en tu panel; hasta entonces no sale ni se vende." : ""}`, `You need: ${t.permiso[1]}.${m ? " Send it for verification in your dashboard; until then it does not show or get sold." : ""}`)}</div> : null}
              </div>
              {t.permiso ? <Tag tone="action">{E2("PIDE PERMISO", "PERMIT NEEDED")}</Tag> : m ? <Tag tone="neutral">{E2("PRECIO DESPUÉS", "PRICE LATER")}</Tag> : null}
            </div>); })}
        </div>); })}
      {cust.map((x, i) => (
        <div key={"c" + i} style={fila}>
          <span style={{ display: "grid", flex: "none" }}><SelectBox on /></span>
          <div style={{ flex: 1, minWidth: 0 }}><div style={{ font: "700 14px/1.3 Manrope,sans-serif" }}>{x.n}</div><div style={{ marginTop: 3, font: `700 9px/1.45 ${MONO}`, letterSpacing: ".08em", color: "rgba(11,14,18,.6)" }}>{E2("AGREGADO POR TI", "ADDED BY YOU")}</div></div>
          <span role="button" aria-label={E2("Quitar", "Remove")} onClick={() => quitar(i)} {...tec(() => quitar(i))} style={{ width: 28, height: 28, display: "grid", placeItems: "center", cursor: "pointer" }}><Icon name="trash" size={15} color="rgba(11,14,18,.6)" /></span>
        </div>))}
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input value={add} onChange={(e) => setAdd(e.target.value.slice(0, 60))} placeholder={gen ? E2("Otro que ofreces", "Something else you offer") : E2("Otro servicio que haces", "Another service you do")} aria-label={E2("Otro servicio", "Another service")} style={{ flex: 1, minWidth: 0, height: 46, boxSizing: "border-box", borderRadius: 13, border: "1.5px solid rgba(11,14,18,.14)", background: "var(--tl-white)", padding: "0 13px", outline: "none", font: "600 15px Manrope,sans-serif", color: "var(--tl-ink)" }} />
        <Button variant="secondary" size="md" disabled={!addOk} onClick={agregar}>{E2("Agregar", "Add")}</Button>
      </div>
    </div>
  );
}

/* «Publicada» · Lo que sigue para recibir clientes (lo calcula el servidor por familia: loQueSigue). */
export type CtxSigue = { es: boolean; faltan: number; filas: { key: string; ok: boolean; t: string; s: string; ir: () => void }[] };
export function SigueAuto({ sigue, es, Vista }: { sigue: Sigue[]; es: boolean; Vista?: ComponentType<CtxSigue> }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), falta = sigue.filter((s) => !s.ok);
  if (!sigue.length) return null;
  const filas = sigue.map((s, i) => { const pv = s.k === "precio" && s.mod ? SIGUE_PRECIO[s.mod] : null, T = sigueT(s.k, es), t = pv ? E2(...(s.n === 1 ? pv.uno : s.n ? pv.n(s.n) : pv.t)) : s.que && s.ok ? E2(s.que.es, s.que.en) : s.que && (s.rev || s.k === "revision") ? E2(`En revisión: ${s.que.es}`, `Under review: ${s.que.en}`) : s.que ? E2(`Te falta un permiso: ${s.que.es}`, `You need a permit: ${s.que.en}`) : s.k === "precio" && s.n === 1 ? E2("Pon el precio a tu servicio", "Set the price of your service") : s.k === "precio" && s.n ? E2(`Pon el precio a tus ${s.n} servicios`, `Set the price of your ${s.n} services`) : T.t;
    return { key: `${s.k}${i}`, ok: s.ok, t, s: s.dom ? E2(...SIGUE_PUNTO[s.dom]) : pv ? E2(...pv.s) : T.s, ir: () => { window.location.href = s.href; } };
  });
  if (Vista) return <Vista es={es} faltan={falta.length} filas={filas} />;
  return (
    <div data-sigue-auto style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 8 }}>
      <span style={K}>{E2("PARA EMPEZAR A RECIBIR CLIENTES", "TO START GETTING CUSTOMERS")}{falta.length ? E2(` · ${falta.length === 1 ? "FALTA" : "FALTAN"} ${falta.length}`, ` · ${falta.length} LEFT`) : ""}</span>
      {filas.map((f) => (
        <div key={f.key} role="link" onClick={f.ir} {...tec(f.ir)} style={{ ...fila, cursor: "pointer" }}>
          <span style={{ width: 34, height: 34, borderRadius: 11, background: f.ok ? "rgba(0,229,196,.14)" : "var(--tl-paper)", display: "grid", placeItems: "center", flex: "none" }}><Icon name={f.ok ? "check" : "chevronRight"} size={16} /></span>
          <div style={{ flex: 1, minWidth: 0 }}><div style={{ font: "700 13.5px/1.3 Manrope,sans-serif" }}>{f.t}</div><div style={{ marginTop: 2, ...ayuda, fontSize: 12 }}>{f.s}</div></div>
          {f.ok ? <Tag tone="signal">{E2("LISTO", "DONE")}</Tag> : <Tag tone="action">{E2("PENDIENTE", "TO DO")}</Tag>}
        </div>))}
    </div>
  );
}
