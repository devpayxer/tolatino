/* 23 dic (S-73) · Cómo se llama una persona en las listas del equipo: su nombre o, si no tiene, su teléfono tapado (solo los últimos 2 números). La ÚNICA forma: ninguna
   lista del equipo cae en el teléfono entero. `u` es el alias de users en la consulta. Guardián verComoTapado. */
export const nombreOTel = (u: string) => `coalesce(nullif(trim(coalesce(${u}.first_name, '') || ' ' || coalesce(${u}.last_name, '')), ''), '•••• ' || right(${u}.phone, 2))`;
