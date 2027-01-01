"use client";
/* C-2a · Auto: «Pedir a hasta 3» (cotizar un trabajo a varios talleres). Mismo orden de la pantalla de Hogar y del pre-estimado de Auto: el
   servicio, tu vehículo, lo que pide el perfil (preguntas, fotos, va por seguro), la nota y a qué talleres se lo mandas (hasta sol_pq_n; el de la
   ficha primero; las millas solo si tienes un lugar guardado). Sin áreas, medidas ni visita: la cotización va al taller. El servidor decide todo.
   C-2b · Con el perfil del servicio en «traslado» (39): como uShip y Montway, dos lugares (recoger y entregar, «dónde está tu carro» de C-1), la fecha
   deseada, si enciende y si rueda; la lista es de transportistas que cubren el origen, con las millas desde él; la dirección no va en la nota.
   Con «flota» (30): como YourMechanic Fleet y Fleetio, cuántos vehículos, de qué tipos y cada cuánto; la lista es de quien atiende TODOS los tipos. */
import { volverA } from "@/lib/volver-atras";
import { enFrase } from "@tolatino/ui/limpio-frase";
import { conRed, esFallo } from "@/lib/con-red";
import { refrescar } from "@/lib/nativo/senal";
import { verAviso } from "@/lib/ver-aviso";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType } from "react";
import type { OficiosPublico } from "@/lib/oficios-publico";
import type { AskServicio } from "@/lib/catalogo-sub";
import type { CandPq } from "@/lib/solicitudes";
import { horasTxt } from "@/lib/plazo-txt";
import { fotoDe, subirFoto } from "@/lib/subir-foto";
import { HojaVehiculo, PreguntasServicio, SZ, compatVeh, useOficio, vehMeta, vehName } from "../Oficios";
import { negociosFlota, negociosPorTamano, pedirFlota, pedirPresupuestos, pedirTraslado, transportistasPara } from "./acciones";
import { LugarCarro, claveLugar, type ZonaLugar } from "../../../../_dir/LugarCarro";
import { zonaCarro } from "../visita/acciones";
import type { DirGuardada, EntradaLugar } from "@/lib/lugar-auto";
import { admitePq, FLOTA_CADA, FLOTA_CADA_ETIQ, FLOTA_N, FLOTA_TIPOS, FLOTA_TIPO_ETIQ, TR_AVISO_NOTA, TR_CALLE } from "@/lib/solicitudes-comun";
import { uuid } from "@/lib/uuid";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fotoFondo } from "@tolatino/ui";
import { lleno, TEL_NOTA, type ClasePd, type YaAbierta } from "../../../limpio/pedir-comun";
import { vehiculoElegir } from "../acciones-oficio";
import { leerEntero, numeroDe, tecleo } from "@/lib/dinero-comun";

type N = "Icon" | "Button" | "Chip";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip } = UI as unknown as Record<N, ComponentType<any>>;
// La vista del dibujo aprobado (cliente.limpio): se pide solo con el interruptor encendido.
const CotizarAutoL = dynamic(() => import("./limpio/Vistas").then((m) => m.CotizarAutoL), { loading: () => null });
const LugarL = dynamic(() => import("../limpio/LugarL").then((m) => m.LugarL), { loading: () => null });
const HojaL = dynamic(() => import("../limpio/ServOficios").then((m) => m.HojaVehiculoL), { loading: () => null });
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white";

/* Los 14 primeros días de los que acepta el servidor, para tocarlos; los demás se escriben en la fecha. */
const diasDe = (es: boolean, f: { desde: string; hasta: string } | null) => (f ? Array.from({ length: 14 }, (_, i) => new Date(Date.parse(`${f.desde}T12:00:00Z`) + i * 864e5)).map((d) => ({ id: d.toISOString().slice(0, 10), dow: enFrase(d.toLocaleDateString(es ? "es-US" : "en-US", { weekday: "short", timeZone: "UTC" }).replace(".", "")), num: String(d.getUTCDate()) })).filter((x) => x.id <= f.hasta) : []);

