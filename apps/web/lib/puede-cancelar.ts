/* 23 dic (Hogar H-1b) · ¿Enseña ahora esta pantalla su botón de cancelar? Una regla por tipo de operación, sobre lo que ya calculó el servidor. La leen la pantalla
   (para pintar el botón) y la página en el servidor (para que la franja del negocio que se fue diga «cancelarlo» solo si es verdad; FranjaSeFue.tsx). Quien
   cancela de verdad lo vuelve a decidir en su acción. Prueba: pruebas/e2e/negocio-se-fue.cjs. */
import type { ApartadoCliente } from "./apartados";
import type { OrdenVista } from "./boletos";
import type { CitaVista } from "./citas";
import type { EvpVista } from "./evento-privado";
import type { FiestaVista } from "./fiestas-reservas";
import type { InscVista } from "./inscripciones";
import type { MercadoVista } from "./mercado";
import type { NocheVista } from "./noche-reservas";
import type { PedidoVista } from "./pedir";
import type { RsvVista } from "./reservas";
import type { ViajeVista } from "./viajes";
import type { VisVista } from "./visitas-inm";

const VIVO = ["pending", "change_proposed", "confirmed"];

/* La cita confirmada: con el negocio en camino, el carro en el taller o el trámite empezado, no. Pasada la franja, «No llegó» hace lo mismo y ocupa su lugar. */
export const cancelaCitaOk = (c: Pick<CitaVista, "st" | "cancelar" | "pro" | "paso" | "noLlego">) => c.st === "ok" && c.cancelar.puede && !(c.pro && c.paso) && !c.noLlego?.puede;
export const cancelaCita = (c: Pick<CitaVista, "st" | "cancelar" | "pro" | "paso" | "noLlego">) => c.st === "pend" || cancelaCitaOk(c);
export const cancelaPedido = (p: Pick<PedidoVista, "status" | "sinRespuesta" | "encargo">) =>
  p.encargo ? !(p.sinRespuesta || ["declined", "expired", "cancelled"].includes(p.status)) && p.encargo.cancela.puede : p.status === "pending" && !p.sinRespuesta;
export const cancelaMercado = (v: Pick<MercadoVista, "st">) => v.st === "pending";
export const cancelaReserva = (r: Pick<RsvVista, "st">) => r.st === "ok" || r.st === "pend";
export const cancelaInsc = (x: Pick<InscVista, "estado" | "detalle">) => VIVO.includes(x.estado) && x.detalle !== "cancel_req";
export const cancelaNoche = (x: Pick<NocheVista, "status" | "k" | "inN">) => VIVO.includes(x.status) && !(x.k === "lista" && x.inN);
export const cancelaFiesta = (x: Pick<FiestaVista, "status" | "pasada">) => VIVO.includes(x.status) && !(x.status === "confirmed" && x.pasada);
export const cancelaViaje = (x: Pick<ViajeVista, "status" | "detalle">) => VIVO.includes(x.status) && !(x.status === "confirmed" && x.detalle === "camino") && x.detalle !== "recogida";
export const cancelaVisita = (x: Pick<VisVista, "estado">) => VIVO.includes(x.estado);
export const cancelaPrivado = (x: Pick<EvpVista, "status" | "pasada">) => x.status === "pending" || (x.status === "confirmed" && !x.pasada);
/* Los boletos: a tiempo, y con alguno que todavía sea suyo. */
export const cancelaBoletos = (o: Pick<OrdenVista, "estado" | "ventanas" | "boletos">) => o.estado !== "cancelled" && o.ventanas.cancelar && o.boletos.some((b) => b.estado === "valid" && !b.envio);
/* El apartado: un encargo, según su plazo; un plan de pagos, mientras se paga; un envío, hasta que sale. */
export const cancelaApartado = (x: Pick<ApartadoCliente, "st" | "encargo" | "plan" | "ship" | "etapa">) =>
  x.encargo && (x.st === "pending" || x.st === "confirmed") ? x.encargo.cancela.puede
    : x.plan && (x.plan.st === "active" || x.plan.st === "late") ? true
      : x.plan?.st === "paid" && x.st === "confirmed" ? false
        : x.st === "change_proposed" || ((x.st === "pending" || x.st === "confirmed") && !(x.ship && x.etapa === "on_the_way"));
