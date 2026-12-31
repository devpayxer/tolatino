"use client";
/* 30 dic (LV, MG) · Mi cuenta y /avisos con el dibujo aprobado. Recibe los mismos bloques que el marco de hoy (../Marco.tsx) y solo los pinta: los textos, los
   montos, lo que se puede hacer y lo que pasa al tocar siguen en cada pantalla. En el teléfono, «‹ Título»; en la computadora, el menú de Mi cuenta a la izquierda. */
import * as UI from "@tolatino/ui";
import { enFrase, Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { BarraLf, CampoLf, EstadoLf, Ico, PildoraLf, VacioLf, type TonoLf, type TrazoLf } from "@tolatino/ui/limpio-formas";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { tec } from "@/lib/tec";
import { verAviso } from "@/lib/ver-aviso";
import type { Bloque, Fila, Hoja as HojaDe, Tarjeta, Yo } from "../Marco";
import "./cuenta.css";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon } = UI as unknown as { Icon: ComponentType<any> };
type Fn = () => void;

const ICONOS: Record<string, TrazoLf> = {
  bag: "bolsa", calendar: "cal", ticket: "bol", heart: "cor", star: "estr", brief: "mal", chat: "msj", smile: "gente", users: "gente", me: "yo", pin: "pin", home: "casa", car: "carro",
  insurance: "escu", clock: "hora", bell: "camp", shield: "escu", share: "comp", help: "ayu", dollar: "reci", grid: "yo", store: "tienda", warning: "ale", image: "img",
  close: "x", right: "sig", plus: "mas", check: "ok", phone: "tel", card: "tarj", truck: "moto", emergency: "ale", sliders: "filtro",
};
export function Ik({ n, s = 22 }: { n: string; s?: number }) {
  const t = ICONOS[n];
  return t ? <Ico n={t} s={s} /> : <Icon name={n} size={s} />;
}
const TONO: Record<string, TonoLf> = { action: "vi", signal: "ok", danger: "ro", pro: "av", neutral: "", ink: "" };
const Pastilla = ({ tag }: { tag: [string, string] }) => <EstadoLf tono={TONO[tag[1]] ?? ""}>{frase(tag[0])}</EstadoLf>;
const toque = (on?: Fn) => (on ? { role: "link" as const, onClick: on, ...tec(on) } : {});

