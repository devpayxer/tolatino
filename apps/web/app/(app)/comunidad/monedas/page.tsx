import { misMonedas } from "@/lib/monedas";
import { conCuenta } from "../sesion";
import { Monedas } from "./Monedas";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { IconoCliente } from "@tolatino/ui/limpio-iconos";
import { MonedasNuevas } from "../limpio/PuertaMas";

export const dynamic = "force-dynamic";

/* APP-GAM-MONEDAS · tus monedas (prototipo coinsV): el saldo con «Sin valor en dinero», cómo se ganan (las reglas vigentes), los cupones
   de los negocios de la ciudad que ves con su costo, «Canjear» → confirmación → tu código TL-CQ-xxxx con su vencimiento, tus cupones y los
   movimientos. Solo con cuenta (comunidadSoloConCuenta). Todo del servidor. */
export default async function Page() {
  const s = await conCuenta("/comunidad/monedas");
  const d = await misMonedas(s.u.id, s.loc.c.id, null);
  if (await clienteLimpio()) return <MonedasNuevas es={s.es} yo={s.me} d={d} dib={<IconoCliente k="k-monedas" n={96} />} />;
  return <Monedas es={s.es} yo={s.me} d={d} />;
}
