"use client";
/* 23 dic (ADM-18) · Colas › Cambios sensibles › Fusionar cuentas: las dos cuentas (cuál se va y cuál queda, con teléfono, ciudad, alta y su ficha) y qué se mueve y qué se
   queda. Todo lo cuenta el servidor (lib/admin-colas.ts › caso, con resumenFusion de lib/datos/fusionar.ts); aquí solo se pinta. */
import * as UI from "@tolatino/ui";
import { PanelBloques } from "@tolatino/ui";
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { ComponentType } from "react";
import type { Caso } from "@/lib/admin-colas";
import type { FusionConDinero } from "@/lib/datos/fusion-dinero";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fechaEn } from "@/lib/zona";

type Fusion = NonNullable<NonNullable<Extract<NonNullable<Caso>, { cambio: unknown }>["cambio"]>["fusion"]>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { AdminList } = UI as unknown as Record<"AdminList", ComponentType<any>>;

export function CuentasFusion({ f, en, abrir }: { f: Fusion; en: boolean; abrir: (href: string) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(!en, a, b);
  const alta = (x: string | null, tz: string | null) => (x ? fechaEn(x, !en, tz, { day: "numeric", month: "short", year: "numeric" }) : "");
  return <div data-screen-label="Cambio · las dos cuentas"><AdminList rows={f.cuentas.map((c) => ({
    initials: (c.nombre ?? "?").slice(0, 1), title: c.nombre ?? E2("(sin nombre todavía)", "(no name yet)"),
    sub: [c.queda ? E2("Queda", "Stays") : E2("Se va: ya no podrá entrar", "Goes away: it won’t be able to sign in"), c.tel, c.ciudad, c.alta ? `${E2("alta", "joined")} ${alta(c.alta, c.tz)}` : ""].filter(Boolean).join(" · "),
    chevron: c.ve, onClick: c.ve ? () => abrir(`/admin/usuarios/${c.id}`) : undefined,
  }))} /></div>;
}

export function resumenFusionB(r: NonNullable<Fusion["resumen"]>, en: boolean): Bloque[] {
  const E2 = (a: string, b: string) => dosIdiomas(!en, a, b);
  const kv = (L: { t: { es: string; en: string }; n: number }[]) => L.map((x) => ({ k: (en ? x.t.en : x.t.es).toUpperCase(), v: String(x.n) }));
  return [
    ...(r.frena.length ? [{ type: "group", k: E2("FALTA RESOLVER ANTES DE FUSIONAR", "TO RESOLVE BEFORE MERGING") } satisfies Bloque] : []),
    ...r.frena.map((x) => ({ type: "note", tone: "danger", icon: "warning", t: en ? x.en : x.es }) satisfies Bloque),
    ...(r.frena.length ? [{ type: "note", tone: "ink", icon: "quote", t: r.frena.some((x) => x.es.includes("Dile: «"))
      ? E2("Dile lo que arriba dice «Dile» solo si escribe con la cuenta que se va: así sabes que es suya. Si no, y de todo lo demás, no le digas el motivo; solo: «No se pueden unir ahora; escríbenos».", "Tell them what says “Tell them” above only if they write from the account that goes away: that shows it is theirs. Otherwise, and for anything else, don’t give the reason; just say: “They can’t be merged right now; write to us”.")
      : E2("A la persona no le digas el motivo. Dile solo: «No se pueden unir ahora; escríbenos».", "Don’t tell the person the reason. Just say: “They can’t be merged right now; write to us”.") } satisfies Bloque] : []),
    { type: "group", k: E2("SE MUEVE A LA CUENTA QUE QUEDA", "MOVES TO THE ACCOUNT THAT STAYS") },
    r.mueve.length ? { type: "kv", cols: 2, items: kv(r.mueve) } : { type: "note", tone: "info", t: E2("Nada: esta cuenta no tiene nada que mover.", "Nothing: this account has nothing to move.") },
    { type: "group", k: E2("SE QUEDA EN LA CUENTA QUE SE VA", "STAYS IN THE ACCOUNT THAT GOES AWAY") },
    r.queda.length ? { type: "kv", cols: 2, items: kv(r.queda) } : { type: "note", tone: "info", t: E2("Nada que la persona vaya a echar de menos.", "Nothing the person will miss.") },
  ];
}

/* 24 dic · Las cuentas que ya se fusionaron y dejaron dinero o un reclamo atrás: cuál, a cuál pasó, cuándo y qué falta. Toca una y se abre su ficha. */
export function FusionesConDinero({ L, hay, en, abrir }: { L: FusionConDinero[]; hay: number; en: boolean; abrir: (href: string) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(!en, a, b), sin = E2("(sin nombre)", "(no name)");
  return <div data-screen-label="Fusiones con dinero atrás" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
    <PanelBloques bloques={[{ type: "group", k: E2(`YA FUSIONADAS CON ALGO POR RESOLVER · ${hay}`, `ALREADY MERGED WITH SOMETHING TO RESOLVE · ${hay}`) }]} />
    <AdminList rows={L.map((x) => ({
      initials: (x.nombre ?? "?").slice(0, 1), title: `${x.nombre ?? sin} → ${x.queda ?? sin}`,
      sub: `${fechaEn(x.at, !en, x.tz, { day: "numeric", month: "short", year: "numeric" })} · ${x.faltan.map((f) => (en ? f.en : f.es).split(":")[0]!).join(" · ")}`,
      chevron: true, onClick: () => abrir(`/admin/usuarios/${x.id}`),
    }))} />
    {hay > L.length && <PanelBloques bloques={[{ type: "note", tone: "info", t: E2(`Se ven las ${L.length} más recientes de ${hay}. Al resolverlas salen las demás.`, `Showing the ${L.length} most recent of ${hay}. The rest appear as these are resolved.`) }]} />}
  </div>;
}