/* Como frase: «Y» y «O» sueltas no se quedan en mayúscula, y la primera letra se sube aunque antes haya «¿». */
/* Una fecha o una hora no se parten en dos líneas. */
const junto = (s: string) => s.replace(/(\d) de (ene|feb|mar|abr|may|jun|jul|ago|sep|sept|oct|nov|dic)\b/gi, "$1\u00a0de\u00a0$2").replace(/(\d) (ene|feb|mar|abr|may|jun|jul|ago|sep|sept|oct|nov|dic|AM|PM)\b/gi, "$1\u00a0$2").replace(/\b(lun|mar|mié|jue|vie|sáb|dom),? (\d)/gi, (m) => m.replace(" ", "\u00a0")).replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d)/g, "$1\u00a0$2");
const ingles = (s: string) => s.replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?= \d)|\b(mon|tue|wed|thu|fri|sat|sun)(?=,)/g, (m) => m[0]!.toUpperCase() + m.slice(1));
const frase = (s: string | null | undefined) => junto(ingles(enFrase((s ?? "").replace(/··/g, "••")).replace(/(?<!\p{L})\p{Ll}{1,2}(?=-\d{3})/gu, (m) => m.toUpperCase()).replace(/ [YOA] (?=\p{Ll})/gu, (m) => m.toLowerCase()).replace(/ · /g, ", ").replace(/^([¿¡])(\p{L})/u, (_, a: string, l: string) => a + l.toUpperCase())));
/* La insignia («N.º 340 EN HAZLETON») en frase, con la ciudad como se escribe. */
const insignia = (s: string) => frase(s).replace(/ (en|in) (.+)$/, (_, p: string, c: string) => ` ${p} ${c.replace(/(^|[\s-])(\p{L})/gu, (_m, a: string, l: string) => a + l.toUpperCase())}`);
function Lado({ r, grande }: { r: Fila; grande: boolean }) {
  if (r.date) return <span className="cl-fecha" data-si={r.dbg ? "" : undefined}><small>{frase(r.date.mo)}</small><b>{r.date.dd}</b></span>;
  if (r.ph !== undefined) return <span className={grande ? "cl-foto" : "cl-cir"}>
    <span aria-hidden="true">{r.phIc ? <Ico n="img" /> : r.ini ?? ""}</span>{r.ph ? <span aria-hidden="true" className="cl-img" style={{ backgroundImage: UI.fotoFondo(r.ph, grande ? 72 : 46) }} /> : null}</span>;
  if (r.ic) return <span className="cl-cir" data-tono={r.ifg?.includes("danger") ? "ro" : r.ifg?.includes("open") ? "ok" : undefined}><Ik n={r.ic} /></span>;
  return null;
}
function Renglon({ r }: { r: Fila }) {
  const grande = r.forma !== "cir" && !!(r.tag || r.v != null || r.pie || r.acts?.length) && !r.ver && !r.der;
  return (
    <div className="cl-r" data-neo={r.neo ? "" : undefined} data-pulsa={r.on ? "" : undefined} {...toque(r.on)}>
      <div className="cl-rm" data-der={r.der ? "" : undefined} data-al={r.al === "flex-start" && !grande ? "arriba" : undefined}>
        <Lado r={r} grande={grande} />
        <div className="cl-rt">
          {r.tag && r.forma !== "cir" ? <Pastilla tag={r.tag} /> : null}
          <b>{r.t?.replace(/ · /g, ", ")}</b>
          {r.s ? <small>{frase(r.s)}</small> : null}
          {r.pie?.length || r.pago ? <small>{(r.pie ?? []).map((x, j) => <span key={j}>{j ? ", " : ""}<span className="cl-nb">{frase(x)}</span></span>)}{r.pago ? <span data-como-se-pago="">{r.pie?.length ? ", " : ""}{r.pie?.length ? frase(r.pago).toLowerCase() : frase(r.pago)}</span> : null}</small> : null}
          {r.x ? <small>{r.x.replace(/ · /g, ", ")}</small> : null}
        </div>
        {r.v != null ? <div className="cl-v"><b>{r.v}</b>{r.vs ? <small data-como-se-pago="">{frase(r.vs)}</small> : null}</div> : null}
        {r.tag && r.forma === "cir" ? <Pastilla tag={r.tag} /> : null}
        {r.tog != null ? <span role="switch" aria-checked={r.tog} aria-label={r.t} tabIndex={0} className="cl-sw" onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); r.onTog?.(); } }} onClick={(e) => { e.stopPropagation(); r.onTog?.(); }}><i /></span> : null}
        {r.der ? <button type="button" className="lc-b2 cl-der" onClick={(e) => { e.stopPropagation(); r.der![1](); }}>{r.der[0]}</button> : null}
        {r.ver ? <span className="lc-b2">{r.ver}</span> : r.chev && r.v == null ? <span className="cl-sig"><Ic n="sig" s={20} /></span> : null}
      </div>
      {r.acts?.length ? <div className="cl-acts">{r.acts.map(([l, , on], j) => <button key={j} type="button" className="lc-b2" onClick={(e) => { e.stopPropagation(); on(); }}>{l}</button>)}</div> : null}
    </div>);
}
function Filas({ b, es }: { b: Extract<Bloque, { type: "rows" }>; es: boolean }) {
  const [todas, setTodas] = useState(false), corta = !!b.tope && b.rows.length > b.tope && !todas;
  return <div className="cl-filas" data-dos={b.dos ? "" : undefined}>
    {(corta ? b.rows.slice(0, b.tope) : b.rows).map((r, i) => <Renglon key={r.key ?? i} r={r} />)}
    {corta ? <button type="button" className="lc-lnk" onClick={() => setTodas(true)}>{dosIdiomas(es, `Ver los ${b.rows.length}`, `See all ${b.rows.length}`)}</button> : null}
  </div>;
}

