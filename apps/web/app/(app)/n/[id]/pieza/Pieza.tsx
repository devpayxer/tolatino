"use client";
/* C-2a · Auto: «Preguntar por una pieza». Tu vehículo (según el perfil del servicio), qué pieza, número de parte, lado o posición, VIN opcional,
   fotos (hasta 4), nota y a qué negocios de piezas se lo mandas (hasta sol_pq_n). Cada uno responde si la tiene, la consigue en N días o no, con
   precio, condición y garantía; tú apartas con el que quieras. El servidor decide todo; aquí solo se muestra. */
import { verAviso } from "@/lib/ver-aviso";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useRef, useState, type ComponentType } from "react";
import type { OficiosPublico } from "@/lib/oficios-publico";
import type { AskServicio } from "@/lib/catalogo-sub";
import type { CandPq } from "@/lib/solicitudes";
import { LL_PREF, LL_PREF_ETIQ, LL_TOPE, PZ_FOTOS_MAX, PZ_LADOS, PZ_LADO_ETIQ, PZ_NOTA_MAX, PZ_PARTE_MAX, PZ_PIEZA, admiteLlanta, type LlPref } from "@/lib/solicitudes-comun";
import { normalizarMedida } from "@/lib/oficios-texto";
import { horasTxt } from "@/lib/plazo-txt";
import { fotoDe, subirFoto } from "@/lib/subir-foto";
import { HojaVehiculo, PreguntasServicio, SZ, compatVeh, useOficio, vehMeta, vehName } from "../Oficios";
import { negociosPorTamano, preguntarPieza } from "../presupuestos/acciones";
import { uuid } from "@/lib/uuid";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fotoFondo } from "@tolatino/ui";

// La vista del dibujo aprobado (cliente.limpio): se pide solo con el interruptor encendido.
const PiezaL = dynamic(() => import("../presupuestos/limpio/Vistas").then((m) => m.PiezaL), { loading: () => null });
const HojaL = dynamic(() => import("../limpio/ServOficios").then((m) => m.HojaVehiculoL), { loading: () => null });
type N = "Icon" | "Button" | "Chip" | "QtyStepper";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip, QtyStepper } = UI as unknown as Record<N, ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white";
const campo = "mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-[13px] text-[13px] font-medium outline-none";

