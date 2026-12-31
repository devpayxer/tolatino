"use client";
/* Comida para otro día y Fogón · La maqueta de las pantallas compuestas (solo sandbox, datos de ejemplo; nada de aquí llama al servidor). El panel imita el marco de Panel.tsx; la del cliente
   ocupa la página. Al conectar, la cáscara real reemplaza a esta. */
import * as UI from "@tolatino/ui";
import type { ComponentType, ReactNode } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { PANEL_FOGON } from "./PanelFogon";
import { CLIENTE_FOGON } from "./ClienteFogon";
import { PANEL_FOGON2 } from "./PanelFogon2";
import { CLIENTE_FOGON3 } from "./ClienteFogon3";
import { CLIENTE_PASTEL } from "./ClientePastel";
import { PANEL_PASTEL } from "./PanelPastel";
import { CLIENTE_SEMANA } from "./ClienteSemana";
import { PANEL_SEMANA } from "./PanelSemana";
import { CLIENTE_CAMION } from "./ClienteCamion";
import { PANEL_CAMION } from "./PanelCamion";
import type { Ctx, Pantalla } from "./tipos";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, AdminBar, AdminNav } = UI as unknown as Record<"Icon" | "AdminBar" | "AdminNav", ComponentType<any>>;
const MONO = "'JetBrains Mono',ui-monospace,monospace";
const TODAS: Pantalla[] = [...CLIENTE_FOGON, ...PANEL_FOGON, ...CLIENTE_FOGON3, ...PANEL_FOGON2, ...CLIENTE_PASTEL, ...PANEL_PASTEL, ...CLIENTE_SEMANA, ...PANEL_SEMANA, ...CLIENTE_CAMION, ...PANEL_CAMION];
const nada = () => undefined;

function Panel({ c, grupo, neg = "Cocina Doña Lila", children }: { c: Ctx; grupo: string; neg?: string; children: ReactNode }) {
  const activo = grupo;
  const nav: [string, string, string][] = [["hoy", c.E2("Hoy", "Today"), "home"], ["ped", c.E2("Pedidos", "Orders"), "bag"], ["ven", c.E2("Lo que vendes", "What you sell"), "store"], ["eq", c.E2("Equipo", "Team"), "users"], ["cob", c.E2("Cobros", "Payouts"), "wallet"], ["pag", c.E2("Tu página", "Your page"), "globe"]];
  const marca = <><span style={{ width: 34, height: 34, borderRadius: 12, background: "var(--tl-ink)", color: "var(--tl-white)", display: "grid", placeItems: "center", font: "800 13px Manrope,sans-serif", flex: "none" }}>DL</span><span style={{ font: "800 14px Manrope,sans-serif" }}>{neg}</span></>;
  return (
    <div className="min-h-dvh bg-paper" style={{ display: "flex" }}>
      {c.desk ? (
        <aside style={{ width: 264, flex: "none", borderRight: "1px solid rgba(11,14,18,.1)", background: "var(--tl-white)", padding: "20px 12px", display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 8px 16px" }}>{marca}</div>
          <div style={{ font: `700 9.5px ${MONO}`, letterSpacing: ".2em", color: "rgba(11,14,18,.6)", padding: "0 8px 6px" }}>{c.E2("TU NEGOCIO", "YOUR BUSINESS")}</div>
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

/* El marco del Super Admin (AdminBar y AdminNav, como admin/ui.tsx y /diseno-alcohol). */
function Admin({ c, children }: { c: Ctx; children: ReactNode }) {
  const { E2 } = c;
  const items = [[E2("Inicio", "Home"), "home"], [E2("Colas", "Queues"), "bell"], [E2("Usuarios", "Users"), "users"], [E2("Negocios", "Businesses"), "store"], [E2("Transacciones", "Transactions"), "card"], [E2("Soporte", "Support"), "chat"]].map(([label, icon]) => ({ label, icon, on: icon === "store", onClick: nada }));
  return (
    <div className="min-h-dvh bg-paper">
      <AdminBar lang={c.es ? "ES" : "EN"} desk={c.desk} assetBase="/assets/" searchPlaceholder={E2("Buscar negocio, usuario, # de operación…", "Search business, user, order #…")} cities={[{ label: "Hazleton", on: true }]} count={0} me={{ name: "Ana Rivas", role: "Admin", initials: "AR" }} />
      <div className="mx-auto flex w-full max-w-[1440px] gap-6 px-4 pb-16 pt-4 lg:px-6">
        {c.desk ? <aside style={{ width: 232, flex: "none" }}><AdminNav groups={[{ label: E2("OPERAR", "OPERATE"), items }]} takeNextLabel={E2("Tomar siguiente", "Take next")} onTakeNext={nada} /></aside> : null}
        <main className="flex min-w-0 flex-1 flex-col gap-3">{children}</main>
      </div>
    </div>);
}

export function Maqueta({ id, es }: { id: string | null; es: boolean }) {
  const desk = useAncho() >= 1024;
  const c: Ctx = { E2: (a, b) => dosIdiomas(es, a, b), es, desk };
  if (!id) return (
    <main style={{ maxWidth: 820, margin: "0 auto", padding: 24, fontFamily: "Manrope,sans-serif" }}>
      <h1 style={{ fontSize: 24, fontWeight: 800 }}>Comida para otro día · pantallas compuestas</h1>
      <p style={{ color: "rgba(11,14,18,.7)" }}>{TODAS.length} pantallas con datos de ejemplo; nada está conectado.</p>
      <ol style={{ lineHeight: 1.9, paddingLeft: 26 }}>{TODAS.map((x) => <li key={x.id}><a href={`?p=${x.id}`}>{x.id}</a> · {x.es} · <a href={`?p=${x.id}&l=en`}>EN</a></li>)}</ol>
    </main>);
  const p = TODAS.find((x) => x.id === id);
  if (!p) return <div style={{ padding: 24 }}>?</div>;
  if (p.donde === "cliente") return <div data-maqueta={p.id}>{p.v(c)}</div>;
  if (p.donde === "admin") return <div data-maqueta={p.id}><Admin c={c}>{p.v(c)}</Admin></div>;
  return <div data-maqueta={p.id}><Panel c={c} grupo={p.grupo} neg={p.neg}>{p.v(c)}</Panel></div>;
}
