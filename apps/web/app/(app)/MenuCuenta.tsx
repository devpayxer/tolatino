"use client";
/* 27 dic · El menú del avatar para quien tiene negocio: sus negocios primero, después Mi cuenta y Cerrar sesión. Hoja en el teléfono, ventana bajo el avatar en computadora
   (como el selector de ciudad). Las filas y la hoja de confirmar son las de Mi cuenta (cuenta/Marco.tsx). Quien no tiene negocio no lo ve: su avatar va directo a Mi cuenta. */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { NegocioMenu } from "@/lib/panel";
import { tec } from "@/lib/tec";
import { HojaConfirmar, Pieza, useCuentaUi, type Bloque } from "./cuenta/Marco";
import { useSalir } from "./cuenta/useSalir";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon } = UI as unknown as Record<"Icon", ComponentType<any>>;

export function MenuCuenta({ es, desk, negocios, onClose }: { es: boolean; desk: boolean; negocios: NegocioMenu[]; onClose: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), ui = useCuentaUi(), salir = useSalir(es, ui);
  const ir = (h: string) => { onClose(); router.push(h); }, t = negocios.length === 1 ? E2("Tu negocio", "Your business") : E2("Tus negocios", "Your businesses");
  const B: Bloque[] = [
    { type: "rows", rows: negocios.map((n) => ({ key: n.id, ph: n.foto, ini: n.name.slice(0, 1), t: n.name, s: n.dueno ? E2("ABRIR MI PANEL", "OPEN MY DASHBOARD") : E2("ABRIR EL PANEL · EQUIPO", "OPEN THE DASHBOARD · TEAM"), chev: true, on: () => ir(`/panel/${n.id}`) })) },
    { type: "rows", rows: [{ ic: "users", t: E2("Mi cuenta", "My account"), s: E2("PEDIDOS, RESERVAS Y AJUSTES", "ORDERS, BOOKINGS AND SETTINGS"), chev: true, on: () => ir("/cuenta") },
      { ic: "close", ibg: "rgba(11,14,18,.05)", ifg: "rgba(11,14,18,.6)", t: E2("Cerrar sesión", "Sign out"), on: () => ui.setHoja({ title: E2("¿Cerrar sesión?", "Sign out?"), sub: E2("Para volver a entrar te pedimos tu teléfono.", "To sign back in we ask for your phone."), yes: E2("Cerrar sesión", "Sign out"), onYes: salir }) }] },
    ...(ui.aviso ? [{ type: "note", tone: "warn", s: ui.aviso, fallo: true } as Bloque] : []),
  ];
  if (ui.hoja) return <HojaConfirmar h={ui.hoja} M={!desk} es={es} cerrar={() => ui.setHoja(null)} />;
  return (
    <div data-screen-label="Menú del avatar" style={{ position: "fixed", inset: 0, zIndex: 80 }}>
      <div onClick={onClose} style={{ position: "absolute", inset: 0, background: desk ? "transparent" : "rgba(11,14,18,.5)" }} />
      <div role="dialog" aria-modal="true" aria-label={t} style={{ position: "absolute", background: "var(--tl-white)", boxSizing: "border-box", overflowY: "auto", ...(desk
        ? { right: 24, top: 74, width: 380, maxHeight: "calc(100dvh - 98px)", borderRadius: 22, padding: "18px 18px 20px", border: "1px solid rgba(11,14,18,.08)", boxShadow: "0 24px 60px rgba(11,14,18,.18)" }
        : { left: 0, right: 0, bottom: 0, maxHeight: "88%", borderRadius: "26px 26px 0 0", padding: "12px 20px 30px" }) }}>
        {!desk && <div style={{ width: 38, height: 4, borderRadius: 9, background: "rgba(11,14,18,.15)", margin: "0 auto 16px" }} />}
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0, font: "800 20px/1.2 Sora,sans-serif", letterSpacing: "-.03em" }}>{t}</div>
          <span role="button" aria-label={E2("Cerrar", "Close")} onClick={onClose} {...tec(onClose)} style={{ width: 44, height: 44, borderRadius: 13, background: "var(--tl-paper)", display: "grid", placeItems: "center", cursor: "pointer", flex: "none" }}><Icon name="close" size={16} /></span>
        </div>
        <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>{B.map((b, i) => <Pieza key={i} b={b} M={!desk} />)}</div>
      </div>
    </div>
  );
}
