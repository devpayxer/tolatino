"use server";
import { mismoOrigen } from "@/lib/cuenta";
import { ticketDe, type Ticket } from "@/lib/cocina-estaciones";
import { accesoPanel } from "@/lib/panel";

/* Leer el ticket de un pedido. Pide «Hoy y pedidos»; lo demás (atender ahí, el interruptor de la ciudad y lo que no sale nunca) lo decide ticketDe. */
export async function ticketLeer(id: string, numero: string): Promise<Ticket | null> {
  if (!(await mismoOrigen()) || typeof id !== "string") return null;
  const a = await accesoPanel(id, "ord");
  return a ? ticketDe(a.negocio.id, a.yo.id, String(numero ?? "")) : null;
}
