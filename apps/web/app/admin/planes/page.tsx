import { requerir } from "@/lib/admin";
import { datosPlanes, ingresos, type TabPlan } from "@/lib/admin-planes";
import { procesar } from "@/lib/suscripcion";
import { Planes } from "../Planes";

/* ADM-PLAN · Planes y suscripciones (Planes, Suscripciones, Comisiones, Ingresos, Impuestos, Márgenes). */
const EST = new Set(["trial", "active", "canceling", "past_due", "courtesy", "ended"]);
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("plan", "ver");
  const sp = await searchParams, tab = (sp.tab === "subs" || sp.tab === "fees" || sp.tab === "ing" || sp.tab === "tax" || sp.tab === "mar" || (sp.tab === "conv" && s.puede("tx", "ver")) ? sp.tab : "res") as TabPlan, est = EST.has(sp.est ?? "") ? sp.est! : null;
  await procesar().catch(() => undefined);
  const [d, ing, imp, clases, fuera] = await Promise.all([datosPlanes(s, tab, est), tab === "ing" ? ingresos(s) : Promise.resolve(null),
    tab === "tax" ? import("@/lib/admin-impuestos").then((m) => m.reglasImpuesto(s)) : Promise.resolve(null),
    tab === "tax" ? import("@/lib/admin-impuestos").then((m) => m.reglasPorClase(s)) : Promise.resolve(null), tab === "tax" ? import("@/lib/admin-impuestos").then((m) => m.negociosSinTasa(s)) : Promise.resolve([])]);
  // BO · Márgenes por ciudad (la ciudad elegida o la primera del rol).
  const mar = tab === "mar" ? await (await import("@/lib/margenes")).margenesParaEditar(s, /^[a-z0-9-]{2,40}$/.test(sp.ciudad ?? "") ? sp.ciudad! : null) : null;
  // 9k · Ingresos con la conciliación diaria (14 días, las diferencias del día elegido) y las alertas del dinero abiertas.
  // KG + JP, pieza 6a · «Por convertir»: el informe en seco, solo para quien ve cobros (planesPorConvertir lo vuelve a exigir). No escribe nada.
  const ver = sp.ver === "todos" ? "todos" as const : "revision" as const, conv = tab === "conv" ? await (await import("@/lib/plan-convertir")).planesPorConvertir(s, ver, sp.desde ?? null) : null;
  let conc = null;
  if (tab === "ing") {
    const C = await import("@/lib/conciliacion"), A = await import("@/lib/dinero-alertas");
    const dias = await C.diasConciliacion(14);
    const dia = /^\d{4}-\d{2}-\d{2}$/.test(sp.dia ?? "") ? sp.dia! : dias.find((x) => x.sinDueno > 0)?.dia ?? dias.find((x) => x.diferencias > 0)?.dia ?? null;
    const [difs, alertas] = await Promise.all([dia ? C.diferenciasDelDia(s, dia, /^\d{1,18}$/.test(sp.antes ?? "") ? sp.antes! : null) : Promise.resolve({ filas: [], sigue: null }), A.alertasDinero(s, sp.alertas !== "todas", /^\d{1,18}$/.test(sp.aantes ?? "") ? sp.aantes! : null, 30, await (await import("@/lib/config")).valor("evt_devolucion_alerta_dias"))]);
    conc = { dias, dia, difs, alertas, todas: sp.alertas === "todas" };
  }
  return <Planes quien={tab === "tax" ? await (await import("@/lib/fogon-equipo")).impuestoQuien() : []} d={d} ing={ing} imp={imp} clases={clases} fuera={fuera} todas={s.ciudadesRol.length === 0} conc={conc} mar={mar} conv={s.puede("tx", "ver") ? { d: conv, ver } : null} tab={tab} est={est} editar={s.puede("plan", "editar")} porConfirmar={tab === "fees" ? await (await import("@/lib/mayoristas-admin")).cuantosPorConfirmar(s) : 0} aprobar={s.puede("plan", "aprobar")} exportar={s.puede("tx", "exportar")} dinero={s.puede("tx", "aprobar")} />;
}
