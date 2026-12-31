"use client";
/* 30 dic (MF) · «Recupera tu negocio» en la app nueva: ¿cuál es?, qué eres, cómo se comprueba, el código y cómo va lo que pediste. Todo se decide en ../Recuperar.tsx y en el servidor; aquí solo se pinta. */
import { Ic, Verificado, enFrase } from "@tolatino/ui/limpio-cliente";
import { BarraAtras, Renglon, Vacio } from "@tolatino/ui/limpio-mas";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxRecuperar } from "../Recuperar";
import type { DibujosRec } from "./Puerta";
import { Casillas, ErrorN, FotoN, NegocioN, Pasos, Puntos, type PasoN } from "./Piezas";

const coma = (s: string) => s.replace(/ · /g, ", ");
/* «¿Cuál es tu negocio?»: lo que se escribe va en la dirección (?q=) y el servidor contesta los parecidos, como siempre (lib/reclamos.ts › candidatos). */
function Busca({ es }: { es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), sp = useSearchParams(), [q, setQ] = useState(sp.get("q") ?? ""), t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(t.current), []);
  const pon = (x: string) => { setQ(x); clearTimeout(t.current); t.current = setTimeout(() => { const n = new URLSearchParams(sp.toString()); n.set("q", x.trim()); router.replace(`/recuperar/buscar?${n}`, { scroll: false }); }, 300); };
  return <label className="lc-tr-bus"><Ic n="lupa" s={20} /><input data-foco="caja" value={q} maxLength={80} onChange={(e) => pon(e.target.value)} placeholder={E2("Escribe el nombre", "Type the name")} aria-label={E2("El nombre de tu negocio", "Your business name")} /></label>;
}
function Nada({ es, dib }: { es: boolean; dib: ReactNode }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), q = (useSearchParams().get("q") ?? "").trim();
  if (q.length < 3) return <p className="lc-gris lc-mt">{E2("Busca en los negocios de tu ciudad.", "Search the businesses in your city.")}</p>;
  return <Vacio icono={dib} t={E2(`No encontramos «${q}»`, `We couldn’t find “${q}”`)} d={E2("Si no sale en To'Latino, publícalo tú en 5 minutos.", "If it isn’t on To'Latino, list it yourself in 5 minutes.")} b={E2("Publicar mi negocio", "List my business")} al={() => router.push("/publica")} />;
}
export function VistaRecuperar(c: CtxRecuperar & { dib: DibujosRec }) {
  const { es, r, f, up, paso, dib } = c, E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const roles = [["dueno", E2("Dueño o dueña", "Owner")], ["socio", E2("Socio o socia", "Partner")], ["encargado", E2("Encargado", "Manager"), E2("El dueño recibe un aviso", "The owner gets a notice")]] as const;
  const docs = [["licencia", E2("Licencia del negocio", "Business license")], ["servicio", E2("Factura de luz o agua", "Utility bill")], ["ein", E2("Carta del IRS con el EIN", "IRS letter with the EIN")], ["otro", E2("Otro documento", "Other document")]] as const;
  const marco = (t: string, dentro: ReactNode) => (
    <div data-lc="" className="lc-tr" data-screen-label={`ONB-NEG-RECUPERAR · ${c.desk ? "desktop" : "móvil"}`}><div className="lc-pag lc-tras"><BarraAtras t={t} volver={E2("Volver", "Back")} al={c.volver} />{dentro}</div></div>);
  const barra = E2("Recupera tu negocio", "Recover your business");

  if (!r) return marco(barra, <>
    <h2>{E2("¿Cuál es tu negocio?", "Which one is your business?")}</h2><Busca es={es} />
    {c.cands.length ? <div>{c.cands.map((o) => <Renglon key={o.id} cara={<FotoN src={o.cover} chica />} t={o.name} d={o.address ?? undefined} al={() => c.abrir(o.id)} der={<span className="lc-b2">{E2("Es este", "This one")}</span>} />)}</div>
      : <Nada es={es} dib={dib.pagina} />}</>);

  if (paso === "codigo") return marco(E2("Escribe el código", "Enter the code"), <>
    <p className="lc-gris">{E2(`Lo mandamos al ${r.tel}, el teléfono de ${r.nombre}.`, `We sent it to ${r.tel}, the phone of ${r.nombre}.`)}</p>
    <Casillas l={E2("Código", "Code")} ph="000000" v={c.codigo} on={c.setCodigo} />
    {c.prueba ? <p data-modo-pruebas="" className="lc-tr-pru">{E2("Modo pruebas. Tu código es ", "Test mode. Your code is ")}<b>{c.prueba}</b></p> : null}
    {c.err ? <ErrorN>{c.err}</ErrorN> : null}
    <button type="button" className="lc-gde lc-mt" disabled={c.ctaOff} onClick={c.cta}>{E2("Seguir", "Continue")}</button>
    <div className="lc-gru"><Renglon ic="giro" t={E2("Mandarlo otra vez", "Send it again")} al={c.reenviar} /><Renglon ic="reci" t={E2("Ya no tengo ese teléfono", "I no longer have that phone")} d={E2("Compruébalo con un documento", "Prove it with a document")} al={c.sinTelefono} /></div></>);

  const rc = r.reclamo;
  if (paso === "estado" && rc) {
    const st = rc.status, porCodigo = rc.method === "call_code", docL = (docs.find(([k]) => k === rc.doc_kind) ?? docs[3])[1], rolL = (roles.find(([k]) => k === rc.role) ?? roles[0])[1];
    const pasos: PasoN[] = [
      { t: E2("Lo pediste", "You asked"), d: c.pedido ?? undefined, e: "ya" },
      { t: porCodigo ? E2("Código comprobado", "Code confirmed") : E2("Documento recibido", "Document received"), d: porCodigo ? E2("El teléfono del negocio", "The business phone") : docL, e: "ya" },
      { t: E2("Lo revisa To'Latino", "To'Latino reviews it"), d: st === "pending" ? E2("La página sigue igual mientras tanto", "The page stays the same meanwhile") : undefined, e: st === "pending" ? "aq" : "ya" },
      ...(st === "approved" ? [{ t: E2("Aprobado", "Approved"), e: "ya" as const }] : st === "rejected" ? [{ t: E2("No aprobado", "Not approved"), e: "mal" as const }] : []),
    ];
    const razon = (rc.reason ?? E2("No se pudo confirmar", "We could not confirm it")).replace(/\.\s*$/, "");
    return marco(E2("Tu solicitud", "Your request"), <>
      <div className="lc-listo"><span aria-hidden="true">{st === "approved" ? dib.llego : dib.recibo}</span><h2>{c.titulo}</h2>
        <p className="lc-gris">{st === "approved" ? E2(`Ahora manejas la página de ${r.nombre}: fotos, horario, respuestas y tu panel.`, `You now manage ${r.nombre}'s page: photos, hours, replies and your dashboard.`)
          : st === "rejected" ? E2(`${razon}.`, `${razon}.`)
          : E2(`Te contestamos en ${c.horas} horas.`, `We get back to you within ${c.horas} hours.`)}</p></div>
      {st === "approved" ? <><button type="button" className="lc-gde" onClick={c.abrirPanel}>{E2("Abrir mi panel", "Open my dashboard")}</button><button type="button" className="lc-b2 lc-anc" onClick={c.verPagina}>{E2("Ver mi página", "See my page")}</button></> : null}
      {st === "rejected" ? <><button type="button" className="lc-gde" onClick={c.reintentar}>{porCodigo ? E2("Probar con un documento", "Try with a document") : E2("Probar con otro documento", "Try with another document")}</button><a className="lc-b2 lc-anc" href="/soporte">{E2("Hablar con nosotros", "Talk to us")}</a></> : null}
      {st === "pending" ? <><Pasos l={pasos} />
      <section className="lc-caja" aria-label={E2("Lo que mandaste", "What you sent")}>{([[E2("Negocio", "Business"), r.nombre], [E2("Eres", "Role"), rolL], ...(rc.note ? [[E2("Nota", "Note"), rc.note]] : [])] as [string, string][]).map(([k, x]) => <div key={k} className="lc-kv"><span>{k}</span><b>{x}</b></div>)}</section></> : null}</>);
  }

  const como = [...(r.tieneDueno || !r.tel ? [] : [["codigo", E2("Un código al teléfono del negocio", "A code to the business phone"), E2(`Al ${r.tel}. Es lo más rápido`, `To ${r.tel}. It is the fastest`)] as const]), ["documento", E2("Un documento", "A document"), E2("Te contestamos en 48 horas", "We get back to you within 48 hours")] as const];
  const archivo = <input type="file" accept="image/*" onChange={(e) => { const x = e.target.files?.[0]; if (x) c.subirDoc(x); e.target.value = ""; }} />;
  // Lo que falta lo dice el botón. La foto del documento se sube con la cuenta: sin ella, primero se entra (lo escogido se guarda).
  const falta = !f.rol ? E2("Escoge qué eres", "Choose your role") : !f.metodo ? E2("Escoge cómo", "Choose how") : c.conSesion && f.metodo === "documento" && (!f.docKind || !c.doc) ? E2("Falta el documento", "The document is missing") : "";
  return marco(barra, <>
    <NegocioN foto={r.cover} t={<>{E2(`¿${r.nombre} es tuyo?`, `Is ${r.nombre} yours?`)}{r.verificado ? <> <Verificado l={E2("Verificado", "Verified")} /></> : null}</>} d={r.meta ? enFrase(r.meta) : coma(r.direccion)} />
    <p>{c.intro}</p>
    {r.tieneDueno ? <p className="lc-tr-avi"><Ic n="escu" s={20} /><span>{E2("Este negocio ya tiene una cuenta a cargo. Por eso pedimos un documento, y le avisamos a esa cuenta antes de cambiar nada.", "This business already has an account in charge. That is why we ask for a document, and we notify that account before changing anything.")}</span></p> : null}
    <h2 id="rec-rol">{E2("¿Qué eres del negocio?", "What is your role?")}</h2>
    <div className="lc-tr-opt" role="group" aria-labelledby="rec-rol">{roles.map(([k, t, d]) => <button key={k} type="button" aria-pressed={f.rol === k} onClick={() => up({ rol: k })}><span><b>{t}</b>{d ? <small>{d}</small> : null}</span>{f.rol === k ? <Ic n="ok" s={20} /> : null}</button>)}</div>
    <h2 id="rec-como">{E2("¿Cómo lo comprobamos?", "How do we check it?")}</h2>
    <div className="lc-tr-opt" role="group" aria-labelledby="rec-como">{como.map(([k, t, d]) => <button key={k} type="button" aria-pressed={f.metodo === k} onClick={() => up({ metodo: k })}><span><b>{t}</b><small>{d}</small></span>{f.metodo === k ? <Ic n="ok" s={20} /> : null}</button>)}</div>
    {f.metodo === "documento" ? <>
      <h2 id="rec-doc">{E2("¿Cuál tienes?", "Which one do you have?")}</h2>
      <div className="lc-opps" role="group" aria-labelledby="rec-doc">{docs.map(([k, t]) => <button key={k} type="button" className={`lc-opp${f.docKind === k ? " lc-si" : ""}`} aria-pressed={f.docKind === k} onClick={() => up({ docKind: k })}>{t}</button>)}</div>
      {!c.conSesion ? null : c.doc ? <div className="lc-tr-elc"><FotoN src={c.doc.ver} /><b>{E2("Foto lista", "Photo ready")}</b><label className="lc-b2">{E2("Cambiar", "Change")}{archivo}</label></div>
        : <label className="lc-tr-sub"><Ic n="img" s={26} /><b>{E2("Subir una foto", "Upload a photo")}</b><small>{E2("Tapa los números de cuenta. Solo necesitamos ver el nombre y la dirección", "Cover account numbers. We only need to see the name and address")}</small>{archivo}</label>}</> : null}
    <label className="lc-campo"><b>{E2("Cuéntanos algo más", "Tell us more")}<em className="lc-ln"> {E2("si quieres", "if you like")}</em></b><input maxLength={300} value={f.nota} onChange={(e) => up({ nota: e.target.value.slice(0, 300) })} placeholder={E2("Lo abrí en 2019", "I opened it in 2019")} /></label>
    {c.err ? <ErrorN>{c.err}</ErrorN> : null}
    <button type="button" className="lc-gde lc-mt" disabled={c.ctaOff || !!falta} onClick={c.cta}>{falta || (f.metodo === "codigo" ? E2("Mandarme el código", "Text me the code") : c.ctaL)}</button>
    <Puntos l={[E2("Manejas la página, las fotos y las respuestas", "You manage the page, photos and replies"), E2("Las reseñas y los seguidores se quedan", "Reviews and followers stay"), E2("Nunca pedimos tu identificación ni tu estatus", "We never ask for your ID or your status")]} /></>);
}
