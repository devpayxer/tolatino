// 23 dic (S-44, permisos) · Guardián repartidorDelEquipo: toda consulta que le abre a un repartidor lo suyo (d.user_id = quien entró) pide que siga activo en ese equipo (d.status = 'active').
// Se miran, plantilla por plantilla, los lectores de entregas, rutas y salidas. Sin eso, solo lo que cuenta o suma su dinero (SIN_PERSONA), y esas no leen nada del cliente.
// Al revés: pruebas/alreves/alrevesRepartidorEquipo.cjs. Prueba: a1-callejon («el repartidor ve sus entregas solo mientras está en el equipo»).
export const NOMBRE = "repartidorDelEquipo";
const L = "apps/web/lib/", ARCHIVOS = ["repartidor.ts", "ruta.ts", "nadie-abre.ts", "chofer.ts"];
const SIN_PERSONA = /** @type {Record<string, string[]>} */ ({ "repartidor.ts": ["salirEquipo", "misGanancias"] });

export function repartidorDelEquipo({ existsSync, falla, sinComent }) {
  const G = NOMBRE;
  for (const f of ARCHIVOS) {
    if (!existsSync(L + f)) { falla(G, L + f, 0, "falta un lector de lo que ve un repartidor"); continue; }
    const t = sinComent(L + f), corte = [...t.matchAll(/\n(?:export )?(?:async )?function (\w+)/g)].map((m) => [m.index, m[1]]);
    let n = 0;
    for (const m of t.matchAll(/delivery_drivers d\b[^;]*?\bd\.user_id = \$\d/g)) {
      const fn = corte.filter(([i]) => i <= m.index).pop()?.[1] ?? "", fin = t.indexOf("`", m.index + m[0].length), q = t.slice(m.index, fin < 0 ? undefined : fin); n++;
      if (!((SIN_PERSONA[f] ?? []).includes(fn) && !/details|first_name|last_name|address|phone|street/.test(t.slice(t.lastIndexOf("`", m.index), m.index) + q)) && !/\bd\.status = 'active'/.test(q)) falla(G, L + f, 0, `${fn || "una consulta"}: un repartidor solo ve lo de un equipo mientras está activo en él (d.status = 'active')`);
    }
    if (!n) falla(G, L + f, 0, "no encuentro la consulta de lo que ve un repartidor: si cambió de forma, este guardián también");
  }
}
