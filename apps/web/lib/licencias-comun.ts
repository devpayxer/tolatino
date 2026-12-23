/* CA-7a, porción P (P5) · Lo común de las licencias entre el servidor y las pantallas (sin server-only). Por qué no se pudo verificar una: lista cerrada (la del check de
   licenses.biz_reason, 0537) que el equipo elige y el negocio lee en su idioma. La nota libre del equipo (status_reason) es interna y no llega al panel. */
type Bi = { es: string; en: string };
/* 23 dic · Lo que miró quien verifica (número, quién la dio, estado y tipo). La pantalla lo devuelve al dar por buena una licencia: si no es lo que hay, no se verifica. */
export const VISTO_LIC_SQL = (l: string) => `md5(concat_ws('|', ${l}.kind, coalesce(${l}.number, '-'), coalesce(${l}.issued_by, '-'), coalesce(${l}.state, '-')))`;
export const LIC_CAMBIO: Bi = { es: "El negocio cambió esta licencia mientras la mirabas. Vuelve a abrirla y compruébala otra vez.", en: "The business changed this license while you were looking at it. Open it again and check it again." };
export const LIC_MOTIVO: Record<string, Bi & { boton: Bi }> = {
  no_aparece: { es: "No aparece en el registro oficial.", en: "It does not appear in the official registry.", boton: { es: "No aparece", en: "Not in the registry" } },
  numero: { es: "El número no coincide con el del registro oficial.", en: "The number does not match the official registry.", boton: { es: "El número no coincide", en: "Number doesn’t match" } },
  nombre: { es: "En el registro sale a nombre de otra persona o negocio.", en: "The registry shows it under another person or business.", boton: { es: "Está a otro nombre", en: "Under another name" } },
  otro_estado: { es: "Es de otro estado: aquí hace falta la del estado que te la pide.", en: "It is from another state: you need the one from the state that requires it.", boton: { es: "Es de otro estado", en: "From another state" } },
  vencida: { es: "El registro oficial dice que ya venció.", en: "The official registry says it has expired.", boton: { es: "Ya venció", en: "Expired" } },
};
/* Permisos de comida (0690) · La que da una autoridad local (license_kinds.local_issuer) no está en un registro único: el equipo la comprueba con quien la dio y el motivo lo dice así. */
const MOTIVO_LOCAL: Record<string, Bi> = {
  no_aparece: { es: "Quien la dio no la encontró.", en: "The issuer could not find it." },
  numero: { es: "El número no coincide con el que tiene quien la dio.", en: "The number does not match the issuer’s records." },
  nombre: { es: "Está a nombre de otra persona o negocio.", en: "It is under another person or business." },
  vencida: { es: "Quien la dio dice que ya venció.", en: "The issuer says it has expired." },
};
export const motivoLic = (razon: string, local: boolean): Bi | null => { const m = LIC_MOTIVO[razon], x = (local ? MOTIVO_LOCAL[razon] : undefined) ?? m; return m && x ? { es: x.es, en: x.en } : null; };
/* Quién la dio, como lo escribe el negocio: una línea de 3 a 80 letras, sin caracteres de control ni invisibles. Nulo = no sirve. La base vuelve a exigir el largo (0690). */
export const QUIEN_MAX = 80;
export const quienLaDio = (v: unknown): string | null => { const s = typeof v === "string" ? v.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/g, " ").trim() : ""; return s.length >= 3 && s.length <= QUIEN_MAX && /\p{L}/u.test(s) ? s : null; };
/* Con cuántos días de margen se puede avisar «ya la renové» de una licencia vigente (sus servicios no dejan de salir mientras se revisa). */
export const RENUEVA_DIAS = 60;
/* ¿Es un día que existe (AAAA-MM-DD)? «02/30/2027» no llega a la base. */
export const diaReal = (iso: string | null): iso is string => { if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false; const d = new Date(`${iso}T12:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso; };
