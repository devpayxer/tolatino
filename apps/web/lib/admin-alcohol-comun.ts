/* 9al-7 (BQ; plan docs/diseno/plan/alcohol.md §7.2) · Lo que el Super Admin y el panel comparten del alcohol, sin servidor: los motivos de cada caso de la
   cola «alc» (0444 › alcohol_casos), los motivos con los que el equipo pausa (alcohol_bloqueos.motive) y los verbos del historial (auditoría) en los dos
   idiomas. El servidor guarda solo la clave; la pantalla pone el texto. */
type Bi = { es: string; en: string };

/* Las categorías que venden alcohol por la app (Comida y Mercados). Noche (botellas) queda fuera: decisión F5. La MISMA lista para el panel (pantallas y
   acciones) y para el Super Admin (la pestaña Alcohol de Negocio 360). */
export const CATS_ALCOHOL: readonly string[] = ["NEG-FOOD", "NEG-MERC"];
export const vendeAlcohol = (cat: string | null | undefined) => !!cat && CATS_ALCOHOL.includes(cat);

/* Por qué el sistema abrió el caso (alcohol_casos.kind). */
export const CASO_ALC: Record<string, Bi> = {
  menor_reintenta: { es: "Declaró menos de 21 y volvió a declarar", en: "Stated under 21 and stated again" },
  id_menor: { es: "La identificación en la mano era de menos de 21", en: "The ID in hand showed under 21" },
  id_tomado: { es: "No se entregó: la persona estaba tomada", en: "Not handed over: the person was intoxicated" },
  id_repetido: { es: "Tres pedidos sin una revisión de identificación en regla en 90 días", en: "Three orders without a passing ID check in 90 days" },
};
/* La misma lista en español para la lista de casos del servidor (lib/admin-colas.ts). */
export const ALC_CASO: Record<string, string> = Object.fromEntries(Object.entries(CASO_ALC).map(([k, v]) => [k, v.es]));

/* Los motivos de cada pausa (alcohol_bloqueos.motive): el texto lo pone la pantalla; la base guarda la clave. */
export const MOTIVO_PAUSA_NEG: Record<string, Bi> = {
  queja: { es: "Queja de un cliente", en: "Customer complaint" },
  revision_licencia: { es: "Revisión en curso de la licencia", en: "License under review" },
  plcb: { es: "Pedido del PLCB", en: "PLCB request" },
};
export const MOTIVO_PAUSA_ART: Record<string, Bi> = {
  etiqueta: { es: "El contenido no coincide con la etiqueta", en: "Content does not match the label" },
  queja: { es: "Queja de un cliente", en: "Customer complaint" },
  retirado: { es: "Producto retirado", en: "Product recalled" },
};
export const MOTIVO_CUENTA: Record<string, Bi> = {
  devoluciones: { es: "Devoluciones repetidas por falta de identificación", en: "Repeated returns for no ID" },
  menor: { es: "Declaró 21 o más siendo menor", en: "Declared 21+ while under 21" },
  para_menor: { es: "Pidió para un menor", en: "Ordered for a minor" },
  orden_legal: { es: "Orden legal (sin apelación)", en: "Legal order (no appeal)" },
};
export const MOTIVO_REANUDAR: Record<string, Bi> = {
  revisado: { es: "Se revisó y se resolvió", en: "Reviewed and resolved" },
  error: { es: "Se pausó por error", en: "Paused by mistake" },
  apelacion: { es: "La apelación se aceptó", en: "The appeal was accepted" },
};
export const MOTIVO_RECHAZO_LIC: Bi[] = [
  { es: "No aparece en el registro del PLCB", en: "Not in the PLCB registry" },
  { es: "El documento no se lee", en: "The document is unreadable" },
  { es: "Está vencida", en: "It is expired" },
  { es: "El nombre no coincide con el negocio", en: "The name does not match the business" },
];
export const MOTIVO_REVOCAR_LIC: Bi[] = [
  { es: "El PLCB la canceló", en: "The PLCB cancelled it" },
  { es: "Se verificó por error", en: "Verified by mistake" },
  { es: "El negocio cambió de dueño", en: "The business changed owner" },
];

