import { NextResponse, type NextRequest } from "next/server";
import { tx } from "@/lib/db";
import { ponerAcceso } from "@/lib/acceso-db";
import { pasarela } from "@/lib/pagos/pasarela";
import { accesoPanel } from "@/lib/panel";
import { yo } from "@/lib/cuenta";
import { simularAltaSilla } from "@/lib/sillas";

/* Simulador del sandbox: «completar el alta en Stripe». Solo existe fuera de producción y solo para una cuenta simulada (9 dic, modo por cuenta: también con
   la clave de PRUEBA de Stripe en el llavero, la cuenta acct_sim_ de un negocio de ejemplo sigue en el simulador); solo el dueño de esa cuenta simulada la
   completa. Deja la cuenta habilitada con un banco de prueba y vuelve al panel. */
export async function GET(req: NextRequest) {
  const cuenta = req.nextUrl.searchParams.get("cuenta") ?? "", volver = req.nextUrl.searchParams.get("volver") ?? "";
  if (!cuenta.startsWith("acct_sim_") || pasarela.modoDe(cuenta) !== "simulador") return new NextResponse("No disponible", { status: 404 });
  // La cuenta propia de una silla rentada (3d): solo el barbero de esa silla la completa.
  if (cuenta.startsWith("acct_sim_m-")) {
    const u = await yo();
    if (!u) return new NextResponse("Sin acceso", { status: 403 });
    const a = await simularAltaSilla(u.id, cuenta);
    return a ? new NextResponse(null, { status: 303, headers: { location: a } }) : new NextResponse("Enlace no válido", { status: 400 });
  }
  // 9w-2 · La cuenta de pagos de un repartidor independiente: solo esa persona la completa.
  if (cuenta.startsWith("acct_sim_drv-")) {
    const u = await yo();
    if (!u) return new NextResponse("Sin acceso", { status: 403 });
    const a = await (await import("@/lib/repartidor-dinero")).simAltaRepartidor(u.id, cuenta);
    return a ? new NextResponse(null, { status: 303, headers: { location: a } }) : new NextResponse("Enlace no válido", { status: 400 });
  }
  // El negocio sale del panel al que vuelve, no del nombre de la cuenta (la del segundo dueño lleva otra clave); abajo se exige que la cuenta sea la de ESE negocio.
  const m = /^\/panel\/([a-z0-9-]{1,80})\/cobros\?vuelta=1$/.exec(volver);
  if (!m || !/^acct_sim_[a-z0-9-]{1,100}$/.test(cuenta)) return new NextResponse("Enlace no válido", { status: 400 });
  const a = await accesoPanel(m[1]!, "pay");
  if (!a || a.kind !== "owner") return new NextResponse("Sin acceso", { status: 403 }); // JT · la cuenta del banco, solo el dueño
  // 9n · La cuenta habilitada y su auditoría, en la misma transacción (guardián auditoriaEnLaTransaccion).
  const u = await tx(async (c) => {
    await ponerAcceso(c, { negocio: a.negocio.id });
    const u = await c.query(`update stripe_accounts set status = 'enabled', charges_enabled = true, payouts_enabled = true, requirements = '[]'::jsonb, bank_last4 = '6789', updated_at = now()
                             where business_id = $1 and stripe_account_id = $2 and simulated and not charges_enabled returning business_id`, [a.negocio.id, cuenta]);
    if (u.rowCount) await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, 'cobros.activos', 'business', $2, $3, '{"modo":"simulador"}'::jsonb)`, [a.yo.id, a.negocio.id, a.negocio.city_id]);
    return u;
  });
  if (u.rowCount) await (await import("@/lib/avisos")).avisarNegocio(a.negocio.id, "biz_stripe_on", {}, { href: `/panel/${a.negocio.id}/cobros` });
  return new NextResponse(null, { status: 303, headers: { location: volver } }); // relativa: sirve detrás del proxy
}
