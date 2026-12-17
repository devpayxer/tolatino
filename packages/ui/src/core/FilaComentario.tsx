/* 16 dic · FilaComentario — el comentario del hilo estilo Facebook (maqueta aprobada por el fundador el 16 dic): avatar, burbuja gris con nombre y
   rango, texto, el negocio recomendado dentro, pastilla de «Me gusta» con contador, y debajo «hace N · Me gusta · Responder · Editado».
   Las respuestas van como `children` (sangradas, con avatar más chico). Todo texto llega ya traducido (ES/EN lo decide la pantalla); aquí solo se
   dibuja con tokens --tl-*. Sin voto en contra: un solo «Me gusta». Comparada con Facebook e Instagram (burbuja + fila de acciones + hilo sangrado). */
import type { ReactNode } from "react";
import { Icon } from "../ds/index";
import { fotoFondo } from "../foto";

const TENUE = "rgba(11,14,18,.6)";
const MONO = "'JetBrains Mono',monospace";

export type FilaComentarioNegocio = { nombre: string; meta: string; foto?: string | null; onAbrir?: () => void };
export type FilaComentarioProps = {
  id?: string;
  foto?: string | null; ini: string; nombre: string; tu?: string; marca?: { texto: string; oscura?: boolean } | null; mejor?: string;
  mencion?: string; texto: string; traduccion?: ReactNode; negocio?: FilaComentarioNegocio | null;
  hace: string; meGusta: number; meGustaOn?: boolean; onMeGusta?: () => void; labelMeGusta: string; labelMeGustaCuenta?: string;
  labelResponder: string; onResponder?: () => void; me_sirvio?: { label: string; onClick: () => void }; editado?: string; onEditado?: () => void;
  onMenu?: () => void; labelMenu: string; chico?: boolean; resaltar?: boolean; children?: ReactNode;
};

