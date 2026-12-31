"use client";
/* El Compa en la app nueva (cliente.limpio), como el dibujo: el marco y las piezas de la conversación, con las mismas props que las de siempre.
   Solo pinta. Qué se dice, cuándo y adónde lleva lo deciden CompaVecino.tsx y EnlaceCompa.tsx. */
import "@tolatino/ui/limpio-mas"; // solo por su hoja de estilos (barra, renglones, vacío)
import "@tolatino/ui/limpio-compa.css";
import { Ic, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import { cloneElement, createContext, isValidElement, useContext, type ComponentType, type ReactNode, type Ref } from "react";
import { MenuCuenta } from "../../../cuenta/limpio/MenuCuenta";
import { CompaVecino } from "../CompaVecino";
import { EnlaceCompa, type PropsEnlace } from "../../../compa/e/[token]/EnlaceCompa";

export type DibujosCompa = Record<"compa" | "chico" | "grande" | "cita" | "pedido" | "boleto" | "pago" | "cuenta", ReactNode>;
const Dib = createContext<DibujosCompa | null>(null), ConCuenta = createContext(false); // con cuenta, la página lleva el menú de Mi cuenta (computadora); el enlace de un uso, no
type Fn = () => void;

/* Lo que viene en MAYÚSCULAS se dice como frase (las mismas palabras); los nombres propios se quedan. */
function frase(s: string, nombres: (string | null | undefined)[] = []): string {
  if (s !== s.toUpperCase()) return s;
  let t = s.toLowerCase().replace(/(^|[.?!] )(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
  const propios = ["El Compa", "To'Latino", "Centro de ayuda", "Help Center", "Soporte", "WhatsApp", "SMS", "IA", "AI", ...nombres];
  for (const n of propios) if (n) t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "giu"), () => n);
  return t.replace(/(\d\s?)(am|pm)(?!\p{L})/giu, (_, a: string, b: string) => a + b.toUpperCase()).replace(/\s*·\s*/g, ", ");
}
/* El aviso de IA: el mismo texto y el mismo enlace, como frase. */
const enFraseNodo = (n: ReactNode): ReactNode => {
  if (typeof n === "string") return frase(n);
  if (Array.isArray(n)) return n.map(enFraseNodo);
  if (!isValidElement<{ children?: ReactNode }>(n)) return n;
  return cloneElement(n, undefined, enFraseNodo(n.props.children));
};

/* Lo que CompaVecino y EnlaceCompa dicen con su letra de siempre, dicho como en el dibujo. Solo frases fijas de la pantalla: lo que contesta el servidor no está aquí. */
const DICHO: Record<string, string> = {
  "¿Qué quieres hacer con tu cuenta?": "¿Qué necesitas de tu cuenta?", "What do you want to do with your account?": "What do you need with your account?",
  "Cobros, devoluciones y tarjetas": "Un cobro o una devolución", "Charges, refunds and cards": "A charge or a refund",
  "Teléfono, ciudad y privacidad": "Teléfono, ciudad o privacidad", "Phone, city and privacy": "Phone, city or privacy",
  "Tus boletos de eventos": "No hay recientes", "Your event tickets": "None recent",
  "Pregúntale al Compa": "Pregúntale a El Compa",
  "Ya usaste este enlace. Cada enlace sirve una sola vez.": "Este enlace ya se usó. Cada enlace sirve una sola vez. Pídele otro a El Compa.",
  "You already used this link. Each link works only once.": "This link was already used. Each link works only once. Ask El Compa for another one.",
  "Este enlace ya venció. Escríbele otra vez al Compa por mensaje o pregúntale aquí en To'Latino.": "Este enlace venció. Pídele otro a El Compa.",
  "This link has expired. Message El Compa again or ask in To'Latino.": "This link expired. Ask El Compa for another one.",
  "Este enlace es de otra cuenta. Sal y entra con la cuenta del teléfono que recibió el mensaje.": "Este enlace es de otra cuenta. Entra con el teléfono que lo recibió.",
  "This link belongs to another account. Sign out and sign in with the account of the phone that got the message.": "This link belongs to another account. Sign in with the phone that got it.",
  "Ese enlace no existe. Revisa que esté completo.": "Este enlace no existe. Revisa que esté completo o pídele otro a El Compa.",
  "That link does not exist. Check that it is complete.": "This link does not exist. Check that it is complete or ask El Compa for another one.",
};
const dicho = (s: string) => DICHO[s] ?? (/^No veo (pedidos|boletos|citas ni reservaciones) recientes en tu cuenta\./.test(s) ? "No veo ninguno reciente." : /^I don't see recent (orders|tickets|bookings) on your account\./.test(s) ? "I don't see any recent ones." : s);

const TRAZO: Record<string, TrazoLc> = { close: "x", x: "x", calendar: "cal", clock: "hora", history: "hora", warning: "ale", card: "tarj", dollar: "efec", chat: "msj", ticket: "bol", bag: "bolsa", users: "gente", user: "yo", phone: "tel", pin: "pin", lock: "cand", shield: "escu", store: "tienda", edit: "lap" };

type Confirmar = { note: string; okLabel: string; noLabel: string; onOk: Fn; onNo: Fn } | null;
type Escribir = { value: string; placeholder: string; onChange: (e: { target: { value: string } }) => void; onKeyDown: (e: { key: string }) => void; onSend: Fn; canSend: boolean } | null;
function Marco({ lang, mode, desktop, title, sub, onClose, onBack, personLabel, onPerson, person2Label, disclaimer, confirm, composer, bodyRef, children }: {
  lang: "ES" | "EN"; mode: "sheet" | "page"; desktop: boolean; title: string; sub: string; onClose?: Fn; onBack: Fn; personLabel: string; onPerson: Fn; person2Label: string;
  disclaimer: ReactNode; confirm?: Confirmar; composer?: Escribir; bodyRef?: Ref<HTMLDivElement>; children: ReactNode;
}) {
  const dib = useContext(Dib), menu = useContext(ConCuenta), es = lang === "ES", sheet = mode === "sheet";
  const persona = <button type="button" className="lc-b2 lc-cp-per" onClick={onPerson}>{personLabel}</button>;
  const charla = <div className="lc-cp-m" role="log" aria-live="polite">{children}</div>;
  const aviso = <p className="lc-cp-l">{enFraseNodo(disclaimer)}</p>;
  const enCharla = sheet || !!bodyRef; // la barra de abajo de la conversación; en el enlace, los botones van en la página, uno sobre otro
  const no = confirm ? <button type="button" className="lc-b2" onClick={confirm.onNo}>{confirm.noLabel}</button> : null;
  const si = confirm ? <button type="button" className="lc-gde" onClick={confirm.onOk}>{enCharla ? confirm.okLabel.replace(/^(Sí, cancelar|Yes, cancel) .+$/, "$1") : confirm.okLabel}</button> : null;
  const confirma = confirm ? <div className="lc-cp-conf"><p><b>{frase(confirm.note.replace(" · ", ", "))}</b></p>
    <div className="lc-cp-dos">{enCharla ? <>{no}{si}</> : <>{si}{no}</>}</div></div> : null;
  const pie = (
    <div className="lc-cp-p">
      {enCharla ? confirma : null}
      {composer ? <div className="lc-fcom"><input value={composer.value} placeholder={composer.placeholder} aria-label={es ? "Escríbele a El Compa" : "Write to El Compa"} onChange={composer.onChange} onKeyDown={composer.onKeyDown} />
        <button type="button" className="lc-red lc-cp-env" aria-label={es ? "Enviar" : "Send"} disabled={!composer.canSend} onClick={composer.onSend}><Ic n="env" s={21} /></button></div> : null}
      {aviso}
    </div>
  );
  if (sheet) return (
    <div data-lc="" data-compa-n="" className="lc-cp-velo">
      <div className="lc-cp-fondo" role="presentation" aria-hidden="true" onClick={onClose} />
      <section className="lc-cp-hoja" data-desk={desktop ? "" : undefined}>
        <header><span className="lc-cp-n">{dib?.chico}<span><b>{title}</b><small>{frase(sub)}</small></span></span>{persona}
          <button type="button" className="lc-red" aria-label={es ? "Cerrar" : "Close"} onClick={onClose}><Ic n="x" /></button></header>
        <div className="lc-cp-hc" ref={bodyRef}>{charla}<button type="button" className="lc-lnk lc-cp-per2" onClick={onPerson}>{person2Label}</button></div>
        {pie}
      </section>
    </div>
  );
  const col = (
      <div className="lc-cp-col">
        <div className="lc-ata"><button type="button" className="lc-red" aria-label={es ? "Volver" : "Back"} onClick={onBack}><Ic n="atras" /></button><h1>El Compa</h1>{persona}</div>
        <div className="lc-cp-g" ref={bodyRef}>{charla}{bodyRef ? null : confirma}</div>
        {pie}
      </div>
  );
  return <div data-lc="" data-compa-n="" className="lc-cp-pag">{menu ? <div className="cl-cug"><MenuCuenta es={es} code="USR-AYUDA" /><div className="cl-cuc">{col}</div></div> : col}</div>;
}

function Sistema({ children, nombres }: { children: string; nombres?: (string | null | undefined)[] }) {
  const s = String(children), vence = /^(?:DESDE|FROM) (?:WHATSAPP|SMS) · .* (?:A LAS|AT) (.+)$/.exec(s);
  if (vence) return <p className="lc-gris lc-cp-vence">{s.startsWith("DESDE") ? `Este enlace sirve una vez y vence a las ${vence[1]}.` : `This link works once and expires at ${vence[1]}.`}</p>;
  const ok = /^(CANCELASTE|YOU CANCELLED)/.test(s), ojo = /^(NO COMPART|DON.T SHARE|DO NOT SHARE)/.test(s);
  return <div className={ok ? "lc-glo lc-cp-ok" : ojo ? "lc-glo lc-cp-ojo" : "lc-cp-s lc-cp-sis"}>{ok ? <Ic n="ok" s={20} /> : null}<p>{frase(s, nombres)}</p></div>;
}
const Mio = ({ children }: { children: ReactNode }) => <div className="lc-glo lc-mio"><p>{children}</p></div>;
type FuenteN = { label: string; href?: string; titulo?: string; slug?: string } | null | undefined;
/* La primera frase de un texto y lo demás (para el título y su detalle). */
const parte = (s: string, despues = /[.?!] /): [string, string] => { const m = despues.exec(s); return m ? [s.slice(0, m.index), s.slice(m.index + 2)] : [s, ""]; };
/* Cuando lo que contesta es «llama al 911» o «al 988» (las líneas fijas del servidor, sin fuente), el número también se toca. */
function Llamar({ t }: { t: string }) {
  const en = /\b(call|text) (or text )?(988|911)\b/i.test(t);
  if (!en && !/\b(llama|escribe) al? ?(988|911)\b/i.test(t)) return null;
  const x = [/\b988\b/.test(t) ? ["988", en ? "Call or text 988" : "Llama o escribe al 988", en ? "Spanish available" : "Te atienden en español"] : null,
    /\b911\b/.test(t) ? ["911", en ? "Call 911" : "Llama al 911", /lugar seguro/i.test(t) ? "Desde un lugar seguro" : /safe place/i.test(t) ? "From a safe place" : en ? "If there is danger now" : "Si hay peligro ahora"] : null].filter((k): k is string[] => !!k);
  return <>{x.map(([n, a, b]) => <a key={n} className="lc-cp-911" href={`tel:${n}`}><Ic n="tel" s={20} /><span><b>{a}</b><small>{b}</small></span></a>)}</>;
}
function Mensaje({ children, fuente, rol }: { children: string; fuente?: FuenteN; rol?: "hola" | "invitado" | "pregunta" | "enlace" | "fin" }) {
  const dib = useContext(Dib), t = dicho(String(children));
  if (rol === "invitado") return <div className="lc-nada lc-cp-nada">{dib?.grande}<h2>{/sign in/i.test(t) ? "Ask El Compa" : "Pregúntale a El Compa"}</h2><p>{t}</p></div>;
  if (rol === "fin") { const [a, b] = parte(t); return <div className="lc-nada lc-cp-nada">{dib?.grande}<h2>{a}</h2>{b ? <p>{b}</p> : null}</div>; }
  if (rol === "hola" && /Soy El Compa|I.m El Compa/.test(t)) {
    const m = /(Soy|I'm) El Compa/.exec(t)!, fin = m.index + m[0].length, resto = t.slice(fin).replace(/^[,.]\s*/, "").replace(/ (Toca una opción|Tap an option)[^.?!]*[.?!]?$/, ""); // cómo escribirle ya lo dice la caja de abajo
    return <div className="lc-cp-i">{dib?.compa}<div><h2>{t.slice(0, fin)}</h2><p>{resto.charAt(0).toUpperCase() + resto.slice(1)}</p></div></div>;
  }
  if (rol === "enlace") {
    /* «Hola, Ana. Esto es…» → el título es lo preparado; lo que sigue, el detalle (sin el saludo). */
    const [hola, r] = parte(t), [a, b] = parte(r || hola);
    return <div className="lc-cp-i">{dib?.compa}<div><h2>{a.replace(/\.$/, "")}</h2>{b ? <p>{b}</p> : null}</div></div>;
  }
  if (rol === "pregunta") return <h2 className="lc-cp-q">{t}</h2>;
  return (
    <div className="lc-cp-e">
      <div className="lc-glo"><p>{t}</p></div>
      {fuente ? null : <Llamar t={t} />}
      {fuente?.href ? <p className="lc-cp-s"><a href={fuente.href} data-fuente={fuente.slug}>{frase(fuente.label)}: <u>{fuente.titulo}</u></a></p> : fuente ? <p className="lc-cp-s">{frase(fuente.label)}</p> : null}
    </div>
  );
}
const Escribiendo = () => <div className="lc-glo lc-cp-t" role="status" aria-label="El Compa"><i /><i /><i /></div>;
const Hueco = ({ children, stack }: { children: ReactNode; stack?: boolean }) => <div className={stack ? "lc-cp-r" : "lc-cp-h"}>{children}</div>;

function Fila({ icono, dibujo, t, d, al }: { icono: TrazoLc; dibujo?: ReactNode; t: string; d?: string; al?: Fn }) {
  return <button type="button" className="lc-fcon" disabled={!al} onClick={al}><span className="lc-cir">{dibujo ?? <Ic n={icono} />}</span><span><b>{t}</b>{d ? <small>{sinPunto(d)}</small> : null}</span><Ic n="sig" s={20} /></button>;
}
function Razones({ items }: { items: { label: string; sub?: string; icon?: string; onClick?: Fn }[] }) {
  return <div className="lc-cp-r">{items.map((r) => <Fila key={r.label} icono={TRAZO[r.icon ?? ""] ?? "msj"} t={r.label} d={r.sub} al={r.onClick} />)}</div>;
}
function Opcion({ icon, title, sub, onClick, dibujo }: { icon: string; title: string; sub?: string; onClick?: Fn; dibujo?: "cita" | "pedido" | "boleto" | "pago" | "cuenta" }) {
  const dib = useContext(Dib);
  /* Una de sus operaciones («¿Cuál?»): primero cuál es, y debajo de quién y cuándo. */
  const [que, ...cuando] = !dibujo && sub ? sub.split(" · ") : [];
  if (que && cuando.length) return <Fila icono={TRAZO[icon] ?? "msj"} t={que} d={`${title}. ${sinPunto(cuando.join(" · "))}`} al={onClick} />;
  return <Fila icono={TRAZO[icon] ?? "msj"} dibujo={dibujo ? dib?.[dibujo] : undefined} t={title} d={sub ? dicho(sub) : sub} al={onClick} />;
}
const sinPunto = (s: string) => s.replace(/\s*·\s*/g, ", ").replace(/^\p{Ll}/u, (x) => x.toUpperCase());
function Operacion({ label, tag, tone, title, sub, onClick }: { label: string; tag: string; tone?: string; title: string; sub?: string; onClick?: Fn }) {
  if (tone === "action") {
    const x = <><span><b>{title}</b><small>{frase(label, [])}. {sub}</small></span><Ic n="sig" s={20} /></>;
    return <button type="button" className="lc-cp-b" disabled={!onClick} onClick={onClick}>{x}</button>;
  }
  /* «Negocio · Pedido #1001» → cómo va, qué es, de quién y cuándo. */
  const i = title.lastIndexOf(" · "), que = i < 0 ? title : title.slice(i + 3), de = i < 0 ? "" : title.slice(0, i);
  const x = <span><span className="lc-pil lc-vi">{frase(tag)}</span><b>{que}</b>{de ? <small>{de}</small> : null}{sub ? <small>{sinPunto(sub)}</small> : null}</span>;
  return onClick ? <button type="button" className="lc-cp-o" onClick={onClick}>{x}</button> : <div className="lc-cp-o">{x}</div>;
}
/* El detalle dice cuál se cancela: «Negocio · Reserva R-12 · mar, 29 de dic». Se queda, porque en la página no siempre está su tarjeta encima. */
function AsiQueda({ label, sub, rows, active }: { label: string; title: string; sub?: string; rows: { k: string; v: string; c?: string }[]; active?: boolean }) {
  const [neg, ...cual] = (sub ?? "").split(" · ");
  return <div className="lc-cp-a" data-activa={active ? "" : undefined}><h3>{frase(label)}</h3>{cual.length ? <p>{sinPunto(cual.join(" · "))}</p> : null}
    {rows.map((r) => <div key={r.k} className="lc-kv"><span>{cual.length && neg && /^(El negocio|The business)$/.test(r.k) ? neg : r.k}</span><b style={{ color: r.c }}>{r.v}</b></div>)}</div>;
}
function Traspaso({ title, tag, sub, label, lines, openLabel, onOpen }: { title: string; tag: string; sub: string; label: string; lines: string[]; openLabel: string; onOpen: Fn }) {
  const es = /^Tu /.test(title);
  return <div className="lc-cp-a"><h3>{title}</h3><div className="lc-kv"><span>{es ? "Número" : "Number"}</span><b>{tag}</b></div><p>{sub}</p>
    <details><summary>{frase(label)}</summary><ul>{lines.map((x, i) => <li key={i}>{i === 0 ? x.replace(" · ", ", ") : x}</li>)}</ul></details><button type="button" className="lc-b2 lc-anc" onClick={onOpen}>{openLabel}</button></div>;
}
const Sugerencias = ({ items }: { items: { l: string; onClick?: Fn }[] }) => <div className="lc-cp-opps">{items.map((c) => <button key={c.l} type="button" className="lc-b2" disabled={!c.onClick} onClick={c.onClick}>{c.l}</button>)}</div>;
function Boton({ children, onClick, variant }: { children: ReactNode; onClick: Fn; variant?: string }) {
  const t = typeof children === "string" ? dicho(children) : children, b = <button type="button" className={variant === "secondary" ? "lc-b2 lc-anc" : "lc-gde"} onClick={onClick}>{t}</button>;
  /* Sin cuenta: entrar o, sin entrar, leer la ayuda. */
  return t === "Entrar" || t === "Sign in" ? <>{b}<a className="lc-b2" href="/ayuda">{t === "Entrar" ? "Ver el Centro de ayuda" : "See the Help Center"}</a></> : b;
}

const PIEZAS = { CompaSysLine: Sistema, CompaUserMsg: Mio, CompaMsg: Mensaje, CompaTyping: Escribiendo, CompaSlot: Hueco, CompaActionCard: AsiQueda, CompaHandoffCard: Traspaso, CompaChips: Sugerencias, RequestCard: Operacion, HelpReasonList: Razones, OptionCard: Opcion, Button: Boton } as unknown as Record<string, ComponentType<any>>; // eslint-disable-line @typescript-eslint/no-explicit-any

export function CompaLc({ dib, ...p }: Parameters<typeof CompaVecino>[0] & { dib: DibujosCompa }) {
  return <Dib.Provider value={dib}><ConCuenta.Provider value={p.conSesion}><CompaVecino {...p} Marco={Marco} Piezas={PIEZAS} /></ConCuenta.Provider></Dib.Provider>;
}
export function EnlaceLc({ dib, ...p }: PropsEnlace & { dib: DibujosCompa }) {
  return <Dib.Provider value={dib}><EnlaceCompa {...p} Marco={Marco} Piezas={PIEZAS} /></Dib.Provider>;
}
