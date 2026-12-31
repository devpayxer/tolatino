"use client";
/* 30 dic (MG), 31 dic (MJ) · «Presupuesto» (casa) y «Pedir un precio» (taller, traslado y varios carros) igual que el modelo aprobado. Como Thumbtack (preguntas cortas, una detrás de otra) y uShip
   (de dónde a dónde, qué día, si enciende y si rueda). Solo pinta: qué falta, quién puede recibirlo y lo que se manda se deciden en Presupuestos.tsx y PresupuestosAuto.tsx. */
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, CampoLf, CantidadLf, DiasLf, FilaLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { AskServicio } from "@/lib/catalogo-sub";
import { CampoOpc, MarcoPedir, OpcL, PilsPd, PreguntasPd, QuienesL, SiNoL, YaL, type QuienPd } from "../../../../limpio/Pedir";
import { enLetras, type ClasePd, type YaAbierta } from "../../../../limpio/pedir-comun";
import { FotosL } from "../../limpio/FotosL";
import { DiceL } from "../../limpio/Pide";
import { vehName, type Of } from "../../Oficios";

type Pil = { k: string; t: string; on: boolean; al: () => void };
type Cp = { ok: boolean; warn?: boolean; t: string } | null;
type Comun = { es: boolean; volver: () => void; ya: YaAbierta; trabajos: Pil[]; nota: string; onNota: (x: string) => void; tel: boolean; pide: AskServicio | null; resp: string[]; setResp: (r: string[]) => void; seguro: boolean | null; setSeguro: (x: boolean | null) => void;
  conFotos: boolean; fotosOpc: boolean; fotos: { id: string; url: string }[]; subiendo: boolean; subir: (f: File | undefined) => void; quitar: (id: string) => void; quienes: QuienPd[]; tope: number; n: number; horas: string; pie: string; falta: string | null; error: string | null; ocupado: boolean; off: boolean; enviar: () => void; capas: ReactNode };
