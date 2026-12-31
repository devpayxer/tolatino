"use client";
/* 30 dic (MG) · «Presupuesto a hasta 3» (casa) y «Pedir un precio» (taller, traslado y flota) con el dibujo aprobado. Como Thumbtack (preguntas cortas, una detrás de otra) y uShip (de dónde a
   dónde, qué día, si enciende y si rueda). Solo pinta: qué falta, quién puede recibirlo y lo que se manda se deciden en Presupuestos.tsx y PresupuestosAuto.tsx. */
import type { ReactNode } from "react";
import { AvisoLf, CampoLf, DiasLf } from "@tolatino/ui/limpio-formas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { AskServicio } from "@/lib/catalogo-sub";
import { MarcoPedir, OpcL, PilsPd, QuienesL, SiNoL, type QuienPd } from "../../../../limpio/Pedir";
import { FotosL } from "../../limpio/FotosL";
import { DatoL } from "../../limpio/Pide";
import { PreguntasL } from "../../limpio/PreguntasL";
import type { Of } from "../../Oficios";

type Pil = { k: string; t: string; on: boolean; al: () => void };
type Comun = { es: boolean; volver: () => void; svc: { t: string; d: string; foto: string | null }; nota: string; onNota: (x: string) => void; pide: AskServicio | null; resp: string[]; setResp: (r: string[]) => void; seguro: boolean | null; setSeguro: (x: boolean | null) => void;
  fotos: { id: string; url: string }[]; subiendo: boolean; subir: (f: File | undefined) => void; quitar: (id: string) => void; quienes: QuienPd[]; tope: number; como: string[]; pie: string; falta: string[]; error: string | null; boton: string; ocupado: boolean; off: boolean; enviar: () => void; capas: ReactNode };
const gratis = (es: boolean) => ({ t: dosIdiomas(es, "Es gratis", "It is free"), d: dosIdiomas(es, "Pedir no te compromete y hoy no se cobra nada.", "Asking does not commit you, and nothing is charged now.") });
const haySobre = (p: AskServicio | null) => !!p && (p.preguntas.length > 0 || !!p.ask.seguro || !!p.aviso);
const cuantos = (x: string) => (x.length > 400 ? `${x.length} / 500` : undefined);

export function PresupuestoCasaL(p: Comun & { of: Of; cp: { ok: boolean; warn?: boolean; t: string } | null; alCasa: () => void; areas: Pil[]; medidas: string; onMedidas: (x: string) => void; conFotos: boolean; fotosOpc: boolean; aviso: string | null; avisoOjo: boolean }) {
  const { es } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), q = E2("¿A quién se lo mandas?", "Who do you send it to?");
  return <MarcoPedir es={es} pantalla="APP-NEG-HOGAR-PRESUPUESTOS" etqBarra="Presupuestos · barra" t={p.tope === 1 ? E2("Pedir presupuesto", "Ask for an estimate") : E2(`Presupuesto a hasta ${p.tope}`, `Estimates from up to ${p.tope}`)} volver={p.volver} svc={p.svc}
    gratis={gratis(es)} como={p.como} nota={p.pie} falta={p.falta} error={p.error} boton={p.boton} ocupado={p.ocupado} off={p.off} enviar={p.enviar} capas={p.capas}>
    <h2>{E2("Tu casa", "Your home")}</h2><div className="lf-gru"><DatoL es={es} auto={false} veh={null} casa={p.of.casa} cp={p.cp && !p.cp.ok ? p.cp : null} vacio={E2("Agrega tu casa", "Add your home")} al={p.alCasa} /></div>
    <h2>{E2("¿Dónde es?", "Where is it?")} <OpcL es={es} /></h2><PilsPd l={E2("¿Dónde es?", "Where is it?")} ops={p.areas} />
    <CampoLf area rows={3} l={E2("Qué quieres hacer", "What you want done")} value={p.nota} onChange={(e) => p.onNota(e.target.value.slice(0, 500))} ayuda={cuantos(p.nota)} placeholder={E2("Ej.: cambiar la bañera por ducha, loza nueva en piso y pared…", "E.g. replace the tub with a shower, new floor and wall tile…")} />
    <CampoLf l={E2("Medidas (si quieres)", "Measurements (optional)")} value={p.medidas} onChange={(e) => p.onMedidas(e.target.value.slice(0, 60))} placeholder={E2("Ej.: baño de 5 × 8 pies", "E.g. 5 × 8 ft bathroom")} />
    {haySobre(p.pide) ? <PreguntasL es={es} pide={p.pide!} resp={p.resp} setResp={p.setResp} seguro={p.seguro} setSeguro={p.setSeguro} /> : null}
    {p.conFotos ? <><h2>{E2("Fotos", "Photos")} {p.fotosOpc ? <OpcL es={es} /> : null}</h2><p className="pd-no">{E2("Una de lejos y una de cerca ayudan más. Hasta 6.", "One from afar and one up close help most. Up to 6.")}</p><FotosL es={es} fotos={p.fotos} max={6} subiendo={p.subiendo} subir={p.subir} quitar={p.quitar} /></> : null}
    <h2>{q}</h2>{p.tope > 1 ? <p className="pd-no">{E2(`Hasta ${p.tope}.`, `Up to ${p.tope}.`)}</p> : null}
    {p.aviso ? <AvisoLf tono={p.avisoOjo ? "av" : ""} t={p.aviso} /> : null}<QuienesL l={q} L={p.quienes} />
  </MarcoPedir>;
}

