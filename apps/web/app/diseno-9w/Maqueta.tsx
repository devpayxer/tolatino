"use client";
/* 9w-p1 · La maqueta de las pantallas compuestas de 9w (solo sandbox, con datos de ejemplo; nada de aquí llama al servidor). Pone cada pantalla dentro de una
   cáscara que imita la real: la columna del Repartidor con su barra inferior (Repartidor.tsx), el marco del panel (barra lateral, barra de arriba y barra inferior en
   el teléfono, como Panel.tsx) y el seguimiento del pedido (Pedido.tsx). Al conectar cada pantalla, la cáscara real reemplaza a esta. */
import * as UI from "@tolatino/ui";
import { PanelBloques } from "@tolatino/ui";
import { useState, type ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { RepartidorContacto, type EstadoContacto, type MsgContacto } from "@/app/_llamada/RepartidorContacto";
import { SistemaFlags } from "@/app/admin/SistemaFlags";
import type { FlagAdm } from "@/lib/sistema/flags";
import { POR_ID, type Ctx } from "./pantallas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { BottomNav, Icon, Button } = UI as unknown as Record<"BottomNav" | "Icon" | "Button", ComponentType<any>>;
const MONO = "'JetBrains Mono',ui-monospace,monospace";

function Panel({ es, flujo, children }: { es: boolean; flujo: string; children: React.ReactNode }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const nav: [string, string, string, string[]][] = [["hoy", E2("Hoy", "Today"), "home", []], ["ped", E2("Pedidos", "Orders"), "bag", ["pedidos"]], ["env", E2("Envíos", "Shipments"), "truck", ["envios"]], ["ent", E2("Entrega", "Delivery"), "pin", ["equipo"]], ["cob", E2("Cobros", "Payouts"), "wallet", ["cobros"]], ["cli", E2("Clientes", "Customers"), "users", []]];
  return (
    <div className="min-h-dvh bg-paper" style={{ display: "flex" }}>
      <aside className="d9-side" style={{ width: 232, flex: "none", borderRight: "1px solid rgba(11,14,18,.1)", background: "var(--tl-white)", padding: "20px 12px", flexDirection: "column", gap: 4 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 8px 16px" }}>
          <span style={{ width: 34, height: 34, borderRadius: 12, background: "var(--tl-ink)", color: "var(--tl-white)", display: "grid", placeItems: "center", font: "800 14px Manrope,sans-serif" }}>SD</span>
          <span style={{ font: "800 14px Manrope,sans-serif" }}>Sabor Dominicano</span>
        </div>
        <div style={{ font: `700 9.5px ${MONO}`, letterSpacing: ".2em", color: "rgba(11,14,18,.6)", padding: "0 8px 6px" }}>{E2("TU NEGOCIO", "YOUR BUSINESS")}</div>
        {nav.map(([k, l, ic, fl]) => { const on = fl.includes(flujo); return (
          <span key={k} style={{ display: "flex", alignItems: "center", gap: 9, padding: "8px 8px", borderRadius: 10, background: on ? "rgba(75,55,245,.08)" : "transparent" }}>
            <Icon name={ic} size={15} color={on ? "var(--tl-ink)" : "rgba(11,14,18,.7)"} /><span style={{ font: `${on ? 800 : 600} 12.5px Manrope,sans-serif`, color: on ? "var(--tl-ink)" : "rgba(11,14,18,.7)" }}>{l}</span>
          </span>); })}
      </aside>
      <div style={{ flex: 1, minWidth: 0, paddingBottom: 96 }}>
        <div className="d9-top" style={{ alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: "1px solid rgba(11,14,18,.08)", background: "var(--tl-white)" }}>
          <span style={{ width: 30, height: 30, borderRadius: 10, background: "var(--tl-ink)", color: "var(--tl-white)", display: "grid", placeItems: "center", font: "800 12px Manrope,sans-serif" }}>SD</span>
          <span style={{ font: "800 14px Manrope,sans-serif" }}>Sabor Dominicano</span>
        </div>
        <main style={{ maxWidth: 760, margin: "0 auto", padding: "22px 16px", display: "flex", flexDirection: "column", gap: 12 }}>{children}</main>
      </div>
      <nav className="d9-bot" style={{ position: "fixed", left: 0, right: 0, bottom: 0, background: "rgba(255,255,255,.96)", borderTop: "1px solid rgba(11,14,18,.1)", padding: "8px 4px calc(8px + env(safe-area-inset-bottom))", justifyContent: "space-around" }}>
        {nav.slice(0, 5).map(([k, l, ic, fl]) => { const on = fl.includes(flujo); return (
          <span key={k} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, minWidth: 56 }}>
            <Icon name={ic} size={19} color={on ? "var(--tl-ink)" : "rgba(11,14,18,.6)"} /><span style={{ font: `${on ? 800 : 700} 10px ${MONO}`, letterSpacing: ".04em", color: on ? "var(--tl-ink)" : "rgba(11,14,18,.6)" }}>{l.toUpperCase()}</span>
          </span>); })}
      </nav>
      <style>{`.d9-side{display:none}.d9-top{display:flex}.d9-bot{display:flex}@media(min-width:1024px){.d9-side{display:flex}.d9-top{display:none}.d9-bot{display:none}}`}</style>
    </div>
  );
}

const MSGS = (es: boolean): MsgContacto[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [
  { t: E2("Ya estoy en tu calle. ¿Cuál es el portón?", "I'm on your street. Which gate is it?"), mio: false, hora: "6:42 PM" },
  { t: E2("El portón verde, el segundo.", "The green gate, the second one."), mio: true, hora: "6:43 PM" },
  { t: E2("Listo, voy para allá.", "Great, on my way."), mio: false, hora: "6:43 PM" }]; };

function Seguimiento({ es, estado }: { es: boolean; estado: EstadoContacto }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [txt, setTxt] = useState(estado === "chat" ? "" : "");
  const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60", caja = "rounded-[18px] border border-line bg-white";
  return (
    <div className="min-h-dvh bg-paper pb-10">
      <div className="mx-auto flex max-w-[560px] flex-col gap-3 px-4 pt-5">
        <div className="font-display text-[24px] font-extrabold tracking-[-0.03em]">{E2("Tu pedido", "Your order")} · A-2931</div>
        <div className={`${caja} px-4 py-3.5`}>
          <div className={K}>{E2("EN CAMINO", "ON THE WAY")}</div>
          <div className="mt-2 flex items-end justify-between"><div><div className={K}>{E2("LLEGA EN", "ARRIVES IN")}</div><div className="mt-1.5 font-display text-[26px] font-extrabold leading-none tracking-[-0.045em]">8 min</div></div>
            <span className="rounded-lg bg-pro/[.16] px-[9px] py-1.5 font-mono text-[9.5px] font-extrabold tracking-[0.08em] text-pro-ink">{E2("EN CAMINO", "ON THE WAY")}</span></div>
        </div>
        <div className={`${caja} px-4 py-3.5`}>
          <div className={K}>{E2("ENTREGA", "DELIVER TO")}</div>
          <div className="mt-2 text-[13.5px] font-bold">68 E Broad St, Apt 2</div>
          <div className="mt-3 rounded-[14px] bg-paper px-3.5 py-3"><div className={K}>{E2("TU CÓDIGO PARA RECIBIR", "YOUR CODE TO RECEIVE")}</div><div className="mt-1.5 font-mono text-[24px] font-bold tracking-[0.3em]">4 8 2 1</div>
            <div className="mt-1 text-[12px] font-medium leading-[1.45] text-ink/60">{E2("Dáselo al repartidor solo cuando tengas tu pedido en la mano.", "Give it to the driver only once your order is in your hands.")}</div></div>
        </div>
        <div className={`${caja} px-4 py-3.5`}>
          <div className={K}>{E2("TU REPARTIDOR", "YOUR DRIVER")}</div>
          <div className="mt-2 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-full bg-ink text-[13px] font-extrabold text-white">LO</span><div><div className="text-[14px] font-extrabold">Luis O.</div><div className="text-[12px] font-medium text-ink/60">{E2("Moto · independiente de To'Latino", "Motorbike · To'Latino independent")}</div></div></div>
          <div className="mt-3.5"><RepartidorContacto es={es} estado={estado} nombre="Luis" msgs={estado === "chat" ? MSGS(es) : []} borrador={txt} setBorrador={setTxt} pin={estado === "llamando" ? "4172" : undefined}
            frases={[E2("Estoy afuera", "I'm outside"), E2("Toca el timbre", "Ring the bell"), E2("Déjalo en la puerta", "Leave it at the door")]} /></div>
        </div>
        <div className="flex"><Button variant="secondary" icon="chat" block>{E2("Escribir al negocio", "Message the business")}</Button></div>
      </div>
    </div>
  );
}

const FLAGS: FlagAdm[] = [
  { key: "reparto.envios", enabled: false, scope: "all", cities: [], percent: 100, scopable: true, note: "9w-3 · Envíos de los negocios (llevar, recoger, ida y vuelta). Apagado de fábrica; por ciudad.", at: "2026-12-01T15:00:00Z", por: null, duenio: null, segundaEtapa: false },
  { key: "reparto.independientes", enabled: true, scope: "city", cities: ["hazleton"], percent: 100, scopable: true, note: "9w-5 · Alta del repartidor independiente.", at: "2026-12-05T15:00:00Z", por: "Fundador", duenio: null, segundaEtapa: false },
  { key: "reparto.llamada_oculta", enabled: false, scope: "all", cities: [], percent: 100, scopable: true, note: "9w-6 · Llamar con número oculto (Telnyx Voice).", at: "2026-12-01T15:00:00Z", por: null, duenio: null, segundaEtapa: false },
  { key: "reparto.mandao", enabled: false, scope: "all", cities: [], percent: 100, scopable: true, note: "9w-3 · Mandao de persona a persona.", at: "2026-12-01T15:00:00Z", por: null, duenio: null, segundaEtapa: false },
  { key: "compa.activo", enabled: true, scope: "all", cities: [], percent: 100, scopable: false, note: null, at: "2026-11-20T15:00:00Z", por: "Fundador", duenio: { t: { es: "El Compa", en: "El Compa" }, href: "/admin/compa" }, segundaEtapa: false },
  { key: "web.pie_todas", enabled: true, scope: "all", cities: [], percent: 100, scopable: false, note: null, at: "2026-11-20T15:00:00Z", por: null, duenio: { t: { es: "Textos y páginas", en: "Copy and pages" }, href: "/admin/textos" }, segundaEtapa: false },
];
export function Maqueta({ id, es, aviso, rechazos }: { id: string; es: boolean; aviso: Ctx["aviso"]; rechazos: Ctx["rechazos"] }) {
  const p = POR_ID[id];
  if (!p) return <div style={{ padding: 24 }}>?</div>;
  if (p.donde === "admin") return <div className="min-h-dvh bg-paper"><div style={{ maxWidth: 1100, margin: "0 auto", padding: "22px 16px" }}><SistemaFlags flags={FLAGS} ciudades={[{ id: "hazleton", name: "Hazleton", status: "on" }, { id: "allentown", name: "Allentown", status: "on" }]} l={es ? "es" : "en"} editar={false} /></div></div>;
  if (p.donde === "pedido") return <Seguimiento es={es} estado={p.estado as EstadoContacto} />;
  const c: Ctx = { E2: (a, b) => dosIdiomas(es, a, b), es, aviso, rechazos }, B = p.b!(c);
  if (p.donde === "rep") return (
    <div className="min-h-dvh bg-paper pb-[110px]">
      <div className="mx-auto flex max-w-[560px] flex-col gap-3 px-4 pt-5"><PanelBloques bloques={B} h1={24} /></div>
      <div className="fixed inset-x-0 bottom-0 z-40 bg-white/95 backdrop-blur-[14px]">
        <BottomNav items={[{ id: "inicio", label: c.E2("INICIO", "HOME"), icon: "home" }, { id: "pedidos", label: c.E2("PEDIDOS", "ORDERS"), icon: "truck" }, { id: "ganancias", label: c.E2("GANANCIAS", "EARNINGS"), icon: "wallet" }, { id: "perfil", label: c.E2("PERFIL", "PROFILE"), icon: "users" }]} active="perfil" onChange={() => undefined} homeIndicator={false} />
      </div>
    </div>);
  return <Panel es={es} flujo={p.flujo}><PanelBloques bloques={B} h1={24} /></Panel>;
}
