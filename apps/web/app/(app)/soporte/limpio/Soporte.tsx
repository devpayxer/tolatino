"use client";
/* Soporte en la app nueva (cliente.limpio): la ayuda, escribirnos y el caso. Solo pinta; todo lo decide ../Soporte.tsx. */
import { mesLargo } from "@/lib/mes-largo";
import "@tolatino/ui/limpio-ayuda.css";
import { Foto, fotoFondo } from "@tolatino/ui";
import { Ic, SinFoto, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import { Ico } from "@tolatino/ui/limpio-formas";
import { BarraAtras, Grupo, Pildora, Renglon, Vacio } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { Fragment, useRef, useState } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { TEMAS, type EstadoVecino, type Tema } from "@/lib/soporte-comun";
import { verAviso } from "@/lib/ver-aviso";
import { MenuCuenta } from "../../cuenta/limpio/MenuCuenta";
import type { CtxCaso, CtxNuevo, CtxSoporte } from "../Soporte";

type Bi = { es: string; en: string };
/* Las fechas y las etiquetas de la pantalla de siempre llegan en mayúsculas; aquí se dicen en frase y sin « · ». */
const frase = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1).toLowerCase() : s);
const liso = (s: string) => s.replace(/ · /g, ", ");
const PILDORA: Record<EstadoVecino, { c?: "av" | "vi" | "ok"; es: string; en: string }> = {
  nuevo: { es: "Recibido", en: "Received" }, curso: { c: "vi", es: "Lo están viendo", en: "In review" }, espera: { c: "av", es: "Te respondieron", en: "They replied" },
  res: { c: "ok", es: "Resuelto", en: "Resolved" }, unido: { es: "Unido a otro", en: "Merged" },
};
const Estado = ({ e, es }: { e: EstadoVecino; es: boolean }) => <Pildora c={PILDORA[e].c}>{es ? PILDORA[e].es : PILDORA[e].en}</Pildora>;
const TRAZO_TEMA: Record<Tema, TrazoLc> = { pedido: "bolsa", cita: "cal", pago: "tarj", negocio: "tienda", cuenta: "yo", tecnico: "tel", sugerencia: "estr", seguridad: "escu" };
/* «Pedido #1001 · El Fogón» → el negocio y la operación, cada uno en su línea. */
const partida = (s: string): [string, string] => { const i = s.indexOf(" · "); return i < 0 ? [s, ""] : [s.slice(i + 3), s.slice(0, i)]; };
/* «lunes a viernes, de 9 AM a 6 PM» → «de lunes a viernes, …» */
const atiende = (hor: string, es: boolean) => (es ? `El equipo atiende ${/^lunes/.test(hor) ? "de " : ""}${hor}.` : `The team works ${hor}.`);

export function SinAccesoVista({ es }: { es: boolean }) {
  return <div data-lc="" data-ayn="" className="lc-pag"><div className="lc-ayp"><div className="lc-nada"><h1 className="lc-hola">{es ? "Sin acceso a este negocio" : "No access to this business"}</h1>
    <p>{es ? "El Soporte de un negocio lo abre quien es parte de su equipo." : "A business's Support is for its team."}</p></div></div></div>;
}

