"use client";
/* C-2a · Auto: «Pedir a hasta 3» (cotizar un trabajo a varios talleres). Mismo orden de la pantalla de Hogar y del pre-estimado de Auto: el
   servicio, tu vehículo, lo que pide el perfil (preguntas, fotos, va por seguro), la nota y a qué talleres se lo mandas (hasta sol_pq_n; el de la
   ficha primero; las millas solo si tienes un lugar guardado). Sin áreas, medidas ni visita: la cotización va al taller. El servidor decide todo. */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useRef, useState, type ComponentType } from "react";
import type { OficiosPublico } from "@/lib/oficios-publico";
import type { AskServicio } from "@/lib/catalogo-sub";
import type { CandPq } from "@/lib/solicitudes";
import { horasTxt } from "@/lib/plazo-txt";
import { subirFoto } from "@/lib/subir-foto";
import { HojaVehiculo, PreguntasServicio, SZ, compatVeh, useOficio, vehMeta, vehName } from "../Oficios";
import { negociosPorTamano, pedirPresupuestos } from "./acciones";
import { uuid } from "@/lib/uuid";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fotoFondo } from "@tolatino/ui";

type N = "Icon" | "Button" | "Chip";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip } = UI as unknown as Record<N, ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white";

export function PresupuestosAuto({ op, svcId, cands: cands0, es, yo, plazoH, maxN, pide = null, apagado = false }: { op: OficiosPublico; svcId: string; cands: CandPq[]; es: boolean; yo: boolean; plazoH: number; maxN: number; pide?: AskServicio | null; apagado?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const v = useOficio(op, es, yo)!;
  const s = op.servicios.find((x) => x.id === svcId)!, nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const [nota, setNota] = useState(""), [rps, setRps] = useState<string[]>([]), [seguro, setSeguro] = useState<boolean | null>(null), [zSel, setZSel] = useState<number | null>(null);
  const [cands, setCands] = useState<CandPq[]>(cands0);
  const [sel, setSel] = useState<string[]>(cands0.filter((c) => c.id === op.negocio.id && c.ok).map((c) => c.id));
  // Sin vehículo guardado: al elegir el tamaño, la lista se vuelve a pedir con él y sale de la selección quien no lo atiende.
  const tamano = (i: number) => { setZSel(i); void negociosPorTamano(op.negocio.id, svcId, i, false).then((L) => { if (!L) return; setCands(L); setSel((x) => x.filter((id) => L.some((c) => c.id === id && c.ok))); }).catch(() => {}); };
  const [fotos, setFotos] = useState<{ id: string; url: string }[]>([]), [subiendo, setSubiendo] = useState(false), [error, setError] = useState<string | null>(null), [ocupado, setOcupado] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null), clave = useRef(uuid());
  // El perfil del servicio dice qué se pide: vehículo (req/opt/no), fotos (req/opt/no), va por seguro y las preguntas.
  const P = pide, vehM = P ? P.ask.veh ?? "req" : "req", vehU = vehM === "no" ? null : v.veh, fotosM = P ? P.ask.fotos ?? "opt" : "opt";
  const cp = vehM === "no" ? null : compatVeh(op, v.veh, es), pideTam = !!s.a?.sz && !vehU, pideVin = !!P && !!P.ask.vin && P.ask.vin !== "no";
  const miss = [vehM === "req" && !vehU ? E2("Agrega tu vehículo", "Add your vehicle") : null, vehU && cp && !cp.ok ? cp.t : null, pideTam && zSel == null ? E2("Elige el tamaño de tu vehículo", "Choose your vehicle size") : null,
    !sel.length ? E2("Elige al menos un taller", "Pick at least one shop") : null, fotosM === "req" && !fotos.length ? E2("Agrega al menos una foto", "Add at least one photo") : null,
    nota.trim().length < 10 ? E2("Cuéntales qué necesitas (al menos 10 letras)", "Tell them what you need (at least 10 characters)") : null].filter(Boolean) as string[];
  const entrar = () => router.push(`/entrar?volver=${encodeURIComponent(location.pathname + location.search)}`);
  const subir = async (file: File | undefined) => {
    if (!file || fotos.length >= 6) return;
    if (!yo) return entrar();
    setSubiendo(true); const r = await subirFoto(file, "privado"); setSubiendo(false);
    if (r.ok && r.id && r.url) setFotos((L) => [...L, { id: r.id!, url: r.url! }]); else setError(r.mensaje ? (es ? r.mensaje.es : r.mensaje.en) : E2("No se pudo subir la foto.", "Could not upload the photo."));
  };
  const enviar = async () => {
    if (!yo) return entrar();
    if (miss.length || ocupado || apagado) return;
    setOcupado(true); setError(null);
    const r = await pedirPresupuestos({ negocio: op.negocio.id, svc: s.id, negocios: sel, nota, fotos: fotos.map((f) => f.id), clave: clave.current, ...(pideTam && zSel != null ? { z: zSel } : {}),
      ...(P ? { resp: rps.slice(0, P.preguntas.length), seguro: P.ask.seguro ? seguro : null } : {}) }).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    if (r.ok) router.push(`/pre/${r.numero}`); else setError(es ? r.msg.es : r.msg.en);
  };
  const n = sel.length, hay = cands.some((c) => c.ok), lugar = cands.some((c) => c.millas != null);
  const como = [E2(`Mandas lo mismo a ${n || "hasta " + maxN} ${n === 1 ? "taller" : "talleres"}.`, `You send the same request to ${n || "up to " + maxN} ${n === 1 ? "shop" : "shops"}.`),
    E2(`Cada uno responde aquí con un precio o «hay que verlo», qué incluye y cuánto tarda, en ${horasTxt(plazoH, true)}.`, `Each one replies here with a price or “needs a look”, what is included and how long it takes, within ${horasTxt(plazoH, false)}.`),
    E2("Comparas y reservas con uno. Los otros se cierran solos; no se cobra nada.", "Compare and book with one. The others close on their own; nothing is charged.")];
  const cuerpo = (
    <div className="flex flex-col gap-3">
      <div className={`flex items-center gap-3 p-3.5 ${caja}`}>
        <span className="h-[54px] w-[54px] flex-none rounded-[15px] bg-photo-bg" style={s.foto ? { backgroundImage: fotoFondo(s.foto, 54), backgroundSize: "cover", backgroundPosition: "center" } : {}} />
        <div className="min-w-0 flex-1"><div className="font-display text-[16px] font-extrabold leading-[1.2] tracking-[-0.02em]">{nm(s.name)}</div>
          <div className="mt-[5px] font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{E2("LO MISMO A CADA TALLER", "THE SAME REQUEST TO EACH SHOP")}</div>
          <span className="mt-2 inline-block rounded-[9px] bg-signal/20 px-2 py-1 font-mono text-[9px] font-bold tracking-[0.1em] text-open-text">{E2("GRATIS · NO TE COMPROMETE", "FREE · NO COMMITMENT")}</span></div>
      </div>
      {apagado && <div role="status" className="rounded-[14px] bg-pro/20 px-3.5 py-3 text-[12.5px] font-semibold text-pro-ink">{E2("Por ahora no se puede pedir cotización a varios talleres.", "Asking several shops for a quote is not available right now.")}</div>}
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
      <div className={`flex flex-col gap-4 p-4 ${caja}`}>
        <div><div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2("¿Qué necesitas?", "What do you need?")}</div>
          <div className="mt-1 text-[12px] font-medium text-ink/60">{E2("Lo mismo para todos, así las cotizaciones se pueden comparar.", "The same for everyone, so the quotes can be compared.")}</div></div>
        <div>
          <div className="flex justify-between gap-2.5"><span className={K}>{E2("CUÉNTALES", "TELL THEM")}</span><span className="font-mono text-[9.5px] font-semibold text-ink/60">{nota.length} / 500</span></div>
          <textarea value={nota} onChange={(e) => setNota(e.target.value.slice(0, 500))} rows={4} aria-label={E2("Qué necesitas", "What you need")}
            placeholder={E2("Ej.: cambiar pastillas y rotores delanteros; chilla al frenar desde hace una semana…", "E.g. replace front pads and rotors; it squeals when braking for a week…")}
            className="mt-2 box-border w-full resize-none rounded-[13px] border border-ink/[.12] px-[13px] py-[11px] text-[13px] font-medium leading-[1.5] outline-none" />
          <div className="mt-1.5 text-[11.5px] font-medium leading-[1.45] text-ink/60">{E2("No escribas direcciones ni teléfonos: la dirección se pide al reservar.", "Don't write addresses or phone numbers: the address is asked for when you book.")}</div>
        </div>
      </div>
      {P && (P.ask.seguro || P.preguntas.length > 0) && <div className={`flex flex-col gap-4 p-4 ${caja}`}>
        <div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2("Sobre tu servicio", "About your service")}</div>
        <PreguntasServicio es={es} pide={P} resp={rps} setResp={setRps} seguro={seguro} setSeguro={setSeguro} />
      </div>}
      {fotosM !== "no" && <div className={`flex flex-col gap-3 p-4 ${caja}`}>
        <div className="flex items-baseline justify-between gap-2.5"><span className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{fotosM === "opt" ? E2("Fotos · opcional", "Photos · optional") : E2("Fotos", "Photos")}</span><span className="font-mono text-[9.5px] font-semibold text-ink/60">{fotos.length} / 6</span></div>
        <div className="text-[12px] font-medium leading-[1.5] text-ink/60">{E2("La pieza, la luz del tablero o donde suena.", "The part, the dash light or where the noise is.")}</div>
        <div className="flex items-start gap-2 rounded-[12px] bg-paper px-3 py-2.5"><span className="grid flex-none pt-0.5"><Icon name="shield" size={14} color="var(--tl-open-text)" /></span><span className="text-pretty text-[12px] font-semibold leading-[1.45] text-ink/70">{E2("Que no se vea la placa en las fotos.", "Make sure the plate isn't visible in the photos.")}</span></div>
        <div className="flex flex-wrap gap-2.5">
          {fotos.map((f) => <span key={f.id} className="relative h-[76px] w-[76px] rounded-[13px] bg-photo-bg" style={{ backgroundImage: fotoFondo(f.url, 76), backgroundSize: "cover" }}><button type="button" aria-label={E2("Quitar foto", "Remove photo")} onClick={() => setFotos((L) => L.filter((z) => z.id !== f.id))} className="absolute -right-1.5 -top-1.5 grid h-[22px] w-[22px] place-items-center rounded-full bg-ink"><Icon name="close" size={10} color="var(--tl-white)" strokeWidth={2.6} /></button></span>)}
          {fotos.length < 6 && <button type="button" disabled={subiendo} onClick={() => (yo ? fileRef.current?.click() : entrar())} className="box-border flex h-[76px] w-[76px] flex-col items-center justify-center gap-1 rounded-[13px] border-[1.5px] border-dashed border-ink/[.22] text-ink/60"><Icon name="image" size={18} color="rgba(11,14,18,.6)" /><span className="text-[10.5px] font-bold">{subiendo ? E2("Subiendo…", "Uploading…") : E2("Foto", "Photo")}</span></button>}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void subir(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
      </div>}
      <div className={`flex flex-col gap-2.5 p-4 ${caja}`} role="group" aria-label={E2("¿A qué talleres se lo mandas?", "Which shops do you send it to?")}>
        <div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2(`¿A qué talleres? · hasta ${maxN}`, `Which shops? · up to ${maxN}`)}</div>
        {!lugar && hay && <div className="text-[12px] font-medium leading-[1.5] text-ink/60">{E2("Todos son de tu ciudad. Guarda un lugar en Mi cuenta para ver las millas.", "All are in your city. Save a place in My account to see the miles.")}</div>}
        {!hay && <div className="text-[12.5px] font-semibold leading-[1.5] text-ink/60">{apagado ? E2("Por ahora no hay talleres para elegir.", "No shops to pick right now.") : E2("Ahora no hay talleres que reciban esta cotización. Prueba más tarde o reserva directo.", "No shops are taking this quote right now. Try later or book directly.")}</div>}
        {cands.map((c) => { const on = sel.includes(c.id), full = !on && n >= maxN, off = !c.ok || full; return (
          <button key={c.id} type="button" role="checkbox" aria-checked={on} aria-disabled={off} onClick={() => { if (off) return; setSel(on ? sel.filter((x) => x !== c.id) : [...sel, c.id]); }}
            className={`flex items-center gap-3 rounded-[14px] px-3.5 py-3 text-left ${on ? "border-[1.5px] border-ink" : "border border-ink/10"} ${off ? "opacity-55" : ""}`}>
            <span className={`grid h-[22px] w-[22px] flex-none place-items-center rounded-[7px] ${on ? "bg-ink" : "border-[1.5px] border-ink/25"}`}>{on && <Icon name="check" size={14} color="var(--tl-white)" strokeWidth={2.6} />}</span>
            <span className="h-9 w-9 flex-none rounded-[11px] bg-photo-bg" style={c.foto ? { backgroundImage: fotoFondo(c.foto, 36), backgroundSize: "cover", backgroundPosition: "center" } : {}} />
            <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-bold">{c.nombre}{c.id === op.negocio.id ? E2(" · el de la ficha", " · the one you were viewing") : ""}</span>
              <span className="mt-0.5 block text-[12px] font-medium text-ink/60">{full ? E2(`Ya elegiste ${maxN}`, `You already picked ${maxN}`) : c.millas != null ? `${c.millas} mi` : E2("Misma ciudad", "Same city")}{c.dias && !full ? E2(` · ${c.dias[0]}–${c.dias[1]} días`, ` · ${c.dias[0]}–${c.dias[1]} days`) : ""}</span></span>
          </button>); })}
      </div>
      <div className={`p-4 ${caja}`}>
        <div className={K}>{E2("CÓMO FUNCIONA", "HOW IT WORKS")}</div>
        <div className="mt-3 flex flex-col gap-2.5">{como.map((t, i) => <div key={i} className="flex items-start gap-2.5"><span className="grid h-[22px] w-[22px] flex-none place-items-center rounded-full bg-ink font-mono text-[10px] font-bold text-white">{i + 1}</span><span className="text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">{t}</span></div>)}</div>
        <div className="mt-3 text-pretty text-[11.5px] font-semibold leading-[1.5] text-ink/60">{E2("Son precios para comparar; el estimado final sale al ver el vehículo. Nada se hace ni se cobra sin tu OK.", "These are prices to compare; the final estimate comes once they see the vehicle. Nothing is done or charged without your OK.")}</div>
      </div>
      {error && <div role="alert" className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
    </div>
  );
  const barra = (
    <div className="flex flex-col gap-2">
      {miss.length > 0 && <div className="text-[12px] font-semibold leading-[1.45] text-ink/60"><span className="font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60">{E2("TE FALTA · ", "STILL NEEDED · ")}</span>{miss.join(" · ")}</div>}
      <div className="grid"><Button block disabled={miss.length > 0 || ocupado || apagado} onClick={enviar}>{ocupado ? E2("Enviando…", "Sending…") : n === 1 ? E2("Pedir 1 cotización", "Ask for 1 quote") : E2(`Pedir ${n || ""} cotizaciones`, `Ask for ${n || ""} quotes`)}</Button></div>
    </div>
  );
  return (
    <div data-screen-label="APP-NEG-AUTO-COTIZAR" className="min-h-[100dvh] bg-paper pb-[170px] lg:pb-14">
      <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:top-0">
        <button type="button" aria-label={E2("Volver", "Back")} onClick={() => router.push(`/n/${op.negocio.id}?tab=svc`)} className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="chevronLeft" size={16} strokeWidth={2.4} /></button>
        <div className="min-w-0 flex-1"><div className="font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{E2("Cotización a hasta 3", "Quotes from up to 3")}</div>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{nm(s.name).toUpperCase()}</div></div>
      </div>
      <div className="mx-auto max-w-[620px] px-4 pt-4">{cuerpo}<div className="mt-4 hidden lg:block">{barra}</div></div>
      <div data-screen-label="Cotizar · barra" className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[.08] bg-paper/[.96] px-4 pb-5 pt-3 backdrop-blur-[14px] lg:hidden">{barra}</div>
      <HojaVehiculo v={v} vin={pideVin} />
    </div>
  );
}
