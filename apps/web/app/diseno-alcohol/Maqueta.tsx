"use client";
/* Alcohol (9al-4) · La maqueta de las pantallas compuestas (solo sandbox, con datos de ejemplo; nada de aquí llama al servidor). Pone cada pantalla dentro de una cáscara que imita
   la real: el marco del panel (barra lateral en escritorio, barra de arriba y de abajo en el teléfono, como Panel.tsx), el del Super Admin (AdminBar + AdminNav, como admin/ui.tsx),
   el de To'Latino Repartidor (hoja clara de 560 y barra de abajo, como Repartidor.tsx) y el del cliente (la pantalla ocupa la página, como (app)). Al conectar cada pantalla, la
   cáscara real reemplaza a esta. Mismo patrón que /diseno-puerta. */
import * as UI from "@tolatino/ui";
import type { ComponentType, ReactNode } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { ADMIN_ALC } from "./AlcoholAdmin";
import { PANEL_ALC } from "./AlcoholPanel";
import { CLIENTE_ALC } from "./EdadPago";
import { REVISAR_ALC } from "./RevisarId";
import type { Ctx, Pantalla } from "./tipos";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, AdminBar, AdminNav, BottomNav } = UI as unknown as Record<"Icon" | "AdminBar" | "AdminNav" | "BottomNav", ComponentType<any>>;
const MONO = "'JetBrains Mono',ui-monospace,monospace";
const TODAS: Pantalla[] = [...CLIENTE_ALC, ...REVISAR_ALC.filter((x) => x.donde === "repartidor"), ...PANEL_ALC, ...REVISAR_ALC.filter((x) => x.donde === "panel"), ...ADMIN_ALC];
const nada = () => undefined;

function Panel({ c, grupo, children }: { c: Ctx; grupo: string; children: ReactNode }) {
  const E2 = (a: string, b: string) => dosIdiomas(c.es, a, b);
  const activo = grupo === "Licencia" ? "pag" : grupo === "Artículo" ? "ven" : grupo === "Equipo" ? "eq" : grupo === "Cobros" ? "cob" : "ped";
  const nav: [string, string, string][] = [["hoy", E2("Hoy", "Today"), "home"], ["ped", E2("Pedidos", "Orders"), "bag"], ["ven", E2("Lo que vendes", "What you sell"), "store"], ["eq", E2("Equipo", "Team"), "users"], ["cob", E2("Cobros", "Payouts"), "wallet"], ["pag", E2("Tu página", "Your page"), "globe"]];
  const marca = <><span style={{ width: 34, height: 34, borderRadius: 12, background: "var(--tl-ink)", color: "var(--tl-white)", display: "grid", placeItems: "center", font: "800 13px Manrope,sans-serif", flex: "none" }}>LQ</span><span style={{ font: "800 14px Manrope,sans-serif" }}>Mercado La Quisqueya</span></>;
  return (
    <div className="min-h-dvh bg-paper" style={{ display: "flex" }}>
      {c.desk ? (
        <aside style={{ width: 264, flex: "none", borderRight: "1px solid rgba(11,14,18,.1)", background: "var(--tl-white)", padding: "20px 12px", display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 8px 16px" }}>{marca}</div>
          <div style={{ font: `700 9.5px ${MONO}`, letterSpacing: ".2em", color: "rgba(11,14,18,.6)", padding: "0 8px 6px" }}>{E2("TU NEGOCIO", "YOUR BUSINESS")}</div>
          {nav.map(([k, l, ic]) => (
            <span key={k} style={{ display: "flex", alignItems: "center", gap: 9, padding: "8px 8px", borderRadius: 10, background: k === activo ? "rgba(75,55,245,.08)" : "transparent" }}>
              <Icon name={ic} size={15} color={k === activo ? "var(--tl-ink)" : "rgba(11,14,18,.7)"} /><span style={{ font: `${k === activo ? 800 : 600} 12.5px Manrope,sans-serif`, color: k === activo ? "var(--tl-ink)" : "rgba(11,14,18,.7)" }}>{l}</span>
            </span>))}
        </aside>) : null}
      <div style={{ flex: 1, minWidth: 0, paddingBottom: c.desk ? 40 : 96 }}>
        {c.desk ? null : <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: "1px solid rgba(11,14,18,.08)", background: "var(--tl-white)" }}>{marca}</div>}
        <main style={{ maxWidth: c.desk ? 1120 : 760, margin: "0 auto", padding: c.desk ? "28px 32px" : "22px 16px", display: "flex", flexDirection: "column", gap: 12 }}>{children}</main>
      </div>
      {c.desk ? null : (
        <nav style={{ position: "fixed", left: 0, right: 0, bottom: 0, background: "rgba(255,255,255,.96)", borderTop: "1px solid rgba(11,14,18,.1)", padding: "8px 4px calc(8px + env(safe-area-inset-bottom))", display: "flex", justifyContent: "space-around" }}>
          {nav.slice(0, 5).map(([k, l, ic]) => (
            <span key={k} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, minWidth: 56 }}>
              <Icon name={ic} size={19} color={k === activo ? "var(--tl-ink)" : "rgba(11,14,18,.6)"} /><span style={{ font: `${k === activo ? 800 : 700} 10px ${MONO}`, letterSpacing: ".04em", color: k === activo ? "var(--tl-ink)" : "rgba(11,14,18,.6)" }}>{l.toUpperCase()}</span>
            </span>))}
        </nav>)}
    </div>);
}

