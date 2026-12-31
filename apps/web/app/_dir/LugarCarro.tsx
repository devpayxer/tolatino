"use client";
/* Auto C1 · «Dónde está tu carro» (servicio a domicilio y pre-estimado a domicilio). Como Uber y DoorDash: primero tus direcciones guardadas, luego buscar una
   nueva con sugerencias, «usar mi ubicación» y el pin ajustable (DireccionCampo, el buscador propio); como YourMechanic y Wrench, el mecánico va a donde está
   el carro: la dirección y una referencia corta de dónde está estacionado. Entrega EXACTAMENTE la forma EntradaLugar ({ dir, ref } o { street, zip, pin, ref });
   el servidor la resuelve y valida la zona (lib/lugar-auto.ts lugarDe). Nada se guarda en Mis direcciones. Las guardadas llegan sin su punto: las que no lo
   tienen salen deshabilitadas.
   Zona al ELEGIR (opcional, prop «zona»; la emergencia no la usa porque va a varios negocios): como DoorDash y Uber Eats (la dirección fuera del área se marca
   al elegirla, antes del pago) y YourMechanic y Spiffy (la zona se mira en el primer paso). Una guardada fuera de la zona sale marcada y no se elige; una
   nueva se comprueba sola al quedar completa (y otra vez si mueve el pin), con espera corta, y la última respuesta manda. Quien la usa recibe el estado
   con onZona y no deja seguir hasta que esa misma dirección quede dentro. El envío lo vuelve a mirar en el servidor. */
import * as UI from "@tolatino/ui";
import { useEffect, useId, useRef, useState, type ComponentType } from "react";
import { DireccionCampo, type ValorDir } from "./DireccionCampo";
import type { DirGuardada, EntradaLugar, ResZona } from "@/lib/lugar-auto";
import { dosIdiomas } from "@/lib/dos-idiomas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon } = UI as unknown as Record<"Icon", ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
export const REF_MAX = 80, OTRA = "otra";
const VACIA: ValorDir = { calle: "", zip: "", lugar: null, estado: null, origen: null, pin: null, calidad: null };

/* El estado de la zona de UN lugar (k = claveLugar de ese lugar; la referencia no cuenta). Quien la usa lo compara con el lugar que tiene: si no es el mismo,
   está sin comprobar. */
export type ZonaLugar = { k: string; e: "comprobando" } | { k: string; e: "ok" } | { k: string; e: "no"; msg: string; fuera: boolean; red?: boolean };
export const claveLugar = (v: EntradaLugar | null): string => (!v ? "" : "dir" in v ? `d:${v.dir}` : JSON.stringify([v.street.trim(), v.zip, v.pin ? [v.pin.lat, v.pin.lng] : null]));
const ESPERA_MS = 450;

/* Lo que se muestra de una dirección elegida (para el resumen de quien la usa): la calle y el código postal, y la referencia si hay. */
export function textoLugar(v: EntradaLugar | null, dirs: DirGuardada[]): string {
  if (!v) return "";
  const ref = v.ref?.trim() ? ` · ${v.ref.trim()}` : "";
  if ("dir" in v) { const d = dirs.find((x) => x.id === v.dir); return d ? `${d.street}${d.apt ? `, ${d.apt}` : ""}, ${d.zip}${ref}` : ""; }
  return `${v.street.trim()}, ${v.zip}${ref}`;
}

