"use client";
/* 28 dic (LU) · El marco del panel nuevo: el menú (columna en computadora; cabecera y barra en teléfono y tableta), Más y dónde va cada pantalla. Se carga aparte, solo con el interruptor
   panel.limpio encendido. El menú es la lista que mandó el servidor ya recortada (lib/panel-menu.ts): aquí no se mira ninguna parte ni la categoría para decidir qué sale
   (guardián panelMenuPorPermiso). */
import { useEffect, useState, type CSSProperties, type ReactNode, type RefCallback, type RefObject } from "react";
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import { AvisoCortoLimpio, BotonLimpio, HojaLimpia, IconoLimpio, PanelBloquesLimpio, Trazo } from "@tolatino/ui/limpio";
import { esApp } from "@/lib/nativo/puente";
import type { ClaveEntrada, EntradaMenu } from "@/lib/panel-menu-comun";
import type { Ctx, Ruta } from "../Panel";
import { AgregarFuncion } from "./Funciones";
import { Inicio } from "./Inicio";
import { DetalleLimpio, PantallaPedidos } from "./Pedidos";
import { iconoDe, nombreDe } from "./nombres";

type Bs = (Bloque | null)[];
export type MarcoProps = {
  c: Ctx; S: Bs; D: Bs | null; negocios: Bs; ir: (a: string) => void; inerte: boolean; avisoH: number; avisoRef: RefCallback<HTMLDivElement>; aviso: ReactNode; nota: ReactNode; enVivo: ReactNode; archivo: RefObject<HTMLInputElement | null>; alArchivo: (f: File[]) => void;
  guarda: { l: string; off: boolean; sucio: boolean; falta: Bs; si: () => void; no: () => void } | null; toast: string | null; verToast?: () => void; verApp: () => void; cola1: ReactNode; cola2: ReactNode;
};

/* Qué entrada queda encendida. Una pantalla de ajustes enciende la función a la que pertenece. */
const DE_HOY: Record<string, ClaveEntrada> = { pedidos: "pedidos", encargos: "pedidos", otrodia: "pedidos", puestos: "pedidos", pasteles: "pedidos", semana: "pedidos", paradas: "pedidos", citas: "citas", reservaciones: "rsv", cotizaciones: "cot", fogon: "fogon" };
const DE_MOD: Record<string, ClaveEntrada> = { menu: "menu", productos: "productos", servicios: "servicios", pedidos: "pedidos", encargos: "pedidos", pasteles: "pedidos", semana: "pedidos", citas: "citas", sillas: "citas", inscripciones: "citas", visitas: "citas", reservaciones: "rsv", jobs: "jobs" };
function donde(r: Ruta, E: EntradaMenu[]): ClaveEntrada | null {
  const esta = (k: ClaveEntrada) => E.some((e) => e.k === k);
  if (r.sec === "hoy") return r.sub ? DE_HOY[r.sub] ?? "inicio" : "inicio";
  if (r.sec === "mod") return r.ver === "renta" ? "renta" : (r.sub && DE_MOD[r.sub]) || (["menu", "productos", "servicios"] as const).find(esta) || null;
  if (r.sec === "pag") return r.sub === "equipo" ? "equipo" : r.sub === "nov" && esta("nov") ? "nov" : "pagina";
  return ({ cli: "clientes", msg: "mensajes", citas: "miscitas", dlv: "delivery", env: "envios", pay: "cobros", evt: "eventos" } as Partial<Record<Ruta["sec"], ClaveEntrada>>)[r.sec] ?? null;
}
const Cuenta = ({ n, l }: { n?: number; l: string }) => (n ? <em className="lm-n" aria-label={l}>{n > 99 ? "99+" : n}</em> : null);