export function PaginaVista(c: CtxSoporte) {
  const E2 = (a: string, b: string) => dosIdiomas(c.es, a, b), L = (x: Bi) => (c.es ? x.es : x.en), router = useRouter();
  const [q, setQ] = useState("");
  const { negocio, v, extra } = c;
  /* Un caso en la lista: de qué es, lo último que se dijo, su número y cómo va. */
  const filas = c.casos.map((x) => {
    const ultimo = x.ultimo.t || (x.ultimo.foto ? E2("Foto", "Photo") : x.titulo);
    return <button key={x.num} type="button" className="lc-k7k" data-caso={x.num} aria-current={c.abierto === x.num ? "true" : undefined} onClick={() => c.verCaso(x.num)}>
      <span><b>{L(TEMAS[x.tema].form)}</b>{ultimo ? <small className="lc-k7u">{ultimo}</small> : null}<small>{x.num}, {mesLargo(c.ago(x.ultimo.at).toLowerCase())}</small></span>
      <Estado e={x.estado} es={c.es} /></button>;
  });
  const tusCasos = negocio ? E2("Los casos de tu negocio", "Your business cases") : E2("Tus casos", "Your cases");
  const lista = (
    <div data-screen-label="Soporte · lista">
      <BarraAtras t={negocio ? c.titulo : E2("Ayuda", "Help")} volver={E2("Volver", "Back")} al={c.atras} h1={v === "home"} />
      {negocio ? <p className="lc-gris">{E2(`${negocio.name}, tu negocio`, `${negocio.name}, your business`)}</p> : null}
      <div className="lc-k7y" data-compa-intro={c.compa ? "" : undefined}>
        <span className="lc-k7yd" aria-hidden="true">{extra?.dib.compa}</span>
        <div>
          <h2>{c.compa ? E2("El Compa te ayuda al instante", "El Compa helps you right away") : E2("Escríbenos", "Write to us")}</h2>
          <p>{c.compa ? E2("Pregúntale por un pedido, una cita o un pago.", "Ask about an order, a booking or a payment.")
            : negocio ? E2(`Sobre tus cobros, tu cuenta, la app o una idea. Te contesta una persona del equipo: ${c.hor}.`, `About your payouts, your account, the app or an idea. A person on the team replies: ${c.hor}.`)
              : E2(`Te contesta una persona del equipo: ${c.hor}.`, `A person on the team replies: ${c.hor}.`)}</p>
        </div>
        <div className="lc-k7ya">
          {c.compa ? <><button type="button" className="lc-b1" onClick={() => router.push("/soporte/compa")}>{E2("Pregúntale a El Compa", "Ask El Compa")}</button><button type="button" className="lc-b2" onClick={() => c.toNew()}>{E2("Escríbenos", "Write to us")}</button></>
            : <button type="button" className="lc-b1" onClick={() => c.toNew()}>{E2("Escríbenos", "Write to us")}</button>}
        </div>
      </div>
      {!negocio && c.ops.length ? (
        <Grupo t={E2("¿Sobre algo de estos días?", "About something recent?")} ver={E2("Ver todo", "See all")} al={() => router.push("/cuenta/pedidos")}>
          <div className="lc-k7z">{c.ops.slice(0, 4).map((o) => { const x = extra?.caras[o.num], [neg, que] = partida(L(o.t)); return (
            <button key={o.num} type="button" data-reciente={o.num} onClick={() => c.toNew({ tema: o.tema.find((k) => c.temas.includes(k)) ?? null, op: o.num })}>
              <span className="lc-k7zf"><SinFoto n={TRAZO_TEMA[o.tema[0]!] ?? "bolsa"} s={34} />{x?.foto ? <Foto src={x.foto} alt="" ancho={320} /> : null}</span><b>{x?.neg ?? neg}</b><small>{x?.st ? L(x.st) : que}</small></button>); })}</div>
        </Grupo>) : null}
      {c.revs.length ? (
        <Grupo t={E2("Pediste ayuda con esto", "You asked for help with this")} data-screen-label="Soporte · en revisión">
          {c.revs.map((r) => <Renglon key={r.hnum} cara={<span className="lc-cir"><Ico n="ayu" /></span>} t={liso(L(r.t))} d={E2(`Ayuda ${r.hnum}. To'Latino lo está revisando`, `Help ${r.hnum}. To'Latino is reviewing it`)} al={() => router.push(r.href)} />)}
        </Grupo>) : null}
      <Grupo t={tusCasos} data-screen-label="Soporte · casos">
        {filas}
        {!c.casos.length ? (c.conSesion ? <p className="lc-gris">{E2("Todavía no tienes casos.", "You have no cases yet.")}</p>
          : <div className="lc-k7in"><p>{E2("Entra para ver tus casos.", "Sign in to see your cases.")}</p><button type="button" className="lc-b2" onClick={() => router.push(`/entrar?volver=${encodeURIComponent("/soporte")}`)}>{E2("Entrar", "Sign in")}</button></div>) : null}
      </Grupo>
      {!negocio ? (
        <Grupo t={E2("Centro de ayuda", "Help center")} ver={E2("Ver todo", "See all")} al={() => router.push("/ayuda")}>
          <form role="search" className="lc-bmen" onSubmit={(e) => { e.preventDefault(); const s = q.trim(); router.push(s ? `/ayuda?q=${encodeURIComponent(s)}` : "/ayuda"); }}>
            <Ic n="lupa" s={20} /><input value={q} onChange={(e) => setQ(e.target.value.slice(0, 120))} name="q" enterKeyHint="search" autoComplete="off" aria-label={E2("Buscar en la ayuda", "Search help")} placeholder={E2("Busca: devolución, cancelar, boletos", "Search: refund, cancel, tickets")} />
          </form>
          {(extra?.preguntan ?? []).map((z) => <Renglon key={z.slug} k="lc-simple" t={L(z.t)} al={() => router.push(`/ayuda/${z.slug}`)} />)}
        </Grupo>) : null}
      <Grupo t={E2("Lo demás", "Everything else")} data-reportar="">
        <Renglon ic="tel" t={E2("Reportar un problema de la app", "Report an app problem")} d={E2("Con una captura, si quieres", "With a capture, if you like")} al={() => router.push(negocio ? `/soporte/reportar?negocio=${encodeURIComponent(negocio.id)}` : "/soporte/reportar")} />
        {c.temas.includes("seguridad") ? <Renglon ic="escu" t={E2("Me siento en riesgo", "I feel unsafe")} d={E2("Lo ve una persona. Si hay peligro, llama al 911", "A person sees it. If there is danger, call 911")} al={() => c.toNew({ tema: "seguridad" })} /> : null}
      </Grupo>
    </div>
  );
  const detalle = c.detalle ?? <><BarraAtras t={E2("Tu caso", "Your case")} volver={E2("Volver", "Back")} al={c.toHome} />
      <Vacio chico={false} icono={extra?.dib.vacio} t={E2("Este caso no existe", "This case does not exist")} d={c.conSesion ? undefined : E2("Entra para ver tus casos.", "Sign in to see your cases.")} b={E2("Ver mis casos", "See my cases")} al={c.toHome} /></>;
  /* Un caso abierto en la computadora: a la izquierda, tus casos; en el teléfono, solo el caso. */
  const caso = c.detalle && v === "case" && c.abierto ? <>
    <BarraAtras t={c.abierto} volver={E2("Volver", "Back")} al={c.toHome} h1={false} />
    {c.desk ? <div className="lc-k7l2"><aside><h2>{tusCasos}</h2>{filas}<button type="button" className="lc-b2 lc-anc" onClick={() => c.toNew()}>{E2("Escríbenos", "Write to us")}</button></aside>{c.detalle}</div> : c.detalle}
  </> : null;
  /* El menú de Mi cuenta (computadora): con cuenta y en lo suyo. «Escríbenos» y el Soporte de un negocio van sin él. */
  const menu = c.conSesion && !negocio && v !== "new", dentro = <div className="lc-ayp">{v === "home" ? lista : caso ?? detalle}</div>;
  return (
    <div data-lc="" data-ayn="" data-pantalla="APP-SOPORTE" data-screen-label={`APP-SOPORTE · ${c.desk ? "desktop" : "móvil"}`} className="lc-pag">
      {menu ? <div className="cl-cug"><MenuCuenta es={c.es} code="USR-AYUDA" /><div className="cl-cuc">{dentro}</div></div> : dentro}
    </div>
  );
}

