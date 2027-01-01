"use client";
/* APP-NEG-LICENCIA · «¿Puede hacerlo por ley?» (To'Latino Licencia.dc.html, plantilla L18-60, lógica L62-100), portada
   1:1 con tokens. Pública: lo que la licencia permite, lo que no, quién la emitió, el estado real y el enlace al
   registro oficial (del catálogo, nunca del dueño). */
import { alTocar, volverA } from "@/lib/volver-atras";
import { useAncho as useAnchoComun } from "@/app/_ancho/Ancho";
import { useRouter } from "next/navigation";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState, type ComponentType } from "react";
import type { LicFila } from "@/lib/licencias";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { hoyEn } from "@/lib/fecha-local";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Icon = UI.Icon as ComponentType<any>;
const MONO = "'JetBrains Mono',monospace";
const MES = [["ene", "Jan"], ["feb", "Feb"], ["mar", "Mar"], ["abr", "Apr"], ["may", "May"], ["jun", "Jun"], ["jul", "Jul"], ["ago", "Aug"], ["sep", "Sep"], ["oct", "Oct"], ["nov", "Nov"], ["dic", "Dec"]];
/* Una fecha sin hora sale tal cual; un instante, con el día de la ciudad del negocio. */
export const fechaTz = (iso: string | null, es: boolean, tz: string) => { if (!iso) return "—"; const [a, m, d] = (iso.length <= 10 ? iso : hoyEn(tz, new Date(iso))).split("-").map(Number); return es ? `${d} ${MES[m! - 1]![0]} ${a}` : `${MES[m! - 1]![1]} ${d}, ${a}`; };

/* El estado real de una licencia y cómo se dice: lo mismo en la página de siempre y en la del diseño nuevo. */
export function estadoLic(c: LicFila, E2: (a: string, b: string) => string, checked: string) {
  return c.status === "valid" ? { ic: "verified", bg: "var(--tl-action)", fg: "var(--tl-open-text)", ok: `${E2("Verificada por To’Latino", "Verified by To’Latino")} · ${checked}`, l: c.local ? E2("Vigente", "Current") : E2("Activa · sin sanciones", "Active · no sanctions") }
            : c.status === "review" ? { ic: "clock", bg: "var(--tl-pro-ink)", fg: "var(--tl-pro-ink)", ok: E2("Por verificar · To’Latino la revisa en 72 h", "Pending · To’Latino checks it within 72 h"), l: E2("En revisión", "Under review") }
            : c.status === "expired" ? { ic: "warning", bg: "var(--tl-danger)", fg: "var(--tl-danger)", ok: E2("Vencida · To’Latino la revisa", "Expired · To’Latino is checking"), l: c.local ? E2("Vencida", "Expired") : E2("Vencida según el registro", "Expired per the registry") }
            : { ic: "warning", bg: "var(--tl-danger)", fg: "var(--tl-danger)", ok: E2("No se pudo verificar · Pregúntale al negocio", "Could not be verified · Ask the business"), l: c.local ? E2("No se pudo comprobar", "Could not be checked") : E2("No aparece en el registro", "Not found in the registry") };
}
export const noPuede = (cant: string | null, cannot: string, i: number) => [i === 0 ? cant : null, cannot || null].filter(Boolean).map((x) => (/[.!?]$/.test(x!) ? x : `${x}.`)).join(" ");
export type PropsLicencia = { tz: string; l: { id: string; nombre: string; cant: string | null; licencias: LicFila[] }; lang: "es" | "en" };
export const comoLic = (l: PropsLicencia["l"], E2: (a: string, b: string) => string) => [l.licencias.every((c) => c.local) ? E2("Revisamos el número con la autoridad que la dio.", "We check the number with the authority that issued it.") : E2("Al publicar, revisamos el número en el registro oficial que la emite.", "When they list, we check the number in the official registry that issues it."),
            E2("La volvemos a revisar cada 3 meses. Si vence o tiene una sanción, la quitamos de su ficha.", "We check again every 3 months. If it expires or is sanctioned, we take it off their page."),
            E2("Cada persona tiene su propia licencia: mira quién te va a atender.", "Each person has their own license: check who will help you.")];
