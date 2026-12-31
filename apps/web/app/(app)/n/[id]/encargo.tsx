"use client";
/* P-2 · Lo que comparten las pantallas del cliente para un producto por encargo (menú, hoja, pago, seguimiento): cómo se dice el paquete, los campos que
   se personalizan (texto con su tope y foto de referencia) y lo personalizado ya escrito. Quien decide es el servidor (lib/encargos.ts). */
import * as UI from "@tolatino/ui";
import { fotoFondo } from "@tolatino/ui";
import { useRef, useState, type ComponentType } from "react";
import { TOPE_TEXTO_MAX, type CampoEncargo, type ReglaItem } from "@/lib/encargos-comun";
import { fotoDe, subirFoto } from "@/lib/subir-foto";
import { dosIdiomas } from "@/lib/dos-idiomas";

type N = "Icon" | "Button";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button } = UI as unknown as Record<N, ComponentType<any>>;
type E = (es: string, en: string) => string;

export const diasAntes = (E2: E, n: number) => (n === 1 ? E2("1 día antes", "1 day ahead") : E2(`${n} días antes`, `${n} days ahead`));
/* La unidad que se cuenta: la docena es un paquete; con 1 no se dice nada. */
export const unidad = (E2: E, pack: number, n = 1) =>
  pack === 12 ? (n === 1 ? E2("docena", "dozen") : E2("docenas", "dozens")) : pack > 1 ? (n === 1 ? E2(`paquete de ${pack}`, `pack of ${pack}`) : E2(`paquetes de ${pack}`, `packs of ${pack}`)) : "";
export const minimoTexto = (E2: E, r: ReglaItem) => (r.min > 1 ? `${E2("mínimo", "minimum")} ${r.min}${r.pack > 1 ? ` ${unidad(E2, r.pack, r.min)}` : ""}` : "");
export const etiquetasEncargo = (E2: E, r: ReglaItem) =>
  [`${E2("Por encargo", "Made to order")} · ${diasAntes(E2, r.lead)}`, unidad(E2, r.pack), minimoTexto(E2, r)].filter(Boolean).map((l) => ({ label: l.toUpperCase(), tone: "neutral" }));
export const urlFotoPrivada = (id: string) => `/api/medios/privada/${id}`;

/* Los campos de la hoja. El error cae bajo su campo (data-campo). */
export function CamposEncargo({ campos, valores, onValor, error, es, sesion, volver, onSubiendo }: {
  campos: CampoEncargo[]; valores: Record<string, string>; onValor: (k: string, v: string) => void; error: { campo: string; msg: string } | null; es: boolean;
  sesion: boolean; volver: string; onSubiendo: (x: boolean) => void;
}) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!campos.length) return null;
  return (
    <div className="mt-[22px] border-t border-line pt-[18px]">
      <div className="text-[15px] font-bold">{E2("Personalízalo", "Make it yours")}</div>
      {campos.map((c) => {
        const et = es ? c.es : c.en, v = valores[c.k] ?? "", tope = Math.min(TOPE_TEXTO_MAX, c.tope ?? TOPE_TEXTO_MAX), err = error?.campo === c.k ? error.msg : "";
        return (
          <div key={c.k} data-campo={c.k} className="mt-3.5">
            <div className="flex items-baseline justify-between gap-2.5">
              <span className="min-w-0 text-[13px] font-bold">{et}</span>
              <span className="flex-none font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">
                {(c.req ? E2("OBLIGATORIO", "REQUIRED") : E2("OPCIONAL", "OPTIONAL")) + (c.tipo === "texto" ? ` · ${[...v].length}/${tope}` : "")}
              </span>
            </div>
            {c.tipo === "texto" ? (
              <textarea value={v} onChange={(e) => onValor(c.k, [...e.target.value].slice(0, tope).join(""))} aria-label={et} aria-invalid={!!err} rows={2}
                className={`mt-2 w-full resize-none rounded-[14px] border bg-white px-3.5 py-3 text-[13px] font-medium leading-[1.5] text-ink outline-none ${err ? "border-danger" : "border-ink/[.12]"}`} />
            ) : <Foto id={v} nombre={et} err={!!err} onId={(x) => onValor(c.k, x)} es={es} sesion={sesion} volver={volver} onSubiendo={onSubiendo} />}
            {err && <div role="alert" className="mt-[7px] text-[12px] font-semibold leading-[1.45] text-danger">{err}</div>}
          </div>
        );
      })}
    </div>
  );
}

