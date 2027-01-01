"use client";
/* 30 dic (MF) · El marco de Comunidad en la app nueva (cliente.limpio): menú a la izquierda, lo que se lee en el centro y, a la derecha, tu rango, la tabla del mes y las reglas. En el
   teléfono: título con mensajes y rango, o la barra de volver. Solo pinta: la hoja, los avisos y las acciones son los mismos de ../Marco.tsx (ComUi). */
import { volverA } from "@/lib/volver-atras";
import "@tolatino/ui/limpio-comunidad.css";
import { fotoFondo } from "@tolatino/ui";
import { Hoja, Ic, enFrase, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import { BarraAtras, Renglon } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { LINEA_FIJA, reglas } from "@/lib/comunidad-filtro";
import { hace, rango } from "@/lib/comunidad-comun";
import { nombreMes } from "@/lib/puntos-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { ComUi, FilaHoja, YoCom } from "../Marco";
import { delDibujo } from "./textos";

type Fn = () => void;
/* Los dibujos que pinta el servidor (limpio/Puerta de cada página los pasa ya hechos). */
export type Dibujos = Partial<Record<"voz" | "podio" | "monedas" | "gente" | "msj" | "estr" | "rango" | "tienda" | "pagina", ReactNode>>;

export const numL = (n: number, es: boolean) => n.toLocaleString(es ? "es-US" : "en-US");
/* «Hace 3 h», «Ayer», «3 h ago». */
export const haceL = (iso: string, es: boolean, ahora: number) => { const t = hace(iso, es, ahora); return /^\d/.test(t) ? (es ? `Hace ${t}` : `${t} ago`) : t; };

/* La cara de un vecino: su foto o sus iniciales. */
/* Categoría y calificación de un negocio, en frase: la «y» suelta va en minúscula. */
export const metaDe = (s: string) => enFrase(s).replace(/ [YEOUA](?= )/g, (l) => l.toLowerCase());
export function Cara({ foto, ini, s = 42, oficial }: { foto: string | null; ini: string; s?: number; oficial?: boolean }) {
  return <span className={`lc-cara${oficial ? " lc-ofi" : ""}`} aria-hidden="true" style={{ width: s, height: s, fontSize: Math.round(s / 2.7), ...(foto ? { background: `${fotoFondo(foto, s)} center/cover` } : {}) }}>{foto ? "" : ini}</span>;
}

/* Los iconos de las hojas de hoy (nombres del sistema de siempre) → los trazos del dibujo. */
const TRAZO: Record<string, TrazoLc> = { edit: "lap", star: "estr", trash: "x", heart: "cor", share: "comp", warning: "ale", shield: "escu", users: "gente", user: "yo", eye: "gente", bellOff: "menos", bell: "camp", lock: "cand", close: "x", check: "ok", chat: "msj", clock: "hora", history: "hora", store: "tienda", minus: "menos", mute: "menos", block: "x", ban: "x", info: "ayu", calendar: "cal", plus: "mas", phone: "tel", pin: "pin", hash: "lista", news: "nov", help: "ayu", ticket: "bol", image: "img" };
const trazo = (n?: string): TrazoLc | undefined => (n ? TRAZO[n] ?? "sig" : undefined);

export function Marco({ es, yo, ui, titulo, back, der, children, aside, code, cabeza, barra, antes }: {
  es: boolean; yo: YoCom; ui: ComUi; titulo: string; /* con volver: una pantalla de dentro */ back?: string; der?: ReactNode; children: ReactNode; /* false: sin columna derecha */ aside?: ReactNode | false; code: string;
  /* la cabecera propia (el muro) en vez de la barra de volver */ cabeza?: ReactNode; /* la pantalla lleva una barra fija abajo */ barra?: boolean; /* arriba de la columna derecha de siempre (la usa ../../recomendar) */ antes?: ReactNode;
}) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), rk = rango(yo.rango);
  const MENU: [string, TrazoLc, string, boolean, number][] = [
    ["/comunidad", "msj", E2("Conversación", "Conversation"), code === "APP-COM-FEED" || code === "APP-COM-POST", 0], ["/comunidad/hoy", "nov", E2("Hoy", "Today"), code === "APP-COM-HOY", 0],
    ["/comunidad/tabla", "cup2", E2("Tabla", "Leaderboard"), code === "APP-GAM-TABLA", 0], ["/comunidad/rango", "estr", E2("Tu rango", "Your rank"), code === "APP-GAM-RANGO", 0],
    ["/comunidad/monedas", "mon", E2("Monedas", "Coins"), code === "APP-GAM-MONEDAS", 0], ["/comunidad/mensajes", "env2", E2("Mensajes", "Messages"), code === "APP-COM-MENSAJES" || code === "APP-COM-CHAT", yo.sinLeer]];
  return (
    <div data-lc="" data-comunidad-nueva="" data-screen-label={code}><div className="lc-pag lc-cmp" data-barra={barra ? "" : undefined}>
      <div className={`lc-cmg${aside === false ? " lc-sin" : ""}`}>
        <nav className="lc-cmn lc-solo-c" aria-label={E2("Comunidad", "Community")} data-screen-label="Comunidad · navegación">
          <button type="button" className={`lc-cmy${code === "APP-COM-VECINO · yo" ? " lc-si" : ""}`} aria-label={E2("Mi perfil", "My profile")} aria-current={code === "APP-COM-VECINO · yo" ? "page" : undefined} onClick={() => router.push("/comunidad/v/yo")}><Cara foto={yo.foto} ini={yo.ini} s={44} /><span><b>{yo.primer}</b><small>{es ? rk.es : rk.en}</small></span></button>
          {MENU.map(([h, ic, l, on, n]) => <button key={h} type="button" className={on ? "lc-si" : undefined} aria-current={on ? "page" : undefined} aria-label={n ? E2(`${l}, ${n} sin leer`, `${l}, ${n} unread`) : undefined} onClick={() => router.push(h)}><Ic n={ic} s={21} />{l}{n > 0 ? <i className="lc-pto lc-vi" aria-hidden="true" /> : null}</button>)}
          {code !== "APP-COM-NUEVO" ? <button type="button" className="lc-gde" onClick={() => router.push("/comunidad/nuevo")}>{E2("Publicar", "Post")}</button> : null}
        </nav>
        <div className="lc-cmc">{cabeza ?? <BarraAtras t={titulo} volver={E2("Volver", "Back")} al={() => volverA(router, back ?? "/comunidad")}>{der}</BarraAtras>}{children}</div>
        {aside === false ? null : <aside className="lc-cml lc-solo-c">{aside ?? <>{antes}<MiRango es={es} yo={yo} />{yo.tabla5 ? <TablaCorta es={es} t={yo.tabla5} /> : null}<div className="lc-caja" data-screen-label="Publicación · reglas"><h2>{E2("Reglas del barrio", "Neighborhood rules")}</h2><Reglas es={es} ciudad={yo.ciudad} /></div></>}</aside>}
      </div></div>
      {ui.hoja ? <HojaCom ui={ui} es={es} /> : null}
      {ui.aviso ? <div role="status" className="lc-avi lc-avia"><span>{delDibujo(ui.aviso.t)}</span>{ui.aviso.a ? <button type="button" onClick={() => { const f = ui.aviso?.onA; ui.setAviso(null); f?.(); }}>{ui.aviso.a}</button> : null}</div> : null}
    </div>);
}

