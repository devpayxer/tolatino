// 24 dic · Guardián montoVacioNoEsCero. El fallo real: un campo opcional apagado (null) leído con Number daba 0, el guardado de Citas de Auto y Hogar se rechazaba entero, y un depósito por
// encima del tope se guardaba como $0.
//   (1) un lector de números que recibe `unknown` (flecha o function, en una línea o en varias) y hace Math.round(Number(…)) sin mirar antes el vacío no nace, ni la lectura
//       directa de un campo, Math.round(Number(p?.big)): se usa montoDe (lib/monto.ts). Los que ya estaban, con su motivo, en DE_ANTES y DIRECTOS: quien pasa uno a montoDe lo quita de aquí
//       (si sobra, también falla: las listas solo se achican). No mira `Number(v) || 0`, que en este repo casi siempre es a propósito: eso lo ve la revisión;
//   (2) el depósito de las citas sale de depositoCita en la pantalla y en el servidor, y el guardado escribe lo que ella dio;
//       «Lo final» de una cita, igual: un monto borrado o mal escrito no es $0, se pide en la pantalla (leerDinero) y se rechaza en el servidor;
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
const DIRECTOS = {
  "apps/web/app/panel/acciones-pedidos.ts": [1, "minutos: 0 está fuera de rango y se rechaza"],
  "apps/web/app/panel/acciones-reservas.ts": [2, "horas de un turno: la pantalla manda pasos"],
  "apps/web/app/panel/acciones-retail.ts": [9, "undefined se mira antes; la pantalla manda pasos y fuera de rango se rechaza"],
  "apps/web/app/panel/acciones-salud-pro.ts": [2, "undefined se mira antes; la pantalla manda pasos y fuera de rango se rechaza"],
  "apps/web/app/panel/acciones-total.ts": [1, "solo el texto de la auditoría; el total ya se validó"],
  "apps/web/lib/deporte.ts": [2, "undefined se mira antes; la pantalla manda pasos"],
  "apps/web/lib/drive-dinero.ts": [2, "0 se rechaza"],
  "apps/web/lib/edu.ts": [5, "undefined se mira antes; la pantalla manda pasos"],
  "apps/web/lib/estimados.ts": [1, "una pieza en $0 es a propósito y el total se ve antes de mandar"],
  "apps/web/lib/evento-privado.ts": [7, "horas, personas y cantidad: 0 se rechaza; el precio de una línea puede ser $0 y el total se ve antes de mandar"],
  "apps/web/lib/evt.ts": [1, "fechas de una serie: 0 se rechaza"],
  "apps/web/lib/fe.ts": [6, "días y horas: la pantalla manda pasos"],
  "apps/web/lib/jobs.ts": [2, "horas: la salida tiene que pasar de la entrada"],
  "apps/web/lib/ninos.ts": [3, "undefined se mira antes; la pantalla manda pasos"],
  "apps/web/lib/oficios.ts": [1, "tarifa: 0 está fuera de rango y se rechaza"],
  "apps/web/lib/pagos/pasarela.ts": [1, "el saldo que contesta la pasarela, con isFinite antes"],
  "apps/web/lib/rentas.ts": [1, "un daño de menos de $1 se rechaza"],
  "apps/web/lib/ruta-servidor.ts": [3, "metros y segundos del servicio de rutas"],
  "apps/web/lib/servicios.ts": [1, "semanas: 0 se rechaza"],
  "apps/web/lib/sistema/flags.ts": [1, "porcentaje de un interruptor, del equipo"],
  "apps/web/lib/solicitudes.ts": [2, "el rango se valida entero: 0 se rechaza"],
  "apps/web/lib/total-escrito.ts": [2, "un total en $0 se rechaza"],
  "apps/web/lib/transporte.ts": [1, "maletas: la pantalla manda pasos"],
  "apps/web/lib/vehiculos.ts": [1, "año: 0 se rechaza"],
};
const CERO = String.raw`Math\.round\(Number\(\1\)\)`;
const LECTORES = [new RegExp(String.raw`\((\w+)\??: unknown[^)]*\)(?:: [^=\n]+)? => (?:(?!=> |function |\n(?:export )?const )[\s\S]){0,240}?` + CERO, "g"), new RegExp(String.raw`function \w+\((\w+)\??: unknown[^)]*\)[^\n{]*\{(?:(?!=> |function )[\s\S]){0,240}?` + CERO, "g")];
const DIRECTO = /Math\.round\(Number\((\w+\??\.\w+)\)\)/g;