function Admin({ c, grupo, children }: { c: Ctx; grupo: string; children: ReactNode }) {
  const E2 = (a: string, b: string) => dosIdiomas(c.es, a, b);
  const en = (g: string) => grupo === g;
  const g = (label: string, items: [string, string, boolean, number?][]) => ({ label, items: items.map(([l, icon, on, count]) => ({ label: l, icon, on, count, onClick: nada })) });
  const grupos = [
    g(E2("OPERACIÓN", "OPERATIONS"), [[E2("Inicio", "Home"), "home", false], [E2("Colas", "Queues"), "bell", en("Colas"), 12], [E2("Soporte", "Support"), "chat", false], [E2("Repartidores", "Drivers"), "truck", en("Repartidores")]]),
    g(E2("CONTENIDO Y OFERTA", "CONTENT AND OFFER"), [[E2("Negocios", "Businesses"), "store", en("Negocio 360")], [E2("Catálogo", "Catalog"), "bag", en("Catálogo")], [E2("Usuarios", "Users"), "users", en("Usuarios")]]),
    g(E2("DINERO", "MONEY"), [[E2("Transacciones", "Transactions"), "card", en("Dinero")], [E2("Liquidaciones", "Payouts"), "wallet", false]]),
    g(E2("SISTEMA", "SYSTEM"), [[E2("Interruptores", "Switches"), "wrench", en("Sistema")], [E2("Integraciones", "Integrations"), "bolt", en("Integraciones")], [E2("Analítica", "Analytics"), "grid", en("Analítica")], [E2("Auditoría", "Audit"), "clock", false]])];
  const ciudades = c.desk ? [E2("Todas", "All"), "Hazleton", "Allentown", "Wilkes-Barre", "Scranton", "Reading"].map((label, i) => ({ label, on: i === 1 })) : [{ label: "Hazleton", on: true }, { label: E2("Ciudad…", "City…"), on: false }];
  return (
    <div className="min-h-dvh bg-paper">
      <AdminBar lang={c.es ? "ES" : "EN"} desk={c.desk} assetBase="/assets/" searchPlaceholder={E2("Buscar negocio, usuario, # de operación…", "Search business, user, order #…")} cities={ciudades} count={12} me={{ name: "Ana Rivas", role: E2("Confianza", "Trust"), initials: "AR" }} />
      <div className="mx-auto flex w-full max-w-[1440px] gap-6 px-4 pb-16 pt-4 lg:px-6">
        {c.desk ? <aside style={{ width: 232, flex: "none" }}><AdminNav groups={grupos} takeNextLabel={E2("Tomar siguiente", "Take next")} onTakeNext={nada} /></aside> : null}
        <main className="flex min-w-0 flex-1 flex-col gap-5 pb-[84px] lg:pb-0">{children}</main>
      </div>
      {c.desk ? null : (
        <nav style={{ position: "fixed", insetInline: 0, bottom: 0, zIndex: 40, background: "rgba(247,246,243,.96)", backdropFilter: "blur(14px)", borderTop: "1px solid rgba(11,14,18,.08)", padding: "8px 8px 14px", display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))" }}>
          {([["home", E2("Inicio", "Home")], ["bell", E2("Colas", "Queues")], ["store", E2("Negocios", "Businesses")], ["users", E2("Usuarios", "Users")]] as const).map(([icon, l]) => (
            <div key={icon} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "6px 0", color: "rgba(11,14,18,.6)" }}>
              <Icon name={icon} size={21} color="rgba(11,14,18,.6)" /><span style={{ font: "700 10.5px Manrope,sans-serif" }}>{l}</span>
            </div>))}
        </nav>)}
    </div>);
}

