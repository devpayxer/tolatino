import { AdminNote, KpiRow } from "@tolatino/ui";
import { requerir } from "@/lib/admin";
import { db } from "@/lib/db";
import { gruposNav } from "@/lib/admin-nav";
import { ciudadViva } from "@/lib/admin-analitica";
import { idioma } from "@/lib/idioma";
import { Auditoria } from "./sistema/Auditoria";
import {SeccionesMovil, Titulo } from "./ui";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { ENTORNO } from "@/lib/entorno";

/* ADM-HOME · Inicio. Números reales de la base; sin datos de ejemplo. */
export default async function Inicio({ searchParams }: { searchParams: Promise<{ sin?: string }> }) {
  const { sin } = await searchParams;
  const s = await requerir("home");
  const r = await db().query<{ usuarios: number; nuevos: number; abiertas: number; proximas: number; equipo: number; acciones: number }>(
    `select (select count(*)::int from users where status <> 'deleted') as usuarios,
            (select count(*)::int from users where created_at > now() - interval '7 days') as nuevos,
            (select count(*)::int from cities where status = 'on') as abiertas,
            (select count(*)::int from cities where status in ('soon', 'beta')) as proximas,
            (select count(*)::int from staff_members where status = 'active') as equipo,
            (select count(*)::int from audit_entries where at > now() - interval '24 hours') as acciones`,
  );
  const k = r.rows[0]!;
  const grupos = await gruposNav((x) => s.puede(x, "ver"));
  // 6j · Alerta «evento con sobreventa» (admin-dashboard L74): la vista evt_sobreventa; con los checks de la base no debería salir nunca.
  const sv = s.puede("evt", "ver") ? await (await import("@/lib/evt-admin")).sobreventa(s) : [];
  // 7c · Alerta del tope de El Compa (decisión F): al pasar compa_alerta_pct y al llegar al tope.
  const cg = s.puede("compa", "ver") ? await (await import("@/lib/compa/tope")).gastoDelMes() : null;
  const cAl = cg && (cg.topeEn || cg.pct >= 100) ? "tope" : cg && cg.pct >= cg.alertaPct ? "aviso" : null;
  const usd = (c: number) => "$" + (c / 100).toFixed(2);
  // 9g · «Ciudad viva» (pantallas-iniciales.md §2, ADM-HOME): por ciudad abierta o por abrir, de la base de análisis; con analit:ver.
  const [lang, vivas] = await Promise.all([idioma(), s.puede("analit", "ver") ? ciudadViva(s) : Promise.resolve([])]);
  const E2 = (a: string, b: string) => dosIdiomas(!(lang === "en"), a, b);
  // 9k · «El dinero no cuadra» (el guardián del dinero): diferencias de la conciliación de los últimos 14 días que nadie tomó.
  // 9i · La lista de espera de las ciudades que vienen (9h → 9i: va aquí con su OK sobre la captura nueva) y el cierre de una ciudad que espera a otra persona.
  const ce = s.puede("ciud", "ver") ? await (await import("@/lib/ciudades/admin")).esperaInicio(s) : null;
  const dn = s.puede("tx", "ver") ? (await db().query<{ dias: number; n: number; c: string }>(
    `select count(*) filter (where x.sin_dueno > 0)::int as dias, coalesce(sum(x.sin_dueno), 0)::int as n, coalesce(sum(x.diferencia_cents) filter (where x.sin_dueno > 0), 0)::text as c
       from generate_series((now() at time zone 'UTC')::date - 14, (now() at time zone 'UTC')::date - 1, interval '1 day') g, conciliacion_del_dia(g::date) x`)).rows[0] : null;
  // (Revisión de Fable de 4481db6, 3) · Un martes retenido por una devolución de boletos fallida que nadie resuelve en evt_devolucion_alerta_dias (Configuración › Eventos).
  const rd = s.puede("tx", "ver") ? await (await import("@/lib/evt-liquidacion")).retenidasPorDevolucion(s) : null;
  const ra = s.puede("tx", "ver") ? await (await import("@/lib/evt-liquidacion")).retenidasDeAntes(s) : null; // S-72 · lo que vendió un dueño anterior y su cuenta no recibe
  return (
    <>
      <Titulo eyebrow={E2("SUPER ADMIN · INICIO", "SUPER ADMIN · HOME")} titulo={E2(`Hola, ${s.first_name}`, `Hi, ${s.first_name}`)} sub={ENTORNO === "produccion" ? E2("Todo lo de aquí sale de la base real.", "Everything here comes from the live database.") : E2("Todo lo de aquí sale de la base real del servidor de pruebas.", "Everything here comes from the real database of the test server.")} />
      {sin && <AdminNote tone="warn">{E2(`Tu rol no tiene permiso para eso (${sin.replace(":", " · ")}). Si lo necesitas, pídeselo a un Admin.`, `Your role does not have permission for that (${sin.replace(":", " · ")}). If you need it, ask an Admin.`)}</AdminNote>}
      {cg && cAl ? <AdminNote tone={cAl === "tope" ? "bad" : "warn"} icon="warning">{cAl === "tope"
        ? E2(`EL COMPA LLEGÓ AL TOPE · ${usd(cg.gastado)} de ${usd(cg.tope)} este mes. Contesta con reglas fijas y ofrece «Con una persona». Sube el tope en El Compa · IA si hace falta.`, `EL COMPA HIT THE CAP · ${usd(cg.gastado)} of ${usd(cg.tope)} this month. It answers with fixed rules and offers “With a person”. Raise the cap in El Compa · AI if needed.`)
        : E2(`EL COMPA VA EN EL ${cg.pct} % DEL TOPE · ${usd(cg.gastado)} de ${usd(cg.tope)} este mes. Míralo en El Compa · IA.`, `EL COMPA IS AT ${cg.pct} % OF THE CAP · ${usd(cg.gastado)} of ${usd(cg.tope)} this month. See it in El Compa · AI.`)}</AdminNote> : null}
      {dn && dn.n > 0 ? <AdminNote tone="bad" icon="warning">{E2(`EL DINERO NO CUADRA · ${dn.n} diferencia${dn.n === 1 ? "" : "s"} sin dueño en ${dn.dias} día${dn.dias === 1 ? "" : "s"} (${usd(Math.abs(Number(dn.c)))}). Tómalas en Planes › Ingresos › Conciliación.`, `THE MONEY DOES NOT ADD UP · ${dn.n} unowned difference${dn.n === 1 ? "" : "s"} in ${dn.dias} day${dn.dias === 1 ? "" : "s"} (${usd(Math.abs(Number(dn.c)))}). Take them in Plans › Income › Reconciliation.`)}</AdminNote> : null}
      {ra && ra.n > 0 ? <AdminNote tone="warn" icon="warning">{E2(`PAGO DE UN DUEÑO ANTERIOR DETENIDO · ${ra.n} fecha${ra.n === 1 ? "" : "s"} de eventos con boletos que vendió un dueño anterior, sin pagar hace más de ${ra.dias} días porque su cuenta no recibe pagos. Esa persona ya no entra al panel: escríbele. Están en Eventos › Liquidaciones › Retenidas.`, `PREVIOUS OWNER’S PAYOUT STUCK · ${ra.n} event date${ra.n === 1 ? "" : "s"} with tickets a previous owner sold, unpaid for more than ${ra.dias} days because their account can’t receive payouts. They no longer have the dashboard: write to them. See Events › Settlements › Held.`)}</AdminNote> : null}
      {rd && rd.n > 0 ? <AdminNote tone="bad" icon="warning">{E2(`PAGO RETENIDO POR UNA DEVOLUCIÓN · ${rd.n} fecha${rd.n === 1 ? "" : "s"} con el pago del organizador retenido hace más de ${rd.dias} días por una devolución de boletos fallida sin resolver. Resuélvela en Planes › Ingresos › Alertas (Devolver otra vez o Devuelta por fuera).`, `PAYOUT HELD BY A REFUND · ${rd.n} date${rd.n === 1 ? "" : "s"} with the organizer’s payout held for more than ${rd.dias} days by an unresolved failed ticket refund. Resolve it in Plans › Revenue › Alerts (Refund again or Refunded outside).`)}</AdminNote> : null}
      {ce && ce.cierres ? <AdminNote tone="warn" icon="warning">{E2(`CIERRE DE CIUDAD POR APROBAR · ${ce.cierres}. Lo aprueba otra persona del equipo en Ciudades.`, `CITY CLOSE PENDING · ${ce.cierres}. Another team member approves it in Cities.`)}</AdminNote> : null}
      {sv.length ? <AdminNote tone="bad" icon="warning">{E2(`EVENTO CON SOBREVENTA · ${sv.slice(0, 3).map((x) => `${x.titulo.es} · ${x.dia}: ${x.vivos} vivos de ${x.cantidad}`).join(" · ")}. Míralo en Eventos y boletos.`, `OVERSOLD EVENT · ${sv.slice(0, 3).map((x) => `${x.titulo.es} · ${x.dia}: ${x.vivos} live of ${x.cantidad}`).join(" · ")}. See it in Events & tickets.`)}</AdminNote> : null}
      <KpiRow
        columns="repeat(auto-fill, minmax(min(100%, 160px), 1fr))"
        items={[
          { label: E2("USUARIOS", "USERS"), value: String(k.usuarios), sub: E2(`${k.nuevos} nuevos en 7 días`, `${k.nuevos} new in 7 days`), dark: true },
          { label: E2("CIUDADES", "CITIES"), value: E2(`${k.abiertas} abiertas`, `${k.abiertas} open`), sub: E2(`${k.proximas} próximamente`, `${k.proximas} coming soon`) },
          ...(ce ? [{ label: E2("LISTA DE ESPERA", "WAITLIST"), value: ce.total.toLocaleString("en-US"), sub: ce.ciudades.filter((c) => c.n).map((c) => `${c.name} ${c.n}`).join(" · ") || E2("nadie esperando", "no one waiting") }] : []),
          { label: E2("EQUIPO", "TEAM"), value: String(k.equipo), sub: E2("personas activas", "active people") },
          { label: E2("ACCIONES 24 H", "ACTIONS 24 H"), value: String(k.acciones), sub: E2("en la auditoría", "in the audit log") },
        ]}
      />
      <SeccionesMovil grupos={grupos} />
      {s.puede("sys", "ver") && <Auditoria limite={8} titulo={E2("ÚLTIMAS ACCIONES DEL EQUIPO", "LATEST TEAM ACTIONS")} />}
      {vivas.length ? (
        <section className="flex flex-col gap-2.5" data-ciudad-viva>
          <span className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-text-muted">{E2("CIUDAD VIVA", "LIVING CITY")}</span>
          {vivas.map((c) => (
            <div key={c.id} className="flex flex-col gap-1.5">
              <span className="text-[13px] font-bold">{c.ciudad}{c.status === "on" ? "" : c.status === "beta" ? E2(" · beta (solo invitados)", " · beta (invited only)") : E2(" · próximamente", " · coming soon")}</span>
              <KpiRow columns="repeat(auto-fill, minmax(min(100%, 160px), 1fr))" items={[
                { label: E2("SEMILLAS RECLAMADAS", "SEEDS CLAIMED"), value: c.semillas ? `${Math.round((c.reclamadas / c.semillas) * 100)} %` : "—", sub: E2(`${c.reclamadas} de ${c.semillas}`, `${c.reclamadas} of ${c.semillas}`), dark: c.status === "on" },
                { label: E2("PUBLICACIONES · DÍA", "POSTS · DAY"), value: (Math.round((c.posts7 / 7) * 10) / 10).toString(), sub: E2(`${c.posts7} en 7 días`, `${c.posts7} in 7 days`) },
                { label: E2("RECOMENDACIONES", "RECOMMENDATIONS"), value: String(c.recs30), sub: E2("de vecinos en 30 días", "by neighbors in 30 days") },
                { label: E2("VECINOS ACTIVOS", "ACTIVE NEIGHBORS"), value: String(c.activos7), sub: E2("en 7 días", "in 7 days") },
              ]} />
            </div>))}
        </section>) : null}
    </>
  );
}

/* dinero fijo: super admin (cifras de contabilidad del equipo, siempre con dos decimales) */
