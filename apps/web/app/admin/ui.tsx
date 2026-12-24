"use client";
/* Piezas cliente del Super Admin, compuestas con el sistema de diseño (patrones 2aj–2aq). */
import { AvisoBusqueda } from "@/app/_buscar/AvisoBusqueda";
import { verAviso } from "@/lib/ver-aviso";
import { refrescar } from "@/lib/nativo/senal";
import { useAncho as useAnchoComun } from "@/app/_ancho/Ancho";
import * as UI from "@tolatino/ui";
import { usePathname, useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import type { Resultado } from "./acciones";
import { conRedAdm } from "@/lib/con-red";
import { tomarSiguiente } from "./acciones-colas";
import { elegirCiudad } from "./acciones";
import { tec } from "@/lib/tec";
import { hojaEt, IdiomaAdmin, useE2, type LangAdmin } from "./idioma-admin";
import { dosIdiomas } from "@/lib/dos-idiomas";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Icono = UI.Icon as ComponentType<any>;

type N = "AdminBar" | "AdminNav" | "AdminNote" | "AdminRow" | "AdminList" | "KpiRow" | "AuditLog" | "PermMatrix" | "ReasonConfirm" | "Tag" | "Button";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const A = UI as unknown as Record<N, ComponentType<any>>;

// 9c · sin salto al cargar: el ancho arranca con la estimación del servidor (app/_ancho/Ancho.tsx).
function useDesk() {
  return useAnchoComun() >= 1024;
}

export type ItemNav = { key: string; label: string; icon: string; href: string | null; fase?: string };
export type GrupoNav = { label: string; items: ItemNav[] };

export function Shell({ yo, grupos, casos, ciudades = [], vista = null, lang = "es", children }: { yo: { nombre: string; rol: string; iniciales: string }; grupos: GrupoNav[]; casos: { n: number; late: boolean; tomar: boolean }; ciudades?: { id: string; nombre: string }[]; vista?: string | null; lang?: LangAdmin; children: ReactNode }) {
  const E2 = (es: string, en: string) => dosIdiomas(!(lang === "en"), es, en);
  const desk = useDesk();
  const router = useRouter();
  const ruta = usePathname();
  const navGroups = grupos.map((g) => ({
    label: g.label,
    items: g.items.map((i) => ({
      label: i.label,
      icon: i.icon,
      on: i.href ? (i.href === "/admin" ? ruta === "/admin" : ruta.startsWith(i.href)) : false,
      lock: !i.href,
      dim: !i.href,
      count: i.key === "colas" && casos.n ? casos.n : undefined,
      late: i.key === "colas" && casos.late,
      onClick: () => router.push(i.href ?? `/admin/pendiente/${i.key}`),
    })),
  }));
  // 9n-3 · ⌘K (o Ctrl K) abre el buscador global desde cualquier pantalla.
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); router.push("/admin/buscar"); } };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [router]);
  // 9n-3 · El selector de ciudad filtra TODAS las secciones (lib/admin.ts: `cities` de la vista). En escritorio: Todas + una por ciudad; en el teléfono no caben
  // cinco segmentos: «Todas» y la ciudad elegida (tocarla pasa a la siguiente).
  const elegir = (id: string | null) => void elegirCiudad(id).then(() => refrescar(router));
  const siguiente = () => { const i = ciudades.findIndex((c) => c.id === vista); elegir(ciudades[(i + 1) % ciudades.length]?.id ?? null); };
  const todas = E2("Todas", "All");
  const segmentos = ciudades.length < 2 ? [{ label: todas, on: true }]
    : desk ? [{ label: todas, on: !vista, onClick: () => elegir(null) }, ...ciudades.map((c) => ({ label: c.nombre, on: vista === c.id, onClick: () => elegir(c.id) }))]
    : [{ label: todas, on: !vista, onClick: () => elegir(null) }, { label: vista ? ciudades.find((c) => c.id === vista)?.nombre ?? E2("Ciudad", "City") : E2("Ciudad…", "City…"), on: !!vista, onClick: siguiente }];
  return (
    <IdiomaAdmin lang={lang}>
    <div className="min-h-dvh bg-paper">
      <div className="sticky top-0 z-30">
        <A.AdminBar
          lang={lang === "en" ? "EN" : "ES"}
          desk={desk}
          assetBase="/assets/"
          onHome={() => router.push("/admin")}
          searchPlaceholder={E2("Buscar negocio, usuario, # de operación…", "Search business, user, order #…")}
          onSearch={() => router.push("/admin/buscar")}
          onBell={() => router.push("/admin/colas")}
          cities={segmentos}
          count={casos.n}
          me={{ name: yo.nombre, role: yo.rol, initials: yo.iniciales }}
          onMe={() => router.push("/cuenta")}
        />
      </div>
      <div className="mx-auto flex w-full max-w-[1440px] gap-6 px-4 pb-16 pt-4 lg:px-6">
        {desk && (
          <aside className="sticky top-[76px] h-[calc(100dvh-92px)] w-[232px] flex-none overflow-y-auto">
            <A.AdminNav groups={navGroups} takeNextLabel={E2("Tomar siguiente", "Take next")} onTakeNext={casos.tomar ? () => void tomarSiguiente().then((r) => { if (r.ok && r.caso) router.push(`/admin/colas?caso=${r.caso}`); else router.push("/admin/colas?f=sin"); }) : undefined} />
          </aside>
        )}
        <main className="flex min-w-0 flex-1 flex-col gap-5 pb-[84px] lg:pb-0"><AvisoBusqueda en={lang === "en"} />{children}</main>
      </div>
      {!desk && (
        /* Barra inferior del teléfono (Super Admin.dc.html SA:251-262): Inicio · Colas · Negocios · Usuarios.
           Transacciones llega en la Fase 2. */
        <nav style={{ position: "fixed", insetInline: 0, bottom: 0, zIndex: 40, background: "rgba(247,246,243,.96)", backdropFilter: "blur(14px)", borderTop: "1px solid rgba(11,14,18,.08)", padding: "8px 8px 14px", display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))" }}>
          {([["/admin", "home", E2("Inicio", "Home")], ["/admin/colas", "bell", E2("Colas", "Queues")], ["/admin/negocios", "store", E2("Negocios", "Businesses")], ["/admin/usuarios", "users", E2("Usuarios", "Users")]] as const).map(([href, icon, l]) => {
            const on = href === "/admin" ? ruta === "/admin" : ruta.startsWith(href);
            return (
              <div key={href} role="link" onClick={() => router.push(href)} {...tec(() => router.push(href))} style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "6px 0", cursor: "pointer", color: on ? "var(--tl-ink)" : "rgba(11,14,18,.6)" }}>
                <Icono name={icon} size={21} color={on ? "var(--tl-ink)" : "rgba(11,14,18,.6)"} />
                <span style={{ font: "700 10.5px Manrope,sans-serif" }}>{l}</span>
                {href === "/admin/colas" && casos.n ? <span style={{ position: "absolute", top: 1, left: "calc(50% + 6px)", minWidth: 17, height: 17, padding: "0 4px", boxSizing: "border-box", borderRadius: 99, background: casos.late ? "var(--tl-danger)" : "var(--tl-action)", color: "var(--tl-white)", display: "grid", placeItems: "center", font: "800 9px 'JetBrains Mono',monospace" }}>{casos.n}</span> : null}
              </div>);
          })}
        </nav>
      )}
    </div>
    </IdiomaAdmin>
  );
}

