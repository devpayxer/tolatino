import "server-only";
import { qAcceso } from "./acceso-db";

/* Seguridad · S-10 · Las señales de ubicación de una entrega (0463). Como DoorDash y Uber: el servidor mira las posiciones que ya recibe y anota lo que no
   cuadra; una señal NO castiga sola: queda como hecho (delivery_location_signals, solo inserción, sin posición), abre UNA incidencia «ubicacion» para el
   equipo (Super Admin › Repartidores y Colas) y pide la prueba de entrega del repartidor (foto o código del cliente) para cerrar y pagar (operations_prueba).
   - senalesDeUbicacion(): pura. Sobre un lote ya ordenado por hora y la lectura anterior aceptada:
     · salto: de una lectura a la siguiente, una velocidad que no es posible (ubic_vel_max_mps, descontando la precisión de las dos);
     · velocidad: la velocidad que declara el teléfono por encima de ese mismo tope;
     · precision: una precisión declarada en 0 m, mala (más de PRECISION_MALA_M en la mayoría de un lote de 5 o más), o exactamente la misma en
       CONSTANTE_N lecturas seguidas mientras se mueve;
     · simulada: la marca de ubicación simulada del sistema (Android: Location.isMock / isFromMockProvider; la manda el plugin TLRuta).
   - anotarSenales(): las guarda con ubicacion_anotar (tope por minuto y por entrega en la base) y, si abrió la incidencia, la manda a la cola. */
export type Lectura = { at: number; lat: number; lng: number; acc: number | null; vel: number | null; sim?: boolean };
export type Senal = { k: "salto" | "velocidad" | "precision" | "simulada"; n: number; v: number | null };
export const PRECISION_MALA_M = 150, CONSTANTE_N = 10, SALTO_MIN_M = 300;

export const metros = (a: [number, number], b: [number, number]) => {
  const r = (g: number) => (g * Math.PI) / 180, d1 = r(b[0] - a[0]), d2 = r(b[1] - a[1]);
  const h = Math.sin(d1 / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(d2 / 2) ** 2;
  return 12742017.6 * Math.asin(Math.min(1, Math.sqrt(h)));
};

export function senalesDeUbicacion(lote: Lectura[], previa: Lectura | null, vmax: number): Senal[] {
  const out: Senal[] = [];
  let ult = previa, saltos = 0, peor = 0, rapidas = 0, maxVel = 0, cero = 0, malas = 0, conAcc = 0, sim = 0, igual = 1, maxIgual = 1;
  for (let i = 0; i < lote.length; i++) {
    const x = lote[i]!;
    if (x.sim === true) sim++;
    if (x.vel != null && x.vel > vmax) { rapidas++; maxVel = Math.max(maxVel, x.vel); }
    if (x.acc != null) { conAcc++; if (x.acc === 0) cero++; else if (x.acc > PRECISION_MALA_M) malas++; }
    const ant = i > 0 ? lote[i - 1]! : null;
    if (ant && x.acc != null && ant.acc === x.acc && metros([ant.lat, ant.lng], [x.lat, x.lng]) > 1) maxIgual = Math.max(maxIgual, ++igual); else igual = 1;
    if (ult && x.at > ult.at) {
      const seg = Math.max(1, (x.at - ult.at) / 1000), m = metros([ult.lat, ult.lng], [x.lat, x.lng]);
      const v = (m - (ult.acc ?? 0) - (x.acc ?? 0)) / seg;
      if (m >= SALTO_MIN_M && v > vmax) { saltos++; peor = Math.max(peor, v); continue; } // la lectura del salto no cuenta como «anterior»
    }
    ult = x;
  }
  if (saltos) out.push({ k: "salto", n: saltos, v: Math.round(peor) });
  if (rapidas) out.push({ k: "velocidad", n: rapidas, v: Math.round(maxVel) });
  const prec = cero + (conAcc >= 5 && malas * 2 > conAcc ? malas : 0) + (maxIgual >= CONSTANTE_N ? maxIgual : 0);
  if (prec) out.push({ k: "precision", n: Math.min(1000, prec), v: null });
  if (sim) out.push({ k: "simulada", n: sim, v: null });
  return out;
}

export async function anotarSenales(op: string, leg: string | null, rider: string, fuente: "app" | "web" | "punto", senales: Senal[]): Promise<void> {
  if (!senales.length || !/^\d{1,18}$/.test(op) || (leg != null && !/^\d{1,18}$/.test(leg))) return;
  // Declara a la persona de la entrega (ruta.ts: la del token de ESA ruta; turno.ts: la de la sesión); la base comprueba que es quien la lleva.
  const inc = (await qAcceso<{ id: string | null }>({ usuario: rider }, `select ubicacion_anotar($1::bigint, $2::bigint, $3::uuid, $4, $5::jsonb)::text as id`,
    [op, leg, rider, fuente, JSON.stringify(senales)])).rows[0]?.id ?? null;
  if (inc) await (await import("./repartidor-admin")).incidenciaACola(inc, true);
}
