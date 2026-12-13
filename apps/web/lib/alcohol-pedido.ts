import "server-only";
import { qAcceso } from "./acceso-db";
import type { FaseAlcohol } from "./alcohol-pantallas";

/* 9al-8 (decisión BQ; CA F2; plan docs/diseno/plan/alcohol.md §4.3, §4.4, §7.3) · Lo que «Tu pedido» (comida y mercado) dice del alcohol de ESE pedido. Solo
   LECTURA, solo de la persona del pedido (RLS: acceso «usuario»), sin dinero ni decisión: el estado lo escribieron lib/alcohol-entrega.ts (la vuelta y el
   cierre como devuelto) y la base. Sin alcohol, null y la pantalla es la de siempre.
   fase: «camino»  (a domicilio, en curso: «ten tu identificación»), «recoger» (para recoger, en curso), «vuelta» (no se entregó el alcohol y vuelve a la
   tienda: el repartidor ya avisó), «devuelto» (cerrado como devuelto: el alcohol volvió; lo demás se cobró) o «entregado» (cerrado con la identificación en
   regla). devuelto = lo que vuelve al cliente por el alcohol, en centavos (0 en efectivo: nunca se le cobró). */
export type AlcoholDelPedido = { fase: FaseAlcohol | "recoger" | "entregado"; modo: "pickup" | "delivery"; conTarjeta: boolean; devuelto: number };
const NUM = /^(M-)?\d{1,12}$/;

export async function alcoholDelPedido(userId: string, numero: string): Promise<AlcoholDelPedido | null> {
  if (typeof numero !== "string" || !NUM.test(numero)) return null;
  const o = (await qAcceso<{ id: string; status: string; detail: string | null; mode: string | null; pay: string | null; vuelta: boolean }>({ usuario: userId },
    `select o.id::text, o.status, o.status_detail as detail, o.mode, o.pay_mode as pay,
            exists (select 1 from operation_events e where e.operation_id = o.id and e.kind = 'alc_vuelta') as vuelta
       from operations o where o.number = $2 and o.user_id = $1::uuid and o.kind in ('order', 'market_order') and o.alcohol`, [userId, numero])).rows[0];
  if (!o) return null;
  const modo = o.mode === "delivery" ? "delivery" : "pickup", conTarjeta = o.pay === "app";
  if (o.status === "done" && o.detail === "devuelto") {
    const devuelto = conTarjeta ? await (await import("./alcohol-entrega")).alcoholDevuelto(o.id).catch(() => 0) : 0;
    return { fase: "devuelto", modo, conTarjeta, devuelto };
  }
  if (o.status === "done") return { fase: "entregado", modo, conTarjeta, devuelto: 0 };
  if (o.status !== "confirmed" && o.status !== "pending") return null;
  return { fase: o.vuelta ? "vuelta" : modo === "delivery" ? "camino" : "recoger", modo, conTarjeta, devuelto: 0 };
}
