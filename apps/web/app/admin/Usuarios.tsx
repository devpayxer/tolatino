"use client";
/* ADM-USR · lista (Super Admin.dc.html secUsr / usrList): buscar por nombre, teléfono, correo o id; QUIÉN, ESTADO,
   «Más filtros» y ORDENAR. Tabla densa en escritorio, filas en el teléfono, paginador. Los filtros viven en la URL; el
   servidor filtra. Rango, compras, reportes recibidos y Wallet llegan con sus módulos. */
import { direccionDe } from "@/app/_buscar/ir";
import * as UI from "@tolatino/ui";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import type { FiltrosUsr } from "@/lib/admin-usuarios";
import { Toast, useAncho, useToast } from "./Colas";
import { useAhora } from "@/lib/ahora";

import { tec } from "@/lib/tec";
import { useE2 } from "./idioma-admin";

type EF = (es: string, en: string) => string;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A = UI as unknown as Record<"DenseTable" | "AdminList" | "Pager" | "Icon", ComponentType<any>>;
type Fila = { id: string; nombre: string | null; phone: string; photo: string | null; zona: string | null; ciudad: string | null; estado: string; dueno: boolean; staff: string | null; creado: string; visto: string | null;
  rango: number; pedidos: number; citas: number; reportes: number; promo: boolean; posts: number; resenas: number };