/* 30 dic (MG) · Lo que se elige, la zona y lo que se entrega: lo comparten LugarCarro y la vista del diseño nuevo (n/[id]/limpio/LugarL.tsx). */
export type PropsLugar = Parameters<typeof useLugarCarro>[0];
export function useLugarCarro({ es, dirs, valor, onValor, centro = null, error, titulo: titulo0, ayuda: ayuda0, onEntrar, zona, persona = false, destino = false }: {
  es: boolean; dirs: DirGuardada[]; valor: EntradaLugar | null; onValor: (v: EntradaLugar | null) => void; centro?: [number, number] | null; error?: string; titulo?: { es: string; en: string };
  /* Reemplaza la línea de ayuda de abajo del título (la emergencia no manda a un mecánico: manda ayuda). */
  ayuda?: { es: string; en: string };
  /* BEL-4 · La cita es donde está la persona (Belleza a domicilio), no un carro: los mismos pasos con sus palabras. */
  persona?: boolean;
  /* 25 dic · «Entregar» de un traslado: la dirección es a donde va el carro, no donde está. */
  destino?: boolean;
  /* Sin cuenta se puede mirar; al elegir el lugar se manda a entrar (lo decide quien la usa). */
  onEntrar?: () => void;
  /* La zona de UN negocio: su nombre, la comprobación del servidor (solo lectura) y a quién avisar del estado. */
  zona?: { negocio: string; comprobar: (v: EntradaLugar) => Promise<ResZona>; onZona: (z: ZonaLugar | null) => void };
}) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const titulo = titulo0 ?? (persona ? { es: "A dónde van", en: "Where they go" } : undefined), ayuda = ayuda0 ?? (persona ? { es: "Van a tu dirección. Elige una tuya o escribe otra. El negocio la ve completa solo cuando confirma.", en: "They come to your address. Pick one of yours or type another. The business sees it in full only once it confirms." } : undefined);
  const [sel, setSel] = useState<string | null>(valor && "dir" in valor ? valor.dir : valor ? OTRA : null);
  const [nueva, setNueva] = useState<ValorDir>(valor && "street" in valor ? { ...VACIA, calle: valor.street, zip: valor.zip, pin: valor.pin ? [valor.pin.lat, valor.pin.lng] : null } : VACIA);
  const [ref, setRef] = useState(valor?.ref ?? "");
  const rotulo = (l: DirGuardada["label"]) => (l === "casa" ? E2("Casa", "Home") : l === "trabajo" ? E2("Trabajo", "Work") : E2("Otra", "Other"));
  const idRef = useId();
  const [volver, setVolver] = useState("");
  useEffect(() => { setVolver(encodeURIComponent(location.pathname + location.search)); }, []);
  const fueraZona = (d: DirGuardada) => !!zona && d.conPunto && d.enZona === false;
  const usables = dirs.filter((d) => d.conPunto && !fueraZona(d)).length;

  // La zona del lugar elegido: una guardada ya llega sabiéndolo; una nueva completa se pregunta al servidor tras una espera corta. «seq» descarta
  // la respuesta vieja (la última manda); la clave no incluye la referencia (escribirla no vuelve a preguntar).
  const zRef = useRef(zona); zRef.current = zona;
  const [estado, setEstado] = useState<ZonaLugar | null>(null);
  const seq = useRef(0);
  const [otraVez, setOtraVez] = useState(0); // «Reintentar» cuando la comprobación no llegó al servidor (sin señal): la dirección no cambió, pero se vuelve a preguntar
  const completa = sel === OTRA && nueva.calle.trim().length >= 4 && /\d/.test(nueva.calle) && /^\d{5}$/.test(nueva.zip);
  const kNueva = completa ? claveLugar({ street: nueva.calle.trim(), zip: nueva.zip, pin: nueva.pin ? { lat: nueva.pin[0], lng: nueva.pin[1] } : null }) : "";
  const conZona = !!zona;
  useEffect(() => {
    if (!conZona) return;
    const n = ++seq.current, z = zRef.current!;
    const poner = (x: ZonaLugar | null) => { if (n !== seq.current) return; setEstado(x); zRef.current?.onZona(x); };
    if (sel && sel !== OTRA) { const d = dirs.find((x) => x.id === sel); poner(d ? (d.conPunto && d.enZona !== false ? { k: `d:${d.id}`, e: "ok" } : { k: `d:${d.id}`, e: "no", fuera: true, msg: E2(`Queda fuera de la zona de ${z.negocio}.`, `It is outside ${z.negocio}'s service area.`) }) : null); return; }
    if (!kNueva) { poner(null); return; }
    poner({ k: kNueva, e: "comprobando" });
    const t = window.setTimeout(() => {
      const [street, zip, pin] = JSON.parse(kNueva) as [string, string, [number, number] | null];
      void z.comprobar({ street, zip, pin: pin ? { lat: pin[0], lng: pin[1] } : null, ref: null })
        .then((r) => poner(r.ok ? { k: kNueva, e: "ok" } : { k: kNueva, e: "no", fuera: r.fuera, msg: es ? r.msg.es : r.msg.en }))
        .catch(() => poner({ k: kNueva, e: "no", fuera: false, red: true, msg: E2("No se pudo comprobar la zona. Revisa tu conexión.", "Could not check the area. Check your connection.") }));
    }, ESPERA_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conZona, sel, kNueva, es, otraVez]);

  // Lo que se entrega: una guardada con su referencia, o una nueva completa (calle con número y código postal de 5 números); si falta algo, nada.
  const emitir = (s: string | null, n: ValorDir, r: string) => {
    const rr = r.trim() ? r.trim().slice(0, REF_MAX) : null;
    if (s && s !== OTRA) return onValor({ dir: s, ref: rr });
    if (s === OTRA && n.calle.trim().length >= 4 && /\d/.test(n.calle) && /^\d{5}$/.test(n.zip)) return onValor({ street: n.calle.trim(), zip: n.zip, pin: n.pin ? { lat: n.pin[0], lng: n.pin[1] } : null, ref: rr });
    onValor(null);
  };
  const elegir = (s: string) => { if (onEntrar) return onEntrar(); setSel(s); emitir(s, nueva, ref); };

  const tituloL = titulo ? (es ? titulo.es : titulo.en) : E2("Dónde está tu carro", "Where your car is");
  const ayudaL = ayuda ? (es ? ayuda.es : ayuda.en) : E2("Van a donde está. Elige una dirección tuya o escribe otra.", "They come to where it is. Pick one of your addresses or type another.");
  const otraL = persona ? E2("Escribe la dirección a donde van", "Type the address they go to") : destino ? E2("Escribe la dirección a donde va el carro", "Type the address where the car is going") : E2("Escribe la dirección donde está el carro", "Type the address where the car is");
  const marcoL = persona ? "A dónde van · otra dirección" : destino ? "A dónde va tu carro · otra dirección" : "Dónde está tu carro · otra dirección", etiquetaL = persona ? E2("CALLE Y NÚMERO", "STREET AND NUMBER") : destino ? E2("CALLE Y NÚMERO A DONDE VA EL CARRO", "STREET AND NUMBER WHERE THE CAR IS GOING") : E2("CALLE Y NÚMERO DONDE ESTÁ EL CARRO", "STREET AND NUMBER WHERE THE CAR IS");
  const ningunaL = !zona ? "" : dirs.length === 1 ? E2(`Tu dirección guardada queda fuera de la zona de ${zona.negocio}.`, `Your saved address is outside ${zona.negocio}'s area.`) : E2(`Tus direcciones guardadas quedan fuera de la zona de ${zona.negocio}.`, `Your saved addresses are outside ${zona.negocio}'s area.`), ejRef = persona ? E2("Ej.: apartamento 2, timbre de abajo", "E.g. apartment 2, lower doorbell") : E2("Ej.: frente al portón azul, nivel 2 del parqueo", "E.g. in front of the blue gate, level 2 of the parking");
  return { es, dirs, centro, error, onEntrar, zona, E2, rotulo, idRef, volver, fueraZona, usables, sel, nueva, setNueva, ref, setRef, estado, kNueva, setOtraVez, emitir, elegir, tituloL, ayudaL, otraL, marcoL, etiquetaL, ningunaL, ejRef };
}