export function Titulo({ eyebrow, titulo, sub }: { eyebrow: string; titulo: string; sub?: string }) {
  return (
    <header className="flex flex-col gap-1">
      <span className="font-mono text-[10px] font-extrabold uppercase tracking-[0.12em] text-text-muted">{eyebrow}</span>
      <h1 className="font-display text-[24px] font-extrabold leading-[1.08] tracking-[-0.04em]">{titulo}</h1>
      {sub && <p className="max-w-[640px] text-[13.5px] leading-[1.6] text-text-2">{sub}</p>}
    </header>
  );
}

/* Lista de secciones para el móvil (plan §6: en móvil el admin es una lista de secciones). */
export function SeccionesMovil({ grupos }: { grupos: GrupoNav[] }) {
  const desk = useDesk();
  const router = useRouter();
  if (desk) return null;
  return (
    <div className="flex flex-col gap-4">
      {grupos.map((g) => (
        <A.AdminList
          key={g.label}
          label={g.label.toUpperCase()}
          rows={g.items.map((i) => ({
            key: i.key,
            icon: i.icon,
            title: i.label,
            sub: i.href ? undefined : `Se construye en la ${i.fase}`,
            opacity: i.href ? 1 : 0.6,
            chevron: true,
            onClick: () => router.push(i.href ?? `/admin/pendiente/${i.key}`),
          }))}
        />
      ))}
    </div>
  );
}