export function Pieza({ op, svcId, cands: cands0, es, yo, maxN, pide = null, plazoH, valeH, apagado = false, limpio = false }: { op: OficiosPublico; svcId: string; cands: CandPq[]; es: boolean; yo: boolean; maxN: number; pide?: AskServicio | null; plazoH: number; valeH: number; apagado?: boolean; limpio?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const v = useOficio(op, es, yo)!;
  const s = op.servicios.find((x) => x.id === svcId)!, nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  // C-2b · Llantas por medida: el servicio con «precio según la medida» pide medida (obligatoria), cuántas (1 a 6) y nuevas, usadas o me da igual; sin pieza, número de parte, lado ni VIN.
  const ll = admiteLlanta(s.a), [medidaT, setMedidaT] = useState<string | null>(null), [nLl, setNLl] = useState(4), [pref, setPref] = useState<LlPref | null>(null);
  const [pieza, setPieza] = useState(""), [parte, setParte] = useState(""), [lado, setLado] = useState<string | null>(null), [vin, setVin] = useState(""), [nota, setNota] = useState("");
  const [rps, setRps] = useState<string[]>([]), [zSel, setZSel] = useState<number | null>(null);
  const [cands, setCands] = useState<CandPq[]>(cands0);
  const [sel, setSel] = useState<string[]>(cands0.filter((c) => c.id === op.negocio.id && c.ok).map((c) => c.id));
  // Sin vehículo guardado: al elegir el tamaño, la lista se vuelve a pedir con él y sale de la selección quien no lo atiende.
  const tamano = (i: number) => { setZSel(i); void negociosPorTamano(op.negocio.id, svcId, i, true).then((L) => { if (!L) return; setCands(L); setSel((x) => x.filter((id) => L.some((c) => c.id === id && c.ok))); }).catch(() => {}); };
  const [fotos, setFotos] = useState<{ id: string; url: string }[]>([]), [subiendo, setSubiendo] = useState(false), [error, setError] = useState<string | null>(null), [ocupado, setOcupado] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null), clave = useRef(uuid());
  const P = pide, vehM = P ? P.ask.veh ?? "req" : "req", vehU = vehM === "no" ? null : v.veh;
  const cp = vehM === "no" ? null : compatVeh(op, v.veh, es), pideTam = !!s.a?.sz && !vehU, pideVin = !!P && !!P.ask.vin && P.ask.vin !== "no";
  const medida = medidaT ?? (vehU?.tire ?? ""), medidaOk = !!normalizarMedida(medida);
  const miss = [vehM === "req" && !vehU ? E2("Agrega tu vehículo", "Add your vehicle") : null, vehU && cp && !cp.ok ? cp.t : null, pideTam && zSel == null ? E2("Elige el tamaño de tu vehículo", "Choose your vehicle size") : null,
    !ll && [...pieza.trim()].length < PZ_PIEZA.min ? E2("Dinos qué pieza buscas", "Tell us which part you need") : null,
    ll && !medidaOk ? (medida.trim() ? E2("Escribe la medida como 225/65R17. Si es LT u otra, llama al negocio", "Write the size like 225/65R17. If it is LT or another type, call the business") : E2("Escribe la medida de tus llantas", "Enter your tire size")) : null, ll && !pref ? E2("Elige nuevas, usadas o me da igual", "Choose new, used or either") : null, !ll && vin && vin.length !== 17 ? E2("El VIN tiene 17 letras y números", "The VIN has 17 letters and numbers") : null,
    !sel.length ? E2("Elige al menos un negocio", "Pick at least one business") : null].filter(Boolean) as string[];
  const entrar = () => router.push(`/entrar?volver=${encodeURIComponent(location.pathname + location.search)}`);
  const subir = async (file: File | undefined) => {
    if (!file || fotos.length >= PZ_FOTOS_MAX) return;
    if (!yo) return entrar();
    setSubiendo(true); const r = await subirFoto(fotoDe("request", file), "privado"); setSubiendo(false);
    if (r.ok && r.id && r.url) setFotos((L) => [...L, { id: r.id!, url: r.url! }]); else setError(r.mensaje ? (es ? r.mensaje.es : r.mensaje.en) : E2("No se pudo subir la foto.", "Could not upload the photo."));
  };
  const enviar = async () => {
    if (!yo) return entrar();
    if (miss.length || ocupado || apagado) return;
    setOcupado(true); setError(null);
    const r = await preguntarPieza({ negocio: op.negocio.id, svc: s.id, negocios: sel, ...(ll ? { pieza: "", medida, n: nLl, pref: pref! } : { pieza, parte: parte || null, lado, vin: vin || null }), nota: nota || null, fotos: fotos.map((f) => f.id), clave: clave.current,
      ...(pideTam && zSel != null ? { z: zSel } : {}), ...(P ? { resp: rps.slice(0, P.preguntas.length) } : {}) }).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    if (r.ok) router.push(`/pre/${r.numero}`); else setError(es ? r.msg.es : r.msg.en);
  };
  const n = sel.length, hay = cands.some((c) => c.ok), lugar = cands.some((c) => c.millas != null);
  const como = [E2(`Mandas la pregunta a ${n || "hasta " + maxN} ${n === 1 ? "negocio" : "negocios"} de piezas.`, `You send the question to ${n || "up to " + maxN} parts ${n === 1 ? "business" : "businesses"}.`),
    ll ? E2(`Cada uno responde en ${horasTxt(plazoH, true)}: las tiene, las consigue en N días o no las tiene, con el precio por llanta ya instalada, condición y garantía.`, `Each one replies within ${horasTxt(plazoH, false)}: they have them, can get them in N days or do not, with the price per installed tire, condition and warranty.`) : E2(`Cada uno responde en ${horasTxt(plazoH, true)}: la tiene, la consigue en N días o no la tiene, con precio, condición y garantía.`, `Each one replies within ${horasTxt(plazoH, false)}: they have it, can get it in N days or do not have it, with price, condition and warranty.`),
    E2(`Eliges uno y la apartas: la recoges en el negocio y pagas en caja. El precio vale ${horasTxt(valeH, true)}.`, `You pick one and hold it: you pick it up at the business and pay at the counter. The price is good for ${horasTxt(valeH, false)}.`)];
  const volver = () => router.push(`/n/${op.negocio.id}?tab=svc`), titulo = ll ? E2("Preguntar precio de llantas", "Ask for tire prices") : E2("Preguntar por una pieza", "Ask about a part"), boton = ll ? E2("Preguntar precio", "Ask for the price") : E2("Preguntar por la pieza", "Ask about the part");
  const ponVin = (x: string) => setVin(x.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17)), quitarFoto = (id: string) => setFotos((L) => L.filter((z) => z.id !== id)), poner = (id: string, on: boolean) => setSel(on ? sel.filter((x) => x !== id) : [...sel, id]);
  const dondeEsta = (c: CandPq, full: boolean) => (full ? E2(`Ya elegiste ${maxN}`, `You already picked ${maxN}`) : c.millas != null ? `${c.millas} mi` : E2("Misma ciudad", "Same city"));
  const sinLugar = E2("Todos son de tu ciudad. Guarda un lugar en Mi cuenta para ver las millas.", "All are in your city. Save a place in My account to see the miles."), sinNadie = apagado ? E2("Por ahora no hay negocios para elegir.", "No businesses to pick right now.") : E2("Ahora no hay negocios de piezas que reciban esta pregunta. Prueba más tarde.", "No parts businesses are taking this request right now. Try later.");
  if (limpio) return <PiezaL es={es} t={titulo} volver={volver} svc={{ t: nm(s.name), d: E2("La misma pregunta a cada uno", "The same question to each"), foto: s.foto ?? null }} apagado={apagado} of={v} veh={vehM} cp={cp} alVeh={() => v.setSheet("veh")}
    tamano={pideTam ? (["c", "s", "v"] as const).map((k, i) => ({ k, t: SZ(es)[k]!, on: zSel === i, al: () => tamano(i) })) : null} hay={hay} dice={!hay ? sinNadie : !lugar ? sinLugar : null} max={PZ_FOTOS_MAX}
    ll={ll ? { medida, onMedida: setMedidaT, n: nLl, onN: (x) => setNLl(Math.min(LL_TOPE, Math.max(1, x))), tope: LL_TOPE, pref: LL_PREF.map((k) => ({ k, t: nm(LL_PREF_ETIQ[k]), on: pref === k, al: () => setPref(k) })) } : null}
    pz={ll ? null : { pieza, onPieza: (x) => setPieza(x.slice(0, PZ_PIEZA.max)), parte, onParte: (x) => setParte(x.slice(0, PZ_PARTE_MAX)), lados: PZ_LADOS.map((k) => ({ k, t: nm(PZ_LADO_ETIQ[k]), on: lado === k, al: () => setLado(lado === k ? null : k) })), vin, onVin: ponVin }}
    nota={nota} onNota={(x) => setNota(x.slice(0, PZ_NOTA_MAX))} pide={P ? { ...P, ask: { ...P.ask, seguro: false } } : null} resp={rps} setResp={setRps} seguro={null} setSeguro={() => {}} fotos={fotos} subiendo={subiendo} subir={(f) => void subir(f)} quitar={quitarFoto}
    quienes={cands.map((c) => { const on = sel.includes(c.id), full = !on && n >= maxN, x = dondeEsta(c, full); return { id: c.id, nombre: c.nombre, foto: c.foto, d: c.id === op.negocio.id ? `${E2("El que estabas viendo, ", "The one you were viewing, ")}${x.charAt(0).toLowerCase()}${x.slice(1)}` : x, on, off: !c.ok || full, al: () => poner(c.id, on) }; })}
    tope={maxN} como={como} pie="" falta={miss} error={error} boton={boton} ocupado={ocupado} off={apagado} enviar={() => void enviar()} capas={<HojaL v={v} vin={pideVin} />} />;
  const cuerpo = (
    <div className="flex flex-col gap-3">
      <div className={`flex items-center gap-3 p-3.5 ${caja}`}>
        <span className="h-[54px] w-[54px] flex-none rounded-[15px] bg-photo-bg" style={s.foto ? { backgroundImage: fotoFondo(s.foto, 54), backgroundSize: "cover", backgroundPosition: "center" } : {}} />
        <div className="min-w-0 flex-1"><div className="font-display text-[16px] font-extrabold leading-[1.2] tracking-[-0.02em]">{nm(s.name)}</div>
          <div className="mt-[5px] font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{E2("LA MISMA PREGUNTA A CADA UNO", "THE SAME QUESTION TO EACH")}</div>
          <span className="mt-2 inline-block rounded-[9px] bg-signal/20 px-2 py-1 font-mono text-[9px] font-bold tracking-[0.1em] text-open-text">{E2("GRATIS · NO TE COMPROMETE", "FREE · NO COMMITMENT")}</span></div>
      </div>
      {apagado && <div role="status" className="rounded-[14px] bg-pro/20 px-3.5 py-3 text-[12.5px] font-semibold text-pro-ink">{E2("Por ahora no se puede preguntar por una pieza en la app.", "Asking for a part in the app is not available right now.")}</div>}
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
      {pideTam && <div className={`flex flex-col gap-3 p-4 ${caja}`} role="group" aria-labelledby="pz-tam">
        <div id="pz-tam" className={K}>{E2("TAMAÑO DE TU CARRO", "YOUR CAR SIZE")}</div>
        <div className="flex flex-wrap gap-2">{(["c", "s", "v"] as const).map((k, i) => <Chip key={k} variant={zSel === i ? "selected" : "filter"} onClick={() => tamano(i)}>{SZ(es)[k]!}</Chip>)}</div>
      </div>}
      {ll && <div data-llanta className={`flex flex-col gap-4 p-4 ${caja}`}>
        <div><div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2("¿Qué llantas necesitas?", "Which tires do you need?")}</div>
          <div className="mt-1 text-[12px] font-medium text-ink/60">{E2("El negocio te da el precio por llanta ya instalada.", "The business gives you the price per installed tire.")}</div></div>
        <div><label htmlFor="ll-medida" className={K}>{E2("MEDIDA", "SIZE")}</label>
          <input id="ll-medida" data-medida value={medida} onChange={(e) => setMedidaT(e.target.value.slice(0, 20))} placeholder="225/65R17" inputMode="text" autoCapitalize="characters" autoComplete="off" className={`${campo} font-mono`} />
          <div className="mt-1.5 text-[11.5px] font-medium leading-[1.45] text-ink/60">{E2("Está en el costado de la llanta, por ejemplo 225/65R17.", "It is on the sidewall of the tire, for example 225/65R17.")}</div></div>
        <div className="flex items-center justify-between gap-3"><div className={K}>{E2("CUÁNTAS LLANTAS", "HOW MANY TIRES")}</div>
          <div data-cant className="flex-none"><QtyStepper decLabel={E2("Una menos", "One less")} incLabel={E2("Una más", "One more")} value={nLl} onDec={() => setNLl(Math.max(1, nLl - 1))} onInc={() => setNLl(Math.min(LL_TOPE, nLl + 1))} /></div></div>
        <div role="group" aria-label={E2("Nuevas o usadas", "New or used")}><div className={K}>{E2("NUEVAS O USADAS", "NEW OR USED")}</div>
          <div className="mt-2 flex flex-wrap gap-2">{LL_PREF.map((k) => <Chip key={k} variant={pref === k ? "selected" : "filter"} onClick={() => setPref(k)}>{es ? LL_PREF_ETIQ[k].es : LL_PREF_ETIQ[k].en}</Chip>)}</div></div>
        <div>
          <div className="flex justify-between gap-2.5"><span className={K}>{E2("NOTA · OPCIONAL", "NOTE · OPTIONAL")}</span><span className="font-mono text-[9.5px] font-semibold text-ink/60">{nota.length} / {PZ_NOTA_MAX}</span></div>
          <textarea value={nota} onChange={(e) => setNota(e.target.value.slice(0, PZ_NOTA_MAX))} rows={3} aria-label={E2("Nota", "Note")} placeholder={E2("Ej.: las necesito esta semana; marca no importa…", "E.g. I need them this week; brand does not matter…")}
            className="mt-2 box-border w-full resize-none rounded-[13px] border border-ink/[.12] px-[13px] py-[11px] text-[13px] font-medium leading-[1.5] outline-none" />
          <div className="mt-1.5 text-[11.5px] font-medium leading-[1.45] text-ink/60">{E2("No escribas direcciones ni teléfonos: el negocio te responde aquí y las recoges en su local.", "Don't write addresses or phone numbers: the business replies here and you pick them up at their shop.")}</div>
        </div>
      </div>}
      {!ll && <div className={`flex flex-col gap-4 p-4 ${caja}`}>
        <div><div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2("¿Qué pieza buscas?", "Which part do you need?")}</div>
          <div className="mt-1 text-[12px] font-medium text-ink/60">{E2("Mientras más exacta, mejor la respuesta.", "The more exact, the better the answer.")}</div></div>
        <div>
          <div className="flex justify-between gap-2.5"><span className={K}>{E2("PIEZA", "PART")}</span><span className="font-mono text-[9.5px] font-semibold text-ink/60">{[...pieza].length} / {PZ_PIEZA.max}</span></div>
          <input aria-label={E2("Pieza", "Part")} value={pieza} onChange={(e) => setPieza(e.target.value.slice(0, PZ_PIEZA.max))} placeholder={E2("Ej.: alternador, faro delantero, radiador…", "E.g. alternator, front headlight, radiator…")} className={campo} />
        </div>
        <div><div className={K}>{E2("NÚMERO DE PARTE · SI LO SABES", "PART NUMBER · IF YOU KNOW IT")}</div>
          <input aria-label={E2("Número de parte", "Part number")} value={parte} onChange={(e) => setParte(e.target.value.slice(0, PZ_PARTE_MAX))} placeholder="Ej.: 31100-RNA-A01" className={`${campo} font-mono`} /></div>
        <div role="group" aria-label={E2("Lado o posición", "Side or position")}><div className={K}>{E2("LADO O POSICIÓN", "SIDE OR POSITION")}</div>
          <div className="mt-2 flex flex-wrap gap-2">{PZ_LADOS.map((k) => <Chip key={k} variant={lado === k ? "selected" : "filter"} onClick={() => setLado(lado === k ? null : k)}>{es ? PZ_LADO_ETIQ[k].es : PZ_LADO_ETIQ[k].en}</Chip>)}</div></div>
        <div><div className={K}>{E2("VIN · OPCIONAL", "VIN · OPTIONAL")}</div>
          <input aria-label="VIN" value={vin} onChange={(e) => ponVin(e.target.value)} placeholder="1HGCM82633A004352" inputMode="text" autoCapitalize="characters" className={`${campo} font-mono`} />
          <div className="mt-1.5 text-[11.5px] font-medium leading-[1.45] text-ink/60">{E2("Con el VIN dan con la pieza exacta. Solo lo ven los negocios a los que se lo mandas.", "With the VIN they find the exact part. Only the businesses you send it to see it.")}</div></div>
        <div>
          <div className="flex justify-between gap-2.5"><span className={K}>{E2("NOTA · OPCIONAL", "NOTE · OPTIONAL")}</span><span className="font-mono text-[9.5px] font-semibold text-ink/60">{nota.length} / {PZ_NOTA_MAX}</span></div>
          <textarea value={nota} onChange={(e) => setNota(e.target.value.slice(0, PZ_NOTA_MAX))} rows={3} aria-label={E2("Nota", "Note")} placeholder={E2("Ej.: sirve usada si es buena; la necesito esta semana…", "E.g. used is fine if it is good; I need it this week…")}
            className="mt-2 box-border w-full resize-none rounded-[13px] border border-ink/[.12] px-[13px] py-[11px] text-[13px] font-medium leading-[1.5] outline-none" />
          <div className="mt-1.5 text-[11.5px] font-medium leading-[1.45] text-ink/60">{E2("No escribas direcciones ni teléfonos: el negocio te responde aquí y la recoges en su local.", "Don't write addresses or phone numbers: the business replies here and you pick it up at their shop.")}</div>
        </div>
      </div>}
      {P && P.preguntas.length > 0 && <div className={`flex flex-col gap-4 p-4 ${caja}`}>
        <div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2("Sobre tu pedido", "About your request")}</div>
        <PreguntasServicio es={es} pide={{ ...P, ask: { ...P.ask, seguro: false } }} resp={rps} setResp={setRps} seguro={null} setSeguro={() => {}} />
      </div>}
      <div className={`flex flex-col gap-3 p-4 ${caja}`}>
        <div className="flex items-baseline justify-between gap-2.5"><span className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2("Fotos · opcional", "Photos · optional")}</span><span className="font-mono text-[9.5px] font-semibold text-ink/60">{fotos.length} / {PZ_FOTOS_MAX}</span></div>
        <div className="text-[12px] font-medium leading-[1.5] text-ink/60">{ll ? E2("El costado de la llanta, para leer la medida.", "The sidewall of the tire, to read the size.") : E2("La pieza vieja o el lugar donde va.", "The old part or the place where it goes.")}</div>
        <div className="flex items-start gap-2 rounded-[12px] bg-paper px-3 py-2.5"><span className="grid flex-none pt-0.5"><Icon name="shield" size={14} color="var(--tl-open-text)" /></span><span className="text-pretty text-[12px] font-semibold leading-[1.45] text-ink/70">{E2("Que no se vea la placa en las fotos.", "Make sure the plate isn't visible in the photos.")}</span></div>
        <div className="flex flex-wrap gap-2.5">
          {fotos.map((f) => <span key={f.id} className="relative h-[76px] w-[76px] rounded-[13px] bg-photo-bg" style={{ backgroundImage: fotoFondo(f.url, 76), backgroundSize: "cover" }}><button type="button" aria-label={E2("Quitar foto", "Remove photo")} onClick={() => quitarFoto(f.id)} className="absolute -right-1.5 -top-1.5 grid h-[22px] w-[22px] place-items-center rounded-full bg-ink"><Icon name="close" size={10} color="var(--tl-white)" strokeWidth={2.6} /></button></span>)}
          {fotos.length < PZ_FOTOS_MAX && <button type="button" disabled={subiendo} onClick={() => (yo ? fileRef.current?.click() : entrar())} className="box-border flex h-[76px] w-[76px] flex-col items-center justify-center gap-1 rounded-[13px] border-[1.5px] border-dashed border-ink/[.22] text-ink/60"><Icon name="image" size={18} color="rgba(11,14,18,.6)" /><span className="text-[10.5px] font-bold">{subiendo ? E2("Subiendo…", "Uploading…") : E2("Foto", "Photo")}</span></button>}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void subir(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
      </div>
      <div className={`flex flex-col gap-2.5 p-4 ${caja}`} role="group" aria-label={E2("¿A quién se lo mandas?", "Who do you send it to?")}>
        <div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2(`¿A quién se lo mandas? · hasta ${maxN}`, `Who do you send it to? · up to ${maxN}`)}</div>
        {!lugar && hay && <div className="text-[12px] font-medium leading-[1.5] text-ink/60">{sinLugar}</div>}
        {!hay && <div className="text-[12.5px] font-semibold leading-[1.5] text-ink/60">{sinNadie}</div>}
        {cands.map((c) => { const on = sel.includes(c.id), full = !on && n >= maxN, off = !c.ok || full; return (
          <button key={c.id} type="button" role="checkbox" aria-checked={on} aria-disabled={off} onClick={() => { if (off) return; poner(c.id, on); }}
            className={`flex items-center gap-3 rounded-[14px] px-3.5 py-3 text-left ${on ? "border-[1.5px] border-ink" : "border border-ink/10"} ${off ? "opacity-55" : ""}`}>
            <span className={`grid h-[22px] w-[22px] flex-none place-items-center rounded-[7px] ${on ? "bg-ink" : "border-[1.5px] border-ink/25"}`}>{on && <Icon name="check" size={14} color="var(--tl-white)" strokeWidth={2.6} />}</span>
            <span className="h-9 w-9 flex-none rounded-[11px] bg-photo-bg" style={c.foto ? { backgroundImage: fotoFondo(c.foto, 36), backgroundSize: "cover", backgroundPosition: "center" } : {}} />
            <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-bold">{c.nombre}{c.id === op.negocio.id ? E2(" · el de la ficha", " · the one you were viewing") : ""}</span>
              <span className="mt-0.5 block text-[12px] font-medium text-ink/60">{dondeEsta(c, full)}</span></span>
          </button>); })}
      </div>
      <div className={`p-4 ${caja}`}>
        <div className={K}>{E2("CÓMO FUNCIONA", "HOW IT WORKS")}</div>
        <div className="mt-3 flex flex-col gap-2.5">{como.map((t, i) => <div key={i} className="flex items-start gap-2.5"><span className="grid h-[22px] w-[22px] flex-none place-items-center rounded-full bg-ink font-mono text-[10px] font-bold text-white">{i + 1}</span><span className="text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">{t}</span></div>)}</div>
      </div>
      {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
    </div>
  );
  const barra = (
    <div className="flex flex-col gap-2">
      {miss.length > 0 && <div className="text-[12px] font-semibold leading-[1.45] text-ink/60"><span className="font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60">{E2("TE FALTA · ", "STILL NEEDED · ")}</span>{miss.join(" · ")}</div>}
      <div className="grid"><Button block icon="search" disabled={miss.length > 0 || ocupado || apagado} onClick={enviar}>{ocupado ? E2("Enviando…", "Sending…") : boton}</Button></div>
    </div>
  );
  return (
    <div data-screen-label="APP-NEG-AUTO-PIEZA" className="min-h-[100dvh] bg-paper pb-[170px] lg:pb-14">
      <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:top-0">
        <button type="button" aria-label={E2("Volver", "Back")} onClick={volver} className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="chevronLeft" size={16} strokeWidth={2.4} /></button>
        <div className="min-w-0 flex-1"><div className="font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{titulo}</div>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{nm(s.name).toUpperCase()}</div></div>
      </div>
      <div className="mx-auto max-w-[620px] px-4 pt-4">{cuerpo}<div className="mt-4 hidden lg:block">{barra}</div></div>
      <div data-screen-label="Pieza · barra" className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[.08] bg-paper/[.96] px-4 pb-5 pt-3 backdrop-blur-[14px] lg:hidden">{barra}</div>
      <HojaVehiculo v={v} vin={pideVin} />
    </div>
  );
}
