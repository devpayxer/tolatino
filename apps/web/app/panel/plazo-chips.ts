/* 23 dic (Hogar H-1b) · «Plazo para contestar» de las citas (booking_policies.expires_h, de 1 a 48 h): menos de 24, horas con el local abierto; 24 o más, horas de reloj y al menos `min`
   con el local abierto (plazo_min_abierto_h, Configuración). La cuenta es de la base: plazo_cita, 0596. Lo usan las Citas de Belleza y las de oficios. */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import { PLAZOS_CITA_H } from "@/lib/plazos-cita";

export function plazoChips(E2: (a: string, b: string) => string, valor: number, min: number, set: (n: number) => void, conDeposito = true): Bloque {
  const opciones = [...new Set([...PLAZOS_CITA_H, valor])].sort((a, b) => a - b);
  return { type: "chips", k: E2("PLAZO PARA CONTESTAR UNA CITA", "TIME TO REPLY TO A BOOKING"),
    help: valor >= 24 ? E2(`${valor} H DE RELOJ, Y AL MENOS ${min} H CON EL LOCAL ABIERTO · SI NO CONTESTAS EN ESE TIEMPO, LA SOLICITUD VENCE${conDeposito ? " Y SE SUELTA EL DEPÓSITO" : ""}`, `${valor} CLOCK HOURS, AND AT LEAST ${min} H WHILE OPEN · IF YOU DON’T REPLY IN THAT TIME, THE REQUEST EXPIRES${conDeposito ? " AND THE DEPOSIT IS RELEASED" : ""}`)
      : E2(`HORAS CON EL LOCAL ABIERTO · SI NO CONTESTAS EN ${valor} H, LA SOLICITUD VENCE${conDeposito ? " Y SE SUELTA EL DEPÓSITO" : ""}`, `HOURS WHILE OPEN · IF YOU DON’T REPLY WITHIN ${valor} H, THE REQUEST EXPIRES${conDeposito ? " AND THE DEPOSIT IS RELEASED" : ""}`),
    items: opciones.map((n) => ({ l: `${n} h`, v: valor === n ? "selected" : "filter", onClick: () => set(n) })) };
}
