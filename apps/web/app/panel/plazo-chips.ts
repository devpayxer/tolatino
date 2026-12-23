/* 23 dic (Hogar H-1b) · «Plazo para contestar» de las citas (booking_policies.expires_h, de 1 a 48 h): horas con el local abierto. Lo usan las Citas de Belleza y las de oficios. */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import { PLAZOS_CITA_H } from "@/lib/plazos-cita";

export function plazoChips(E2: (a: string, b: string) => string, valor: number, set: (n: number) => void): Bloque {
  const opciones = [...new Set([...PLAZOS_CITA_H, valor])].sort((a, b) => a - b);
  return { type: "chips", k: E2("PLAZO PARA CONTESTAR UNA CITA", "TIME TO REPLY TO A BOOKING"),
    help: E2(`HORAS CON EL LOCAL ABIERTO · SI NO CONTESTAS EN ${valor} H, LA SOLICITUD VENCE Y SE SUELTA EL DEPÓSITO`, `HOURS WHILE OPEN · IF YOU DON’T REPLY WITHIN ${valor} H, THE REQUEST EXPIRES AND THE DEPOSIT IS RELEASED`),
    items: opciones.map((n) => ({ l: `${n} h`, v: valor === n ? "selected" : "filter", onClick: () => set(n) })) };
}
