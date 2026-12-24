// Iglesias, Ig-6 · Guardián turnoSoloHoy: el lugar solo ve los turnos de HOY en la hora de su ciudad, por las funciones de la base y con el permiso de la lista; nunca lee la tabla.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesTurnoSoloHoy.cjs. Lo que pasa de verdad en la base: pruebas/e2e/fe-turnos.cjs.
import { readdirSync } from "node:fs";

const G = "turnoSoloHoy";
export const NOMBRE = G;
const M = "packages/db/migrations/", limpio = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " ");
/* La ÚLTIMA definición de una función de la base, en cualquier migración (una posterior no la puede aflojar sin que se vea). */
function ultima(readFileSync, fn) {
  let r = "";
  for (const f of readdirSync(M).filter((x) => x.endsWith(".sql")).sort()) {
    const s = readFileSync(M + f, "utf8"); if (!s.includes(`function ${fn}(`)) continue;
    for (const m of s.matchAll(new RegExp(`create (?:or replace )?function ${fn}\\(([\\s\\S]*?)\\$\\$([\\s\\S]*?)\\$\\$`, "gi"))) r = limpio(m[0]);
  }
  return r;
}

export function turnoSoloHoy({ readFileSync, existsSync, falla }) {
  const M1 = M + "1025_turnos_de_ayuda.sql", L = "apps/web/lib/turnos.ts";
  if (!existsSync(M1) || !existsSync(L)) return falla(G, M1, 0, "faltan los turnos de la ayuda (1025 o lib/turnos.ts)");
  const lee = (f) => readFileSync(f, "utf8"), pide = (t, f, x, que) => { if (!(typeof x === "string" ? t.includes(x) : x.test(t))) falla(G, f, 0, que); };
  const F = M + "1026_turnos_de_ayuda_funciones.sql", ex = ultima(readFileSync, "aid_exigir_miembro");
  for (const [fn, dia] of [["aid_turnos_hoy", "t.on_date = hoy_en_ciudad(ciudad)"], ["aid_turno_llego", "t.on_date = hoy and"], ["aid_turno_apuntar", "aid_cupos(p_negocio, hoy, true)"]]) {
    const t = ultima(readFileSync, fn);
    pide(t, F, dia, `${fn}: solo lo de hoy`);
    pide(t, F, "ciudad text := aid_exigir_miembro(p_negocio, p_miembro, true)", `${fn}: primero comprueba al miembro y su permiso de la lista`);
    if (fn !== "aid_turnos_hoy") pide(t, F, "hoy date := hoy_en_ciudad(ciudad)", `${fn}: «hoy» es el de la ciudad`);
  }
  pide(ultima(readFileSync, "aid_cupos"), F, "p_en_curso and now() < aid_inicio(b.city_id, p_fecha, h.hasta)", "en la puerta se apunta hasta que termina ese cupo, no hasta el siguiente");
  pide(ultima(readFileSync, "aid_tomados"), F, "or (t.status in ('vivo', 'vencido') and t.created_at >= aid_inicio(p_ciudad, p_fecha, p_hora))", "a quien apuntan en la puerta con la hora empezada ocupa su lugar: si no, se pasa del cupo");
  pide(ultima(readFileSync, "aid_turno_cancelar"), F, "now() < aid_inicio(city_id, on_date, at_min) + interval '20 minutes'", "un turno que ya pasó no se cancela: cuenta en su día");
  const h = ultima(readFileSync, "aid_turnos_hoy"), i = h.indexOf("insert into aid_turn_opens"), j = h.indexOf("return query");
  if (i < 0 || j < i) falla(G, F, 0, "abrir la lista queda anotado antes de contestar, en la misma sentencia de quien la pide");
  pide(h, F, "returns table (turno uuid, hora integer, apodo text, cuantos integer, estado text)", "la lista solo lleva la hora, el apodo, cuántos y si llegó");
  if (/user_id/.test(h.slice(j))) falla(G, F, 0, "la lista del lugar no nombra a la persona");
  for (const [x, q] of [["acceso_texto() = 'usuario:' || p_miembro::text", "firma la propia persona"], ["from equipo_hoy e join businesses b on b.id = e.business_id where e.business_id = p_negocio and e.user_id = p_miembro", "miembro del equipo hoy (equipo_hoy: activo y con panel)"], ["case when p_lista then (select m.aid_list from business_members m where m.id = e.member_id) else", "la lista pide su permiso propio, también al dueño"], ["flag_en_ciudad('iglesias.turnos', ciudad)", "con el interruptor encendido"]]) pide(ex, F, x, `quién abre la lista: ${q}`);
  pide(limpio(lee(M1)), M1, "add column if not exists aid_list boolean not null default false", "el permiso de la lista nace apagado");
  pide(limpio(lee(M1)), M1, "if new.status <> 'active' or new.panel_off_at is not null or new.user_id is distinct from old.user_id then new.aid_list := false", "quien deja el equipo pierde el permiso");
  pide(limpio(lee(M1)), M1, "('iglesias.turnos', false, true,", "el interruptor nace apagado y por ciudad");
  for (const f of readdirSync(M).filter((x) => x.endsWith(".sql"))) { const s = lee(M + f); if (/\baid_(turn|slot|day|cupos|horas)/.test(s) && /current_date|now\(\)::date/i.test(limpio(s))) falla(G, M + f, 0, "«hoy» es la fecha en la hora de la ciudad (hoy_en_ciudad), nunca current_date"); }
  // Nadie más del código lee la tabla: el panel pide por las funciones.
  const mira = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { if (["node_modules", ".next", "public"].includes(e.name)) continue; const p = `${d}/${e.name}`; if (e.isDirectory()) mira(p); else if (/\.(ts|tsx|mjs)$/.test(e.name)) { const s = lee(p); if (/\b(from|join|update|into)\s+"?(aid_turns|aid_turn_again)\b/.test(s) && p !== L) falla(G, p, 0, "solo lib/turnos.ts lee los turnos, y solo los de la propia persona"); } } };
  mira("apps/web/lib"); mira("apps/web/app");
  const l = lee(L), mt = l.slice(l.indexOf("export async function misTurnos"), l.indexOf("/* ── El panel ──"));
  if ((l.match(/\b(from|join|update|into) (aid_turns|aid_turn_again)\b/g) ?? []).length !== 2 || !mt.includes("where t.user_id = $1") || !mt.includes("where a.user_id = $1") || (mt.match(/qAcceso<\w+>\(\{ usuario \}/g) ?? []).length !== 2) falla(G, L, 0, "la app lee los turnos solo para su dueño, con su acceso y su id");
  const P = "apps/web/app/panel/[id]/turnos/PanelDeTurnos.tsx", p = lee(P);
  pide(p, P, 'turnosLista(id, "imprimir")', "imprimir pide la lista otra vez (y queda anotado)");
  pide(p, P, "Destrúyela al terminar.", "la hoja dice «Destrúyela al terminar»");
}
