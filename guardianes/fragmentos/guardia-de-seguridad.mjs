// 24 dic (Hogar H-3) · Guardián guardiaDeSeguridad: «No me siento seguro» suena en el teléfono del equipo, y nunca en el de la otra parte.
//   (1) tocar el botón llama a la guardia en el momento, y el barrido la sigue llamando;
//   (2) a quién sale solo de guardia_llama: activa, con sop:editar, en esa ciudad, nunca quien abrió el caso ni la otra parte (caso_reservado);
//   (3) solo lo calla que alguien tome el caso; el aviso es crítico, con push y SMS, y no lleva nombres ni direcciones;
//   (5) la otra parte no se entera por otro lado y el caso no pierde su visita;
//   (4) solo lib/guardia.ts usa la plantilla y las tablas de la guardia; las llamadas no se cambian ni se borran, y la guardia exige sop:editar.
// Al revés: pruebas/alreves/alrevesGuardiaSeguridad.cjs. Prueba: pruebas/e2e/hogar-guardia.cjs.
const G = "guardiaDeSeguridad";
export const NOMBRE = G;
const L = "apps/web/lib/guardia.ts", SG = "apps/web/lib/seguridad-cita.ts", BA = "apps/web/lib/barrido.ts", DM = "packages/db/migrations", M = `${DM}/0848_guardia_de_seguridad.sql`;
const u = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " ");

export function guardiaDeSeguridad({ readFileSync, readdirSync, existsSync, falla, sinComent, codigo }) {
  for (const f of [L, SG, BA, M]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la guardia de seguridad");
  const s = u(sinComent(L)), m = u(readFileSync(M, "utf8"));
  if (!u(sinComent(SG)).includes("g.llamarGuardia(r.numero!)")) falla(G, SG, 0, "tocar «No me siento seguro» no llama a la guardia en el momento");
  if (!/\["guardia", async \(\) => \(await import\("\.\/guardia"\)\)\.llamarGuardia\(\)\]/.test(u(sinComent(BA)))) falla(G, BA, 0, "el barrido no sigue llamando a la guardia");
  if (!s.includes("guardia_llama(c.id) as staff") || !s.includes("cross join lateral unnest(s.staff_ids)")) falla(G, L, 0, "a quién se llama no sale de guardia_llama");
  for (const x of ["m.status = 'active'", "c.city_id = any (m.cities)", "p.section = 'sop' and p.action = 'editar' and p.allowed", "cuenta_que_queda(m.user_id) is distinct from cuenta_que_queda(c.user_id)", "not caso_reservado(c.id, m.user_id)"])
    if (!m.includes(x)) falla(G, M, 0, `guardia_llama puede llamar a quien no debe (falta: ${x})`);
  if (!s.includes("soporte_toca_equipo(c.status) and c.assigned_staff_id is null") || s.includes("escalated_to")) falla(G, L, 0, "el aviso se calla sin que nadie tome el caso, o sigue sonando después");
  if (!s.includes('"sop_seguridad", { num: x.num, ciudad: x.ciudad }')) falla(G, L, 0, "el aviso de seguridad lleva algo más que el caso y la ciudad: se ve con el teléfono bloqueado");
  if (!m.includes("('sop_seguridad', 'crit', null, true, 'siempre', true,")) falla(G, M, 0, "el aviso de seguridad no es crítico, o le falta el push o el SMS");
  if (!m.includes("revoke update, delete on safety_pages from tolatino_app;") || !m.includes("alter table safety_pages force row level security;") || !m.includes("alter table staff_duty force row level security;")) falla(G, M, 0, "las llamadas de la guardia se pueden cambiar o las ve cualquiera");
  if (!s.includes('if (!s.puede("sop", "editar")) return false;')) falla(G, L, 0, "entra a la guardia quien no puede atender un caso");
  // (5) Por donde la otra parte, si trabaja en el equipo, podría enterarse: el registro de avisos y correos, los correos que llegan, las cifras de Soporte; y unir o ligar, que le cambian la visita al caso.
  for (const [f, n] of [["apps/web/lib/admin-notif.ts", 3], ["apps/web/lib/correo/entrante.ts", 1], ["apps/web/lib/soporte-equipo.ts", 4]]) if ((sinComent(f).match(/not (coalesce\()?caso_reservado\(|and caso_reservado\(/g) ?? []).length < n) falla(G, f, 0, "por aquí la otra parte de la visita puede enterarse de un aviso de seguridad (falta caso_reservado)");
  const e = u(sinComent("apps/web/lib/soporte-equipo.ts"));
  if (!e.includes('if ([k, d].some((x) => x.topic === "seguridad" && x.operation_id)) return no(') || !e.includes('if (k.topic === "seguridad" && k.operation_id) return no(')) falla(G, "apps/web/lib/soporte-equipo.ts", 0, "un aviso de seguridad se puede unir a otro caso o ligar a otra visita: deja de sonar y de estar reservado");
  for (const f of codigo.filter((x) => /^apps\/web\/(lib|app)\/.+\.tsx?$/.test(x) && x !== L && !x.startsWith("apps/web/lib/datos/"))) if (/\b(safety_pages|staff_duty|sop_seguridad)\b/.test(sinComent(f))) falla(G, f, 0, "la guardia de seguridad se lee y se llama solo desde lib/guardia.ts");
  for (const f of readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x) && x > "0849")) if (/function guardia_llama\(|(policy \w+ on|alter table) (safety_pages|staff_duty)\b/.test(u(readFileSync(`${DM}/${f}`, "utf8")))) falla(G, `${DM}/${f}`, 0, "otra migración cambia la guardia de seguridad: revisa este guardián con ella");
}
