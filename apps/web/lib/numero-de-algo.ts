/* 24 dic (S-75) · Lo que sí puede ir a la vista en una dirección (?q=): el número de una operación o de un caso («841443», «C-20931», «TK-1204», «N-906501»); nunca un teléfono,
   un correo ni un nombre. Aparte de lib/busqueda.ts porque también lo usa el middleware. */
export const esNumeroDeAlgo = (q: string): boolean => /^(?:\d{1,6}|[A-Za-z]{1,4}-?\d{1,9}(?:-\d{1,4})?)$/.test(q);
/* La ruta a la que se vuelve después de entrar, sin lo que alguien había buscado. */
export function rutaSinBuscado(ruta: string, sp: URLSearchParams): string {
  const u = new URLSearchParams(sp);
  for (const k of ["q", "buscar"]) { const v = u.get(k); if (v !== null && !esNumeroDeAlgo(v.trim())) u.delete(k); }
  return `${ruta}${u.size ? `?${u}` : ""}`;
}