export function PresupuestosAuto({ op, svcId, cands: cands0, es, yo, plazoH, maxN, pide = null, apagado = false, dirs = [], fechas = null, limpio = false, ya = null, clases = [], iguales = [] }: { op: OficiosPublico; svcId: string; cands: CandPq[]; es: boolean; yo: boolean; plazoH: number; maxN: number; pide?: AskServicio | null; apagado?: boolean;
  dirs?: DirGuardada[]; fechas?: { desde: string; hasta: string } | null; limpio?: boolean; ya?: YaAbierta; clases?: ClasePd[]; iguales?: string[] }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const v = useOficio(op, es, yo)!;
  const s = op.servicios.find((x) => x.id === svcId)!, nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const [nota, setNota] = useState(""), [rps, setRps] = useState<string[]>([]), [seguro, setSeguro] = useState<boolean | null>(null), [zSel, setZSel] = useState<number | null>(null);
  const [cands, setCands] = useState<CandPq[]>(cands0);
  const forma = pide?.ask.pq ?? null, tr = forma === "traslado", fl = forma === "flota";
  // Quién recibe: talleres (cotizar), transportistas (traslado) o negocios (flota). El texto lo decide la forma; el servidor decide a quién sí.
  const U = tr ? { s: "transportista", p: "transportistas", se: "carrier", pe: "carriers" } : fl ? { s: "negocio", p: "negocios", se: "business", pe: "businesses" } : { s: "taller", p: "talleres", se: "shop", pe: "shops" };
  const [origen, setOrigen] = useState<EntradaLugar | null>(null), [destino, setDestino] = useState<EntradaLugar | null>(null), [zonaO, setZonaO] = useState<ZonaLugar | null>(null);
  const [fecha, setFecha] = useState(""), [enc, setEnc] = useState<boolean | null>(null), [rueda, setRueda] = useState<boolean | null>(null);
  const [fN, setFN] = useState(limpio ? "6" : ""), [fTipos, setFTipos] = useState<string[]>([]), [fCada, setFCada] = useState<string | null>(null);
  const [sel, setSel] = useState<string[]>(cands0.filter((c) => c.id === op.negocio.id && c.ok).map((c) => c.id));
  // Sin vehículo guardado: al elegir el tamaño, la lista se vuelve a pedir con él y sale de la selección quien no lo atiende.
  // La lista se vuelve a pedir al cambiar el origen (traslado) o los tipos (flota); la última respuesta manda y sale de la selección quien ya no sirve.
  const seqL = useRef(0), kOrigen = claveLugar(origen), kTipos = fTipos.join(","), nFlota = numeroDe(fN, (t) => leerEntero(t, { max: 999 }), 0) || 0;
  useEffect(() => {
    if (!tr && !fl) return;
    const vacio = tr ? !origen : !fTipos.length;
    const n = ++seqL.current;
    if (vacio) { setCands([]); setSel([]); return; }
    const t = window.setTimeout(() => {
      void conRed(() => (tr ? transportistasPara(op.negocio.id, svcId, origen) : negociosFlota(op.negocio.id, svcId, { n: Number.isInteger(nFlota) && nFlota >= FLOTA_N.min && nFlota <= FLOTA_N.max ? nFlota : 1, tipos: fTipos, cada: fCada ?? "una" }))).then((L) => { if (!L || esFallo(L) || n !== seqL.current) return; setCands(L); setSel((x) => { const k = x.filter((id) => L.some((c) => c.id === id && c.ok)); return k.length ? k : L.filter((c) => c.id === op.negocio.id && c.ok).map((c) => c.id); }); }).catch(() => {});
    }, 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tr, fl, kOrigen, kTipos]);
  const tamano = (i: number) => { setZSel(i); void negociosPorTamano(op.negocio.id, svcId, i, false).then((L) => { if (!L) return; setCands(L); setSel((x) => x.filter((id) => L.some((c) => c.id === id && c.ok))); }).catch(() => {}); };
  const [fotos, setFotos] = useState<{ id: string; url: string }[]>([]), [subiendo, setSubiendo] = useState(false), [error, setError] = useState<string | null>(null), [ocupado, setOcupado] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null), clave = useRef(uuid());
  // El perfil del servicio dice qué se pide: vehículo (req/opt/no), fotos (req/opt/no), va por seguro y las preguntas.
  const P = pide, vehM = P ? P.ask.veh ?? "req" : "req", vehU = vehM === "no" ? null : v.veh, fotosM = P ? P.ask.fotos ?? "opt" : "opt";
  const cp = vehM === "no" ? null : compatVeh(op, v.veh, es), pideTam = !fl && !!s.a?.sz && !vehU, pideVin = !!P && !!P.ask.vin && P.ask.vin !== "no";
  const okOrigen = !!origen && zonaO?.k === claveLugar(origen) && zonaO.e === "ok", hoyOk = !!fecha && !!fechas && fecha >= fechas.desde && fecha <= fechas.hasta;
  const miss = [
    ...(tr ? [!okOrigen ? E2("Dinos dónde se recoge el carro", "Tell us where the car is picked up") : null, !destino ? E2("Dinos a dónde se lleva", "Tell us where it goes") : null, !hoyOk ? E2("Elige la fecha", "Pick the date") : null,
      enc == null || rueda == null ? E2("Dinos si enciende y si rueda", "Tell us if it starts and if it rolls") : null, TR_CALLE.test(nota) ? E2("Quita la dirección de la nota", "Take the address out of the note") : null] : []),
    ...(fl ? [!Number.isInteger(nFlota) || nFlota < FLOTA_N.min || nFlota > FLOTA_N.max ? E2("Dinos cuántos vehículos (1 a 200)", "Tell us how many vehicles (1 to 200)") : null, !fTipos.length ? E2("Elige los tipos", "Pick the types") : null, !fCada ? E2("Elige cada cuánto", "Pick how often") : null] : []),vehM === "req" && !vehU ? E2("Agrega tu vehículo", "Add your vehicle") : null, vehU && cp && !cp.ok ? cp.t : null, pideTam && zSel == null ? E2("Elige el tamaño de tu vehículo", "Choose your vehicle size") : null,
    !sel.length ? E2(`Elige al menos un ${U.s}`, `Pick at least one ${U.se}`) : null, fotosM === "req" && !fotos.length ? E2("Agrega al menos una foto", "Add at least one photo") : null,
    nota.trim().length < 10 ? E2("Cuéntales qué necesitas (al menos 10 letras)", "Tell them what you need (at least 10 characters)") : null].filter(Boolean) as string[];
  const entrar = () => router.push(`/entrar?volver=${encodeURIComponent(location.pathname + location.search)}`);
  const subir = async (file: File | undefined) => {
    if (!file || fotos.length >= 6) return;
    if (!yo) return entrar();
    setSubiendo(true); const r = await subirFoto(fotoDe("request", file), "privado"); setSubiendo(false);
    if (r.ok && r.id && r.url) setFotos((L) => [...L, { id: r.id!, url: r.url! }]); else setError(r.mensaje ? (es ? r.mensaje.es : r.mensaje.en) : E2("No se pudo subir la foto.", "Could not upload the photo."));
  };
  const enviar = async () => {
    if (!yo) return entrar();
    if (miss.length || ocupado || apagado) return;
    setOcupado(true); setError(null);
    const base = { negocio: op.negocio.id, svc: s.id, negocios: sel, nota, fotos: fotos.map((f) => f.id), clave: clave.current };
    const resp = P ? rps.slice(0, P.preguntas.length) : undefined;
    const r = await (tr ? pedirTraslado({ ...base, origen, destino, fecha, enc: enc === true, rueda: rueda === true, resp })
      : fl ? pedirFlota({ ...base, flota: { n: nFlota, tipos: fTipos, cada: fCada ?? "" }, resp })
      : pedirPresupuestos({ ...base, ...(pideTam && zSel != null ? { z: zSel } : {}), ...(P ? { resp, seguro: P.ask.seguro ? seguro : null } : {}) })).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    if (r.ok) router.push(`/pre/${r.numero}`); else setError(es ? r.msg.es : r.msg.en);
  };
  const n = sel.length, hay = cands.some((c) => c.ok), lugar = cands.some((c) => c.millas != null);
  const como = [E2(`Mandas lo mismo a ${n || "hasta " + maxN} ${n === 1 ? U.s : U.p}.`, `You send the same request to ${n || "up to " + maxN} ${n === 1 ? U.se : U.pe}.`),
    E2(`Cada uno responde aquí con un precio o «hay que verlo», qué incluye y cuánto tarda, en ${horasTxt(plazoH, true)}.`, `Each one replies here with a price or “needs a look”, what is included and how long it takes, within ${horasTxt(plazoH, false)}.`),
    E2("Comparas y reservas con uno. Los otros se cierran solos; no se cobra nada.", "Compare and book with one. The others close on their own; nothing is charged.")];
  const ph = tr ? E2("Ej.: sedán que no enciende, llaves con el vecino, hay que subirlo a la plataforma…", "E.g. sedan that won't start, keys with the neighbor, needs the flatbed…") : fl ? E2("Ej.: cambio de aceite y revisión de frenos de toda la flota, de lunes a viernes…", "E.g. oil change and brake check for the whole fleet, weekdays…") : E2("Ej.: cambiar pastillas y rotores delanteros; chilla al frenar desde hace una semana…", "E.g. replace front pads and rotors; it squeals when braking for a week…");
  const esperaTxt = tr ? E2("Elige dónde se recoge el carro para ver quién cubre ese lugar, con las millas hasta él.", "Pick where the car is picked up to see who covers it, with the miles to it.") : E2("Elige los tipos de vehículo para ver quién los atiende todos.", "Pick the vehicle types to see who serves them all."), sinTxt = apagado ? E2(`Por ahora no hay ${U.p} para elegir.`, `No ${U.pe} to pick right now.`) : tr ? E2("Ningún transportista cubre ese lugar de recogida. Prueba con otro lugar.", "No carrier covers that pickup place. Try another place.") : fl ? E2("Ningún negocio atiende todos esos tipos. Quita alguno.", "No business serves all those types. Remove one.") : E2("Ahora no hay talleres que reciban esta cotización. Prueba más tarde o reserva directo.", "No shops are taking this quote right now. Try later or book directly.");
  const pieTxt = fl ? E2("Son precios para comparar; el precio final de la flota se confirma por escrito antes de empezar. Nada se hace ni se cobra sin tu OK.", "These are prices to compare; the final fleet price is confirmed in writing before starting. Nothing is done or charged without your OK.") : E2("Son precios para comparar; el estimado final sale al ver el vehículo. Nada se hace ni se cobra sin tu OK.", "These are prices to compare; the final estimate comes once they see the vehicle. Nothing is done or charged without your OK."), fotosD = fl ? E2("Los vehículos o el daño que ya conoces: una foto de la flota ayuda.", "The vehicles or damage you already know: a photo of the fleet helps.") : E2("La pieza, la luz del tablero o donde suena.", "The part, the dash light or where the noise is.");
  const titulo = tr ? E2("Traslado a hasta 3", "Transport from up to 3") : fl ? E2("Flota a hasta 3", "Fleet from up to 3") : E2("Cotización a hasta 3", "Quotes from up to 3"), boton = n === 1 ? E2("Pedir 1 cotización", "Ask for 1 quote") : E2(`Pedir ${n || ""} cotizaciones`, `Ask for ${n || ""} quotes`), avisoNota = tr ? E2(TR_AVISO_NOTA.es, TR_AVISO_NOTA.en) : E2("No escribas direcciones ni teléfonos: la dirección se pide al reservar.", "Don't write addresses or phone numbers: the address is asked for when you book.");
  const dice = (c: CandPq, full: boolean, y = " · ") => (full ? E2(`Ya elegiste ${maxN}`, `You already picked ${maxN}`) : c.millas != null ? (tr ? E2(`${c.millas} mi hasta donde recoge`, `${c.millas} mi to the pickup`) : `${c.millas} mi`) : E2("Misma ciudad", "Same city")) + (c.dias && !full ? E2(`${y}${c.dias[0]}–${c.dias[1]} días`, `${y}${c.dias[0]}–${c.dias[1]} days`) : "");
  const lugO = { es, dirs, valor: origen, onValor: setOrigen, onEntrar: yo ? undefined : entrar, titulo: { es: "Recoger", en: "Pick up" },
    ayuda: { es: "Dónde está el carro hoy. Solo lo ve quien elijas, y la dirección exacta solo cuando confirmes.", en: "Where the car is today. Only the carrier you pick sees it, and the exact address only once you confirm." },
    zona: { negocio: op.negocio.nombre, comprobar: (x: EntradaLugar) => zonaCarro(op.negocio.id, x), onZona: setZonaO } };
  const lugD = { es, destino: true, dirs, valor: destino, onValor: setDestino, onEntrar: yo ? undefined : entrar, titulo: { es: "Entregar", en: "Deliver" }, ayuda: { es: "A dónde se lleva. Puede ser de otro estado: sirve su código postal.", en: "Where it goes. It can be in another state: its ZIP code works." } };
  const volver = () => volverA(router, `/n/${op.negocio.id}?tab=svc`), quitarFoto = (id: string) => setFotos((L) => L.filter((z) => z.id !== id)), poner = (id: string, on: boolean) => setSel(on ? sel.filter((x) => x !== id) : [...sel, id]);
  const ponTipo = (t: string) => setFTipos((L) => (L.includes(t) ? L.filter((x) => x !== t) : [...L, t])), falta1 = (tr && !origen) || (fl && !fTipos.length);
  if (limpio) {
    const tel = TEL_NOTA.test(nota), falta = tel ? E2("Quita el teléfono del texto", "Remove the phone number") : vehM === "req" && !vehU ? E2("Agrega tu carro", "Add your car") : vehU && cp && !cp.ok ? cp.t : pideTam && zSel == null ? E2("Di de qué tamaño es", "Say what size it is")
      : tr && !okOrigen ? E2("Di de dónde sale", "Say where it leaves from") : tr && !destino ? E2("Di a dónde va", "Say where it goes") : tr && !hoyOk ? E2("Escoge la fecha", "Choose the date") : tr && (enc == null || rueda == null) ? E2("Di si enciende y si rueda", "Say if it starts and rolls")
      : fl && (!Number.isInteger(nFlota) || nFlota < FLOTA_N.min || nFlota > FLOTA_N.max) ? E2("Di cuántos son, de 1 a 200", "Say how many, 1 to 200") : fl && !fTipos.length ? E2("Di qué carros son", "Say what cars they are") : fl && !fCada ? E2("Di cada cuánto", "Say how often")
      : nota.trim().length < 10 ? (fl ? E2("Cuenta qué necesitan", "Say what they need") : E2("Cuenta qué necesitas", "Say what you need")) : tr && TR_CALLE.test(nota) ? E2("Quita la dirección del texto", "Remove the address") : fotosM === "req" && !fotos.length ? E2("Falta una foto", "Add a photo") : !n ? E2("Escoge a quién pedirle", "Choose who to ask") : null;
    const clase = tr ? "tras" : fl ? "flota" : "a3", suyos = op.servicios.filter((x) => iguales.includes(x.id) && admitePq("auto", x.k, { cta: x.cta }));
    const usar = async (id: string) => { const r = await vehiculoElegir(id).catch(() => null); if (r?.ok) { v.setVehs(r.lista); refrescar(router); } else setError(r ? nm(r.msg) : E2("No se pudo. Revisa tu conexión.", "Could not. Check your connection.")); };
    return <CotizarAutoL es={es} volver={volver} ya={ya} clase={clase} clases={clases} apagado={apagado} U={U} of={v} veh={vehM} cp={cp} alVeh={() => v.setSheet("veh")} usarVeh={(id) => void usar(id)} trabajos={suyos.length > 1 ? suyos.map((x) => ({ k: x.id, t: nm(x.name), on: x.id === svcId, al: () => { if (x.id !== svcId) router.replace(`${location.pathname}?s=${x.id}`, { scroll: false }); } })) : []}
      tamano={pideTam ? (["c", "s", "v"] as const).map((k, i) => ({ k, t: SZ(es)[k]!, on: zSel === i, al: () => tamano(i) })) : null} lugares={tr ? <><LugarL {...lugO} titulo={{ es: "Sale de", en: "Leaves from" }} /><LugarL {...lugD} titulo={{ es: "Llega a", en: "Goes to" }} /></> : null}
      tr={tr ? { dias: diasDe(es, fechas), fecha, min: fechas?.desde, max: fechas?.hasta, onFecha: setFecha, enc, onEnc: setEnc, rueda, onRueda: setRueda } : null}
      fl={fl ? { n: fN, onN: (x) => setFN(tecleo(x).slice(0, 6)), mas: (d) => setFN(String(Math.min(FLOTA_N.max, Math.max(FLOTA_N.min, nFlota + d)))), num: nFlota, max: FLOTA_N.max, min: FLOTA_N.min, tipos: FLOTA_TIPOS.map((t) => ({ k: t, t: nm(FLOTA_TIPO_ETIQ[t]), on: fTipos.includes(t), al: () => ponTipo(t) })), cada: FLOTA_CADA.map((c) => ({ k: c, t: nm(FLOTA_CADA_ETIQ[c]), on: fCada === c, al: () => setFCada(c) })) } : null}
      nota={nota} onNota={setNota} tel={tel} pide={P} resp={rps} setResp={setRps} seguro={seguro} setSeguro={setSeguro} conFotos={fotosM !== "no"} fotosOpc={fotosM === "opt"} fotos={fotos} subiendo={subiendo} subir={(f) => void subir(f)} quitar={quitarFoto}
      dice={falta1 ? (tr ? E2("Di primero de dónde sale.", "First say where it leaves from.") : E2("Di primero qué carros son.", "First say what cars they are.")) : !hay ? sinTxt : null}
      quienes={cands.map((c) => { const on = sel.includes(c.id), full = !on && n >= maxN; return { id: c.id, nombre: c.nombre, foto: c.foto, est: full ? null : c.est, millas: full ? null : c.millas, d: full ? lleno(es, maxN) : "", on, off: !c.ok || full, al: () => poner(c.id, on) }; })}
      tope={maxN} n={n} horas={horasTxt(plazoH, es)} pie={pieTxt} falta={falta} error={error} ocupado={ocupado} off={apagado} enviar={() => void enviar()} capas={<HojaL v={v} vin={pideVin} />} />;
  }
  const cuerpo = (
    <div className="flex flex-col gap-3">
      <div className={`flex items-center gap-3 p-3.5 ${caja}`}>
        <span className="h-[54px] w-[54px] flex-none rounded-[15px] bg-photo-bg" style={s.foto ? { backgroundImage: fotoFondo(s.foto, 54), backgroundSize: "cover", backgroundPosition: "center" } : {}} />
        <div className="min-w-0 flex-1"><div className="font-display text-[16px] font-extrabold leading-[1.2] tracking-[-0.02em]">{nm(s.name)}</div>
          <div className="mt-[5px] font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{E2(`LO MISMO A CADA ${U.s.toUpperCase()}`, `THE SAME REQUEST TO EACH ${U.se.toUpperCase()}`)}</div>
          <span className="mt-2 inline-block rounded-[9px] bg-signal/20 px-2 py-1 font-mono text-[9px] font-bold tracking-[0.1em] text-open-text">{E2("GRATIS · NO TE COMPROMETE", "FREE · NO COMMITMENT")}</span></div>
      </div>
      {apagado && <div role="status" className="rounded-[14px] bg-pro/20 px-3.5 py-3 text-[12.5px] font-semibold text-pro-ink">{E2(`Por ahora no se puede pedir cotización a varios ${U.p}.`, `Asking several ${U.pe} for a quote is not available right now.`)}</div>}
      {vehM !== "no" && <div className={`flex flex-col gap-4 p-4 ${caja}`}>
        <div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2("Tu vehículo", "Your vehicle")}</div>
        <button type="button" onClick={() => v.setSheet("veh")} className="flex w-full items-center gap-3 rounded-[15px] bg-paper px-3.5 py-[13px] text-left">
          <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[13px] bg-ink"><Icon name="car" size={20} color="var(--tl-white)" /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{vehU ? E2("TU VEHÍCULO", "YOUR VEHICLE") : vehM === "opt" ? E2("OPCIONAL", "OPTIONAL") : E2("OBLIGATORIO", "REQUIRED")}</span>
            <span className="mt-1 block text-[14.5px] font-bold leading-[1.3]">{vehU ? vehName(vehU, es) : E2("Agrega tu vehículo", "Add your vehicle")}</span>
            {vehU && <span className="mt-[3px] block font-mono text-[9.5px] font-semibold tracking-[0.04em] text-ink/60">{vehMeta(vehU, es)}</span>}
            {cp && <span className="mt-1.5 flex items-center gap-[5px] text-[11.5px] font-bold" style={{ color: cp.ok ? "var(--tl-open-text)" : "var(--tl-danger)" }}><Icon name={cp.ok ? "check" : "warning"} size={13} color="currentColor" />{cp.t}</span>}
          </span>
          <span className="flex-none text-[12.5px] font-bold text-action">{vehU ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</span>
        </button>
      </div>}
      {pideTam && <div className={`flex flex-col gap-3 p-4 ${caja}`} role="group" aria-labelledby="pq-tam">
        <div id="pq-tam" className={K}>{E2("TAMAÑO DE TU CARRO", "YOUR CAR SIZE")}</div>
        <div className="flex flex-wrap gap-2">{(["c", "s", "v"] as const).map((k, i) => <Chip key={k} variant={zSel === i ? "selected" : "filter"} onClick={() => tamano(i)}>{SZ(es)[k]!}</Chip>)}</div>
      </div>}
      {tr && <>
        <LugarCarro {...lugO} />
        <LugarCarro {...lugD} />
        <div className={`flex flex-col gap-4 p-4 ${caja}`}>
          <div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2("Fecha y estado del carro", "Date and condition of the car")}</div>
          <label className="block"><span className={K}>{E2("FECHA DESEADA", "WANTED DATE")}</span>
            <input type="date" aria-label={E2("Fecha deseada", "Wanted date")} value={fecha} min={fechas?.desde} max={fechas?.hasta} onChange={(e) => setFecha(e.target.value)}
              className={`mt-2 box-border h-11 w-full rounded-[13px] border bg-white px-3.5 font-mono text-[13.5px] font-bold outline-none ${fecha ? "border-ink" : "border-ink/[.12]"}`} /></label>
          {([[E2("¿ENCIENDE?", "DOES IT START?"), enc, setEnc], [E2("¿RUEDA?", "DOES IT ROLL?"), rueda, setRueda]] as [string, boolean | null, (b: boolean) => void][]).map(([k, v, on]) => (
            <div key={k} role="group" aria-label={k}><div className={K}>{k}</div>
              <div className="mt-2 flex gap-2"><Chip variant={v === true ? "selected" : "filter"} onClick={() => on(true)}>{E2("Sí", "Yes")}</Chip><Chip variant={v === false ? "selected" : "filter"} onClick={() => on(false)}>{E2("No", "No")}</Chip></div></div>))}
        </div>
      </>}
      {fl && <div className={`flex flex-col gap-4 p-4 ${caja}`}>
        <div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2("Tu flota", "Your fleet")}</div>
        <label className="block"><span className={K}>{E2("CUÁNTOS VEHÍCULOS · 1 A 200", "HOW MANY VEHICLES · 1 TO 200")}</span>
          <input inputMode="numeric" aria-label={E2("Cuántos vehículos", "How many vehicles")} value={fN} onChange={(e) => setFN(tecleo(e.target.value).slice(0, 6))} placeholder="12"
            className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] bg-white px-3.5 font-mono text-[13.5px] font-bold outline-none" /></label>
        <div role="group" aria-label={E2("Tipos de vehículo", "Vehicle types")}><div className={K}>{E2("TIPOS", "TYPES")}</div>
          <div className="mt-2 flex flex-wrap gap-2">{FLOTA_TIPOS.map((t) => <Chip key={t} variant={fTipos.includes(t) ? "selected" : "filter"} onClick={() => ponTipo(t)}>{nm(FLOTA_TIPO_ETIQ[t])}</Chip>)}</div></div>
        <div role="group" aria-label={E2("Cada cuánto", "How often")}><div className={K}>{E2("CADA CUÁNTO", "HOW OFTEN")}</div>
          <div className="mt-2 flex flex-wrap gap-2">{FLOTA_CADA.map((c) => <Chip key={c} variant={fCada === c ? "selected" : "filter"} onClick={() => setFCada(c)}>{nm(FLOTA_CADA_ETIQ[c])}</Chip>)}</div></div>
      </div>}
      <div className={`flex flex-col gap-4 p-4 ${caja}`}>
        <div><div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2("¿Qué necesitas?", "What do you need?")}</div>
          <div className="mt-1 text-[12px] font-medium text-ink/60">{E2("Lo mismo para todos, así las cotizaciones se pueden comparar.", "The same for everyone, so the quotes can be compared.")}</div></div>
        <div>
          <div className="flex justify-between gap-2.5"><span className={K}>{E2("CUÉNTALES", "TELL THEM")}</span><span className="font-mono text-[9.5px] font-semibold text-ink/60">{nota.length} / 500</span></div>
          <textarea value={nota} onChange={(e) => setNota(e.target.value.slice(0, 500))} rows={4} aria-label={E2("Qué necesitas", "What you need")}
            placeholder={ph}
            className="mt-2 box-border w-full resize-none rounded-[13px] border border-ink/[.12] px-[13px] py-[11px] text-[13px] font-medium leading-[1.5] outline-none" />
          <div className="mt-1.5 text-[11.5px] font-medium leading-[1.45] text-ink/60">{avisoNota}</div>
        </div>
      </div>
      {P && (P.ask.seguro || P.preguntas.length > 0) && <div className={`flex flex-col gap-4 p-4 ${caja}`}>
        <div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2("Sobre tu servicio", "About your service")}</div>
        <PreguntasServicio es={es} pide={P} resp={rps} setResp={setRps} seguro={seguro} setSeguro={setSeguro} />
      </div>}
      {fotosM !== "no" && <div className={`flex flex-col gap-3 p-4 ${caja}`}>
        <div className="flex items-baseline justify-between gap-2.5"><span className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{fotosM === "opt" ? E2("Fotos · opcional", "Photos · optional") : E2("Fotos", "Photos")}</span><span className="font-mono text-[9.5px] font-semibold text-ink/60">{fotos.length} / 6</span></div>
        <div className="text-[12px] font-medium leading-[1.5] text-ink/60">{fotosD}</div>
        <div className="flex items-start gap-2 rounded-[12px] bg-paper px-3 py-2.5"><span className="grid flex-none pt-0.5"><Icon name="shield" size={14} color="var(--tl-open-text)" /></span><span className="text-pretty text-[12px] font-semibold leading-[1.45] text-ink/70">{E2("Que no se vea la placa en las fotos.", "Make sure the plate isn't visible in the photos.")}</span></div>
        <div className="flex flex-wrap gap-2.5">
          {fotos.map((f) => <span key={f.id} className="relative h-[76px] w-[76px] rounded-[13px] bg-photo-bg" style={{ backgroundImage: fotoFondo(f.url, 76), backgroundSize: "cover" }}><button type="button" aria-label={E2("Quitar foto", "Remove photo")} onClick={() => quitarFoto(f.id)} className="absolute -right-1.5 -top-1.5 grid h-[22px] w-[22px] place-items-center rounded-full bg-ink"><Icon name="close" size={10} color="var(--tl-white)" strokeWidth={2.6} /></button></span>)}
          {fotos.length < 6 && <button type="button" disabled={subiendo} onClick={() => (yo ? fileRef.current?.click() : entrar())} className="box-border flex h-[76px] w-[76px] flex-col items-center justify-center gap-1 rounded-[13px] border-[1.5px] border-dashed border-ink/[.22] text-ink/60"><Icon name="image" size={18} color="rgba(11,14,18,.6)" /><span className="text-[10.5px] font-bold">{subiendo ? E2("Subiendo…", "Uploading…") : E2("Foto", "Photo")}</span></button>}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void subir(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
      </div>}
      <div className={`flex flex-col gap-2.5 p-4 ${caja}`} role="group" aria-label={E2(`¿A qué ${U.p} se lo mandas?`, `Which ${U.pe} do you send it to?`)}>
        <div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2(`¿A qué ${U.p}? · hasta ${maxN}`, `Which ${U.pe}? · up to ${maxN}`)}</div>
        {(tr && !origen) || (fl && !fTipos.length) ? <div className="text-[12px] font-medium leading-[1.5] text-ink/60">{esperaTxt}</div> : null}
        {!tr && !fl && !lugar && hay && <div className="text-[12px] font-medium leading-[1.5] text-ink/60">{E2("Todos son de tu ciudad. Guarda un lugar en Mi cuenta para ver las millas.", "All are in your city. Save a place in My account to see the miles.")}</div>}
        {!hay && !((tr && !origen) || (fl && !fTipos.length)) && <div className="text-[12.5px] font-semibold leading-[1.5] text-ink/60">{sinTxt}</div>}
        {cands.map((c) => { const on = sel.includes(c.id), full = !on && n >= maxN, off = !c.ok || full; return (
          <button key={c.id} type="button" role="checkbox" aria-checked={on} aria-disabled={off} onClick={() => { if (off) return; poner(c.id, on); }}
            className={`flex items-center gap-3 rounded-[14px] px-3.5 py-3 text-left ${on ? "border-[1.5px] border-ink" : "border border-ink/10"} ${off ? "opacity-55" : ""}`}>
            <span className={`grid h-[22px] w-[22px] flex-none place-items-center rounded-[7px] ${on ? "bg-ink" : "border-[1.5px] border-ink/25"}`}>{on && <Icon name="check" size={14} color="var(--tl-white)" strokeWidth={2.6} />}</span>
            <span className="h-9 w-9 flex-none rounded-[11px] bg-photo-bg" style={c.foto ? { backgroundImage: fotoFondo(c.foto, 36), backgroundSize: "cover", backgroundPosition: "center" } : {}} />
            <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-bold">{c.nombre}{c.id === op.negocio.id ? E2(" · el de la ficha", " · the one you were viewing") : ""}</span>
              <span className="mt-0.5 block text-[12px] font-medium text-ink/60">{dice(c, full)}</span></span>
          </button>); })}
      </div>
      <div className={`p-4 ${caja}`}>
        <div className={K}>{E2("CÓMO FUNCIONA", "HOW IT WORKS")}</div>
        <div className="mt-3 flex flex-col gap-2.5">{como.map((t, i) => <div key={i} className="flex items-start gap-2.5"><span className="grid h-[22px] w-[22px] flex-none place-items-center rounded-full bg-ink font-mono text-[10px] font-bold text-white">{i + 1}</span><span className="text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">{t}</span></div>)}</div>
        <div className="mt-3 text-pretty text-[11.5px] font-semibold leading-[1.5] text-ink/60">{pieTxt}</div>
      </div>
      {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
    </div>
  );
  const barra = (
    <div className="flex flex-col gap-2">
      {miss.length > 0 && <div className="text-[12px] font-semibold leading-[1.45] text-ink/60"><span className="font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60">{E2("TE FALTA · ", "STILL NEEDED · ")}</span>{miss.join(" · ")}</div>}
      <div className="grid"><Button block disabled={miss.length > 0 || ocupado || apagado} onClick={enviar}>{ocupado ? E2("Enviando…", "Sending…") : boton}</Button></div>
    </div>
  );
  return (
    <div data-screen-label="APP-NEG-AUTO-COTIZAR" className="min-h-[100dvh] bg-paper pb-[170px] lg:pb-14">
      <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:top-0">
        <button type="button" aria-label={E2("Volver", "Back")} onClick={volver} className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="chevronLeft" size={16} strokeWidth={2.4} /></button>
        <div className="min-w-0 flex-1"><div className="font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{titulo}</div>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{nm(s.name).toUpperCase()}</div></div>
      </div>
      <div className="mx-auto max-w-[620px] px-4 pt-4">{cuerpo}<div className="mt-4 hidden lg:block">{barra}</div></div>
      <div data-screen-label="Cotizar · barra" className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[.08] bg-paper/[.96] px-4 pb-5 pt-3 backdrop-blur-[14px] lg:hidden">{barra}</div>
      <HojaVehiculo v={v} vin={pideVin} />
    </div>
  );
}