const gratis = (es: boolean) => ({ t: dosIdiomas(es, "Es gratis", "It is free"), d: dosIdiomas(es, "Pedir no te compromete y hoy no se cobra nada.", "Asking does not commit you, and nothing is charged now.") });
const pasos = (es: boolean, h: string) => [dosIdiomas(es, `Contestan en ${h}`, `They reply within ${h}`), dosIdiomas(es, "Comparas precio y qué incluye", "Compare price and what is included"), dosIdiomas(es, "Escoges uno y los demás se cierran", "Choose one and the others close")];
const manda = (es: boolean, n: number) => (n > 1 ? dosIdiomas(es, `Mandar a los ${enLetras(true, n)}`, `Send to all ${enLetras(false, n)}`) : dosIdiomas(es, "Mandar", "Send"));
const cuantos = (x: string) => (x.length > 400 ? `${x.length} / 500` : undefined);
const TelL = ({ es, si }: { es: boolean; si: boolean }) => (si ? <p className="lf-err" role="alert">{dosIdiomas(es, "Sin teléfonos ni direcciones. Te contestan aquí mismo.", "No phone numbers or addresses. They reply right here.")}</p> : null);
const FotosPd = ({ p, d }: { p: Comun; d: string }) => (p.conFotos ? <><h2>{dosIdiomas(p.es, "Fotos", "Photos")} {p.fotosOpc ? <OpcL es={p.es} /> : null}</h2><FotosL es={p.es} fotos={p.fotos} max={6} subiendo={p.subiendo} subir={p.subir} quitar={p.quitar} boton={dosIdiomas(p.es, "Agregar foto", "Add photo")} /><p className="pd-no">{d}</p></> : null);
function AQuien({ p, dice }: { p: Comun; dice?: string | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(p.es, a, b), q = E2("¿A quién se la mandas?", "Who do you send it to?");
  return <><h2>{q}</h2><p className="pd-no">{p.tope > 1 ? <>{E2(`Hasta ${enLetras(true, p.tope)}.`, `Up to ${enLetras(false, p.tope)}.`)}{p.n ? ` ${E2(`Llevas ${enLetras(true, p.n)}.`, `You have ${enLetras(false, p.n)}.`)}` : ""}</> : null}</p>{dice ? <p className="pd-no">{dice}</p> : null}<QuienesL es={p.es} l={q} L={p.quienes} /></>;
}

export function PresupuestoCasaL(p: Comun & { of: Of; cp: Cp; alCasa: () => void; areas: Pil[]; medidas: string; onMedidas: (x: string) => void; aviso: string | null; avisoOjo: boolean }) {
  const { es } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), c = p.of.casa, [calle, ...resto] = (c?.dir ?? "").split(/, (?=\d{5}|[^,]+, )/);
  return <MarcoPedir es={es} pantalla="APP-NEG-HOGAR-PRESUPUESTOS" etqBarra="Presupuestos · barra" t={E2("Presupuesto", "Estimate")} volver={p.volver} gratis={gratis(es)} como={pasos(es, p.horas)} leg={E2("Tu dirección solo la ve el que escojas.", "Only the one you choose sees your address.")} nota={p.pie}
    falta={p.falta} error={p.error} boton={manda(es, p.n)} ocupado={p.ocupado} off={p.off} enviar={p.enviar} capas={p.capas}>
    <YaL es={es} ya={p.ya} />
    <h2>{E2("Tu casa", "Your home")}</h2><div className="lf-gru"><FilaLf i="pin" t={c ? calle : E2("Agrega tu casa", "Add your home")} d={c ? <>{resto.join(", ") || null}{p.cp && !p.cp.ok ? <DiceL tono="ro">{p.cp.t}</DiceL> : null}</> : undefined} onClick={p.alCasa} der={<span className="lc-b2">{c ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</span>} /></div>
    <h2>{E2("¿Qué quieres hacer?", "What do you want to do?")}</h2><PilsPd l={E2("¿Qué quieres hacer?", "What do you want to do?")} ops={p.trabajos} />
    <h2>{E2("¿Dónde es?", "Where is it?")}</h2><PilsPd l={E2("¿Dónde es?", "Where is it?")} ops={p.areas} />
    <CampoLf area rows={3} l={E2("Cuéntales qué necesitas", "Tell them what you need")} value={p.nota} onChange={(e) => p.onNota(e.target.value.slice(0, 500))} ayuda={cuantos(p.nota)} placeholder={E2("Pintar la sala y dos cuartos. Yo muevo los muebles", "Paint the living room and two bedrooms. I move the furniture")} /><TelL es={es} si={p.tel} />
    <CampoOpc es={es} l={E2("Medidas", "Measurements")} value={p.medidas} onChange={(x) => p.onMedidas(x.slice(0, 60))} placeholder={E2("12 x 14 pies", "12 x 14 ft")} />
    <PreguntasPd es={es} pide={p.pide} resp={p.resp} setResp={p.setResp} seguro={p.seguro} setSeguro={p.setSeguro} />
    <FotosPd p={p} d={E2("Una de lejos y una de cerca ayudan más.", "One from afar and one up close help most.")} />
    {p.aviso ? <AvisoLf tono={p.avisoOjo ? "av" : ""} t={p.aviso} /> : null}<AQuien p={p} />
  </MarcoPedir>;
}

export function CotizarAutoL(p: Comun & { clase: ClasePd["k"]; clases: ClasePd[]; U: { p: string; pe: string }; apagado: boolean; of: Of; veh: "req" | "opt" | "no"; cp: Cp; alVeh: () => void; usarVeh: (id: string) => void; tamano: Pil[] | null; lugares: ReactNode;
  tr: { dias: { id: string; dow: string; num: string }[]; fecha: string; min?: string; max?: string; onFecha: (x: string) => void; enc: boolean | null; onEnc: (x: boolean) => void; rueda: boolean | null; onRueda: (x: boolean) => void } | null;
  fl: { n: string; onN: (x: string) => void; mas: (d: number) => void; num: number; min: number; max: number; tipos: Pil[]; cada: Pil[] } | null; dice: string | null }) {
  const { es } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), carro = E2("Tu carro", "Your car");
  const NOM: Record<ClasePd["k"], string> = { a3: E2("Taller", "Shop"), pz: E2("Pieza", "Part"), gom: E2("Gomas", "Tires"), tras: E2("Traslado", "Transport"), flota: E2("Varios carros", "Several cars") };
  const cuenta = <><CampoLf area rows={3} l={p.fl ? E2("¿Qué necesitan?", "What do they need?") : E2("Cuéntales qué necesitas", "Tell them what you need")} value={p.nota} onChange={(e) => p.onNota(e.target.value.slice(0, 500))} ayuda={cuantos(p.nota)} placeholder={p.fl ? E2("Cambio de aceite y revisión de frenos", "Oil change and brake check") : p.tr ? E2("Las llaves las tiene el vecino", "The neighbor has the keys") : E2("Cambiar pastillas y discos de adelante", "Replace the front pads and rotors")} /><TelL es={es} si={p.tel} /></>;
  return <MarcoPedir es={es} pantalla="APP-NEG-AUTO-COTIZAR" etqBarra="Cotizar · barra" t={E2("Pedir un precio", "Ask for a price")} volver={p.volver} gratis={gratis(es)} como={pasos(es, p.horas)} nota={p.pie} falta={p.falta} error={p.error} boton={manda(es, p.n)} ocupado={p.ocupado} off={p.off} enviar={p.enviar} capas={p.capas}>
    {p.clases.length > 1 ? <div className="pd-tipos" role="group" aria-label={E2("Qué necesitas", "What you need")}>{p.clases.map((x) => <button key={x.k} type="button" data-clase={x.k} aria-pressed={x.k === p.clase} onClick={() => { if (x.k !== p.clase) router.replace(x.ir); }}>{x.dib}<span>{NOM[x.k]}</span></button>)}</div> : null}
    <YaL es={es} ya={p.ya} />
    {p.apagado ? <AvisoLf tono="av" t={E2(`Por ahora no se puede pedir cotización a varios ${p.U.p}.`, `Asking several ${p.U.pe} for a quote is not available right now.`)} /> : null}
    {p.veh !== "no" ? <><h2>{carro} {p.veh === "opt" ? <OpcL es={es} /> : null}</h2><div className="lf-pils pd-pils" role="group" aria-label={carro}>{p.of.vehs.map((x) => <PildoraLf key={x.id} on={p.of.veh?.id === x.id} onClick={() => { if (p.of.veh?.id !== x.id) p.usarVeh(x.id); }}>{vehName(x, es)}</PildoraLf>)}<PildoraLf on={false} onClick={p.alVeh}><Ic n="mas" s={17} />{p.of.vehs.length ? E2("Otro", "Another") : E2("Agregar", "Add")}</PildoraLf></div>{p.cp && !p.cp.ok ? <DiceL tono="ro">{p.cp.t}</DiceL> : null}</> : null}
    {p.tamano ? <><h2>{E2("¿De qué tamaño es?", "What size is it?")}</h2><PilsPd l={E2("¿De qué tamaño es?", "What size is it?")} ops={p.tamano} /></> : null}
    {p.lugares}
    {p.tr ? <><h2>{E2("¿Qué día?", "Which day?")}</h2><DiasLf l={E2("¿Qué día?", "Which day?")} dias={p.tr.dias} sel={p.tr.fecha || null} onSel={p.tr.onFecha} />
      <label className="pd-fecha"><span>{E2("Otra fecha", "Another date")}</span><input type="date" value={p.tr.fecha} min={p.tr.min} max={p.tr.max} onChange={(e) => p.tr!.onFecha(e.target.value)} /></label>
      <SiNoL es={es} t={E2("¿Enciende?", "Does it start?")} v={p.tr.enc} al={p.tr.onEnc} /><SiNoL es={es} t={E2("¿Rueda?", "Does it roll?")} v={p.tr.rueda} al={p.tr.onRueda} /></> : null}
    {p.fl ? <>{cuenta}<h2>{E2("¿Cuántos vehículos?", "How many vehicles?")}</h2><div className="pd-cuantos"><CantidadLf q={<input aria-label={E2("Cuántos vehículos", "How many vehicles")} inputMode="numeric" value={p.fl.n} onChange={(e) => p.fl!.onN(e.target.value)} />} menosL={E2("Uno menos", "One less")} masL={E2("Uno más", "One more")} onMenos={() => p.fl!.mas(-1)} onMas={() => p.fl!.mas(1)} offMenos={p.fl.num <= p.fl.min} offMas={p.fl.num >= p.fl.max} /><small className="lc-gris">{E2("Hasta 200", "Up to 200")}</small></div>
      <h2>{E2("¿Qué son?", "What are they?")}</h2><PilsPd l={E2("¿Qué son?", "What are they?")} ops={p.fl.tipos} /><h2>{E2("¿Cada cuánto?", "How often?")}</h2><PilsPd l={E2("¿Cada cuánto?", "How often?")} ops={p.fl.cada} /></> : null}
    {p.fl ? null : cuenta}
    {p.trabajos.length ? <><h2>{E2("¿Para qué servicio?", "For which service?")}</h2><PilsPd l={E2("¿Para qué servicio?", "For which service?")} ops={p.trabajos} /></> : null}
    <PreguntasPd es={es} pide={p.pide} resp={p.resp} setResp={p.setResp} seguro={p.seguro} setSeguro={p.setSeguro} />
    <FotosPd p={p} d={E2("Que no se vea la placa.", "Make sure the plate does not show.")} />
    <AQuien p={p} dice={p.dice} />
  </MarcoPedir>;
}
