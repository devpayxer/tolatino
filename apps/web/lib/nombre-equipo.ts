/* 23 dic (S-73) · Cómo se llama una persona en las listas del equipo: su nombre o, si no tiene, su teléfono tapado (solo los últimos 2 números). La ÚNICA forma: ninguna
   lista del equipo cae en el teléfono entero. `u` es el alias de users en la consulta. Guardián verComoTapado. */
/* El teléfono de una persona en una lista del equipo: solo los últimos 2. */
export const telTapado = (u: string) => `case when ${u}.phone is not null then '•••• ' || right(${u}.phone, 2) end`;
/* Buscar por teléfono pide el número completo (10 dígitos, con o sin el 1); si no, la caja busca por nombre. Vacío = no se busca por teléfono. */
export const telCompleto = (q: string): string => { const d = q.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""); return d.length === 10 ? `+1${d}` : ""; };
export const nombreOTel = (u: string) => `coalesce(nullif(trim(coalesce(${u}.first_name, '') || ' ' || coalesce(${u}.last_name, '')), ''), '•••• ' || right(${u}.phone, 2))`;
