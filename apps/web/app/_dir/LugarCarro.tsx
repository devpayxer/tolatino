"use client";
/* Auto C1 · «Dónde está tu carro» (servicio a domicilio y pre-estimado a domicilio). Como Uber y DoorDash: primero tus direcciones guardadas, luego buscar una
   nueva con sugerencias, «usar mi ubicación» y el pin ajustable (DireccionCampo, el buscador propio); como YourMechanic y Wrench, el mecánico va a donde está
   el carro: la dirección y una referencia corta de dónde está estacionado. Entrega EXACTAMENTE la forma EntradaLugar ({ dir, ref } o { street, zip, pin, ref });
   el servidor la resuelve y valida la zona (lib/lugar-auto.ts lugarDe). Nada se guarda en Mis direcciones. Las guardadas llegan sin su punto: las que no lo
   tienen salen deshabilitadas. */
import * as UI from "@tolatino/ui";
import { useEffect, useId, useState, type ComponentType } from "react";
import { DireccionCampo, type ValorDir } from "./DireccionCampo";
import type { DirGuardada, EntradaLugar } from "@/lib/lugar-auto";
import { dosIdiomas } from "@/lib/dos-idiomas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon } = UI as unknown as Record<"Icon", ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const REF_MAX = 80, OTRA = "otra";
const VACIA: ValorDir = { calle: "", zip: "", lugar: null, estado: null, origen: null, pin: null, calidad: null };

/* Lo que se muestra de una dirección elegida (para el resumen de quien la usa): la calle y el código postal, y la referencia si hay. */
export function textoLugar(v: EntradaLugar | null, dirs: DirGuardada[]): string {
  if (!v) return "";
  const ref = v.ref?.trim() ? ` · ${v.ref.trim()}` : "";
  if ("dir" in v) { const d = dirs.find((x) => x.id === v.dir); return d ? `${d.street}${d.apt ? `, ${d.apt}` : ""}, ${d.zip}${ref}` : ""; }
  return `${v.street.trim()}, ${v.zip}${ref}`;
}

export function LugarCarro({ es, dirs, valor, onValor, centro = null, error, titulo, ayuda, onEntrar }: {
  es: boolean; dirs: DirGuardada[]; valor: EntradaLugar | null; onValor: (v: EntradaLugar | null) => void; centro?: [number, number] | null; error?: string; titulo?: { es: string; en: string };
  /* Reemplaza la línea de ayuda de abajo del título (la emergencia no manda a un mecánico: manda ayuda). */
  ayuda?: { es: string; en: string };
  /* Sin cuenta se puede mirar; al elegir el lugar se manda a entrar (lo decide quien la usa). */
  onEntrar?: () => void;
}) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [sel, setSel] = useState<string | null>(valor && "dir" in valor ? valor.dir : valor ? OTRA : null);
  const [nueva, setNueva] = useState<ValorDir>(valor && "street" in valor ? { ...VACIA, calle: valor.street, zip: valor.zip, pin: valor.pin ? [valor.pin.lat, valor.pin.lng] : null } : VACIA);
  const [ref, setRef] = useState(valor?.ref ?? "");
  const rotulo = (l: DirGuardada["label"]) => (l === "casa" ? E2("Casa", "Home") : l === "trabajo" ? E2("Trabajo", "Work") : E2("Otra", "Other"));
  const idRef = useId();
  const [volver, setVolver] = useState("");
  useEffect(() => { setVolver(encodeURIComponent(location.pathname + location.search)); }, []);

  // Lo que se entrega: una guardada con su referencia, o una nueva completa (calle con número y código postal de 5 números); si falta algo, nada.
  const emitir = (s: string | null, n: ValorDir, r: string) => {
    const rr = r.trim() ? r.trim().slice(0, REF_MAX) : null;
    if (s && s !== OTRA) return onValor({ dir: s, ref: rr });
    if (s === OTRA && n.calle.trim().length >= 4 && /\d/.test(n.calle) && /^\d{5}$/.test(n.zip)) return onValor({ street: n.calle.trim(), zip: n.zip, pin: n.pin ? { lat: n.pin[0], lng: n.pin[1] } : null, ref: rr });
    onValor(null);
  };
  const elegir = (s: string) => { if (onEntrar) return onEntrar(); setSel(s); emitir(s, nueva, ref); };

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
        <div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{titulo ? (es ? titulo.es : titulo.en) : E2("Dónde está tu carro", "Where your car is")}</div>
        <div className="mt-1 text-[12px] font-medium leading-[1.45] text-ink/60">{ayuda ? (es ? ayuda.es : ayuda.en) : E2("El mecánico va a donde está. Elige una dirección tuya o escribe otra.", "The mechanic comes to where it is. Pick one of your addresses or type another.")}</div>
      </div>
      <div role="radiogroup" aria-label={titulo ? (es ? titulo.es : titulo.en) : E2("Dónde está tu carro", "Where your car is")} className="flex flex-col gap-2">
        {dirs.map((d) => {
          const sub = `${d.street}${d.apt ? `, ${d.apt}` : ""}, ${d.zip}`;
          return (
            <div key={d.id} className="flex flex-col gap-1">
              {fila(d.id, rotulo(d.label), sub, d.label === "casa" ? "home" : "pin", !d.conPunto)}
              {!d.conPunto && (
                <div className="flex flex-wrap items-center gap-x-2 px-1 text-[12px] font-medium leading-[1.45] text-ink/60">
                  <span>{E2("Falta ubicarla en el mapa.", "It still needs to be placed on the map.")}</span>
                  <a href={`/cuenta/direcciones?volver=${volver}`} className="inline-flex min-h-11 items-center text-[12px] font-bold text-action">{E2("Mis direcciones", "My addresses")}</a>
                </div>
              )}
            </div>
          );
        })}
        {fila(OTRA, E2("Otra dirección", "Another address"), E2("Escribe la dirección donde está el carro", "Type the address where the car is"), "pin")}
      </div>
      {sel === OTRA && (
        <DireccionCampo es={es} v={nueva} onV={(x) => { setNueva(x); emitir(OTRA, x, ref); }} centro={centro} marco="Dónde está tu carro · otra dirección"
          etiqueta={E2("CALLE Y NÚMERO DONDE ESTÁ EL CARRO", "STREET AND NUMBER WHERE THE CAR IS")} />
      )}
      <div>
        <div className="flex justify-between gap-2.5"><label htmlFor={idRef} className={K}>{E2("REFERENCIA · OPCIONAL", "REFERENCE · OPTIONAL")}</label><span className="font-mono text-[9.5px] font-semibold text-ink/60">{ref.length}/{REF_MAX}</span></div>
        <input id={idRef} value={ref} maxLength={REF_MAX} onChange={(e) => { if (onEntrar) return onEntrar(); const x = e.target.value.slice(0, REF_MAX); setRef(x); emitir(sel, nueva, x); }}
          onPointerDown={() => { if (onEntrar) onEntrar(); }}
          placeholder={E2("Ej.: frente al portón azul, nivel 2 del parqueo", "E.g. in front of the blue gate, level 2 of the parking")}
          className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-[13px] text-[13px] font-medium outline-none" />
      </div>
      {error ? <div role="alert" className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div> : null}
    </div>
  );
}