export function LugarCarro(p: PropsLugar) {
  const { es, dirs, centro, error, onEntrar, zona, E2, rotulo, idRef, volver, fueraZona, usables, sel, nueva, setNueva, ref, setRef, estado, kNueva, setOtraVez, emitir, elegir, tituloL, ayudaL, otraL, marcoL, etiquetaL, ningunaL, ejRef } = useLugarCarro(p);
  const fila = (id: string, rot: string, sub: string, icono: string, off = false) => {
    const on = sel === id;
    return (
      <button key={id} type="button" role="radio" aria-checked={on} aria-disabled={off || undefined} disabled={off} data-lugar={id} onClick={() => elegir(id)}
        className={`flex min-h-[56px] w-full items-center gap-3 rounded-[14px] px-3.5 py-3 text-left ${on ? "border-[1.5px] border-ink" : "border border-ink/10"} ${off ? "opacity-60" : ""}`}>
        <span className={`h-[18px] w-[18px] flex-none rounded-full ${on ? "border-[6px] border-ink" : "border-[1.5px] border-ink/25"}`} />
        <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px] bg-paper"><Icon name={icono} size={16} color="var(--tl-ink)" /></span>
        <span className="min-w-0 flex-1"><span className="block font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{rot.toUpperCase()}</span><span className="mt-0.5 block text-pretty text-[13.5px] font-bold leading-[1.35]">{sub}</span></span>
      </button>
    );
  };

  return (
    <div data-pieza="lugar-carro" className="flex flex-col gap-3.5 rounded-[18px] border border-ink/[.07] bg-white p-4">
      <div>
        <div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{tituloL}</div>
        <div className="mt-1 text-[12px] font-medium leading-[1.45] text-ink/60">{ayudaL}</div>
      </div>
      <div role="radiogroup" aria-label={tituloL} className="flex flex-col gap-2">
        {dirs.map((d) => {
          const sub = `${d.street}${d.apt ? `, ${d.apt}` : ""}, ${d.zip}`;
          return (
            <div key={d.id} className="flex flex-col gap-1">
              {fila(d.id, rotulo(d.label), sub, d.label === "casa" ? "home" : "pin", !d.conPunto || fueraZona(d))}
              {fueraZona(d) && zona && (
                <div data-fuera-zona={d.id} className="flex items-center gap-[5px] px-1 text-[11.5px] font-bold text-danger"><Icon name="warning" size={13} color="currentColor" />{E2(`Fuera de la zona de ${zona.negocio}`, `Outside ${zona.negocio}'s area`)}</div>
              )}
              {!d.conPunto && (
                <div className="flex flex-wrap items-center gap-x-2 px-1 text-[12px] font-medium leading-[1.45] text-ink/60">
                  <span>{E2("Falta ubicarla en el mapa.", "It still needs to be placed on the map.")}</span>
                  <a href={`/cuenta/direcciones?volver=${volver}`} className="inline-flex min-h-11 items-center text-[12px] font-bold text-action">{E2("Mis direcciones", "My addresses")}</a>
                </div>
              )}
            </div>
          );
        })}
        {zona && dirs.some((d) => fueraZona(d)) && usables === 0 && sel !== OTRA && (
          <div data-ninguna-zona className="flex flex-wrap items-center gap-x-2 px-1 text-[12px] font-medium leading-[1.45] text-ink/60">
            <span>{ningunaL}</span>
            <button type="button" onClick={() => elegir(OTRA)} className="inline-flex min-h-11 items-center text-[12px] font-bold text-action">{E2("Escribir otra dirección", "Type another address")}</button>
          </div>
        )}
        {fila(OTRA, E2("Otra dirección", "Another address"), otraL, "pin")}
      </div>
      {sel === OTRA && (
        <DireccionCampo es={es} v={nueva} onV={(x) => { setNueva(x); emitir(OTRA, x, ref); }} centro={centro} marco={marcoL}
          etiqueta={etiquetaL} err={zona && estado?.e === "no" && estado.k === kNueva ? estado.msg : undefined} />
      )}
      {zona && sel === OTRA && kNueva && estado?.k === kNueva && estado.e === "no" && estado.red && (
        <button type="button" data-zona-reintentar onClick={() => setOtraVez((x) => x + 1)} className="min-h-11 self-start px-1 text-[13px] font-bold text-action">{E2("Reintentar", "Try again")}</button>
      )}
      {zona && sel === OTRA && kNueva && estado?.k === kNueva && estado.e !== "no" && (
        <div data-zona={estado.e} aria-live="polite" className={`flex items-center gap-[5px] px-1 text-[11.5px] font-bold ${estado.e === "ok" ? "text-open-text" : "text-ink/60"}`}>
          {estado.e === "ok" ? <><Icon name="check" size={13} color="currentColor" />{E2(`Dentro de la zona de ${zona.negocio}`, `Inside ${zona.negocio}'s area`)}</> : E2("Comprobando la zona…", "Checking the area…")}
        </div>
      )}
      <div>
        <div className="flex justify-between gap-2.5"><label htmlFor={idRef} className={K}>{E2("REFERENCIA · OPCIONAL", "REFERENCE · OPTIONAL")}</label><span className="font-mono text-[9.5px] font-semibold text-ink/60">{ref.length}/{REF_MAX}</span></div>
        <input id={idRef} value={ref} maxLength={REF_MAX} onChange={(e) => { if (onEntrar) return onEntrar(); const x = e.target.value.slice(0, REF_MAX); setRef(x); emitir(sel, nueva, x); }}
          onPointerDown={() => { if (onEntrar) onEntrar(); }}
          placeholder={ejRef}
          className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-[13px] text-[13px] font-medium outline-none" />
      </div>
      {error ? <div role="alert" className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div> : null}
    </div>
  );
}