/* La hoja de Comunidad: un menú de renglones, algo que escoger, una pregunta de sí o no, o lo que traiga `extra`. */
function HojaCom({ ui, es }: { ui: ComUi; es: boolean }) {
  const h = ui.hoja!, cerrar: Fn = () => ui.setHoja(null), escoge = h.rows?.some((r) => r.ring !== undefined);
  const no = <button type="button" className={h.yes ? "lc-b2" : "lc-gde"} onClick={cerrar}>{h.listo ?? (es ? "Cancelar" : "Cancel")}</button>;
  return (
    <Hoja t={delDibujo(h.title)} cerrarL={es ? "Cerrar" : "Close"} onCerrar={cerrar} data-screen-label="Comunidad · hoja"
      pie={h.yes ? <>{no}<button type="button" className="lc-gde" data-peligro={h.peligro ? "" : undefined} onClick={() => { cerrar(); h.onYes?.(); }}>{h.yes}</button></> : h.listo ? no : undefined}>
      {h.sub ? <p className="lc-pcam">{delDibujo(h.sub)}</p> : null}{h.extra}
      {h.rows?.map((r, i) => (escoge ? <Escoge key={i} r={r} /> : <Renglon key={i} ic={trazo(r.ic)} t={delDibujo(r.t)} d={r.s ? delDibujo(r.s) || undefined : undefined} peligro={r.peligro} off={r.off} al={r.on} der={null} />))}
    </Hoja>);
}
const Escoge = ({ r }: { r: FilaHoja }) => <button type="button" className={`lc-opc${r.sep ? " lc-opcs" : ""}`} aria-pressed={!!r.ring} onClick={r.on}><b>{r.t}</b><i aria-hidden="true" /></button>;