export function NuevoVista(c: CtxNuevo) {
  const E2 = (a: string, b: string) => dosIdiomas(c.es, a, b), L = (x: Bi) => (c.es ? x.es : x.en), file = useRef<HTMLInputElement>(null), [ninguno, setNinguno] = useState(false);
  /* El botón dice lo que falta; el mínimo de letras es el de ../Soporte.tsx. */
  const falta = !c.tema ? E2("Escoge de qué se trata", "Pick what it is about") : c.lasOps.length && !c.op && !ninguno ? E2("Escoge cuál", "Pick which one") : c.msg.replace(/\s+/g, "").length < 10 ? E2("Cuéntanos qué pasó", "Tell us what happened") : null;
  return (
    <div data-screen-label="Soporte · caso nuevo">
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) c.subir(f); e.target.value = ""; }} />
      <BarraAtras t={E2("Escríbenos", "Write to us")} volver={E2("Volver", "Back")} al={c.toHome} h1={false} />
      <h1 className="lc-hola">{E2("¿En qué te ayudamos?", "How can we help?")}</h1>
      <p className="lc-gris">{E2("Te contesta una persona.", "A person replies.")} {atiende(c.hor, c.es)}</p>
      <h3 id="ayn-temas">{E2("¿Sobre qué es?", "What is it about?")}</h3>
      <div role="radiogroup" aria-labelledby="ayn-temas">
        {c.temas.map((k) => <label key={k} className="lc-k7j" data-tema={k}><Ic n={TRAZO_TEMA[k]} /><span>{L(TEMAS[k].form)}</span><input type="radio" name="tema" checked={c.tema === k} onChange={() => { setNinguno(false); c.elegirTema(k); }} /></label>)}
      </div>
      {c.tema === "seguridad" ? <p role="note" className="lc-err">{E2("Si estás en peligro ahora, llama al 911.", "If you are in danger now, call 911.")}</p> : null}
      {c.lasOps.length ? <>
        <h3 id="ayn-cual">{E2("¿Cuál?", "Which one?")}</h3>
        <div role="radiogroup" aria-labelledby="ayn-cual">
          {[...c.lasOps.map((x) => { const [t, op] = partida(L(x.t)); return { k: x.num, t, s: [op, x.desde ? `${E2("desde ", "from ")}${x.s}` : liso(x.s)].filter(Boolean).join(", ") }; }), { k: "", t: E2("Ninguno en especial", "None in particular"), s: "" }].map((x) => (
            <label key={x.k || "ninguno"} className="lc-opc lc-gdo" data-op={x.k}><input type="radio" name="cual" checked={x.k ? c.op === x.k : !c.op && ninguno} onChange={() => { setNinguno(!x.k); c.setOp(x.k); }} /><span><b>{x.t}</b>{x.s ? <small>{x.s}</small> : null}</span></label>))}
        </div></> : null}
      <label className="lc-campo"><b>{E2("Cuéntanos qué pasó", "Tell us what happened")}</b>
        <textarea className="lc-tex" name="mensaje" rows={4} value={c.msg} onChange={(e) => c.setMsg(e.target.value)} placeholder={E2("Con tus palabras", "In your own words")} /></label>
      {c.foto ? <div className="lc-fotp"><span role="img" aria-label={E2("Foto", "Photo")} style={{ backgroundImage: fotoFondo(c.foto.url, 280) }} /><button type="button" className="lc-b2" onClick={c.quitarFoto}>{E2("Quitar", "Remove")}</button></div>
        : <div className="lc-acts"><button type="button" className="lc-b2" onClick={() => file.current?.click()}><Ic n="img" s={19} />{c.subiendo ? E2("Subiendo…", "Uploading…") : E2("Agregar una foto", "Add a photo")}</button></div>}
      <p className="lc-gris lc-baj">{E2("No escribas números de tarjeta ni contraseñas. Nunca te los pedimos.", "Do not write card numbers or passwords. We never ask for them.")}</p>
      <div className="lc-barra">
        {c.err ? <p role="alert" ref={verAviso} className="lc-err">{c.err}</p> : null}
        {c.abierto ? <button type="button" className="lc-b2" onClick={c.verAbierto}>{E2(`Abrir ${c.abierto}`, `Open ${c.abierto}`)}</button> : null}
        <button type="button" className="lc-gde" onClick={c.enviar} disabled={c.pend || c.subiendo || !!falta}>{c.pend ? E2("Enviando…", "Sending…") : falta ?? (c.conSesion ? E2("Enviar", "Send") : E2("Entrar y enviar", "Sign in and send"))}</button>
      </div>
    </div>
  );
}

