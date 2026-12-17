/* 16 dic · CajaComentar — la caja de escribir del hilo (maqueta aprobada el 16 dic): avatar, píldora de texto, botón de negocio y enviar; encima, la
   franja «Respondiendo a X · ✕» o «Editando · ✕» y, si hay, el negocio adjunto. Fija abajo en el teléfono (`modo="fija"`, respeta el área segura) y
   en escritorio va en su sitio, en el flujo y sin tapar nada (`modo="enlinea"`; `"pegajosa"` queda para quien la quiera al pie). Comparada con Facebook e Instagram. Los textos llegan traducidos; el servidor
   decide si se publica (aquí solo se muestra y se envía). */
import type { KeyboardEvent, ReactNode, Ref } from "react";
import { Icon } from "../ds/index";
import { fotoFondo } from "../foto";

const TENUE = "rgba(11,14,18,.6)";

export type CajaComentarProps = {
  modo: "fija" | "enlinea" | "pegajosa"; foto?: string | null; ini: string;
  valor: string; onCambiar: (v: string) => void; onTecla?: (e: KeyboardEvent<HTMLTextAreaElement>) => void; areaRef?: Ref<HTMLTextAreaElement>;
  placeholder: string; labelCampo: string; maxLength?: number; autoFocus?: boolean;
  labelEnviar: string; onEnviar: () => void; puedeEnviar: boolean; ocupado?: boolean;
  onNegocio?: () => void; labelNegocio?: string;
  franja?: { prefijo: string; nombre?: string; labelCerrar: string; onCerrar: () => void } | null; adjunto?: ReactNode;
  pista?: string; screenLabel?: string; aviso?: ReactNode;
};

export function CajaComentar(p: CajaComentarProps) {
  const fija = p.modo === "fija", on = p.puedeEnviar && !p.ocupado;
  const caja = (
    <div data-tl="CajaComentar" data-screen-label={p.screenLabel} style={{ background: "var(--tl-white)", borderTop: p.modo === "enlinea" ? "none" : "1px solid rgba(11,14,18,.08)", padding: fija ? "10px 16px calc(12px + env(safe-area-inset-bottom))" : "12px 0 14px" }}>
      {p.aviso}
      {p.franja && (
        <div style={{ marginBottom: 8, padding: "2px 4px 2px 12px", borderRadius: 10, background: "var(--tl-paper)", display: "flex", alignItems: "center", gap: 8, font: "600 12.5px Manrope,sans-serif", color: TENUE }}>
          <span style={{ flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.franja.prefijo}{p.franja.nombre && <b style={{ color: "var(--tl-ink)" }}> {p.franja.nombre}</b>}</span>
          <button type="button" aria-label={p.franja.labelCerrar} onClick={p.franja.onCerrar} style={{ width: 36, height: 36, display: "grid", placeItems: "center", cursor: "pointer", background: "none", border: 0, padding: 0 }}><Icon name="close" size={15} color="var(--tl-ink)" /></button>
        </div>)}
      {p.adjunto}
      <div style={{ display: "flex", alignItems: "flex-end", gap: 10 }}>
        <span aria-hidden="true" style={{ width: 36, height: 36, borderRadius: 99, flex: "none", background: p.foto ? `${fotoFondo(p.foto, 36)} center/cover` : undefined, backgroundColor: "var(--tl-desk)", display: "grid", placeItems: "center", font: "800 11px Sora,sans-serif", color: "var(--tl-ink)", marginBottom: 4 }}>{p.foto ? "" : p.ini}</span>
        <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "flex-end", gap: 6, padding: "4px 6px 4px 16px", borderRadius: 22, background: "var(--tl-paper)", minHeight: 44, boxSizing: "border-box" }}>
          <textarea ref={p.areaRef} autoFocus={p.autoFocus} rows={1} value={p.valor} maxLength={p.maxLength} aria-label={p.labelCampo} placeholder={p.placeholder} onChange={(e) => p.onCambiar(e.target.value)} onKeyDown={p.onTecla}
            style={{ flex: 1, minWidth: 0, maxHeight: 120, minHeight: 36, padding: "8px 0", border: "none", outline: "none", resize: "none", background: "transparent", font: "500 14.5px/1.4 Manrope,sans-serif", color: "var(--tl-ink)" }} />
          {p.onNegocio && <button type="button" aria-label={p.labelNegocio} onClick={p.onNegocio} style={{ width: 36, height: 36, display: "grid", placeItems: "center", cursor: "pointer", background: "none", border: 0, padding: 0, flex: "none" }}><Icon name="store" size={18} color="var(--tl-action)" /></button>}
          <button type="button" aria-label={p.labelEnviar} aria-disabled={!on || undefined} disabled={!on} onClick={p.onEnviar} style={{ width: 36, height: 36, borderRadius: 99, display: "grid", placeItems: "center", border: 0, padding: 0, flex: "none", cursor: on ? "pointer" : "default", background: on ? "var(--tl-action)" : "rgba(11,14,18,.12)" }}><Icon name="right" size={17} color="var(--tl-white)" /></button>
        </div>
      </div>
      {p.pista && <div style={{ marginTop: 6, paddingLeft: 46, font: "600 10px 'JetBrains Mono',monospace", letterSpacing: ".08em", color: TENUE }}>{p.pista}</div>}
    </div>);
  if (p.modo === "enlinea") return caja;
  return fija ? <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 60 }}>{caja}</div> : <div style={{ position: "sticky", bottom: 0, zIndex: 5, marginTop: 14, background: "var(--tl-white)" }}>{caja}</div>;
}
