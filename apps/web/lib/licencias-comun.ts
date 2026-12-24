/* CA-7a, porción P (P5) · Lo común de las licencias entre el servidor y las pantallas (sin server-only). Por qué no se pudo verificar una: lista cerrada (la del check de
   licenses.biz_reason, 0537) que el equipo elige y el negocio lee en su idioma. La nota libre del equipo (status_reason) es interna y no llega al panel. */
type Bi = { es: string; en: string };
/* 23 dic · Lo que miró quien decide: tipo, número, quién la dio, estado, la fecha que escribió el negocio, su plazo, y el nombre y la dirección del negocio (lo que la cola pide comparar). La pantalla lo devuelve en toda decisión: si
   no es lo que hay, no se decide. Va como lista (jsonb): lo que escribe el negocio no puede pasar de un campo a otro sin que cambie. */
export const VISTO_LIC_SQL = (l: string) => `md5(jsonb_build_array(${l}.kind, ${l}.number, ${l}.issued_by, ${l}.state, ${l}.fecha_dicha, ${l}.sin_fecha_hasta, (select jsonb_build_array(vn.name, vn.address) from businesses vn where vn.id = ${l}.business_id))::text)`;
/* 1235 · Le falta la fecha: su tipo vence y nadie la ha puesto (la de licor con ficha tiene la suya ahí). «Sin fecha» = además ya no cuenta: verificada y con su plazo pasado (licencia_vale).
   Las tres van escritas enteras: así consultas-sitios.cjs las enumera y sql9u las prepara. */
export const FALTA_FECHA_SQL = (l: string, k: string) => `(${l}.expires_on is null and not ${k}.no_vence and not exists (select 1 from alcohol_licenses alf where alf.license_id = ${l}.id))`;
export const SIN_FECHA_SQL = (l: string, k: string) => `(${l}.status = 'valid' and ${l}.expires_on is null and not ${k}.no_vence and not exists (select 1 from alcohol_licenses alf where alf.license_id = ${l}.id) and not licencia_vale(${l}.id))`;
export const PLAZO_SQL = (l: string, k: string) => `(case when ${l}.status = 'valid' and ${l}.expires_on is null and not ${k}.no_vence and not exists (select 1 from alcohol_licenses alf where alf.license_id = ${l}.id) then ${l}.sin_fecha_hasta::text end)`; // hasta qué día cuenta (o contó) sin fecha
export const LIC_CAMBIO: Bi = { es: "El negocio cambió esta licencia, su nombre o su dirección mientras la mirabas. Vuelve a abrirla y compruébala otra vez.", en: "The business changed this license, its name or its address while you were looking at it. Open it again and check it again." };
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
/* 23 dic · La que da una autoridad local no se da por buena sin hasta cuándo vale: sin fecha quedaría verificada para siempre y nadie la volvería a mirar. */
export const LIC_SIN_FECHA: Bi = { es: "Falta hasta cuándo vale: usa «Verificada con vencimiento» y copia la fecha del documento. Si no trae ninguna, pon la de un año desde hoy: es cuando se vuelve a revisar.", en: "It needs an expiration date: use “Verified with expiration” and copy the date on the document. If it has none, enter one year from today: that is when it gets reviewed again." };
/* 1235 · Toda licencia se da por buena con hasta cuándo vale, salvo la de un tipo que no vence (license_kinds.no_vence). */
export const LIC_PIDE_FECHA: Bi = { es: "Falta hasta cuándo vale: usa «Verificada con vencimiento» y copia la fecha del registro oficial.", en: "It needs an expiration date: use “Verified with expiration” and copy the date from the official registry." };
/* Quién la dio, como lo escribe el negocio: una línea de 3 a 80 letras, sin caracteres de control ni invisibles. Nulo = no sirve. La base vuelve a exigir el largo (0690). */
export const QUIEN_MAX = 80;
export const quienLaDio = (v: unknown): string | null => { const s = typeof v === "string" ? v.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/g, " ").trim() : ""; return s.length >= 3 && s.length <= QUIEN_MAX && /\p{L}/u.test(s) ? s : null; };
/* Con cuántos días de margen se puede avisar «ya la renové» de una licencia vigente (sus servicios no dejan de salir mientras se revisa). */
export const RENUEVA_DIAS = 60;
/* ¿Es un día que existe (AAAA-MM-DD)? «02/30/2027» no llega a la base. */
export const diaReal = (iso: string | null): iso is string => { if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false; const d = new Date(`${iso}T12:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso; };