export const EST_USR = (E2: EF): Record<string, string> => ({
  adv: E2("ADVERTIDO", "WARNED"), mute: E2("SILENCIADO", "MUTED"), susp: E2("SUSPENDIDO", "SUSPENDED"), ban: E2("BANEADO", "BANNED"),
  del: E2("BORRADO", "DELETED")
});
export const haceUsr = (iso: string | null, ahora: number, en = false) => {
  if (!iso) return en ? "never" : "nunca";
  const m = (ahora - new Date(iso).getTime()) / 60_000;
  if (en) return m < 5 ? "now" : m < 60 ? `${Math.floor(m)} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : m < 43200 ? `${Math.floor(m / 1440)} d ago` : new Date(iso).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" });
  return m < 5 ? "ahora" : m < 60 ? `hace ${Math.floor(m)} min` : m < 1440 ? `hace ${Math.floor(m / 60)} h` : m < 43200 ? `hace ${Math.floor(m / 1440)} d` : new Date(iso).toLocaleDateString("es-US", { day: "numeric", month: "short", year: "numeric" });
};

export function Usuarios({ filas, total, cab, f, porPagina }: { filas: Fila[]; total: number; cab: { n: number; duenos: number; sanc: number }; f: FiltrosUsr; porPagina: number }) {
  const ahora = useAhora(); // 9b-1 · «hace N min»: el mismo ahora en el servidor y en la hidratación (lib/ahora.tsx)
  const router = useRouter(), path = usePathname(), sp = useSearchParams();
  const { E2 } = useE2(), en = E2("", "x") === "x", EST = EST_USR(E2);
  const w = useAncho(), desk = w >= 1024;
  const [q, setQ] = useState(f.q), [mas, setMas] = useState(f.mas.length > 0), [toast, setToast] = useToast();
  useEffect(() => setQ(f.q), [f.q]); // ADM-14 · la caja sigue a la búsqueda de la dirección (volver atrás)
  const ir = async (p: Record<string, string | null>) => { const u = new URLSearchParams(sp.toString()); if ("q" in p) u.delete("b"); for (const [k, v] of Object.entries(p)) { if (v) u.set(k, v); else u.delete(k); } if (!("pag" in p)) u.delete("pag"); const h = await direccionDe(path, u, "q", () => setToast(E2("Sin conexión: no se pudo buscar.", "No connection: could not search."))); if (h) router.push(h); };
  const toggle = (k: "quien" | "est" | "mas", v: string) => { const l = f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v]; ir({ [k]: l.join(",") || null }); };
  const chips = (k: "quien" | "est" | "mas", label: string, items: [string, string][]): Bloque => ({ type: "chips", k: label, items: items.map(([v, l]) => ({ l, v: f[k].includes(v) ? "selected" : "filter", onClick: () => toggle(k, v) })) });
  const hayFiltro = !!(f.q || f.quien.length || f.est.length || f.mas.length || f.rk || f.orden !== "last");
  const nombre = (r: Fila) => r.nombre ?? E2("(sin nombre todavía)", "(no name yet)");
  const lugar = (r: Fila) => [r.zona, r.ciudad].filter(Boolean).join(" · ") || E2("Sin ciudad", "No city");
  const tag = (r: Fila): [string, string] => r.estado !== "ok" ? [EST[r.estado] ?? r.estado.toUpperCase(), "danger"] : r.staff ? [r.staff.toUpperCase(), "ink"] : r.dueno ? [E2("DUEÑO", "OWNER"), "action"] : [E2("ACTIVO", "ACTIVE"), "neutral"];
  const bloques: Bloque[] = [{ type: "head", eye: E2("TODAS LAS CUENTAS", "ALL ACCOUNTS"), t: E2("Usuarios", "Users"), s: E2(`${cab.n} ${cab.n === 1 ? "vecino" : "vecinos"} con cuenta · ${cab.duenos} ${cab.duenos === 1 ? "dueño" : "dueños"} · ${cab.sanc} con sanción`, `${cab.n} ${cab.n === 1 ? "neighbor" : "neighbors"} with an account · ${cab.duenos} ${cab.duenos === 1 ? "owner" : "owners"} · ${cab.sanc} with a sanction`), h1: desk ? 26 : 22 }];
  const despues: (Bloque | null)[] = [
    chips("quien", E2("QUIÉN", "WHO"), [["own", E2("Dueños de negocio", "Business owners")], ["promo", E2("Promotores", "Promoters")], ["cli", E2("Solo clientes", "Customers only")]]),
    chips("est", E2("ESTADO", "STATUS"), [["ok", E2("Activo", "Active")], ["adv", E2("Advertido", "Warned")], ["mute", E2("Silenciado", "Muted")], ["susp", E2("Suspendido", "Suspended")], ["ban", E2("Baneado", "Banned")], ["del", E2("Borrado", "Deleted")]]),
    mas ? chips("mas", E2("ACTIVIDAD", "ACTIVITY"), [["new", E2("Nuevos 30 d", "New 30 d")], ["act7", E2("Activos 7 d", "Active 7 d")], ["inact", E2("Sin entrar 30 d+", "Inactive 30 d+")], ["mdev", E2("Varios dispositivos", "Multiple devices")], ["noemail", E2("Sin correo", "No email")], ["rep", E2("Con reportes", "With reports")]]) : null,
    mas ? { type: "chips", k: E2("RANGO EN LA COMUNIDAD", "COMMUNITY RANK"), items: ([["", E2("Cualquiera", "Any")], ["4", E2("4 o más", "4 or more")], ["7", E2("7 o más", "7 or more")], ["9", E2("9 o más", "9 or more")]] as [string, string][]).map(([v, l]) => ({ l, v: String(f.rk ?? "") === v ? "selected" : "filter", onClick: () => ir({ rk: v || null }) })) } : null,
    { type: "chips", k: E2("ORDENAR", "SORT"), items: ([["last", E2("Última vez", "Last seen")], ["new", E2("Más nuevos", "Newest")], ["ped", E2("Más compras", "Most purchases")], ["rep", E2("Más reportes", "Most reports")], ["rk", E2("Rango", "Rank")]] as const).map(([v, l]) => ({ l, v: f.orden === v ? "selected" : "filter", onClick: () => ir({ orden: v === "last" ? null : v }) })) },
    { type: "acts", items: [
      { l: mas ? E2("Menos filtros", "Fewer filters") : `${E2("Más filtros", "More filters")}${f.mas.length ? ` (${f.mas.length})` : ""}`, icon: "grid", onClick: () => setMas(!mas) },
      ...(hayFiltro ? [{ l: E2("Quitar filtros", "Clear filters"), icon: "close", onClick: () => router.push(path) }] : []),
    ] },
  ];
  const a = total ? (f.pag - 1) * porPagina + 1 : 0, b = Math.min(total, f.pag * porPagina);
  const pager = { label: `${a}–${b} · ${total}`, hasPrev: f.pag > 1, hasNext: b < total, onPrev: () => ir({ pag: String(f.pag - 1) }), onNext: () => ir({ pag: String(f.pag + 1) }) };
  const abrir = (id: string) => router.push(`/admin/usuarios/${id}`);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Toast t={toast} desk={desk} />
      <PanelBloques bloques={bloques} h1={desk ? 26 : 22} />
      <form onSubmit={(e) => { e.preventDefault(); ir({ q: q.trim() || null }); }} style={{ position: "relative" }}>
        <span style={{ position: "absolute", left: 15, top: 14.5, display: "grid" }}><A.Icon name="search" size={17} color="rgba(11,14,18,.6)" /></span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={E2("Nombre, teléfono, correo o id", "Name, phone, email or id")} aria-label={E2("Buscar usuario", "Search user")}
          style={{ width: "100%", height: 46, boxSizing: "border-box", padding: "0 40px 0 42px", borderRadius: 14, border: "1.5px solid rgba(11,14,18,.14)", background: "var(--tl-white)", font: "600 14.5px Manrope,sans-serif", outline: "none" }} />
        {q ? <span role="button" aria-label={E2("Borrar", "Clear")} onClick={() => { setQ(""); ir({ q: null }); }} {...tec(() => { setQ(""); ir({ q: null }); })} style={{ position: "absolute", right: 12, top: 13, cursor: "pointer", display: "grid" }}><A.Icon name="close" size={18} color="rgba(11,14,18,.6)" /></span> : null}
      </form>
      <PanelBloques bloques={despues} />
      {!filas.length ? (
        <PanelBloques bloques={[{ type: "empty", icon: "users", t: E2("Nadie con esos filtros", "No one matches those filters"), s: E2("Quita un filtro o busca por teléfono.", "Remove a filter or search by phone.") }]} />
      ) : desk ? (
        <A.DenseTable columns="minmax(0,2fr) minmax(0,1.1fr) 60px minmax(0,1.4fr) 90px 110px"
          head={[{ label: E2("USUARIO", "USER") }, { label: E2("ZONA", "AREA") }, { label: E2("RANGO", "RANK") }, { label: E2("ACTIVIDAD", "ACTIVITY") }, { label: E2("ÚLTIMA VEZ", "LAST SEEN") }, { label: E2("ESTADO", "STATUS") }]}
          rows={filas.map((r) => {
            const [t, tone] = tag(r);
            return {
              opacity: r.estado === "ban" || r.estado === "del" ? 0.55 : 1, onClick: () => abrir(r.id),
              cells: [
                { image: r.photo ?? undefined, initials: r.photo ? undefined : nombre(r).slice(0, 1), text: nombre(r), bold: true, sub: r.phone },
                { text: lugar(r) },
                { text: String(r.rango) },
                { text: E2(`${r.pedidos} ${r.pedidos === 1 ? "pedido" : "pedidos"} · ${r.citas} ${r.citas === 1 ? "cita" : "citas"}`, `${r.pedidos} ${r.pedidos === 1 ? "order" : "orders"} · ${r.citas} ${r.citas === 1 ? "booking" : "bookings"}`),
                  sub: E2(`${r.resenas} ${r.resenas === 1 ? "reseña" : "reseñas"} · ${r.posts} posts${r.reportes ? ` · ${r.reportes} ${r.reportes === 1 ? "reporte" : "reportes"}` : ""}`, `${r.resenas} ${r.resenas === 1 ? "review" : "reviews"} · ${r.posts} posts${r.reportes ? ` · ${r.reportes} ${r.reportes === 1 ? "report" : "reports"}` : ""}`) },
                { text: haceUsr(r.visto, ahora, en) },
                { tag: t, tone },
              ],
            };
          })}
          page={pager} />
      ) : (
        <>
          <A.AdminList rows={filas.map((r) => ({
            image: r.photo ?? undefined, initials: r.photo ? undefined : nombre(r).slice(0, 1), title: nombre(r), sub: E2(`${lugar(r)}${r.dueno ? " · dueño" : ""}${r.promo ? " · promotor" : ""} · rango ${r.rango} · ${r.pedidos + r.citas} ${r.pedidos + r.citas === 1 ? "compra" : "compras"}`, `${lugar(r)}${r.dueno ? " · owner" : ""}${r.promo ? " · promoter" : ""} · rank ${r.rango} · ${r.pedidos + r.citas} ${r.pedidos + r.citas === 1 ? "purchase" : "purchases"}`),
            tag: r.estado !== "ok" ? EST[r.estado] : undefined, tone: "danger", chevron: true, onClick: () => abrir(r.id),
          }))} />
          <A.Pager {...pager} />
        </>
      )}
    </div>
  );
}