export function montoVacioNoEsCero({ existsSync, falla, sinComent, archivos }) {
  const linea = (t, i) => t.slice(0, i).split("\n").length, usa = new Map(), directos = new Map();
  for (const f of archivos.filter((x) => /^(apps\/web\/(app|lib)|packages|services)\/.*\.tsx?$/.test(x) && x !== MONTO && existsSync(x))) {
    const t = sinComent(f);
    if (!t.includes("Number(")) continue;
    for (const m of LECTORES.flatMap((L) => [...t.matchAll(L)])) {
      const v = m[1], antes = m[0];
      if (new RegExp(`\\b${v} ===? null|typeof ${v} `).test(antes)) continue;
      usa.set(f, [...(usa.get(f) ?? []), linea(t, m.index)]);
    }
    for (const m of t.matchAll(DIRECTO)) {
      // Si en la misma línea ya se miró que venga (x == null ?, x ?), está bien.
      const L = t.slice(t.lastIndexOf("\n", m.index) + 1, m.index).replaceAll("?.", "."), v = m[1].replace("?.", ".");
      if ([" == null", " != null", " ?"].some((z) => L.includes(v + z))) continue;
      directos.set(f, [...(directos.get(f) ?? []), linea(t, m.index)]);
    }
  }
  for (const [Q, L] of [[usa, DE_ANTES], [directos, DIRECTOS]]) for (const [f, l] of Q) if (l.length > (L[f]?.[0] ?? 0)) falla(G, f, l.at(-1), "Number(null) y Number(\"\") son 0: un número opcional se lee con montoDe (lib/monto.ts), que distingue lo que no se puso de lo que no vale");
  for (const [Q, L] of [[usa, DE_ANTES], [directos, DIRECTOS]]) for (const [f, [n]] of Object.entries(L)) if ((Q.get(f)?.length ?? 0) < n) falla(G, "guardianes/fragmentos/monto-vacio.mjs", 0, `${f}: ya no tiene ${n} lector(es) sin mirar el vacío; ajusta o quita su línea`);
  for (const f of [MONTO, ACC, PANT, OFI, EST, FIN]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de los montos");
  const u = (f) => sinComent(f).replace(/\s+/g, " "), a = u(ACC), p = u(PANT), m = u(MONTO), o = u(OFI);
  // (2)
  const fn = a.slice(a.indexOf("export async function citasOficioGuardar("));
  if (!/const D = depositoCita\(p\); if \("mal" in D\) return no\(D\.mal\.es, D\.mal\.en\); const \{ dep, big, bigOver, min \} = D\.v;/.test(fn) || !/resp, dep, cxh, p\?\.pick !== false, kinds, bigOver, big, min,/.test(fn)) falla(G, ACC, 0, "citasOficioGuardar guarda lo que da depositoCita, y rechaza lo que no vale");
  if (!/D = depositoCita\(montos\(d\)\)/.test(p) || !/valid: !\("mal" in D\) && !falta/.test(p)) falla(G, PANT, 0, "la pantalla de Citas usa la misma regla que el servidor (depositoCita)");
  if (!/\[k, v === null \|\| v === "" \? NaN : Math\.round\(Number\(v\)\)\] as const\)/.test(u(EST)) || !/F\.some\(\(\[, v\]\) => !\(v >= 0\)\)\) return no\(/.test(u(EST)) || !/off: !!malo \|\| !!vacia \|\| !!confuso \|\|/.test(u(FIN)) || !/lee = \(l: \(typeof ap\)\[number\]\) => leerDinero\(/.test(u(FIN))) falla(G, EST, 0, "«Lo final»: un monto vacío se pide y se rechaza, no se guarda en $0");
  // (3)
  if (!/if \(v === null \|\| v === undefined \|\| v === ""\) return null;/.test(m) || !/n >= 0 && n <= max && n % paso === 0 \? n : false;/.test(m)) falla(G, MONTO, 0, "montoDe: vacío es null y lo que no vale es false, nunca 0");
  if (!/if \(pasados\[0\]\) return \{ ok: false,/.test(o) || (o.match(/\btope\(\d/g) ?? []).length < 8) falla(G, OFI, 0, "un precio que pasa del tope se rechaza (limpiarOficio), no se guarda recortado");
}