function Chat({ b }: { b: Extract<Bloque, { type: "chat" }> }) {
  const listo = !!(b.v.trim() || b.adj);
  return (
    <div data-screen-label="Mi cuenta · chat con el negocio" className="cl-chat">
      <button type="button" className="cl-ctx" onClick={b.onBiz}>
        <span className="cl-mini"><span aria-hidden="true">{b.ini}</span>{b.ph ? <span aria-hidden="true" className="cl-img" style={{ backgroundImage: UI.fotoFondo(b.ph, 26) }} /> : null}</span>
        <span>{frase(b.ctx)}</span></button>
      {b.msgs.map((m, i) => (
        <div key={i} className="cl-msj" data-yo={m.yo ? "" : undefined} data-msg-foto={m.foto || m.fotoL ? (m.foto ? "si" : "espera") : undefined}>
          <div className="cl-glo" data-suave={m.suave || m.ia ? "" : undefined}>
            {m.foto ? <a href={m.foto} target="_blank" rel="noopener noreferrer" aria-label={m.fotoAlt} className="cl-gfoto" style={{ backgroundImage: UI.fotoFondo(m.foto, 200) }} />
              : m.fotoL ? <span role="img" aria-label={m.fotoL} className="cl-gfoto" data-sin=""><Ico n="img" />{m.fotoL}</span> : null}
            {m.t ? <span>{m.t}</span> : null}
          </div>
          {m.tr}
          <small>{frase(m.time)}</small>
        </div>))}
      {b.nota ? <p className="cl-nota">{b.nota}</p> : null}
      {!b.off && (
        <div data-screen-label="Mi cuenta · escribir" className="cl-escribir">
          {b.adj ? <div data-chat-adjunto="" className="cl-adj"><span style={{ backgroundImage: UI.fotoFondo(b.adj.url, 48) }} /><button type="button" className="lc-b2" onClick={b.adj.quitar}>{b.adj.quitarL}</button>{b.adj.nota ? <small>{b.adj.nota}</small> : null}</div> : null}
          <div className="cl-caja">
            {b.onFoto ? <button type="button" className="cl-bre" aria-label={b.fotoL} onClick={b.onFoto}><Ico n="img" /></button> : null}
            <input value={b.v} onChange={(e) => b.onV(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) b.onSend(); }} placeholder={b.subiendo || b.ph2} maxLength={1000} aria-label={b.ph2} />
            <button type="button" className="cl-bre" data-si={listo ? "" : undefined} aria-label={b.send} onClick={b.onSend}><Ico n="env" /></button>
          </div>
        </div>)}
    </div>);
}

/* Los campos se pintan ya en el navegador: sus identificadores (useId) salían distintos en el servidor y React lo daba por error al hidratar. */
function Formulario({ b }: { b: Extract<Bloque, { type: "form" }> }) {
  const [ya, setYa] = useState(false);
  useEffect(() => setYa(true), []);
  if (!ya) return null;
  return (
      <div data-screen-label="Mi cuenta · formulario" className="cl-form">
        {b.fields.map((f, i) => {
          const comun = { l: frase(f.k) + (f.opt ? ` (${frase(f.opt).toLowerCase()})` : ""), error: f.err, ayuda: f.h && !f.err ? f.h : undefined };
          return <div key={i} data-medio={f.medio ? "" : undefined} ref={f.err ? verAviso : undefined}>
            {f.chips ? <div className="lf-campo"><label>{comun.l}</label><div className="lf-pils cl-pils">{f.chips.map((c, j) => <PildoraLf key={j} on={c.on} onClick={c.onClick}>{c.l}</PildoraLf>)}</div>{f.err ? <p role="alert" className="lf-err">{f.err}</p> : f.h ? <small>{f.h}</small> : null}</div>
              : f.ta ? <CampoLf {...comun} area value={f.v} onChange={(e) => f.onV(e.target.value.slice(0, f.max ?? 60))} placeholder={f.ph} />
                : <CampoLf {...comun} type={f.type ?? "text"} inputMode={f.im} value={f.v} onChange={(e) => f.onV(e.target.value.slice(0, f.max ?? 60))} placeholder={f.ph} />}
          </div>;
        })}
      </div>);
}

