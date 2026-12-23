/* CA-7a, porción P (P5) · Lo común de las licencias entre el servidor y las pantallas (sin server-only). Por qué no se pudo verificar una: lista cerrada (la del check de
   licenses.biz_reason, 0537) que el equipo elige y el negocio lee en su idioma. La nota libre del equipo (status_reason) es interna y no llega al panel. */
type Bi = { es: string; en: string };
export const LIC_MOTIVO: Record<string, Bi & { boton: Bi }> = {
  no_aparece: { es: "No aparece en el registro oficial.", en: "It does not appear in the official registry.", boton: { es: "No aparece", en: "Not in the registry" } },
  numero: { es: "El número no coincide con el del registro oficial.", en: "The number does not match the official registry.", boton: { es: "El número no coincide", en: "Number doesn’t match" } },
  nombre: { es: "En el registro sale a nombre de otra persona o negocio.", en: "The registry shows it under another person or business.", boton: { es: "Está a otro nombre", en: "Under another name" } },
  otro_estado: { es: "Es de otro estado: aquí hace falta la del estado que te la pide.", en: "It is from another state: you need the one from the state that requires it.", boton: { es: "Es de otro estado", en: "From another state" } },
  vencida: { es: "El registro oficial dice que ya venció.", en: "The official registry says it has expired.", boton: { es: "Ya venció", en: "Expired" } },
};
/* Con cuántos días de margen se puede avisar «ya la renové» de una licencia vigente (sus servicios no dejan de salir mientras se revisa). */
export const RENUEVA_DIAS = 60;
/* ¿Es un día que existe (AAAA-MM-DD)? «02/30/2027» no llega a la base. */
export const diaReal = (iso: string | null): iso is string => { if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false; const d = new Date(`${iso}T12:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso; };