/* Las reglas son las del servidor (comunidad-filtro.ts); dos se leen como en el dibujo. La del 911 no está en el dibujo y se queda. */
const REGLA = (E2: (a: string, b: string) => string): [string, string][] => [["Habla de ", E2("Habla de tu ciudad y de lo que pasa aquí.", "Talk about your city and what happens here.")], ["No publiques teléfonos", E2("Sin teléfonos, direcciones ni fotos de otras personas sin su permiso.", "No phone numbers, addresses or photos of other people without their permission.")]];
export const Reglas = ({ es, ciudad }: { es: boolean; ciudad: string }) => <ol className="lc-regl">{reglas(ciudad).map((x) => { const d = REGLA((a, b) => dosIdiomas(es, a, b)).find(([i]) => x.es.startsWith(i)); return <li key={x.es}>{d ? d[1] : es ? x.es : x.en}</li>; })}</ol>;
/* Las reglas en una hoja: en el teléfono no hay columna derecha. */
export const abrirReglas = (ui: ComUi, es: boolean, ciudad: string) => ui.setHoja({ title: es ? "Reglas del barrio" : "Neighborhood rules", sub: es ? LINEA_FIJA.es : LINEA_FIJA.en, listo: es ? "Entendido" : "Got it", extra: <><Reglas es={es} ciudad={ciudad} /><h3>{es ? "Cómo cuentan los votos" : "How votes count"}</h3>
  <p className="lc-gris">{es ? "Un voto por persona. Lo tuyo lo votan los demás. Un voto en contra baja la publicación, no el rango de quien la escribió. En una encuesta cuenta un voto por teléfono." : "One vote per person. Others vote on yours. A downvote lowers the post, not the rank of who wrote it. In a poll, one vote counts per phone."}</p></> });

function MiRango({ es, yo }: { es: boolean; yo: YoCom }) {
  const router = useRouter(), rk = rango(yo.rango), p = yo.prog, falta = p ? Math.max(0, p.tot - p.cur) : 0;
  return (
    <button type="button" className="lc-caja lc-mrg" data-screen-label="Comunidad · tu rango" onClick={() => router.push("/comunidad/rango")}>
      <small>{es ? "Tu rango" : "Your rank"}</small><b>{es ? rk.es : rk.en}</b>
      {p && p.tot > 0 ? <span className="lc-barp" aria-hidden="true"><i style={{ width: `${Math.min(100, Math.round((100 * p.cur) / p.tot))}%` }} /></span> : null}
      <small>{p ? (p.tot > 0 && falta > 0 ? (es ? `${falta === 1 ? "Te falta 1 punto" : `Te faltan ${numL(falta, es)} puntos`} para ${p.l.es}` : `You need ${numL(falta, es)} more ${falta === 1 ? "point" : "points"} for ${p.l.en}`) : es ? `Para ${p.l.es}: ${p.req.es.toLowerCase()}` : `To ${p.l.en}: ${p.req.en.toLowerCase()}`) : es ? "El rango más alto del barrio" : "The top rank in the neighborhood"}</small>
    </button>);
}
function TablaCorta({ es, t }: { es: boolean; t: NonNullable<YoCom["tabla5"]> }) {
  const router = useRouter(), mes = nombreMes(t.mes, es);
  return (
    <div className="lc-caja" data-screen-label="Comunidad · tabla"><div className="lc-st"><h2>{es ? `Tabla de ${mes.toLowerCase()}` : `${enFrase(mes)} board`}</h2><button type="button" className="lc-lnk" aria-label={es ? "Ver la tabla" : "See the board"} onClick={() => router.push("/comunidad/tabla")}>{es ? "Ver" : "See"}</button></div>
      {t.filas.length ? t.filas.map((x) => <button key={x.id} type="button" className="lc-tbl" onClick={() => router.push(`/comunidad/v/${x.yo ? "yo" : x.id}`)}><i>{x.pos}</i><Cara foto={x.foto} ini={x.ini} s={34} /><b>{x.nombre}{x.yo ? (es ? ", tú" : ", you") : ""}</b><span>{numL(x.v, es)}</span></button>)
        : <p className="lc-gris">{es ? "Todavía nadie suma puntos este mes." : "Nobody has points this month yet."}</p>}
    </div>);
}