export default function MarcoLimpio(p: MarcoProps) {
  const { c, S, D, ir } = p, { E2, d, desk, w, ruta } = c, M = c.lim!, E = M.entradas, n = nombreDe(E2), aqui = donde(ruta, E), agregar = ruta.sec === "mas" && ruta.sub === "agregar", puedeAg = M.funciones.length > 0;
  const [app, setApp] = useState(false); useEffect(() => setApp(esApp()), []); // la app Negocios no abre la de vecinos
  const volver = M.volver && !app, esperan = (k?: number) => E2(`${k} esperando`, `${k} waiting`), cerrarL = E2("Cerrar", "Close");
  const st = d.st, estado = <span className="lm-abr" data-st={st.closedToday ? "hoy" : st.open ? "si" : "no"}><i aria-hidden="true" /><b style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{st.open ? E2("Abierto", "Open") : desk ? st.text : E2("Cerrado", "Closed")}</b></span>;
  const negocio = <button type="button" className="lm-neg" aria-haspopup="dialog" onClick={() => c.setUi({ sheet: "biz" })}><span>{d.name}</span>{d.negocios.length > 1 ? <Trazo d="abajo" n={16} /> : null}</button>;
  const Nav = (e: EntradaMenu) => <button key={e.k} type="button" className="lm-nv" data-nav={e.k} aria-current={aqui === e.k ? "page" : undefined} onClick={() => ir(e.a)}><IconoLimpio k={iconoDe(e.k, d.cat)} n={28} /><b>{n[e.k]}</b><Cuenta n={e.n} l={esperan(e.n)} /></button>;
  const Agregar = puedeAg ? <button key="ag" type="button" className="lm-nv" data-nav="agregar" aria-current={agregar ? "page" : undefined} onClick={() => ir("/agregar")}><span className="lm-mas-c"><Trazo d="mas" /></span><b>{E2("Agregar función", "Add a feature")}</b></button> : null;
  const salir = volver ? <button type="button" className="lm-sal" data-nav="volver" onClick={p.verApp}><Trazo d="atras" /> {E2("Volver a To’Latino", "Back to To’Latino")}</button> : null;
  const de = (...g: EntradaMenu["g"][]) => E.filter((e) => g.includes(e.g)), bloques = (L: ReactNode[][]) => L.filter((x) => x.some(Boolean)).map((x, i) => <div key={i} className="lm-blq">{x}</div>);
  // Teléfono: Inicio, las dos primeras funciones y Mensajes; quien tiene menos, lo primero que tenga. Más siempre.
  const elegidas = [...de("inicio").slice(0, 1), ...de("fun").slice(0, 2), ...E.filter((e) => e.k === "mensajes")], barra = [...elegidas, ...E.filter((e) => !elegidas.includes(e))].slice(0, 4).sort((a, b) => E.indexOf(a) - E.indexOf(b)), fuera = E.filter((e) => !barra.includes(e)), enMas = !barra.some((e) => e.k === aqui);
  const enPedidos = ruta.sec === "hoy" && ruta.sub === "pedidos", atras = E2("Atrás", "Back"), columna = desk && w >= 1200 && !!D && !enPedidos, hoja = desk && w < 1200 && !!D && !enPedidos;
  const mas = ruta.sec === "mas" && !agregar, masB = mas ? S.filter((b) => b && b.type !== "note") : []; // en el teléfono: funciones, negocio, El Compa, Ayuda y ajustes, y Volver al final
  const pantalla = enPedidos ? <PantallaPedidos c={c} extra={S} D={D} tras={<div className="lm-pad">{p.enVivo}</div>} />
    : !desk && D ? <DetalleLimpio c={c} bloques={D} cerrar={<button type="button" className="lm-lk" style={{ alignSelf: "flex-start" }} onClick={c.closeDet}><Trazo d="atras" /> {atras}</button>} />
    : <div className="lm-an">{p.enVivo}{agregar ? <AgregarFuncion c={c} ir={ir} /> : mas ? <>
        <div className="lm-cb"><div><h1 className="lm-h1">{desk ? E2("Ayuda y ajustes", "Help and settings") : E2("Más", "More")}</h1></div></div>
        {desk ? <PanelBloquesLimpio bloques={S} atras={atras} /> : <>
          <PanelBloquesLimpio bloques={S.filter((b) => b?.type === "note")} atras={atras} />
          <div className="lm-ms">{bloques([[...fuera.filter((e) => e.g === "fun" || e.g === "inicio").map(Nav), Agregar], fuera.filter((e) => e.g === "base" || e.g === "tuyo").map(Nav)])}</div>
          <PanelBloquesLimpio bloques={masB.slice(0, 1)} atras={atras} /><h2 className="lm-st">{E2("Ayuda y ajustes", "Help and settings")}</h2><PanelBloquesLimpio bloques={masB.slice(1)} atras={atras} />{salir}</>}</>
      : ruta.sec === "hoy" && !ruta.sub ? <Inicio c={c} bloques={S} ir={ir} /> : <PanelBloquesLimpio bloques={S} atras={atras} />}</div>;
  const sinBarra = !!p.guarda || (!desk && !!D && ruta.det?.startsWith("ped:"));
  return (
    <div data-limpio="" style={{ "--lm-arriba": `${p.avisoH}px` } as CSSProperties}>
      <div inert={p.inerte} aria-hidden={p.inerte || undefined} style={{ display: "contents" }}>
        <div inert={hoja || c.ui.sheet === "biz"} aria-hidden={hoja || c.ui.sheet === "biz" || undefined} style={{ display: "contents" }}>
          <input ref={p.archivo} type="file" accept="image/*" hidden onChange={(e) => { const f = Array.from(e.target.files ?? []); if (f.length) p.alArchivo(f); }} />
          {p.aviso ? <div ref={p.avisoRef} style={{ position: "sticky", top: 0, zIndex: 45, background: "var(--tl-white)", padding: "8px 18px 0" }}>{p.aviso}</div> : null}
          {p.nota ? <div style={{ padding: "0 18px 8px" }}>{p.nota}</div> : null}
          <div className="lm-marco">
            {desk ? <aside className="lm-lat" data-screen-label="Panel v2 · menú (2t)"><div className="lm-ng">{negocio}{estado}</div>
              <nav className="lm-nvs" aria-label={E2("Menú del panel", "Panel menu")}>{bloques([de("inicio").map(Nav), [...de("fun").map(Nav), Agregar], de("base").map(Nav), de("tuyo").map(Nav)])}</nav>
              <div className="lm-pies"><button type="button" className="lm-sal" data-nav="mas" aria-current={mas || ruta.sec === "cpa" ? "page" : undefined} onClick={() => ir("/mas")}><Trazo d="ayuda" /> {E2("Ayuda y ajustes", "Help and settings")}</button>{salir}</div></aside>
              : <div className="lm-telc" style={p.aviso ? { position: "static" } : undefined}>{negocio}{estado}</div>}
            <div className="lm-cu" data-det={columna ? "" : undefined}>
              <main data-screen-label={`Panel v2 · ${ruta.sec}${ruta.sub ? ` · ${ruta.sub}` : ""}`} style={{ minWidth: 0 }}>{pantalla}</main>
              {columna ? <aside className="lm-lado" style={{ padding: 0 }} data-screen-label="Panel v2 · detalle"><DetalleLimpio c={c} bloques={D!} cerrar={<button type="button" className="lm-x" aria-label={cerrarL} onClick={c.closeDet} style={{ alignSelf: "flex-end", margin: "-14px -12px -10px 0" }}><Trazo d="cerrar" n={22} /></button>} /></aside> : null}
            </div>
            {p.guarda ? <div className="lm-guarda">{p.guarda.falta.length ? <div role="status" data-falta="" style={{ display: "flex", flexDirection: "column", gap: 8 }}><PanelBloquesLimpio bloques={p.guarda.falta} atras={atras} /></div> : null}
              <div><BotonLimpio grande onClick={p.guarda.no}>{E2("Descartar", "Discard")}</BotonLimpio><BotonLimpio v="primary" grande ancho disabled={p.guarda.off} onClick={p.guarda.si}>{p.guarda.l}</BotonLimpio></div></div> : null}
            {desk || sinBarra ? null : <nav className="lm-bar" aria-label={E2("Menú del panel", "Panel menu")}>{barra.map((e) => <button key={e.k} type="button" data-nav={e.k} aria-current={aqui === e.k ? "page" : undefined} onClick={() => ir(e.a)}><IconoLimpio k={iconoDe(e.k, d.cat)} n={26} /><Cuenta n={e.n} l={esperan(e.n)} /><span>{n[e.k]}</span></button>)}
              <button type="button" data-nav="mas" aria-current={enMas ? "page" : undefined} onClick={() => ir("/mas")}><Trazo d="menu" n={26} /><Cuenta n={fuera.reduce((t, e) => t + (e.n ?? 0), 0)} l={esperan(fuera.reduce((t, e) => t + (e.n ?? 0), 0))} /><span>{E2("Más", "More")}</span></button></nav>}
          </div>
        </div>
        {c.ui.sheet === "biz" ? <HojaLimpia l={E2("Tus negocios", "Your businesses")} cerrarL={cerrarL} onCerrar={() => c.setUi({ sheet: null })}><PanelBloquesLimpio bloques={p.negocios} atras={atras} /></HojaLimpia>
          : hoja ? <HojaLimpia l={E2("Detalle", "Details")} cerrarL={cerrarL} onCerrar={c.closeDet}><aside data-screen-label="Panel v2 · detalle" style={{ minWidth: 0, display: "flex", flexDirection: "column", margin: "0 -24px" }}><DetalleLimpio c={c} bloques={D!} cerrar={null} /></aside></HojaLimpia> : null}
      </div>
      {p.cola1}
      {p.toast ? <AvisoCortoLimpio t={p.toast} l={p.verToast ? E2("Ver", "View") : undefined} onClick={p.verToast} /> : null}
      {p.cola2}
    </div>);
}
