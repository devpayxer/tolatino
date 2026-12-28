/* C-9 (LM; plan docs/diseno/plan/comida-parte-2.md, T1 a T12) · Camión y ambulante: lo que comparten el servidor y las pantallas. */
type Bi = { es: string; en: string };
export type EstadoParada = "publicada" | "aqui" | "terminada" | "cancelada" | "no_llego";
/* Una parada como se enseña. dia: AAAA-MM-DD; desde, hasta: HH:MM en el reloj de la ciudad. */
export type ParadaVista = { id: string; lugar: string; lat: number; lng: number; dia: string; desde: string; hasta: string; estado: EstadoParada; hoy: boolean; recibe: boolean; llego: string | null; tarde: boolean };
export type HoraParada = { h: string; llena: boolean };
/* Lo que ve quien pidió en una parada. */
export type PedidoCamion = { parada: string; negocio: string; lugar: string; lat: number; lng: number; dia: string; desde: string; hasta: string; hora: string; hoy: boolean; estado: EstadoParada; llego: string | null; seFue: string | null; tarde: boolean; motivo: string | null; devuelto: "cancelada" | "no_llego" | "cambio" | "se_fue" | null /* por qué se le devolvió */; cambio:  { antes: string; lugar: string; hasta: string } | null };
export const CADA_MIN = 15, GRACIA_IRSE_MIN = 30, PREGUNTA_MIN = 30, RESPUESTA_MIN = 10, DIAS_PARADA = 28, LUGAR_MAX = 80, MOTIVO_MAX = 200, CUPO_MAX = 50;

const NEGADO: Record<string, Bi> = {
  camion_apagado: { es: "Este negocio no tiene paradas ahora.", en: "This business has no stops right now." },
  camion_negocio: { es: "Las paradas son para camiones de comida y vendedores ambulantes. Cambia lo que haces en tu página.", en: "Stops are for food trucks and street vendors. Update what you do on your page." },
  camion_permiso: { es: "Tu permiso de comida móvil no está al día para ese día. Sube el nuevo para publicar paradas.", en: "Your mobile food permit isn’t valid for that day. Upload the new one to publish stops." },
  camion_lejos: { es: "Ese lugar está fuera de tu ciudad. Solo se publican paradas en tu ciudad y sus alrededores.", en: "That place is outside your city. Stops can only be published in and around your city." },
  camion_choca: { es: "A esa hora ya tienes otra parada.", en: "You already have another stop at that time." },
  camion_hora: { es: "Esa hora ya no se puede. Elige otra.", en: "That time is no longer available. Pick another." },
  camion_lleno: { es: "Esa hora se llenó. Elige otra.", en: "That time is full. Pick another." },
  camion_cerrada: { es: "Esta parada ya no recibe pedidos. Elige otra.", en: "This stop no longer takes orders. Pick another." },
  camion_movio: { es: "La parada cambió de lugar. Míralo antes de pagar.", en: "The stop moved. Check the new place before you pay." },
  camion_faltan: { es: "Todavía hay pedidos por recoger. Quédate hasta la hora que publicaste, o cancela los que no vas a entregar.", en: "There are still orders to pick up. Stay until the time you published, or cancel the ones you won’t hand over." },
  camion_motivo: { es: "Escribe qué pasó: lo ve quien pidió.", en: "Write what happened: people who ordered will see it." },
  camion_paso: { es: "Esta parada ya cambió. Actualiza la pantalla.", en: "This stop already changed. Refresh the screen." },
};
export const negado = (hint: string | undefined): Bi | null => NEGADO[hint ?? ""] ?? null;