export function PiezaLimpia({ b, es }: { b: Bloque; es: boolean }): ReactNode {
  switch (b.type) {
    case "sec": return <div className="cl-st"><div><h2>{frase(b.t)}</h2>{b.s && b.s !== "0" ? <small>{frase(b.s)}</small> : null}</div>{b.a ? <button type="button" className="lc-lnk" onClick={b.onA}>{b.a}</button> : null}</div>;
    case "rows": return <Filas b={b} es={es} />;
    case "note": {
      if ((b.tone ?? "info") === "info" && !b.t && !b.a && !b.fallo) return <p className="cl-gris">{b.s}</p>;
      const tono = ({ info: undefined, ok: "ok", warn: "av", danger: "ro" } as const)[b.tone ?? "info"];
      return <div {...(b.fallo ? { role: "alert", ref: verAviso } : {})} className="lf-aviso" data-tono={tono}>{b.t ? <b>{b.t}</b> : null}<p>{b.s}</p>{b.a ? <div className="lf-acts"><button type="button" className="lc-b2" onClick={b.onA}>{b.a}</button></div> : null}</div>;
    }
    case "hero": return (
      <div data-screen-label="Mi cuenta · tu tarjeta de vecino">
        <div className="cl-yo">
          <button type="button" className="cl-yof" aria-label={dosIdiomas(es, "Mi perfil", "My profile")} onClick={b.onMe}>{b.ini}{b.photo ? <span aria-hidden="true" className="cl-img" style={{ backgroundImage: UI.fotoFondo(b.photo, 68) }} /> : null}</button>
          <div><h1>{b.name}</h1>{b.nick ? <p>«{b.nick}»</p> : null}<p>{b.city}</p>{b.badge ? <p>{insignia(b.badge)}</p> : null}</div>
        </div>
        <div className="cl-trio">{b.cells.map((c, i) => <button key={i} type="button" onClick={c.onClick}><b>{String(c.value).replace(/ · /g, ", ")}</b><small>{frase(c.label)}</small></button>)}</div>
      </div>);
    case "prog": return (
      <div data-screen-label="Mi cuenta · completa tu cuenta" className="cl-comple">
        <b>{frase(b.k)}</b><p>{b.t}</p>
        <div>{b.items.filter((x) => !x.done).map((x) => <button key={x.label} type="button" className="lc-b2" onClick={x.onClick}><Ic n="mas" s={17} />{x.label}</button>)}</div>
        <small>{dosIdiomas(es, "Listo: ", "Done: ")}{b.items.filter((x) => x.done).map((x) => x.label).join(", ")}</small>
      </div>);
    case "agenda": return (
      <div data-screen-label="Mi cuenta · tu semana" className="cl-filas">
        {b.items.map((x, i) => <button key={i} type="button" className="cl-sem" onClick={x.onClick}>
          <span className="cl-dia">{frase(x.day)}</span>
          <span className="cl-rt"><b>{x.title.replace(/ · /g, ", ")}</b>{x.meta ? <small>{frase(x.meta)}</small> : null}<small>{frase(x.time)}</small><Pastilla tag={[x.tag, x.tone]} /></span>
          <Ic n="sig" s={20} /></button>)}
      </div>);
    case "tiles": return (
      <div data-screen-label="Mi cuenta · accesos" className="cl-ocho">
        {b.tiles.map((x) => <div key={x.l} role="link" onClick={x.on} {...tec(x.on)}><span>{x.dib ?? <Ik n={x.ic} s={28} />}{x.n ? <em>{x.n}</em> : null}</span>{x.l}</div>)}
      </div>);
    case "stats": return (
      <div data-screen-label="Mi cuenta · tu apoyo al barrio" className="cl-apoyo">
        <span aria-hidden="true">{b.dib ?? <Ico n="tienda" s={34} />}</span>
        <div><small>{frase(b.k)}</small><h2>{b.t}</h2><p>{b.cells.map((c) => `${frase(c.l)}: ${c.v}`).join(", ")}</p></div>
      </div>);
    case "chat": return <Chat b={b} />;
    case "biz": return (
      <div data-screen-label="Mi cuenta · negocios" className="cl-filas">
        {b.items.map((x, i) => <div key={i} className="cl-r" data-pulsa="" {...toque(x.on)}><div className="cl-rm">
          <span className="cl-foto"><span aria-hidden="true">{x.name.slice(0, 1)}</span>{x.img ? <span aria-hidden="true" className="cl-img" style={{ backgroundImage: UI.fotoFondo(x.img, 72) }} /> : null}</span>
          <div className="cl-rt">{x.slot ? <EstadoLf tono={/^(abierto|open)$/i.test(x.slot) ? "ok" : ""}>{x.slot}</EstadoLf> : null}<b>{x.name}</b><small>{frase(x.meta)}{x.ver ? dosIdiomas(es, ", verificado", ", verified") : ""}</small></div>
          <span className="cl-sig"><Ic n="sig" s={20} /></span></div></div>)}
      </div>);
    case "pieza": return <>{b.el}</>;
    case "desk": case "tel": return null;
    case "chips": return <div className="cl-chips">{b.items.map((x, i) => { const m = / · (\d+)$/.exec(x.l); return (
      <button key={i} type="button" className="lf-pil" aria-pressed={x.on} aria-label={m ? x.l : undefined} onClick={x.onClick}>{m ? x.l.slice(0, m.index) : x.l}{m && m[1] !== "0" ? <span className="cl-n">{m[1]}</span> : null}</button>); })}</div>;
    case "more": return <button type="button" className="lc-b2 cl-mas" onClick={b.on}>{b.l}</button>;
    case "kv": return (
      <div className="cl-filas">
        {b.rows.map((x, i) => <div key={i} className="cl-kv">
          <span><small>{frase(x.k)}</small><b>{/[\p{Ll}\d]/u.test(x.v) ? x.v.replace(/ · /g, ", ") : frase(x.v)}</b></span>{x.l ? <button type="button" className="lc-b2" onClick={x.on}>{x.l}</button> : null}</div>)}
      </div>);
    case "empty": return <div data-screen-label="Mi cuenta · vacío"><VacioLf dib={b.dib ?? <span className="cl-dib" aria-hidden="true"><Ik n={b.ic} s={44} /></span>} t={b.t} d={b.s}>{b.cta ? <button type="button" className="lc-gde" onClick={b.onCta}>{b.cta}</button> : null}</VacioLf></div>;
    case "acts": {
      const rojo = (x: (typeof b.btns)[number]) => x[1] !== "primary" && ["close", "trash"].includes(x[2]) && b.btns.length > 1;
      const main = b.btns.filter((x) => !rojo(x)), dg = b.btns.filter(rojo);
      return (
        <div data-screen-label="Mi cuenta · acciones" className="cl-botones">
          {main.map(([l, v, , on, dis], i) => <button key={i} type="button" className={v === "primary" ? "lc-gde" : "lc-b2"} disabled={!!dis} onClick={on}>{l}</button>)}
          {dg.map(([l, , , on], i) => <button key={`r${i}`} type="button" className="cl-rojo" onClick={on}>{l}</button>)}
        </div>);
    }
    case "form": return <Formulario b={b} />;
  }
}