const LicenciaL = dynamic(() => import("./LicenciaL").then((m) => m.LicenciaL), { loading: () => null }); // solo se baja con cliente.limpio
export function Licencia({ limpio, ...p }: PropsLicencia & { limpio?: boolean }) { return limpio ? <LicenciaL {...p} /> : <LicenciaDeSiempre {...p} />; }

function LicenciaDeSiempre({ l, tz, lang }: PropsLicencia) {
  const es = lang === "es", E2 = (a: string, b: string) => dosIdiomas(es, a, b), fecha = (iso: string | null, x: boolean) => fechaTz(iso, x, tz);
  const router = useRouter();
  const desk = useAnchoComun() >= 1024; // 9c · sin salto al cargar
  const lay = desk ? { max: "760px", pad: "28px 32px 70px", h1: 32 } : { max: "100%", pad: "16px 16px 0", h1: 26 };
  const bizK = l.nombre.toUpperCase(), L = (x: { es: string; en: string } | null) => (x ? x[lang] || x.es : "");
  const k = { font: `700 9.5px ${MONO}`, letterSpacing: ".14em", color: "var(--tl-text-muted)" } as const;
  return (
    <div data-screen-label={`APP-NEG-LICENCIA · ${l.id} · ${desk ? "desktop" : "móvil"}`} style={{ background: "var(--tl-paper)", color: "var(--tl-ink)", font: "500 14px Manrope,sans-serif", minHeight: "100dvh" }}>
      {!desk ? (
        <div style={{ position: "sticky", top: "var(--cab, 0px)", zIndex: 20, padding: "12px 16px", background: "var(--tl-white)", borderBottom: "1px solid rgba(11,14,18,.07)", display: "flex", alignItems: "center", gap: 12 }}>
          <Link href={`/n/${l.id}`} onClick={(e) => alTocar(e, () => volverA(router, `/n/${l.id}`))} role="button" aria-label={E2("Volver", "Back")} style={{ width: 34, height: 34, borderRadius: 11, background: "var(--tl-paper)", display: "grid", placeItems: "center", flex: "none", color: "var(--tl-ink)" }}><Icon name="chevronLeft" size={16} strokeWidth={2} /></Link>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ font: "800 15px/1.2 Sora,sans-serif", letterSpacing: "-.02em" }}>{E2("Licencia", "License")}</div>
            <div style={{ marginTop: 3, font: `600 9px ${MONO}`, letterSpacing: ".06em", color: "var(--tl-text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{bizK}</div>
          </div>
        </div>
      ) : null}
      <div style={{ maxWidth: lay.max, margin: "0 auto", padding: lay.pad, display: "flex", flexDirection: "column", gap: 14 }}>
        {desk ? <Link href={`/n/${l.id}`} onClick={(e) => alTocar(e, () => volverA(router, `/n/${l.id}`))} style={{ display: "inline-flex", alignItems: "center", gap: 6, font: "700 13px Manrope,sans-serif", color: "var(--tl-action)" }}><Icon name="chevronLeft" size={15} strokeWidth={2} />{E2("Volver a la ficha", "Back to the page")}</Link> : null}
        <div>
          <div style={{ font: `700 10px ${MONO}`, letterSpacing: ".16em", color: "rgba(11,14,18,.6)" }}>{bizK}</div>
          <h1 style={{ margin: "6px 0 0", font: `800 ${lay.h1}px/1.08 Sora,sans-serif`, letterSpacing: "-.04em", textWrap: "balance" }}>{E2("¿Puede hacerlo por ley?", "Are they allowed by law?")}</h1>
          <p style={{ margin: "8px 0 0", font: "500 14px/1.55 Manrope,sans-serif", color: "rgba(11,14,18,.65)" }}>{E2("Lo que su licencia le permite, quién la emitió y cómo la verificas tú mismo.", "What their license allows, who issued it and how to check it yourself.")}</p>
        </div>
        <div data-screen-label="Licencia · línea fija" style={{ padding: "16px 18px", borderRadius: 18, background: "var(--tl-ink)", color: "var(--tl-white)", display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ font: "800 17px/1.25 Sora,sans-serif" }}>{E2("Nadie te garantiza un resultado.", "No one can guarantee you a result.")}</div>
          <div style={{ font: "500 13px/1.5 Manrope,sans-serif", color: "rgba(255,255,255,.75)" }}>{E2("Si alguien te promete que aprueban tu caso o que te devuelven más impuestos, desconfía. La licencia dice lo que puede hacer, no cómo va a salir.", "If someone promises your case will be approved or a bigger tax refund, be wary. A license says what they can do, not how it will turn out.")}</div>
        </div>
        {l.licencias.map((c, i) => {
          const st = estadoLic(c, E2, fecha(c.checked, es));
          const no = noPuede(l.cant, L(c.cannot), i);
          const filas: [string, string][] = [[E2("EMITIDA POR", "ISSUED BY"), L(c.issuer)], [E2("NÚMERO", "NUMBER"), c.number ? `${c.label} ${c.number}` : "—"], [E2("ESTADO", "STATUS"), st.l], [E2("PRÓXIMA REVISIÓN", "NEXT CHECK"), c.status === "valid" ? fecha(c.next, es) : "—"]];
          return (
            <div key={c.id} data-screen-label="Licencia · tarjeta" style={{ padding: 16, borderRadius: 18, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.07)", display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ width: 40, height: 40, borderRadius: 13, background: st.bg, display: "grid", placeItems: "center", flex: "none" }}><Icon name={st.ic} size={20} strokeWidth={2.2} color="var(--tl-white)" /></span>
                <div style={{ minWidth: 0 }}><div style={{ font: "800 16px/1.25 Sora,sans-serif" }}>{L(c.title)}</div><div style={{ marginTop: 3, font: `700 9.5px ${MONO}`, letterSpacing: ".1em", color: st.fg }}>{st.ok.toUpperCase()}</div></div>
              </div>
              <div><div style={k}>{E2("LO QUE PUEDE HACER", "WHAT THEY CAN DO")}</div><div style={{ marginTop: 6, font: "500 13.5px/1.55 Manrope,sans-serif" }}>{L(c.can)}</div></div>
              {no ? <div style={{ padding: "12px 14px", borderRadius: 14, background: "rgba(255,176,32,.14)" }}><div style={{ ...k, color: "var(--tl-pro-ink)" }}>{E2("LO QUE NO PUEDE", "WHAT THEY CANNOT DO")}</div><div style={{ marginTop: 6, font: "600 13.5px/1.5 Manrope,sans-serif", color: "var(--tl-ink)" }}>{no}</div></div> : null}
              <div>{filas.map(([a, b]) => <div key={a} style={{ display: "flex", justifyContent: "space-between", gap: 14, padding: "10px 0", borderBottom: "1px solid rgba(11,14,18,.06)" }}><span style={{ font: `700 10px ${MONO}`, letterSpacing: ".1em", color: "var(--tl-text-muted)" }}>{a}</span><span style={{ font: "600 13px/1.4 Manrope,sans-serif", textAlign: "right" }}>{b}</span></div>)}</div>
              <a href={c.url} target="_blank" rel="noopener noreferrer" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "12px 14px", borderRadius: 14, border: "1.5px solid rgba(11,14,18,.14)", color: "var(--tl-ink)", textDecoration: "none" }}>
                <span style={{ minWidth: 0 }}><span style={{ display: "block", font: "700 13.5px Manrope,sans-serif" }}>{c.local ? E2("Busca la autoridad de tu estado", "Find your state’s authority") : E2("Verifícala tú en el registro oficial", "Check it yourself in the official registry")}</span><span style={{ display: "block", marginTop: 3, font: `600 10px ${MONO}`, color: "var(--tl-action)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.site}</span></span>
                <Icon name="chevronRight" size={16} strokeWidth={2} />
              </a>
            </div>
          );
        })}
        <div style={{ marginBottom: 24 }}>
          <div style={k}>{E2("CÓMO LA VERIFICAMOS", "HOW WE VERIFY IT")}</div>
          {comoLic(l, E2).map((t, i) => (
            <div key={i} style={{ display: "flex", gap: 10, marginTop: 10 }}><span style={{ width: 22, height: 22, borderRadius: 99, background: "var(--tl-ink)", color: "var(--tl-white)", display: "grid", placeItems: "center", font: `800 10px ${MONO}`, flex: "none" }}>{i + 1}</span><span style={{ font: "500 13px/1.5 Manrope,sans-serif", color: "rgba(11,14,18,.75)" }}>{t}</span></div>))}
        </div>
      </div>
    </div>
  );
}