/* Verbos del historial (auditoría) de lo que toca al alcohol, para Negocio 360 y Usuario 360. */
export const VERBO_ALC = (E2: (es: string, en: string) => string): Record<string, string> => ({
  "panel.licencia_alcohol_enviar": E2("envió la licencia de licor de", "sent the liquor license of"),
  "panel.licencia_alcohol_renovar": E2("envió la renovación de la licencia de licor de", "sent the liquor license renewal of"),
  "licencia_alcohol.proponer": E2("verificó (paso 1 de 2) la licencia de licor de", "verified (step 1 of 2) the liquor license of"),
  "licencia_alcohol.cancelar": E2("canceló el paso 1 de la licencia de licor de", "cancelled step 1 of the liquor license of"),
  "alcohol.propuesta_cancelar": E2("canceló una propuesta de alcohol", "cancelled an alcohol proposal"),
  "licencia_alcohol.verificar": E2("confirmó (paso 2 de 2) la licencia de licor de", "confirmed (step 2 of 2) the liquor license of"),
  "licencia_alcohol.renovar": E2("confirmó la renovación de la licencia de licor de", "confirmed the liquor license renewal of"),
  "licencia_alcohol.rechazar": E2("no pudo verificar la licencia de licor de", "could not verify the liquor license of"),
  "licencia_alcohol.revocar": E2("revocó la licencia de licor de", "revoked the liquor license of"),
  "alcohol.negocio.pausar": E2("pausó el alcohol de", "paused the alcohol of"),
  "alcohol.negocio.reanudar": E2("reanudó el alcohol de", "resumed the alcohol of"),
  "alcohol.articulo.pausar": E2("pausó un artículo con alcohol de", "paused an alcohol item of"),
  "alcohol.articulo.reanudar": E2("reanudó un artículo con alcohol de", "resumed an alcohol item of"),
  "panel.alcohol_articulo": E2("clasificó un artículo con alcohol de", "classified an alcohol item of"),
  "panel.alcohol_revision": E2("revisó una identificación en el mostrador de", "checked an ID at the counter of"),
  "alcohol.cuenta.quitar": E2("le quitó el alcohol a", "removed alcohol from"),
  "alcohol.cuenta.devolver": E2("le devolvió el alcohol a", "gave alcohol back to"),
  "alcohol.caso.cerrar": E2("cerró un caso de alcohol de", "closed an alcohol case of"),
  "alcohol.regla_proponer": E2("propuso una versión nueva de una regla de alcohol", "proposed a new version of an alcohol rule"),
  "alcohol.regla_version": E2("confirmó una versión nueva de una regla de alcohol", "confirmed a new version of an alcohol rule"),
  "alcohol.zona_proponer": E2("propuso un cambio en las direcciones sin alcohol", "proposed a change to the no-alcohol addresses"),
  "alcohol.zona_agregar": E2("agregó una dirección sin alcohol", "added a no-alcohol address"),
  "alcohol.zona_retirar": E2("retiró una dirección sin alcohol", "removed a no-alcohol address"),
});

/* El resultado de una revisión de identificación (alcohol_id_checks.result), corto, para listas (lib/alcohol-id.ts es solo del servidor). */
export const RESULTADO_ID_CORTO: Record<string, Bi> = {
  ok: { es: "En regla", en: "Passed" }, sin_id: { es: "Sin identificación", en: "No ID" }, menor: { es: "Menor de 21", en: "Under 21" },
  id_vencida: { es: "Identificación vencida", en: "Expired ID" }, no_coincide: { es: "No coincide", en: "Does not match" }, tomado: { es: "Tomado", en: "Intoxicated" },
  se_nego: { es: "No la mostró", en: "Would not show it" }, no_esta: { es: "No estaba", en: "Not there" },
};
export const TIPO_ID_NOMBRE: Record<string, Bi> = {
  licencia: { es: "Licencia de conducir", en: "Driver's license" }, id_estatal: { es: "Identificación del estado", en: "State ID" },
  pasaporte: { es: "Pasaporte", en: "Passport" }, militar: { es: "Identificación militar", en: "Military ID" }, otro: { es: "Otra identificación oficial con foto", en: "Other government photo ID" },
};
/* MM/DD/AAAA (como se teclea) ↔ AAAA-MM-DD (como se guarda). */
export const fechaTecleada = (v: string) => { const d = v.replace(/\D/g, "").slice(0, 8); return d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; };
export const fechaIso = (v: string): string | null => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v.trim()); return m ? `${m[3]}-${m[1]}-${m[2]}` : null; };
export const fechaDeIso = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v.slice(5, 7)}/${v.slice(8, 10)}/${v.slice(0, 4)}` : "");