export function CasoVista(c: CtxCaso) {
  const E2 = (a: string, b: string) => dosIdiomas(c.es, a, b), L = (x: Bi) => (c.es ? x.es : x.en), file = useRef<HTMLInputElement>(null), { caso } = c, sobre = caso.ref ? partida(L(caso.ref)) : null;
  const enlazado = caso.enlazado ? <p className="lc-chh">{E2(`Enlazado a ${caso.enlazado}`, `Linked to ${caso.enlazado}`)}</p> : null;
  /* Lo que va pasando, en una línea. Lo de dinero se queda como lo dice ../Soporte.tsx. */
  const linea = (m: (typeof c.hilo)[number]["m"], hoy: string) => {
    switch (m.sys_key) {
      case "recibido": return E2("Recibimos tu caso", "We got your case");
      case "resuelto_usuario": return caso.propio ? E2("Dijiste que ya se resolvió", "You said it is resolved") : hoy;
      case "resuelto_equipo": return E2("El equipo lo cerró", "The team closed it");
      case "reabierto_usuario": return caso.propio ? E2("Lo reabriste", "You reopened it") : hoy;
      case "unido": return m.vars?.num ? E2(`Lo unimos a ${m.vars.num}. Sigue allá.`, `We merged it into ${m.vars.num}. Continue there.`) : hoy;
      default: return hoy;
    }
  };
  return (
    <div data-screen-label="Soporte · caso" data-caso-abierto={caso.num} data-estado={caso.estado}>
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) c.subir(f); e.target.value = ""; }} />
      <div className="lc-k7q2">
        <Estado e={caso.estado} es={c.es} />
        <h1>{L(TEMAS[caso.tema].form)}</h1>
        <p>{caso.estado === "unido" && caso.unidoA ? E2(`Es lo mismo que ${caso.unidoA}. Sigue la conversación allá.`, `It is the same as ${caso.unidoA}. Continue the conversation there.`) : c.ayuda}</p>
        {c.abierto && caso.propio ? <button type="button" className="lc-b2" data-accion="resuelto" onClick={c.resuelto}>{E2("Ya se resolvió", "It is resolved")}</button> : null}
        {caso.estado === "unido" && caso.unidoA ? <button type="button" className="lc-b2" onClick={c.abrirUnido}>{E2(`Abrir ${caso.unidoA}`, `Open ${caso.unidoA}`)}</button> : null}
      </div>
      {sobre ? <div className="lc-k7o"><b>{E2("Es sobre", "It is about")} {sobre[1] ? sobre[1].charAt(0).toLowerCase() + sobre[1].slice(1) : sobre[0]}</b>{sobre[1] ? <small>{sobre[0]}</small> : null}</div> : null}
      <div className="lc-cht" data-screen-label="Soporte · hilo">
        {c.hilo.map(({ m, yo, sistema, hace }) => {
          if (m.sender === "system") return sistema ? <Fragment key={m.id}><p data-msg="sistema" className="lc-chh">{linea(m, sistema)}</p>{m.sys_key === "recibido" ? enlazado : null}</Fragment> : null;
          const nombre = m.sender === "staff" ? `${m.equipo ?? "To'Latino"}, To'Latino` : yo ? "" : E2("Tu negocio", "Your business");
          return <div key={m.id} data-msg={m.sender} className={`lc-glo${yo ? " lc-mio" : ""}`}>
            {nombre ? <small><b>{nombre}</b></small> : null}
            {m.foto ? <a href={m.foto} target="_blank" rel="noopener noreferrer" style={{ backgroundImage: fotoFondo(m.foto, 200) }} aria-label={E2("Foto", "Photo")} /> : null}
            {m.oculto ? <p><i>{E2("Mensaje oculto por el equipo.", "Message hidden by the team.")}</i></p> : m.borrado ? <p><i>{E2("Se borró: traía un dato que no se guarda.", "Deleted: it had information we don’t keep.")}</i></p> : m.body ? <p>{m.body}</p> : null}
            <small>{frase(hace)}</small></div>;
        })}
        {c.hilo.some(({ m }) => m.sys_key === "recibido") ? null : enlazado}
      </div>
      {caso.estado === "res" ? (
        <div className="lc-caja lc-k7d" data-screen-label="Soporte · resuelto">
          {caso.propio && !caso.csat ? (
            <div data-screen-label="Soporte · ¿se resolvió?">
              <h3>{E2("¿Se resolvió?", "Was it solved?")}</h3>
              <div className="lc-dosi"><button type="button" className="lc-b2" onClick={() => c.calificar(false)}>{E2("No, todavía no", "No, not yet")}</button><button type="button" className="lc-gde" onClick={() => c.calificar(true)}>{E2("Sí, gracias", "Yes, thanks")}</button></div>
              {!caso.puedeReabrir ? <p className="lc-gris">{E2("Si dices que no, abre otro caso: queda enlazado a este.", "If you say no, open another case: it stays linked to this one.")}</p> : null}
            </div>
          ) : caso.csat ? <p>{caso.csat === "yes" ? E2("Gracias por decirnos.", "Thanks for telling us.") : E2("Nos dijiste que no se resolvió.", "You told us it was not solved.")}</p> : null}
          <button type="button" className="lc-lnk" onClick={c.otroCaso}>{E2("Abrir otro caso", "Open another case")}</button>
        </div>
      ) : null}
      {c.aviso && !(caso.estado === "res" && caso.csat === "yes") ? <p role="status" className="lc-ok">{c.aviso}</p> : null}
      {c.err ? <p role="alert" ref={verAviso} className="lc-err">{c.err}</p> : null}
      {c.abierto ? (
        <div className="lc-k7pc" data-screen-label="Soporte · escribir">
          {c.foto ? <div className="lc-fotp"><span role="img" aria-label={E2("Foto", "Photo")} style={{ backgroundImage: fotoFondo(c.foto.url, 280) }} /><button type="button" className="lc-b2" onClick={c.quitarFoto}>{E2("Quitar", "Remove")}</button></div> : null}
          <form className="lc-fcom" onSubmit={(e) => { e.preventDefault(); c.enviar(); }}>
            <button type="button" className="lc-red lc-gr" aria-label={E2("Agregar una foto", "Add a photo")} onClick={() => file.current?.click()}><Ic n="img" s={21} /></button>
            <input name="respuesta" value={c.txt} onChange={(e) => c.setTxt(e.target.value)} placeholder={c.subiendo ? E2("Subiendo la foto…", "Uploading the photo…") : E2("Escribe aquí", "Write here")} aria-label={E2("Escribe tu mensaje", "Write your message")} />
            <button type="submit" className="lc-red lc-ngr" aria-label={E2("Enviar", "Send")} data-accion="enviar" disabled={!c.puede || c.pend}><Ic n="env" s={21} /></button>
          </form>
          <p className="lc-k7l">{E2("No escribas números de tarjeta ni contraseñas.", "Do not write card numbers or passwords.")} {atiende(c.hor, c.es)}</p>
        </div>
      ) : null}
    </div>
  );
}