/* Acción sobre un tercero: siempre con motivo (patrón 2ao). Envía un server action con campos ocultos. */
export function ConMotivo({
  accion, campos, boton, titulo, sub, plantillas = [], peligro, cta: ctaDado,
}: {
  accion: (p: Resultado | null, f: FormData) => Promise<Resultado>;
  campos: Record<string, string>;
  boton: string;
  titulo: string;
  sub?: string;
  plantillas?: string[];
  peligro?: boolean;
  cta?: string;
}) {
  const { E2 } = useE2();
  const cta = ctaDado ?? E2("Confirmar", "Confirm");
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [estado, enviar, pendiente] = useActionState((p: Resultado | null, f: FormData) => conRedAdm(() => accion(p, f), E2("", "x") === "x"), null);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) { setAbierto(false); setMotivo(""); }
  }, [estado]);
  if (!abierto)
    return (
      <div className="flex flex-col gap-1">
        <div className="flex">
          <A.Button size="sm" variant={peligro ? "danger" : "secondary"} onClick={() => setAbierto(true)}>{boton}</A.Button>
        </div>
        {estado?.mensaje && <span className={`text-[12px] font-semibold ${estado.ok ? "text-open-text" : "text-danger"}`}>{estado.mensaje}</span>}
      </div>
    );
  return (
    <form ref={formRef} action={enviar} className="rounded-card border border-line bg-white">
      {Object.entries(campos).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <input type="hidden" name="motivo" value={motivo} />
      <A.ReasonConfirm
        {...hojaEt(E2)}
        desk={false}
        title={titulo}
        sub={sub}
        templates={plantillas.map((t) => ({ label: t, on: motivo === t, onClick: () => setMotivo(t) }))}
        reason={motivo}
        onReason={(e: { target: { value: string } } | string) => setMotivo(typeof e === "string" ? e : e.target.value)}
        cta={pendiente ? E2("Guardando…", "Saving…") : cta}
        danger={peligro}
        disabled={!motivo.trim() || pendiente}
        onConfirm={() => { if (motivo.trim() && !pendiente) formRef.current?.requestSubmit(); }}
        onBack={() => setAbierto(false)}
      />
      {estado && !estado.ok && <p role="alert" ref={verAviso} className="px-4 pb-3 text-[12.5px] font-semibold text-danger">{estado.mensaje}</p>}
    </form>
  );
}

export function Matriz({ roles, secciones, acciones, permisos, puedeEditar, accion }: {
  roles: { key: string; name: string }[];
  secciones: { key: string; name: string }[];
  acciones: string[];
  permisos: Record<string, boolean>;
  puedeEditar: boolean;
  accion: (p: Resultado | null, f: FormData) => Promise<Resultado>;
}) {
  const [rol, setRol] = useState(roles[1]?.key ?? "admin");
  const [sel, setSel] = useState<{ section: string; action: string } | null>(null);
  const { E2 } = useE2();
  // ADM-35 · Las acciones de la matriz son una lista cerrada: se nombran aquí en los dos idiomas (la clave es la de la base).
  const VERBOS: Record<string, string> = { ver: E2("Ver", "View"), editar: E2("Editar", "Edit"), aprobar: E2("Aprobar", "Approve"), retirar: E2("Retirar", "Retire"), exportar: E2("Exportar", "Export") };
  const verbo = (a: string) => VERBOS[a] ?? a, seccionDe = (k: string) => secciones.find((s) => s.key === k)?.name ?? k, rolDe = (k: string) => roles.find((r) => r.key === k)?.name ?? k;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5">
        {roles.map((r) => (
          <button key={r.key} type="button" onClick={() => { setRol(r.key); setSel(null); }}
            className={`h-9 rounded-pill px-3.5 text-[12.5px] font-bold ${rol === r.key ? "bg-ink text-white" : "border border-line-strong bg-white text-ink"}`}>
            {r.name}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto rounded-card border border-line bg-white">
        <A.PermMatrix
          columns={`minmax(150px,1.6fr) repeat(${acciones.length}, minmax(64px,1fr))`}
          head={acciones.map((a) => verbo(a).toUpperCase())}
          rows={secciones.map((s) => ({
            label: s.name,
            cells: acciones.map((a) => ({
              on: !!permisos[`${rol}:${s.key}:${a}`],
              onClick: puedeEditar ? () => setSel({ section: s.key, action: a }) : undefined,
            })),
          }))}
        />
      </div>
      {sel && (
        <ConMotivo
          key={`${rol}${sel.section}${sel.action}`}
          accion={accion}
          campos={{ rol, seccion: sel.section, accion: sel.action }}
          boton={E2("Cambiar este permiso", "Change this permission")}
          titulo={permisos[`${rol}:${sel.section}:${sel.action}`] ? E2(`Quitar «${verbo(sel.action)}» en ${seccionDe(sel.section)}`, `Remove “${verbo(sel.action)}” in ${seccionDe(sel.section)}`) : E2(`Dar «${verbo(sel.action)}» en ${seccionDe(sel.section)}`, `Grant “${verbo(sel.action)}” in ${seccionDe(sel.section)}`)}
          sub={E2(`Rol: ${rolDe(rol)}. Queda en la auditoría.`, `Role: ${rolDe(rol)}. It goes in the audit log.`)}
          plantillas={[E2("Ajuste de responsabilidades del rol", "Change to the role’s responsibilities"), E2("Corrección de un permiso mal puesto", "Fixing a permission set by mistake")]}
        />
      )}
    </div>
  );
}
