"use client";
/* Ayuda con la cita con el dibujo aprobado (solo cuando la página que la monta pasa «limpio»). Lo que se puede pedir, los plazos y lo que se envía los decide AyudaCita.tsx.
   Como DoorDash y Uber: qué pasó en filas de un toque, foto, texto y un solo botón. */
import { AvisoLf, BarraLf, EstadoLf, FilaLf, Ico, Kv, OpcionLf } from "@tolatino/ui/limpio-formas";
import { useRef, type ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import { fondo, frase } from "../../limpio/comun";
import "../../limpio/cita.css";

type Cab = { es: boolean; titulo: string; sub: string; nombres: string[]; volver: () => void; garantia: ReactNode };
function Marco({ es, titulo, sub, nombres, volver, garantia, pantalla, label, barra, children }: Cab & { pantalla: string; label: string; barra?: ReactNode; children: ReactNode }) {
  return (
    <div data-lc="" data-pantalla={pantalla} className="lf-raiz"><div className="lf-pag lf-estrecha">
      <div data-screen-label={label}><BarraLf t={titulo} atrasL={dosIdiomas(es, "Volver", "Back")} onAtras={volver} /></div>
      <p className="lc-gris">{frase(sub, ...nombres)}</p>
      {garantia}
      {children}
    </div>{barra}</div>);
}
export function AyudaNo(p: Cab & { t: string; d: string; desde: string; soporte: (() => void) | null }) {
  return (
    <Marco {...p} pantalla="APP-NEG-CITA-AYUDA" label="APP-NEG-CITA-AYUDA · móvil">
      <div className="lf-caja ci-caja"><h2 className="lf-gran">{p.t}</h2><p className="ci-nota">{p.d}</p>{p.desde && <p>{p.desde}</p>}
        {p.soporte && <button type="button" className="lc-gde ci-gde" onClick={p.soporte}>{dosIdiomas(p.es, "Escríbenos en Soporte", "Write to us in Support")}</button>}</div>
    </Marco>);
}

type Form = Cab & { error: string; flash: string; estafa: string; niño: string; nota: string; citaTit: string; svc: string; con: string; linea: string; fotoTit: string; fotoDesc: string; fotos: { id: string; url: string }[]; quitar: (id: string) => void; subiendo: boolean; subir: (f: File | undefined) => void;
  motivos: { k: string; t: string }[]; motivo: string | null; elegirMotivo: (k: string) => void; texto: string; escribir: (t: string) => void; ph: string; ley: boolean; monto: ReactNode; sols: { k: string; t: string; d: string }[]; sol: string; elegirSol: (k: string) => void; como: string[]; falta: string[]; ocupado: boolean; enviar: () => void; cta: string; plazo: string };
export function AyudaForm(p: Form) {
  const { es } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), file = useRef<HTMLInputElement>(null);
  const enviar = <button type="button" className="lc-gde ci-gde" disabled={p.falta.length > 0 || p.ocupado} onClick={p.enviar}>{p.ocupado ? E2("Enviando…", "Sending…") : p.cta}</button>;
  return (
    <Marco {...p} pantalla="APP-NEG-CITA-AYUDA" label="APP-NEG-CITA-AYUDA · móvil" barra={<div className="lf-barra" data-screen-label="Ayuda con la cita · barra">{p.falta[0] && <p data-te-falta="" className="ci-falta">{p.falta[0]}</p>}{enviar}</div>}>
      {p.error && <AvisoLf tono="ro" alerta caja={verAviso} t={p.error} />}
      {p.flash && <div role="status"><AvisoLf tono="ok" t={p.flash} /></div>}
      {p.niño && <div role="note"><AvisoLf tono="ro" t={p.niño} /></div>}
      {p.estafa && <div role="note" data-screen-label="Ayuda · posible estafa"><AvisoLf tono="ro" t={p.estafa} /></div>}
      <div data-screen-label="Ayuda con la cita · tu cita" className="lf-caja ci-caja">
        <h3 className="ci-h3">{p.citaTit}</h3>
        <FilaLf t={p.svc} d={<>{p.con}<br />{p.linea.replace(/ · /g, ", ")}</>} onClick={p.volver} der={<span className="lc-lnk">{E2("Ver", "See")}</span>} />
      </div>
      <div data-screen-label="Ayuda con la cita · qué pasó">
        <h2 className="lf-gran ci-sec-e">{E2("¿Qué pasó?", "What happened?")}</h2>
        <p className="ci-nota">{E2("Cuéntalo con calma: qué pediste y qué pasó.", "Take your time: what you asked for and what happened.")}</p>
        <div>{p.motivos.map((m) => <button key={m.k} type="button" aria-pressed={p.motivo === m.k} className="ci-motivo" onClick={() => p.elegirMotivo(m.k)}><i aria-hidden="true" /><span>{m.t}</span></button>)}</div>
      </div>
      {p.sols.length > 0 && <div data-screen-label="Ayuda con la cita · qué quieres">
        <h2 className="ci-sec-e">{E2("¿Qué quieres?", "What would you like?")}</h2>
        <div role="radiogroup" aria-label={E2("Qué quieres", "What would you like")}>{p.sols.map((x) => <OpcionLf key={x.k} tipo="radio" nombre="quiere" on={p.sol === x.k} onCambio={() => p.elegirSol(x.k)} t={x.t} d={x.d.replace(/ · /g, ", ")} />)}</div>
      </div>}
      <div>
        <span className="ci-etq" aria-hidden="true">{E2("Cuéntalo con tus palabras", "Tell it in your own words")}</span>
        <div className="lf-campo"><textarea value={p.texto} onChange={(e) => p.escribir(e.target.value)} aria-label={E2("Qué pasó", "What happened")} placeholder={p.ph} rows={3} /><small className="ci-nota">{p.texto.length} / 500</small></div>
        {p.ley && <AvisoLf t={E2("Si te ofrecieron un trámite de inmigración sin ser abogado ni representante acreditado, también puedes reportarlo a la Fiscalía de Pennsylvania.", "If someone offered you an immigration case without being a lawyer or accredited representative, you can also report it to the Pennsylvania Attorney General.")} />}
        {p.monto && <div className="ci-deci">{p.monto}</div>}
      </div>
      <div data-screen-label="Ayuda con la cita · fotos">
        <h3 className="ci-h3 ci-mas">{p.fotoTit.replace(" · ", ", ")}</h3><p className="ci-nota">{p.fotoDesc}</p>
        <div className="ci-fotos ci-mas">
          {p.fotos.map((f) => <button key={f.id} type="button" className="ci-foto-q" aria-label={E2("Quitar foto", "Remove photo")} onClick={() => p.quitar(f.id)} style={fondo(f.url, 144)}><Ico n="x" s={16} /></button>)}
          {p.fotos.length < 4 && <button type="button" className="lc-b2" disabled={p.subiendo} onClick={() => file.current?.click()}><Ico n="img" s={19} />{p.subiendo ? "…" : E2("Foto", "Photo")}</button>}
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { p.subir(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        <p className="ci-nota">{p.fotos.length} / 4</p>
      </div>
      <div data-screen-label="Ayuda con la cita · cómo funciona" className="lf-caja ci-caja">
        <h3 className="ci-h3">{E2("Cómo funciona", "How it works")}</h3>
        <ol className="ci-como">{p.como.map((t) => <li key={t}>{t}</li>)}</ol>
      </div>
      {p.nota && <p className="ci-nota ci-mas">{p.nota}</p>}
      <p className="lc-abi ci-mas">{frase(p.plazo)}</p>
      <div className="lf-solo-c">{p.falta[0] && <p className="ci-falta">{p.falta[0]}</p>}{enviar}</div>
    </Marco>);
}

type Estado = Cab & { error: string; flash: string; icono: string; tinta: string; pill: string; t: string; d: string; acuerdo: string[] | null; garNo: string; respuesta: { quien: string; hora: string; texto: string; foto: string | null; llamar: (() => void) | null; nombre: string } | null; admin: string;
  pasos: { label: string; time: string; state: string }[]; nota: string; acciones: [string, string, () => void][]; ocupado: boolean; mandaste: { k: string; fotos: string[]; filas: [string, string][] }[] };
export function AyudaEstado(p: Estado) {
  const { es } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const tono = ({ "var(--tl-open-text)": "ok", "var(--tl-pro-ink)": "av", "var(--tl-action)": "vi", "var(--tl-danger)": "ro" } as const)[p.tinta] ?? "";
  return (
    <Marco {...p} pantalla="APP-NEG-CITA-AYUDA-ESTADO" label="APP-NEG-CITA-AYUDA-ESTADO · móvil">
      {p.error && <AvisoLf tono="ro" alerta caja={verAviso} t={p.error} />}
      {p.flash && <div role="status"><AvisoLf tono="ok" t={p.flash} /></div>}
      <div data-screen-label="Ayuda con la cita · estado" className="ci-estado">
        <EstadoLf tono={tono}>{frase(p.pill)}</EstadoLf><h2 className="lf-gran">{p.t}</h2>{p.d && <p>{p.d}</p>}
      </div>
      {p.acuerdo && <div role="status" className="lf-caja ci-caja"><h3 className="ci-h3">{E2("Rebaja acordada", "Agreed reduction")}</h3><b>{p.acuerdo[0]}</b><p className="ci-nota">{p.acuerdo[1]}</p></div>}
      {p.garNo && <div role="status" data-pieza="garantia-no" className="lf-caja ci-caja"><h3 className="ci-h3">{E2("Tu visita sin cargo", "Your free visit")}</h3><b>{p.garNo}</b><p className="ci-nota">{E2("Lo que te aceptaron sigue en pie. Escríbele al negocio o pide que To’Latino lo revise.", "What they agreed to still stands. Message the business or ask To’Latino to review it.")}</p></div>}
      {p.respuesta && <div data-screen-label="Ayuda con la cita · respuesta" className="lf-caja ci-caja">
        <FilaLf foto={p.respuesta.foto} t={`${E2("Respuesta de ", "Reply from ")}${p.respuesta.quien}`} d={p.respuesta.hora} />
        <p>«{p.respuesta.texto}»</p>
        {p.respuesta.llamar && <button type="button" className="lc-b2 ci-sec" onClick={p.respuesta.llamar}>{`${E2("Llamar a ", "Call ")}${p.respuesta.nombre}`}</button>}
      </div>}
      {p.admin && <div className="lf-caja ci-caja"><h3 className="ci-h3">{E2("Respuesta de To’Latino", "To’Latino’s answer")}</h3><p>{p.admin}</p></div>}
      {p.acciones.length > 0 && <div className="ci-deci">{p.acciones.map(([, l, on], i) => <button key={l} type="button" className={i === 0 ? "lc-gde ci-gde" : "lc-b2 ci-sec"} disabled={p.ocupado} onClick={on}>{l.replace(" · ", " ")}</button>)}</div>}
      <ol className="ci-linea">{p.pasos.map((s) => <li key={s.label} data-st={s.state} aria-current={s.state === "current" ? "step" : undefined}><i aria-hidden="true" /><span>{s.label}</span><small>{s.time}</small></li>)}</ol>
      {p.mandaste.map((x) => <div key={x.k} data-screen-label="Ayuda con la cita · lo que mandaste" className="lf-caja ci-caja">
        <h3 className="ci-h3">{x.k}</h3>
        {x.fotos.length > 0 && <div className="ci-fotos">{x.fotos.map((u) => <span key={u} style={fondo(u, 144)} />)}</div>}
        <div>{x.filas.map(([k, v]) => <Kv key={k} k={frase(k)} v={v} />)}</div>
      </div>)}
      {p.nota && <p className="ci-nota ci-mas">{p.nota}</p>}
    </Marco>);
}