export function CotizarAutoL(p: Comun & { t: string; U: { p: string; pe: string }; apagado: boolean; of: Of; veh: "req" | "opt" | "no"; cp: { ok: boolean; warn?: boolean; t: string } | null; alVeh: () => void; tamano: Pil[] | null; lugares: ReactNode;
  tr: { dias: { id: string; dow: string; num: string }[]; fecha: string; min?: string; max?: string; onFecha: (x: string) => void; enc: boolean | null; onEnc: (x: boolean) => void; rueda: boolean | null; onRueda: (x: boolean) => void } | null;
  fl: { n: string; onN: (x: string) => void; tipos: Pil[]; cada: Pil[] } | null; ph: string; avisoNota: string; conFotos: boolean; fotosOpc: boolean; fotosD: string; dice: string | null }) {
  const { es } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), q = E2(`¿A qué ${p.U.p} se lo mandas?`, `Which ${p.U.pe} do you send it to?`);
  return <MarcoPedir es={es} pantalla="APP-NEG-AUTO-COTIZAR" etqBarra="Cotizar · barra" t={p.t} volver={p.volver} svc={p.svc} gratis={gratis(es)} como={p.como} nota={p.pie} falta={p.falta} error={p.error} boton={p.boton} ocupado={p.ocupado} off={p.off} enviar={p.enviar} capas={p.capas}>
    {p.apagado ? <AvisoLf tono="av" t={E2(`Por ahora no se puede pedir cotización a varios ${p.U.p}.`, `Asking several ${p.U.pe} for a quote is not available right now.`)} /> : null}
    {p.veh !== "no" ? <><h2>{E2("Tu carro", "Your car")} {p.veh === "opt" ? <OpcL es={es} /> : null}</h2><div className="lf-gru"><DatoL es={es} auto veh={p.of.veh} casa={null} cp={p.cp} vacio={E2("Agrega tu vehículo", "Add your vehicle")} al={p.alVeh} /></div></> : null}
    {p.tamano ? <><h2>{E2("Tamaño de tu carro", "Your car size")}</h2><PilsPd l={E2("Tamaño de tu carro", "Your car size")} ops={p.tamano} /></> : null}
    {p.lugares}
    {p.tr ? <><h2>{E2("¿Qué día?", "Which day?")}</h2><DiasLf bajo l={E2("Qué día", "Which day")} dias={p.tr.dias} sel={p.tr.fecha || null} onSel={p.tr.onFecha} />
      <CampoLf type="date" l={E2("Fecha deseada", "Wanted date")} ayuda={E2("Si es más adelante, ponla aquí.", "If it is later on, set it here.")} value={p.tr.fecha} min={p.tr.min} max={p.tr.max} onChange={(e) => p.tr!.onFecha(e.target.value)} />
      <SiNoL es={es} t={E2("¿Enciende?", "Does it start?")} v={p.tr.enc} al={p.tr.onEnc} /><SiNoL es={es} t={E2("¿Rueda?", "Does it roll?")} v={p.tr.rueda} al={p.tr.onRueda} /></> : null}
    {p.fl ? <><CampoLf l={E2("Cuántos vehículos", "How many vehicles")} ayuda={E2("Hasta 200", "Up to 200")} inputMode="numeric" value={p.fl.n} onChange={(e) => p.fl!.onN(e.target.value)} placeholder="12" />
      <h2>{E2("¿Qué son?", "What are they?")}</h2><PilsPd l={E2("Tipos de vehículo", "Vehicle types")} ops={p.fl.tipos} /><h2>{E2("¿Cada cuánto?", "How often?")}</h2><PilsPd l={E2("Cada cuánto", "How often")} ops={p.fl.cada} /></> : null}
    <CampoLf area rows={3} l={E2("Qué necesitas", "What you need")} value={p.nota} onChange={(e) => p.onNota(e.target.value.slice(0, 500))} ayuda={cuantos(p.nota) ? `${p.avisoNota} ${cuantos(p.nota)}` : p.avisoNota} placeholder={p.ph} />
    {haySobre(p.pide) ? <PreguntasL es={es} pide={p.pide!} resp={p.resp} setResp={p.setResp} seguro={p.seguro} setSeguro={p.setSeguro} /> : null}
    {p.conFotos ? <><h2>{E2("Fotos", "Photos")} {p.fotosOpc ? <OpcL es={es} /> : null}</h2><p className="pd-no">{p.fotosD} {E2("Que no se vea la placa en las fotos.", "Make sure the plate isn't visible in the photos.")}</p><FotosL es={es} fotos={p.fotos} max={6} subiendo={p.subiendo} subir={p.subir} quitar={p.quitar} /></> : null}
    <h2>{q}</h2><p className="pd-no">{E2(`Hasta ${p.tope}.`, `Up to ${p.tope}.`)}{p.dice ? ` ${p.dice}` : ""}</p><QuienesL l={q} L={p.quienes} />
  </MarcoPedir>;
}
