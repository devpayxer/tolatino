"use client";
/* 27 dic · La barra de ida y vuelta de quien tiene negocio. En el panel: To'Latino a la izquierda y «Ver mi página» a la derecha, en todas las secciones. En su página:
   «Volver al panel», a la sección donde estaba (en el teléfono, esta barra; en la computadora, el botón de la cabecera: AppShell). Solo la ve quien puede abrir ese panel; sus clientes ven la página de siempre. Va arriba y no queda fija: lo que ya
   queda fijo en cada pantalla (cabecera, pestañas de la ficha) sigue en su sitio. */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import type { ComponentType, ReactNode } from "react";
import { useEffect, useState } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { esApp } from "@/lib/nativo/puente";
import { tec } from "@/lib/tec";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon } = UI as unknown as Record<"Icon", ComponentType<any>>;
const LLAVE = "tl_panel_vuelta";

/* Al salir hacia la página se apunta la sección, para volver a ella. Sin almacenamiento, se vuelve al principio del panel. */
export const apuntarVuelta = () => { try { sessionStorage.setItem(LLAVE, location.pathname + location.search); } catch { /* sin almacenamiento */ } };
export const vueltaDe = (id: string) => { try { const v = sessionStorage.getItem(LLAVE) ?? ""; return v === `/panel/${id}` || v.startsWith(`/panel/${id}/`) || v.startsWith(`/panel/${id}?`) ? v : `/panel/${id}`; } catch { return `/panel/${id}`; } };

const Barra = ({ desk, izq, der }: { desk: boolean; izq: ReactNode; der: ReactNode }) => (
  <div data-barra-negocio style={{ background: "var(--tl-ink)", color: "var(--tl-white)", padding: desk ? "0 32px" : "0 12px 0 8px", boxSizing: "border-box" }}>
    <div style={{ maxWidth: desk ? 1376 : "none", margin: "0 auto", minHeight: 52, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>{izq}{der}</div>
  </div>
);
const Enlace = ({ on, children, etiqueta }: { on: () => void; children: ReactNode; etiqueta?: string }) => (
  <span role="link" aria-label={etiqueta} onClick={on} {...tec(on)} style={{ minHeight: 44, display: "inline-flex", alignItems: "center", gap: 7, padding: "0 8px", font: "800 15px/1 Sora,sans-serif", letterSpacing: "-.02em", cursor: "pointer", whiteSpace: "nowrap" }}>{children}</span>
);
const Pastilla = ({ on, children }: { on: () => void; children: ReactNode }) => (
  <span role="link" onClick={on} {...tec(on)} style={{ minHeight: 44, display: "inline-flex", alignItems: "center", cursor: "pointer", flex: "none" }}>
    <span style={{ height: 34, display: "inline-flex", alignItems: "center", gap: 7, padding: "0 13px", borderRadius: 11, background: "var(--tl-white)", color: "var(--tl-ink)", font: "700 13px/1 Manrope,sans-serif", whiteSpace: "nowrap" }}>{children}</span>
  </span>
);

export function BarraDelPanel({ es, desk, onApp, onPagina }: { es: boolean; desk: boolean; onApp: () => void; onPagina: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [app, setApp] = useState(false);
  useEffect(() => { setApp(esApp()); }, []); // la app Negocios no abre la de vecinos: ahí solo queda «Ver mi página»
  return <Barra desk={desk}
    izq={app ? <span /> : <Enlace on={onApp} etiqueta={E2("Ir a To’Latino", "Go to To’Latino")}><Icon name="chevronLeft" size={16} color="var(--tl-white)" /><img src="/assets/logo-tolatino-white.svg" alt="" width={20} height={20} />To’Latino</Enlace>}
    der={<Pastilla on={onPagina}><Icon name="store" size={15} />{E2("Ver mi página", "View my page")}</Pastilla>} />;
}

export function BarraDeMiPagina({ es, negocio }: { es: boolean; negocio: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  return <Barra desk={false}
    izq={<Pastilla on={() => router.push(vueltaDe(negocio))}><Icon name="chevronLeft" size={15} />{E2("Volver al panel", "Back to dashboard")}</Pastilla>}
    der={<span style={{ font: "700 10px/1.35 'JetBrains Mono',monospace", letterSpacing: ".1em", color: "rgba(255,255,255,.72)", textAlign: "right" }}>{E2("ASÍ LA VEN TUS CLIENTES", "HOW CUSTOMERS SEE IT")}</span>} />;
}
