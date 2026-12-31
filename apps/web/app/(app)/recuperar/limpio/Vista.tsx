"use client";
/* 30 dic (MF) · «Recupera tu negocio» en la app nueva: ¿cuál es?, qué eres, cómo se comprueba, el código y cómo va lo que pediste. Todo se decide en ../Recuperar.tsx y en el servidor; aquí solo se pinta. */
import { Ic, Verificado, enFrase } from "@tolatino/ui/limpio-cliente";
import { BarraAtras, Renglon, Vacio } from "@tolatino/ui/limpio-mas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxRecuperar } from "../Recuperar";
import type { DibujosRec } from "./Puerta";
import { Casillas, ErrorN, FotoN, NegocioN, Pasos, Puntos, type PasoN } from "./Piezas";

const coma = (s: string) => s.replace(/ · /g, ", ");
export function VistaRecuperar(c: CtxRecuperar & { dib: DibujosRec }) {
  const { es, r, f, up, paso, dib } = c, E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const roles = [["dueno", E2("Dueño o dueña", "Owner")], ["socio", E2("Socio o socia", "Partner")], ["encargado", E2("Encargado", "Manager"), E2("El dueño recibe un aviso", "The owner gets a notice")]] as const;
  const docs = [["licencia", E2("Licencia del negocio", "Business license")], ["servicio", E2("Factura de luz o agua", "Utility bill")], ["ein", E2("Carta del IRS con el EIN", "IRS letter with the EIN")], ["otro", E2("Otro documento", "Other document")]] as const;
  const marco = (t: string, dentro: React.ReactNode) => (
    <div data-lc="" className="lc-tr" data-screen-label={`ONB-NEG-RECUPERAR · ${c.desk ? "desktop" : "móvil"}`}><div className="lc-pag lc-tras"><BarraAtras t={t} volver={E2("Volver", "Back")} al={c.volver} />{dentro}</div></div>);
  const barra = E2("Recupera tu negocio", "Recover your business");

  if (!r) return marco(barra, c.cands.length ? <>
    <h2>{c.titulo}</h2><p className="lc-gris">{c.intro}</p>
    <div className="lc-gru">{c.cands.map((o) => <Renglon key={o.id} cara={<FotoN src={o.cover} chica />} t={o.name} d={o.address ?? undefined} al={() => c.abrir(o.id)} der={<span className="lc-b2">{E2("Es este", "This one")}</span>} />)}</div></>
    : <Vacio icono={dib.pagina} t={c.titulo} d={c.intro} />);

  if (paso === "codigo") return marco(c.titulo, <>
    <p className="lc-gris">{E2(`Lo mandamos al ${r.tel}, el teléfono de ${r.nombre}. Son 6 números.`, `We sent it to ${r.tel}, the phone of ${r.nombre}. It has 6 digits.`)}</p>
    <Casillas l={E2("Código", "Code")} ph="000000" v={c.codigo} on={c.setCodigo} />
    {c.prueba ? <p data-modo-pruebas="" className="lc-tr-pru">{E2("Modo pruebas. Tu código es ", "Test mode. Your code is ")}<b>{c.prueba}</b></p> : null}
    {c.err ? <ErrorN>{c.err}</ErrorN> : null}
    <button type="button" className="lc-gde lc-mt" disabled={c.ctaOff} onClick={c.cta}>{c.ctaL}</button>
    <div className="lc-gru"><Renglon ic="giro" t={E2("Mandarlo otra vez", "Send it again")} al={c.reenviar} /><Renglon ic="reci" t={E2("Ya no tengo ese teléfono", "I no longer have that phone")} d={E2("Compruébalo con un documento", "Prove it with a document")} al={c.sinTelefono} /></div></>);

  const rc = r.reclamo;
  if (paso === "estado" && rc) {
    const st = rc.status, porCodigo = rc.method === "call_code", docL = (docs.find(([k]) => k === rc.doc_kind) ?? docs[3])[1], rolL = (roles.find(([k]) => k === rc.role) ?? roles[0])[1];
    const pasos: PasoN[] = [
      { t: E2("Lo pediste", "You asked"), d: c.pedido ?? undefined, e: "ya" },
      { t: porCodigo ? E2("Código correcto", "Code correct") : E2("Documento recibido", "Document received"), d: porCodigo ? E2("Por mensaje", "By text") : docL, e: "ya" },
      { t: E2("Lo revisa To'Latino", "To'Latino reviews it"), d: st === "pending" ? E2("La página sigue igual mientras tanto", "The page stays the same meanwhile") : undefined, e: st === "pending" ? "aq" : "ya" },
      ...(st === "approved" ? [{ t: E2("Aprobado", "Approved"), e: "ya" as const }] : st === "rejected" ? [{ t: E2("No aprobado", "Not approved"), e: "mal" as const }] : []),
    ];
    const razon = (rc.reason ?? E2("No se pudo confirmar", "We could not confirm it")).replace(/\.\s*$/, "");
    return marco(E2("Tu solicitud", "Your request"), <>
      <div className="lc-listo"><span aria-hidden="true">{st === "approved" ? dib.llego : dib.recibo}</span><h2>{c.titulo}</h2>
        <p className="lc-gris">{st === "approved" ? E2(`Ahora manejas la página de ${r.nombre}: fotos, horario, respuestas y tu panel. Entras con este mismo teléfono.`, `You now manage ${r.nombre}'s page: photos, hours, replies and your dashboard. You sign in with this same phone.`)
          : st === "rejected" ? E2(`${razon}. Si es tuyo, prueba con un documento con el nombre y la dirección del negocio.`, `${razon}. If it is yours, try with a document showing the business name and address.`)
          : E2(`Una persona de To'Latino te contesta en ${c.horas} horas.`, `A person at To'Latino gets back to you within ${c.horas} hours.`)}</p></div>
      {st === "approved" ? <><button type="button" className="lc-gde" onClick={c.abrirPanel}>{E2("Abrir tu panel", "Open your dashboard")}</button><button type="button" className="lc-b2 lc-anc" onClick={c.verPagina}>{E2("Ver tu página", "See your page")}</button></> : null}
      {st === "rejected" ? <button type="button" className="lc-gde" onClick={c.reintentar}>{E2("Probar con un documento", "Try with a document")}</button> : null}
      <Pasos l={pasos} />
      <section className="lc-caja" aria-label={E2("Lo que mandaste", "What you sent")}>{([[E2("Reclamo", "Claim"), `#${rc.id}`], [E2("Negocio", "Business"), r.nombre], [E2("Cómo", "How"), porCodigo ? E2(`Código al ${r.tel ?? "teléfono del negocio"}`, `Code to ${r.tel ?? "the business phone"}`) : docL], [E2("Eres", "Role"), rolL], ...(rc.note ? [[E2("Nota", "Note"), rc.note]] : [])] as [string, string][]).map(([k, x]) => <div key={k} className="lc-kv"><span>{k}</span><b>{x}</b></div>)}</section></>);
  }

  const como = [...(r.tieneDueno || !r.tel ? [] : [["codigo", E2("Un código al teléfono del negocio", "A code to the business phone"), E2(`Al ${r.tel}. Es lo más rápido`, `To ${r.tel}. It is the fastest`)] as const]), ["documento", E2("Un documento", "A document"), E2("Lo revisamos en 48 horas", "We review it within 48 hours")] as const];
  const archivo = <input type="file" accept="image/*" onChange={(e) => { const x = e.target.files?.[0]; if (x) c.subirDoc(x); e.target.value = ""; }} />;
  return marco(barra, <>
    <NegocioN foto={r.cover} t={<>{c.titulo}{r.verificado ? <> <Verificado l={E2("Verificado", "Verified")} /></> : null}</>} d={[r.meta ? enFrase(r.meta) : "", coma(r.direccion)].filter(Boolean).join(", ")} />
    <p>{c.intro}</p>
    {r.tieneDueno ? <p className="lc-tr-avi"><Ic n="escu" s={20} /><span>{E2("Este negocio ya tiene una cuenta a cargo. Por eso pedimos un documento, y le avisamos a esa cuenta antes de cambiar nada.", "This business already has an account in charge. That is why we ask for a document, and we notify that account before changing anything.")}</span></p> : null}
    <h2 id="rec-rol">{E2("¿Qué eres del negocio?", "What is your role?")}</h2>
    <div className="lc-tr-opt" role="group" aria-labelledby="rec-rol">{roles.map(([k, t, d]) => <button key={k} type="button" aria-pressed={f.rol === k} onClick={() => up({ rol: k })}><span><b>{t}</b>{d ? <small>{d}</small> : null}</span>{f.rol === k ? <Ic n="ok" s={20} /> : null}</button>)}</div>
    <h2 id="rec-como">{E2("¿Cómo lo comprobamos?", "How do we check it?")}</h2>
    <div className="lc-tr-opt" role="group" aria-labelledby="rec-como">{como.map(([k, t, d]) => <button key={k} type="button" aria-pressed={f.metodo === k} onClick={() => up({ metodo: k })}><span><b>{t}</b><small>{d}</small></span>{f.metodo === k ? <Ic n="ok" s={20} /> : null}</button>)}</div>
    {f.metodo === "documento" ? <>
      <h2 id="rec-doc">{E2("¿Cuál tienes?", "Which one do you have?")}</h2>
      <div className="lc-opps" role="group" aria-labelledby="rec-doc">{docs.map(([k, t]) => <button key={k} type="button" className={`lc-opp${f.docKind === k ? " lc-si" : ""}`} aria-pressed={f.docKind === k} onClick={() => up({ docKind: k })}>{t}</button>)}</div>
      {c.doc ? <div className="lc-tr-elc"><FotoN src={c.doc.ver} /><b>{E2("Foto lista", "Photo ready")}</b><label className="lc-b2">{E2("Cambiar foto", "Change photo")}{archivo}</label></div>
        : <label className="lc-tr-sub"><Ic n="img" s={26} /><b>{E2("Subir foto del documento", "Upload a photo of the document")}</b><small>{E2("Tapa los números de cuenta. Solo necesitamos ver el nombre del negocio y la dirección", "Cover account numbers. We only need to see the business name and address")}</small>{archivo}</label>}</> : null}
    <label className="lc-campo"><b>{E2("Cuéntanos algo más", "Tell us more")}<em className="lc-ln"> {E2("si quieres", "if you like")}</em></b><textarea className="lc-tex" rows={2} maxLength={300} value={f.nota} onChange={(e) => up({ nota: e.target.value.slice(0, 300) })} placeholder={E2("Ej. Lo abrí en 2019; alguien lo puso en la app sin preguntarme.", "e.g. I opened it in 2019; someone listed it without asking me.")} /></label>
    {c.err ? <ErrorN>{c.err}</ErrorN> : null}
    <button type="button" className="lc-gde lc-mt" disabled={c.ctaOff} onClick={c.cta}>{c.ctaL}</button>
    <Puntos l={[E2("Manejas la página, las fotos y las respuestas a reseñas", "You manage the page, photos and review replies"), E2("Las reseñas y los seguidores se quedan", "Reviews and followers stay"), E2("Mientras To'Latino revisa, la página sigue igual", "While To'Latino reviews, the page stays the same"), E2("Nunca te pedimos documentos de identidad ni tu estatus migratorio", "We never ask for ID documents or your immigration status")]} /></>);
}
