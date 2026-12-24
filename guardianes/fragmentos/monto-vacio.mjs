// 24 dic · Guardián montoVacioNoEsCero. El fallo real: un campo opcional apagado (null) leído con Number daba 0, el guardado de Citas de Auto y Hogar se rechazaba entero, y un depósito por
// encima del tope se guardaba como $0.
//   (1) un lector de números que recibe `unknown` y hace Math.round(Number(…)) sin mirar antes el vacío no nace: se usa montoDe (lib/monto.ts). Los que ya estaban, con su motivo, en DE_ANTES:
//       quien pasa uno a montoDe lo quita de aquí (si sobra, también falla: la lista solo se achica);
//   (2) el depósito de las citas sale de depositoCita en la pantalla y en el servidor, y el guardado escribe lo que ella dio;
//       «Lo final» de una cita, igual: un monto borrado no es $0, se pide en la pantalla y se rechaza en el servidor;
//   (3) montoDe distingue «no lo puso» (null) de «no vale» (false), y un precio que pasa del tope se rechaza en limpiarOficio.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesMontoVacio.cjs. Lo que pasa de verdad: pruebas/e2e/citas-deposito-guardar.cjs.
const G = "montoVacioNoEsCero";
export const NOMBRE = G;
const MONTO = "apps/web/lib/monto.ts", ACC = "apps/web/app/panel/acciones-oficios.ts", PANT = "apps/web/app/panel/Oficios.tsx", EST = "apps/web/lib/estimados.ts", FIN = "apps/web/app/panel/Estimado.tsx", OFI = "apps/web/lib/oficios.ts";
// archivo: [cuántos, por qué un vacío no hace daño ahí (revisado el 24 dic)]
const DE_ANTES = {
  "apps/web/app/panel/acciones-servicios.ts": [1, "el nulo se mira antes de llamarlo; vacío = $0, que «Gratis» y el precio obligatorio rechazan"],
  "apps/web/app/panel/acciones-fiesta.ts": [1, "undefined y null se miran antes; la pantalla manda pasos"],
  "apps/web/app/panel/acciones-salud-pro.ts": [1, "cada uso valida su rango y rechaza"],
  "apps/web/lib/servicios.ts": [4, "0 y vacío se guardan igual: sin depósito, sin espera, sin plan"],
  "apps/web/lib/deporte.ts": [1, "la pantalla manda pasos; fuera de rango se rechaza"],
  "apps/web/lib/noche.ts": [1, "la pantalla manda pasos; fuera de rango se rechaza"],
  "apps/web/lib/evento-privado.ts": [1, "undefined, null y vacío se miran antes"],
  "apps/web/lib/rentas.ts": [1, "millas: sin ellas la pantalla no deja y el que no llega se rechaza"],
  "apps/web/lib/evt.ts": [1, "un boleto sin precio no se publica (evt-comun: desde $1); en lo demás 0 es sin límite"],
  "apps/web/lib/oficios.ts": [1, "0 y vacío se leen igual (sin precio, sin rango) y lo que pasa del tope se rechaza antes"],
};
const LECTOR = /\((\w+): unknown[^)]*\)(?:: [^=]+)? => \{?[^\n]*?Math\.round\(Number\(\1\)\)[^\n]*/g;

export function montoVacioNoEsCero({ existsSync, falla, sinComent, archivos }) {
  const linea = (t, i) => t.slice(0, i).split("\n").length, usa = new Map();
  for (const f of archivos.filter((x) => /^(apps\/web\/(app|lib)|packages|services)\/.*\.tsx?$/.test(x) && x !== MONTO && existsSync(x))) {
    const t = sinComent(f);
    if (!t.includes("Math.round(Number(")) continue;
    for (const m of t.matchAll(LECTOR)) {
      const v = m[1], antes = m[0].slice(0, m[0].indexOf("Math.round(Number("));
      if (new RegExp(`\\b${v} ===? null|typeof ${v} `).test(antes)) continue;
      usa.set(f, [...(usa.get(f) ?? []), linea(t, m.index)]);
    }
  }
  for (const [f, l] of usa) if (l.length > (DE_ANTES[f]?.[0] ?? 0)) falla(G, f, l.at(-1), "Number(null) y Number(\"\") son 0: un número opcional se lee con montoDe (lib/monto.ts), que distingue lo que no se puso de lo que no vale");
  for (const [f, [n]] of Object.entries(DE_ANTES)) if ((usa.get(f)?.length ?? 0) < n) falla(G, "guardianes/fragmentos/monto-vacio.mjs", 0, `${f}: ya no tiene ${n} lector(es) sin mirar el vacío; ajusta o quita su línea`);
  for (const f of [MONTO, ACC, PANT, OFI, EST, FIN]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de los montos");
  const u = (f) => sinComent(f).replace(/\s+/g, " "), a = u(ACC), p = u(PANT), m = u(MONTO), o = u(OFI);
  // (2)
  const fn = a.slice(a.indexOf("export async function citasOficioGuardar("));
  if (!/const D = depositoCita\(p\); if \("mal" in D\) return no\(D\.mal\.es, D\.mal\.en\); const \{ dep, big, bigOver, min \} = D\.v;/.test(fn) || !/resp, dep, cxh, p\?\.pick !== false, kinds, bigOver, big, min,/.test(fn)) falla(G, ACC, 0, "citasOficioGuardar guarda lo que da depositoCita, y rechaza lo que no vale");
  if (!/D = depositoCita\(montos\(d\)\)/.test(p) || !/valid: !\("mal" in D\) && !falta/.test(p)) falla(G, PANT, 0, "la pantalla de Citas usa la misma regla que el servidor (depositoCita)");
  if (!/\[k, v === null \|\| v === "" \? NaN : Math\.round\(Number\(v\)\)\] as const\)/.test(u(EST)) || !/F\.some\(\(\[, v\]\) => !\(v >= 0\)\)\) return no\(/.test(u(EST)) || !/off: !!malo \|\| !!vacia \|\|/.test(u(FIN))) falla(G, EST, 0, "«Lo final»: un monto vacío se pide y se rechaza, no se guarda en $0");
  // (3)
  if (!/if \(v === null \|\| v === undefined \|\| v === ""\) return null;/.test(m) || !/n >= 0 && n <= max && n % paso === 0 \? n : false;/.test(m)) falla(G, MONTO, 0, "montoDe: vacío es null y lo que no vale es false, nunca 0");
  if (!/if \(alto\) return \{ ok: false,/.test(o)) falla(G, OFI, 0, "un precio que pasa del tope se rechaza (limpiarOficio), no se guarda recortado");
}
