"use client";
/* QA4b · La hoja de una persona de «Tu gente» (como los grandes): nombre, cómo le dices, teléfono y DIRECCIÓN con el mismo buscador de direcciones que usa
   la app (DireccionCampo: sugerencias reales, «Usar mi ubicación», pin). Al agregar se escribe todo; al editar el nombre y el teléfono quedan fijos (el
   teléfono solo se ve «••23»; otra persona = quitar y agregar) y se cambian cómo le dices y la dirección. «Quitar de tu gente» pide confirmar y es un estado
   (nada se borra). La pantalla solo manda lo escrito: el servidor ubica la dirección, la pone en la ciudad y decide (lib/mandao-gente.ts). */
import * as UI from "@tolatino/ui";
import { useState, type ComponentType, type CSSProperties } from "react";
import { DireccionCampo, type ValorDir } from "@/app/_dir/DireccionCampo";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { Bi, Gente } from "./tipos";
import { verAviso } from "@/lib/ver-aviso";

type N = "Icon" | "Button";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button } = UI as unknown as Record<N, ComponentType<any>>;
const SORA = "Sora,sans-serif", MONO = "'JetBrains Mono',monospace";
const input: CSSProperties = { height: 46, minHeight: 44, borderRadius: 13, border: "1px solid var(--tl-line-strong)", padding: "0 14px", font: "600 14px Manrope,sans-serif", width: "100%", boxSizing: "border-box", color: "var(--tl-ink)", background: "var(--tl-white)" };
const K: CSSProperties = { font: `700 9.5px ${MONO}`, letterSpacing: ".14em", color: "var(--tl-text-3)" };
const dirVacia: ValorDir = { calle: "", zip: "", lugar: null, estado: null, origen: null, pin: null, calidad: null };

export type Datos = { nombre: string; apodo: string; telefono: string; lugar: { calle: string; apto: string; zip: string; notas: string; pin: { lat: number; lng: number } | null } | null };
type Res = { ok: true } | { ok: false; msg: Bi };

