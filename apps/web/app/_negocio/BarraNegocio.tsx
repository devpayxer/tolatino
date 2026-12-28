"use client";
/* 27 dic · La ida y vuelta de quien tiene negocio, con el panel nuevo (interruptor panel.limpio). En su página: «Volver al panel», a la sección donde estaba (en el teléfono, esta barra;
   en la computadora, el botón de la cabecera: AppShell). Solo la ve quien puede abrir ese panel; sus clientes ven la página de siempre. Va arriba y no queda fija: lo que ya queda fijo
   en cada pantalla (cabecera, pestañas de la ficha) sigue en su sitio. */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import type { ComponentType, ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { tec } from "@/lib/tec";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon } = UI as unknown as Record<"Icon", ComponentType<any>>;
const LLAVE = "tl_panel_vuelta";

/* Al salir hacia la página se apunta la sección, para volver a ella. Sin almacenamiento, se vuelve al principio del panel. */
export const apuntarVuelta = () => { try { sessionStorage.setItem(LLAVE, location.pathname + location.search); } catch { /* sin almacenamiento */ } };
export const vueltaDe = (id: string) => { try { const v = sessionStorage.getItem(LLAVE) ?? ""; return v === `/panel/${id}` || v.startsWith(`/panel/${id}/`) || v.startsWith(`/panel/${id}?`) ? v : `/panel/${id}`; } catch { return `/panel/${id}`; } };

const Pastilla = ({ on, children }: { on: () => void; children: ReactNode }) => (
  <span role="link" onClick={on} {...tec(on)} style={{ minHeight: 44, display: "inline-flex", alignItems: "center", cursor: "pointer", flex: "none" }}>
    <span style={{ height: 34, display: "inline-flex", alignItems: "center", gap: 7, padding: "0 13px", borderRadius: 11, background: "var(--tl-white)", color: "var(--tl-ink)", font: "700 13px/1 Manrope,sans-serif", whiteSpace: "nowrap" }}>{children}</span>
  </span>
);

export function BarraDeMiPagina({ es, negocio }: { es: boolean; negocio: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  return (
    <div data-barra-negocio style={{ background: "var(--tl-ink)", color: "var(--tl-white)", padding: "0 12px 0 8px", boxSizing: "border-box", minHeight: 52, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
      <Pastilla on={() => router.push(vueltaDe(negocio))}><Icon name="chevronLeft" size={15} />{E2("Volver al panel", "Back to dashboard")}</Pastilla>
      <span style={{ font: "700 10px/1.35 'JetBrains Mono',monospace", letterSpacing: ".1em", color: "rgba(255,255,255,.72)", textAlign: "right" }}>{E2("ASÍ LA VEN TUS CLIENTES", "HOW CUSTOMERS SEE IT")}</span>
    </div>);
}
