/* 24 dic (S-113) · Lo que contesta la base cuando algo se le quiere poner a una cuenta que ya se unió con otra (cuenta_unida_no_recibe, 0714), en palabras para quien lo pidió. */
export const esCuentaUnida = (e: unknown): boolean => !!e && typeof e === "object" && (e as { hint?: unknown }).hint === "cuenta_unida";
export const CUENTA_UNIDA = {
  equipo: { es: "Esa cuenta se unió con otra: hazlo en la que quedó. No se guardó nada.", en: "That account was merged into another: do it on the one that stayed. Nothing was saved." },
  panel: { es: "Esa cuenta ya no está en uso. Quita la solicitud e invita a la persona a su teléfono de ahora.", en: "That account is no longer in use. Decline the request and invite the person at their current phone number." },
  suya: { es: "Esta cuenta ya no está en uso. Sal y entra con tu teléfono de ahora.", en: "This account is no longer in use. Sign out and sign in with your current phone number." },
} as const;