/* La subida de una foto privada. La usan la hoja del producto y la ayuda de un encargo que llegó mal (con su propio texto en el botón). */
export function Foto({ id, nombre, err, onId, es, sesion, volver, onSubiendo, boton, limpio }: { limpio?: boolean /* cliente.limpio: los mismos botones con el dibujo nuevo */; id: string; nombre: string; err: boolean; onId: (x: string) => void; es: boolean; sesion: boolean; volver: string; onSubiendo: (x: boolean) => void; boton?: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const input = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false), [fallo, setFallo] = useState(""), [ver, setVer] = useState(false);
  const subir = async (f: File | undefined) => {
    if (!f) return;
    setSubiendo(true); onSubiendo(true); setFallo("");
    const r = await subirFoto(fotoDe("request", f), "privado").catch(() => null);
    setSubiendo(false); onSubiendo(false);
    if (r?.ok && r.id) onId(r.id);
    else setFallo(r?.mensaje ? (es ? r.mensaje.es : r.mensaje.en) : E2("No se pudo subir la foto. Prueba de nuevo.", "Could not upload the photo. Try again."));
  };
  if (limpio) return (
    <div>
      <input ref={input} type="file" accept="image/*" hidden aria-label={nombre} onChange={(e) => { void subir(e.target.files?.[0]); e.target.value = ""; }} />
      {id ? <div className="lf-acts"><button type="button" className="lc-b2" aria-expanded={ver} onClick={() => setVer(!ver)}>{ver ? E2("Cerrar", "Close") : E2("Ver la foto", "View the photo")}</button><button type="button" className="lc-b2" onClick={() => { onId(""); setVer(false); }}>{E2("Quitar", "Remove")}</button></div>
        : <button type="button" className="lc-b2" disabled={subiendo} onClick={() => (sesion ? input.current?.click() : location.assign(`/entrar?volver=${encodeURIComponent(volver)}`))}>{subiendo ? E2("Subiendo…", "Uploading…") : boton ?? (sesion ? E2("Agregar una foto", "Add a photo") : E2("Entra para subir la foto", "Sign in to upload the photo"))}</button>}
      {id && ver ? <div role="img" aria-label={nombre} className="lf-verfoto" style={{ backgroundImage: fotoFondo(urlFotoPrivada(id), 640) }} /> : null}{fallo || err ? <p role="alert" className="lf-err">{fallo || nombre}</p> : null}
    </div>);
  return (
    <div className="mt-2">
      <input ref={input} type="file" accept="image/*" className="hidden" aria-label={nombre} onChange={(e) => { void subir(e.target.files?.[0]); e.target.value = ""; }} />
      {id ? (
        <div className="flex items-center gap-3">
          <button type="button" aria-label={E2("Ver la foto", "View the photo")} aria-expanded={ver} onClick={() => setVer(!ver)} className="size-16 flex-none rounded-[14px] bg-photo-bg bg-cover bg-center" style={{ backgroundImage: fotoFondo(urlFotoPrivada(id), 96) }} />
          <button type="button" onClick={() => setVer(!ver)} className="inline-flex min-h-11 items-center text-[12.5px] font-bold text-action">{ver ? E2("Cerrar", "Close") : E2("Ver", "View")}</button>
          <button type="button" onClick={() => { onId(""); setVer(false); }} className="inline-flex min-h-11 items-center text-[12.5px] font-bold text-danger">{E2("Quitar", "Remove")}</button>
        </div>
      ) : (
        <button type="button" disabled={subiendo} onClick={() => (sesion ? input.current?.click() : location.assign(`/entrar?volver=${encodeURIComponent(volver)}`))}
          className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-[14px] border border-dashed bg-white px-3.5 py-3 text-[13px] font-bold ${err ? "border-danger text-danger" : "border-ink/25 text-ink"}`}>
          <Icon name="image" size={16} />{subiendo ? E2("Subiendo…", "Uploading…") : boton ? boton : sesion ? E2("Subir foto de referencia", "Upload a reference photo") : E2("Entra para subir la foto", "Sign in to upload the photo")}
        </button>
      )}
      {id && ver && <div role="img" aria-label={nombre} className="mt-2.5 h-[240px] w-full rounded-[14px] bg-photo-bg bg-contain bg-center bg-no-repeat" style={{ backgroundImage: fotoFondo(urlFotoPrivada(id), 640) }} />}
      {fallo && <div role="alert" className="mt-[7px] text-[12px] font-semibold leading-[1.45] text-danger">{fallo}</div>}
    </div>
  );
}

/* Lo que se pidió que abra el menú al llegar (desde el pago: «Corregir»; desde «Volver a pedir»: personalizar otra vez). Se lee una vez. */
export type AbrirPendiente = { negocio: string; id: string; i?: number; campo?: string; msg?: { es: string; en: string }; otra?: boolean };
const CLAVE = "tl-encargo-abrir";
export const pedirAbrir = (x: AbrirPendiente) => { try { sessionStorage.setItem(CLAVE, JSON.stringify(x)); } catch { /* sin almacenamiento: se abre el menú y ya */ } };
export function tomarAbrir(negocio: string): AbrirPendiente | null {
  try {
    const x = JSON.parse(sessionStorage.getItem(CLAVE) || "null") as AbrirPendiente | null;
    if (!x || x.negocio !== negocio) return null;
    sessionStorage.removeItem(CLAVE);
    return x;
  } catch { return null; }
}