export function GenteHoja({ es, desk, persona, ocupado, onGuardar, onQuitar, onClose }: {
  es: boolean; desk: boolean; persona: Gente | null; ocupado: boolean; onGuardar: (d: Datos) => Promise<Res>; onQuitar: () => Promise<Res>; onClose: () => void;
}) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const edita = !!persona;
  const [nombre, setNombre] = useState(persona?.nombre ?? ""), [apodo, setApodo] = useState(persona?.comoLeDices ?? "");
  const [telefono, setTelefono] = useState("");
  const [dir, setDir] = useState<ValorDir>(persona?.dir ? { ...dirVacia, calle: persona.dir.calle, zip: persona.dir.zip } : dirVacia);
  const [apto, setApto] = useState(persona?.dir?.apto ?? ""), [notas, setNotas] = useState(persona?.dir?.notas ?? "");
  const [err, setErr] = useState(""), [errDir, setErrDir] = useState(""), [quitando, setQuitando] = useState(false);
  const L = (m: Bi) => (es ? m.es : m.en);
  const conCalle = dir.calle.trim().length > 0;
  const zipMal = conCalle && !/^\d{5}$/.test(dir.zip);
  const listo = (edita || (nombre.trim().length >= 2 && telefono.replace(/\D/g, "").length >= 10)) && !zipMal;
  const guardar = async () => {
    setErr(""); setErrDir("");
    if (conCalle && !dir.zip) { setErrDir(E2("Falta el código postal.", "The ZIP code is missing.")); return; }
    const r = await onGuardar({ nombre, apodo, telefono, lugar: conCalle ? { calle: dir.calle, apto, zip: dir.zip, notas, pin: dir.pin ? { lat: dir.pin[0], lng: dir.pin[1] } : null } : null });
    if (!r.ok) { const t = L(r.msg); (/direcci[oó]n|address/i.test(t) ? setErrDir : setErr)(t); }
  };
  const fondo: CSSProperties = { position: "fixed", inset: 0, zIndex: 80, background: "rgba(11,14,18,.5)", display: "grid", placeItems: desk ? "center" : "end center" };
  const hoja: CSSProperties = { width: "min(440px,100%)", maxHeight: "92vh", overflowY: "auto", background: "var(--tl-white)", borderRadius: desk ? 22 : "22px 22px 0 0", padding: 20, display: "flex", flexDirection: "column", gap: 10, boxSizing: "border-box" };
  if (quitando && persona) {
    const q = persona.apodo || persona.nombre;
    return (
      <div role="dialog" aria-modal="true" aria-label={E2("Quitar de tu gente", "Remove from your people")} style={fondo} onClick={() => setQuitando(false)} onKeyDown={(e) => { if (e.key === "Escape") setQuitando(false); }}>
        <div onClick={(e) => e.stopPropagation()} style={{ ...hoja, gap: 12 }}>
          <div style={{ font: `800 18px ${SORA}` }}>{E2(`¿Quitar a ${q} de tu gente?`, `Remove ${q} from your people?`)}</div>
          <div style={{ font: "600 13px/1.45 Manrope,sans-serif", color: "var(--tl-text-3)" }}>{E2("Ya no sale en tu lista ni como opción al mandar. Los Mandaos que ya pediste no cambian. Puedes volver a agregarla con su teléfono.", "They no longer show in your list or as an option when you send. Mandaos you already ordered don't change. You can add them again with their phone.")}</div>
          {err ? <div role="alert" style={{ font: "600 13px/1.4 Manrope,sans-serif", color: "var(--tl-danger)" }}>{err}</div> : null}
          <div style={{ display: "flex" }}><Button variant="primary" size="lg" block disabled={ocupado} onClick={async () => { const r = await onQuitar(); if (!r.ok) setErr(L(r.msg)); }}>{E2("Sí, quitar", "Yes, remove")}</Button></div>
          <div style={{ display: "flex" }}><Button variant="secondary" size="lg" block onClick={() => setQuitando(false)}>{E2("No, dejarla", "No, keep them")}</Button></div>
        </div>
      </div>
    );
  }
  return (
    <div role="dialog" aria-modal="true" aria-label={edita ? E2("Editar a tu gente", "Edit your person") : E2("Agregar a tu gente", "Add to your people")} style={fondo} onClick={onClose} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <div onClick={(e) => e.stopPropagation()} style={hoja}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ font: `800 18px ${SORA}` }}>{edita ? E2("Editar persona", "Edit person") : E2("Agregar a tu gente", "Add to your people")}</div>
          <button type="button" aria-label={E2("Cerrar", "Close")} onClick={onClose} style={{ width: 44, height: 44, borderRadius: 12, border: 0, background: "var(--tl-fill)", cursor: "pointer", display: "grid", placeItems: "center" }}><Icon name="close" size={15} stroke-width={2.2} /></button>
        </div>
        {edita ? (
          <>
            <div style={K}>{E2("NOMBRE", "NAME")}</div>
            <div data-campo="nombre" style={{ ...input, display: "flex", alignItems: "center", background: "var(--tl-fill)" }}>{nombre}</div>
          </>
        ) : <input style={input} aria-label={E2("Nombre", "Name")} placeholder={E2("Nombre completo", "Full name")} value={nombre} onChange={(e) => setNombre(e.target.value)} />}
        <input style={input} aria-label={E2("Cómo le dices", "What you call them")} placeholder={E2("Cómo le dices (Mami, Abuela…)", "What you call them (Mom, Grandma…)")} value={apodo} maxLength={20} onChange={(e) => setApodo(e.target.value)} />
        {edita ? (
          <>
            <div style={K}>{E2("TELÉFONO", "PHONE")}</div>
            <div data-campo="telefono" style={{ ...input, display: "flex", alignItems: "center", background: "var(--tl-fill)" }}>{persona!.tel}</div>
            <div style={{ font: "600 12px/1.4 Manrope,sans-serif", color: "var(--tl-text-3)" }}>{E2("El nombre y el teléfono no se cambian: si es otra persona, quítala y agrégala.", "Name and phone can't be changed: if it's someone else, remove and add them.")}</div>
          </>
        ) : <input style={input} aria-label={E2("Teléfono", "Phone")} placeholder={E2("Teléfono", "Phone")} inputMode="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} />}
        <DireccionCampo es={es} desk={desk} v={dir} onV={(v) => { setDir(v); setErrDir(""); }} err={errDir || undefined} etiqueta={E2("SU DIRECCIÓN (OPCIONAL)", "THEIR ADDRESS (OPTIONAL)")} marco="Mandao · tu gente" />
        {conCalle ? (
          <>
            <input style={input} aria-label={E2("Apartamento", "Apartment")} placeholder={E2("Apartamento (opcional)", "Apartment (optional)")} value={apto} maxLength={20} onChange={(e) => setApto(e.target.value)} />
            <input style={input} aria-label={E2("Cómo llegar", "How to get there")} placeholder={E2("Cómo llegar: timbre, portón… (opcional)", "How to get there: bell, gate… (optional)")} value={notas} maxLength={160} onChange={(e) => setNotas(e.target.value)} />
          </>
        ) : null}
        {err ? <div role="alert" ref={verAviso} style={{ font: "600 13px/1.4 Manrope,sans-serif", color: "var(--tl-danger)" }}>{err}</div> : null}
        {!listo ? <div data-te-falta="" style={{ textAlign: "center", font: "700 12.5px Manrope,sans-serif", color: "var(--tl-pro-ink)" }}>{`${E2("Falta: ", "Still needed: ")}${[!edita && nombre.trim().length < 2 ? E2("el nombre", "the name") : "", !edita && telefono.replace(/\D/g, "").length < 10 ? E2("el teléfono (10 números)", "the phone (10 digits)") : "", zipMal ? E2("el código postal (5 números)", "the ZIP code (5 digits)") : ""].filter(Boolean).join(" · ")}`}</div> : null}
        <div style={{ display: "flex" }}><Button variant="primary" size="lg" block disabled={ocupado || !listo} onClick={guardar}>{edita ? E2("Guardar", "Save") : E2("Agregar", "Add")}</Button></div>
        {edita ? <div style={{ display: "flex" }}><Button variant="secondary" size="lg" block onClick={() => { setErr(""); setQuitando(true); }}>{E2("Quitar de tu gente", "Remove from your people")}</Button></div> : null}
        <div style={{ display: "flex" }}><Button variant="secondary" size="lg" block onClick={onClose}>{E2("Cancelar", "Cancel")}</Button></div>
      </div>
    </div>
  );
}