export function HojaLimpia({ h, es, cerrar }: { h: NonNullable<HojaDe>; es: boolean; cerrar: Fn }) {
  return (
    <Hoja t={h.title} cerrarL={dosIdiomas(es, "Cerrar", "Close")} onCerrar={cerrar} data-screen-label="Mi cuenta · conf"
      pie={<>{!h.sinNo && <button type="button" className="lc-b2" onClick={cerrar}>{dosIdiomas(es, "Cancelar", "Cancel")}</button>}<button type="button" className="lc-gde" onClick={() => { cerrar(); h.onYes(); }}>{h.yes}</button></>}>
      {h.sub ? <p className="cl-sub">{h.sub}</p> : null}
      {h.cuerpo?.map((b, i) => <PiezaLimpia key={i} b={b} es={es} />)}
    </Hoja>);
}

/* El menú de la computadora, en el orden del dibujo y con todo lo de hoy. */
const MENU = (es: unknown): [string, string, string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [
  ["USR-HOME", E2("Mi cuenta", "My account"), "me", "/cuenta"], ["USR-PEDIDOS", E2("Pedidos", "Orders"), "bag", "/cuenta/pedidos"], ["USR-CITAS", E2("Citas y reservas", "Bookings"), "calendar", "/cuenta/citas"],
  ["USR-BOLETOS", E2("Boletos", "Tickets"), "ticket", "/cuenta/boletos"], ["USR-FAVORITOS", E2("Guardados", "Saved"), "heart", "/cuenta/guardados"], ["USR-RESENAS", E2("Reseñas", "Reviews"), "star", "/cuenta/resenas"],
  ["USR-MENSAJES", E2("Mensajes", "Messages"), "chat", "/cuenta/mensajes"], ["USR-EMPLEOS", E2("Empleos", "Jobs"), "brief", "/cuenta/empleos"], ["USR-COTIZACIONES", E2("Mis cotizaciones", "My quotes"), "dollar", "/cuenta/cotizaciones"],
  ["USR-PAGOS", E2("Pagos", "Payments"), "card", "/cuenta/pagos"], ["USR-PERFIL", E2("Perfil", "Profile"), "me", "/cuenta/perfil"], ["USR-DIRECCIONES", E2("Direcciones", "Addresses"), "pin", "/cuenta/direcciones"],
  ["USR-CASAS", E2("Mi casa", "My home"), "home", "/cuenta/casas"], ["USR-VEHICULOS", E2("Mis vehículos", "My vehicles"), "car", "/cuenta/vehiculos"], ["USR-SEGUROS", E2("Mis seguros", "My insurance"), "insurance", "/cuenta/seguros"],
  ["USR-TURNOS", E2("Mis turnos", "My turns"), "clock", "/cuenta/turnos"], ["USR-VECINOS", E2("Vecinos", "Neighbors"), "smile", "/cuenta/vecinos"], ["USR-AVISOS", E2("Avisos", "Notifications"), "bell", "/cuenta/avisos"],
  ["USR-AJUSTES", E2("Ajustes", "Settings"), "sliders", "/cuenta/ajustes"], ["USR-INVITAR", E2("Invita vecinos", "Invite neighbors"), "share", "/cuenta/invitar"], ["USR-AYUDA", E2("Ayuda", "Help"), "help", "/ayuda"],
  ["APP-SOPORTE", E2("Ayuda y soporte", "Help and support"), "chat", "/soporte"],
]; };

