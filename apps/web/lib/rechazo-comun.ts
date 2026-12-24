/* C-4a (K1, regla 8) · Por qué el negocio NO acepta un pedido (Comida y Mercados): lista cerrada, ES/EN, como Uber Eats (motivo obligatorio) y DoorDash Merchant.
   Se guarda la CLAVE en operations.cancel_reason y se traduce al leer (panel, cliente, aviso y Super Admin). «Otro» no lleva texto libre. Las claves son las mismas
   de cancelar un pedido aceptado (pedido-cancelar-comun) donde dicen lo mismo. Sin «server-only»: la hoja del panel arma sus opciones con esto y el servidor valida
   con lo mismo. */
type Bi = { es: string; en: string };
export const MOTIVOS_RECHAZO = ["agotado", "saturado", "cierre", "fuera_zona", "otro"] as const;
export type MotivoRechazo = (typeof MOTIVOS_RECHAZO)[number];
export const MOTIVO_RECHAZO_L: Record<MotivoRechazo, Bi> = {
  agotado: { es: "Se acabó algo", en: "Something ran out" },
  saturado: { es: "Muy ocupados", en: "Too busy" },
  cierre: { es: "Vamos a cerrar", en: "About to close" },
  fuera_zona: { es: "No llegamos a esa dirección", en: "We don’t reach that address" },
  otro: { es: "Otro motivo", en: "Other reason" },
};
/* Los que se pueden elegir: «No llegamos a esa dirección», solo con entrega. */
export const motivosRechazo = (entrega: boolean): MotivoRechazo[] => MOTIVOS_RECHAZO.filter((m) => m !== "fuera_zona" || entrega);
export function leerRechazo(motivo: unknown, entrega: boolean): { ok: true; m: MotivoRechazo } | { ok: false; msg: Bi } {
  return typeof motivo === "string" && (motivosRechazo(entrega) as string[]).includes(motivo) ? { ok: true, m: motivo as MotivoRechazo }
    : { ok: false, msg: { es: "Elige por qué no lo aceptas: el cliente lo ve.", en: "Pick why you’re not accepting it: the client sees it." } };
}
/* null = un pedido de antes, sin motivo guardado. */
export const rechazoTexto = (clave: string | null | undefined): Bi | null => (clave && clave in MOTIVO_RECHAZO_L ? MOTIVO_RECHAZO_L[clave as MotivoRechazo] : null);
/* Para el aviso: « Motivo: muy ocupados.» va delante de lo que pasó con el dinero (dentro de {dinero}: la plantilla no cambia y la app anterior la llena igual). */
export const rechazoAviso = (clave: string | null | undefined): Bi => { const t = rechazoTexto(clave); return t ? { es: ` Motivo: ${t.es}.`, en: ` Reason: ${t.en}.` } : { es: "", en: "" }; };