export function FilaComentario(p: FilaComentarioProps) {
  const t = p.chico ? 28 : 36, n = p.meGusta;
  const acc = { cursor: "pointer", padding: "6px 0", background: "none", border: 0, font: "inherit", color: "inherit" } as const;
  return (
    <div id={p.id} data-tl="FilaComentario" style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
      <span aria-hidden="true" style={{ width: t, height: t, borderRadius: 99, flex: "none", background: p.foto ? `${fotoFondo(p.foto, t)} center/cover` : undefined, backgroundColor: "var(--tl-desk)", display: "grid", placeItems: "center", font: `800 ${Math.round(t / 3.1)}px Sora,sans-serif`, color: "var(--tl-ink)" }}>{p.foto ? "" : p.ini}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 4 }}>
          <div style={{ position: "relative", maxWidth: "calc(100% - 36px)", padding: "9px 14px 10px", borderRadius: 18, background: p.mejor || p.resaltar ? "rgba(0,229,196,.12)" : "var(--tl-paper)", minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <span style={{ font: "800 13px Manrope,sans-serif", color: "var(--tl-ink)" }}>{p.nombre}{p.tu ? ` · ${p.tu}` : ""}</span>
              {p.marca && <span style={{ padding: "2px 6px", borderRadius: 6, background: p.marca.oscura ? "var(--tl-ink)" : "rgba(11,14,18,.08)", color: p.marca.oscura ? "var(--tl-white)" : "var(--tl-ink)", font: `700 8.5px ${MONO}`, letterSpacing: ".08em" }}>{p.marca.texto.toUpperCase()}</span>}
            </div>
            {p.mejor && <div style={{ marginTop: 3, display: "flex", alignItems: "center", gap: 4, font: `700 9px ${MONO}`, letterSpacing: ".1em", color: "var(--tl-open-text)" }}><Icon name="check" size={11} strokeWidth={2.6} color="var(--tl-open-text)" />{p.mejor}</div>}
            {(p.texto || p.mencion) && <div style={{ marginTop: 3, font: "500 14px/1.45 Manrope,sans-serif", textWrap: "pretty", overflowWrap: "anywhere", color: "var(--tl-ink)" }}>{p.mencion && <span style={{ color: "var(--tl-action)", fontWeight: 700 }}>{p.mencion} </span>}{p.texto}</div>}
            {p.traduccion && <div style={{ marginTop: 4, font: "700 12px Manrope,sans-serif", color: "var(--tl-action)" }}>{p.traduccion}</div>}
            {p.negocio && (
              <div role={p.negocio.onAbrir ? "link" : undefined} tabIndex={p.negocio.onAbrir ? 0 : undefined} onClick={p.negocio.onAbrir} onKeyDown={(e) => { if (p.negocio?.onAbrir && e.key === "Enter") p.negocio.onAbrir(); }}
                style={{ marginTop: 8, padding: 7, borderRadius: 12, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", display: "flex", gap: 9, alignItems: "center", cursor: p.negocio.onAbrir ? "pointer" : "default" }}>
                <span aria-hidden="true" style={{ width: 36, height: 36, borderRadius: 9, background: p.negocio.foto ? `${fotoFondo(p.negocio.foto, 36)} center/cover` : "var(--tl-photo-bg)", flex: "none" }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ font: "700 12.5px Manrope,sans-serif", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.negocio.nombre}</div>
                  <div style={{ marginTop: 2, font: `600 8.5px ${MONO}`, letterSpacing: ".06em", color: TENUE, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.negocio.meta.toUpperCase()}</div>
                </div>
                <Icon name="chevronRight" size={16} color={TENUE} />
              </div>)}
            {n > 0 && (
              <span aria-label={p.labelMeGustaCuenta ?? String(n)} style={{ position: "absolute", right: -6, bottom: -11, display: "flex", alignItems: "center", gap: 4, padding: "3px 8px 3px 6px", borderRadius: 99, background: "var(--tl-white)", boxShadow: "0 1px 4px rgba(11,14,18,.18)", font: "700 11.5px Manrope,sans-serif", color: "var(--tl-ink)" }}>
                <Icon name="like" size={13} color="var(--tl-action)" />{n}</span>)}
          </div>
          {p.onMenu && <button type="button" aria-label={p.labelMenu} onClick={p.onMenu} style={{ width: 32, height: 32, borderRadius: 99, display: "grid", placeItems: "center", cursor: "pointer", flex: "none", alignSelf: "center", background: "none", border: 0, padding: 0 }}><Icon name="more" size={18} color={TENUE} /></button>}
        </div>
        <div style={{ marginTop: n > 0 ? 14 : 6, padding: "0 6px", display: "flex", alignItems: "center", gap: 14, font: "700 12px Manrope,sans-serif", color: TENUE, flexWrap: "wrap" }}>
          <span style={{ fontWeight: 600 }}>{p.hace}</span>
          {p.onMeGusta && <button type="button" aria-pressed={!!p.meGustaOn} onClick={p.onMeGusta} style={{ ...acc, color: p.meGustaOn ? "var(--tl-action)" : TENUE }}>{p.labelMeGusta}</button>}
          {p.onResponder && <button type="button" onClick={p.onResponder} style={{ ...acc, color: TENUE }}>{p.labelResponder}</button>}
          {p.me_sirvio && <button type="button" onClick={p.me_sirvio.onClick} style={{ ...acc, color: "var(--tl-open-text)" }}>{p.me_sirvio.label}</button>}
          {p.editado && (p.onEditado ? <button type="button" onClick={p.onEditado} style={{ ...acc, color: TENUE, fontWeight: 600 }}>{p.editado}</button> : <span style={{ fontWeight: 600 }}>{p.editado}</span>)}
        </div>
        {p.children && <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 12 }}>{p.children}</div>}
      </div>
    </div>
  );
}

/* «Ver N respuestas» / «Ocultar respuestas»: la línea corta y el texto, como Facebook e Instagram. */
export function EnlaceRespuestas({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer", padding: "4px 0", background: "none", border: 0, font: "700 12.5px Manrope,sans-serif", color: TENUE, alignSelf: "flex-start" }}>
      <span aria-hidden="true" style={{ width: 22, borderTop: "1.5px solid rgba(11,14,18,.25)" }} />{label}</button>
  );
}