/* To'Latino Repartidor: la hoja clara de 560 y la barra de abajo (Repartidor.tsx). */
function Repartidor({ c, children }: { c: Ctx; children: ReactNode }) {
  const E2 = (a: string, b: string) => dosIdiomas(c.es, a, b);
  return (
    <div className="min-h-dvh bg-paper pb-[110px]">
      <div className="mx-auto flex max-w-[560px] flex-col gap-3 px-4 pt-5">{children}</div>
      <div className="fixed inset-x-0 bottom-0 z-40 bg-white/95 backdrop-blur-[14px]">
        <BottomNav items={[{ id: "inicio", label: E2("INICIO", "HOME"), icon: "home" }, { id: "pedidos", label: E2("PEDIDOS", "ORDERS"), icon: "truck" }, { id: "ganancias", label: E2("GANANCIAS", "EARNINGS"), icon: "wallet" }, { id: "perfil", label: E2("PERFIL", "PROFILE"), icon: "users" }]} active="pedidos" onChange={nada} homeIndicator={false} />
      </div>
    </div>);
}

export function Maqueta({ id, es }: { id: string | null; es: boolean }) {
  const desk = useAncho() >= 1024;
  const c: Ctx = { es, desk };
  if (!id) return (
    <main style={{ maxWidth: 820, margin: "0 auto", padding: 24, fontFamily: "Manrope,sans-serif" }}>
      <h1 style={{ fontSize: 24, fontWeight: 800 }}>Alcohol · pantallas compuestas</h1>
      <p style={{ color: "rgba(11,14,18,.7)" }}>{TODAS.length} pantallas con datos de ejemplo; nada está conectado.</p>
      <ol style={{ lineHeight: 1.9, paddingLeft: 26 }}>{TODAS.map((x) => <li key={x.id}><a href={`?p=${x.id}`}>{x.id}</a> · {x.es} · <a href={`?p=${x.id}&l=en`}>EN</a></li>)}</ol>
    </main>);
  const p = TODAS.find((x) => x.id === id);
  if (!p) return <div style={{ padding: 24 }}>?</div>;
  if (p.donde === "cliente") return <div data-maqueta={p.id}>{p.v(c)}</div>;
  if (p.donde === "repartidor") return <div data-maqueta={p.id}><Repartidor c={c}>{p.v(c)}</Repartidor></div>;
  if (p.donde === "admin") return <div data-maqueta={p.id}><Admin c={c} grupo={p.grupo}>{p.v(c)}</Admin></div>;
  return <div data-maqueta={p.id}><Panel c={c} grupo={p.grupo}>{p.v(c)}</Panel></div>;
}
