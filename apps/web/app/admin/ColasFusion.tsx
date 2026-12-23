"use client";
/* 23 dic (ADM-18) · Colas › Cambios sensibles › Fusionar cuentas: las dos cuentas (cuál se va y cuál queda, con teléfono, ciudad, alta y su ficha) y qué se mueve y qué se
   queda. Todo lo cuenta el servidor (lib/admin-colas.ts › caso, con resumenFusion de lib/datos/fusionar.ts); aquí solo se pinta. */
import * as UI from "@tolatino/ui";
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { ComponentType } from "react";
import type { Caso } from "@/lib/admin-colas";
import { dosIdiomas } from "@/lib/dos-idiomas";

type Fusion = NonNullable<NonNullable<Extract<NonNullable<Caso>, { cambio: unknown }>["cambio"]>["fusion"]>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { AdminList } = UI as unknown as Record<"AdminList", ComponentType<any>>;

export function CuentasFusion({ f, en, abrir }: { f: Fusion; en: boolean; abrir: (href: string) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(!en, a, b);
  const alta = (x: string | null) => (x ? new Date(x).toLocaleDateString(en ? "en-US" : "es-US", { day: "numeric", month: "short", year: "numeric", timeZone: "America/New_York" }) : "");
  return <div data-screen-label="Cambio · las dos cuentas"><AdminList rows={f.cuentas.map((c) => ({
    initials: (c.nombre ?? "?").slice(0, 1), title: c.nombre ?? E2("(sin nombre todavía)", "(no name yet)"),
    sub: [c.queda ? E2("Queda", "Stays") : E2("Se va: ya no podrá entrar", "Goes away: it won’t be able to sign in"), c.tel, c.ciudad, c.alta ? `${E2("alta", "joined")} ${alta(c.alta)}` : ""].filter(Boolean).join(" · "),
    chevron: c.ve, onClick: c.ve ? () => abrir(`/admin/usuarios/${c.id}`) : undefined,
  }))} /></div>;
}

export function resumenFusionB(r: NonNullable<Fusion["resumen"]>, en: boolean): Bloque[] {
  const E2 = (a: string, b: string) => dosIdiomas(!en, a, b);
  const kv = (L: { t: { es: string; en: string }; n: number }[]) => L.map((x) => ({ k: (en ? x.t.en : x.t.es).toUpperCase(), v: String(x.n) }));
  return [
    ...(r.frena ? [{ type: "note", tone: "danger", icon: "warning", t: en ? r.frena.en : r.frena.es } satisfies Bloque] : []),
    { type: "group", k: E2("SE MUEVE A LA CUENTA QUE QUEDA", "MOVES TO THE ACCOUNT THAT STAYS") },
    r.mueve.length ? { type: "kv", cols: 2, items: kv(r.mueve) } : { type: "note", tone: "info", t: E2("Nada: esta cuenta no tiene nada que mover.", "Nothing: this account has nothing to move.") },
    { type: "group", k: E2("SE QUEDA EN LA CUENTA QUE SE VA", "STAYS IN THE ACCOUNT THAT GOES AWAY") },
    r.queda.length ? { type: "kv", cols: 2, items: kv(r.queda) } : { type: "note", tone: "info", t: E2("Nada que la persona vaya a echar de menos.", "Nothing the person will miss.") },
  ];
}