export function MarcoLimpio({ es, code, t, s, back, act, blocks, rcards = [], bar, yo, ui, home = false, solo = false, salir }: {
  es: boolean; code: string; t: string; s: string; back?: string | null; act?: { l: string; ic: string; on: Fn }; blocks: (Bloque | null | false)[]; rcards?: Tarjeta[];
  bar?: [string, string, Fn, boolean?][]; yo: Yo; ui: { hoja: HojaDe; setHoja: (h: HojaDe) => void; aviso: string | null }; home?: boolean; solo?: boolean; salir: Fn;
}) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), D = useAncho() >= 1024, ir = (h: string) => router.push(h);
  /* Los bloques «solo teléfono» y «solo computadora» se abren aquí, en su lugar. */
  const B = blocks.filter((b): b is Bloque => !!b).flatMap((b) => (b.type === "tel" ? (D ? [] : b.b) : b.type === "desk" ? (D ? b.b : []) : [b]));
  const chat = B.some((b) => b.type === "chat");
  const cerrarSesion = () => ui.setHoja({ title: E2("¿Cerrar sesión?", "Sign out?"), sub: E2("Para volver a entrar te pedimos tu teléfono.", "To sign back in we ask for your phone."), yes: E2("Cerrar sesión", "Sign out"), onYes: salir });
  /* «Agregar» va arriba a la derecha, en el teléfono también; el botón largo de abajo que hacía lo mismo le presta su nombre y no se repite. */
  const mas = act?.ic === "plus", doble = mas ? B.flatMap((b) => (b.type === "acts" ? b.btns.filter((x) => x[2] === "plus") : []))[0] : undefined;
  const P = mas ? B.map((b) => (b.type === "acts" ? { ...b, btns: b.btns.filter((x) => x[2] !== "plus") } : b)).filter((b) => b.type !== "acts" || b.btns.length) : B;
  const boton = act && (D || mas) ? <button type="button" className="lc-b1 cl-act" aria-label={doble?.[0]} onClick={act.on}><Ik n={act.ic} s={18} />{act.l}</button> : null;
  return (
    <div data-lc="" data-pantalla={code} data-screen-label={`${code} · ${D ? "desktop" : "móvil"}`} className="lf-raiz">
      <div className="lf-pag cl-pag" data-home={home ? "" : undefined} data-chat={chat ? "" : undefined}>
        <div className={solo ? undefined : "cl-cug"}>
          {D && !solo ? (
            <nav data-screen-label="Mi cuenta · navegación" aria-label={E2("Mi cuenta", "My account")} className="cl-menu">
              <button type="button" className="cl-quien" onClick={() => ir("/cuenta")}><span>{yo.ini}</span><span><b>{yo.nombre}</b><small>{insignia(yo.badge)}</small></span></button>
              {MENU(es).map(([c, a, ic, href]) => <div key={c} role="link" aria-current={code === c ? "page" : undefined} onClick={() => ir(href)} {...tec(() => ir(href))}><Ik n={ic} s={21} />{a}</div>)}
              <button type="button" onClick={cerrarSesion}><Ico n="x" s={21} />{E2("Cerrar sesión", "Sign out")}</button>
            </nav>) : null}
          <div className="cl-cuc">
            {home ? null : (
              <div data-screen-label={D ? "Mi cuenta · título" : "Mi cuenta · encabezado"} className="cl-enc">
                {solo ? <h1 className="cl-h1">{t}</h1> : <BarraLf t={t} atrasL={E2("Volver", "Back")} onAtras={() => ir(back ?? "/cuenta")}>{boton}</BarraLf>}
                {s && !chat ? <p className="cl-bajo">{frase(s)}</p> : null}
              </div>)}
            {P.map((b, i) => <PiezaLimpia key={i} b={b} es={es} />)}
            {D ? rcards.map((k, i) => (
              <section key={i} data-screen-label={k.label ?? "Mi cuenta · tarjeta"} className="lf-caja">
                {k.k ? <small>{frase(k.k)}</small> : null}{k.t ? <h3>{k.t.replace(/ · /g, ", ")}</h3> : null}{k.s ? <p className="cl-gris">{k.s}</p> : null}
                {k.rows?.length ? <div className="cl-filas">{k.rows.map((x, j) => <Renglon key={j} r={{ t: x.t, s: x.s, on: x.on, chev: !!x.on }} />)}</div> : null}
                {k.cta ? <button type="button" className="lc-b2" onClick={k.onCta}>{k.cta}</button> : null}
              </section>)) : null}
          </div>
        </div>
      </div>
      {!D && bar ? <div data-screen-label="Mi cuenta · barra" className="lf-barra cl-barra">{bar.map(([l, v, on, dis], i) => <button key={i} type="button" className={v === "primary" ? "lc-gde" : "lc-b2"} disabled={!!dis} onClick={on}>{l}</button>)}</div> : null}
      {ui.hoja && <HojaLimpia h={ui.hoja} es={es} cerrar={() => ui.setHoja(null)} />}
      {ui.aviso ? <div role="status" className="lc-avi">{ui.aviso}</div> : null}
    </div>
  );
}
