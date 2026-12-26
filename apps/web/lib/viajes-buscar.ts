import "server-only";
import { type Cond, CTE, DESDE } from "./categoria";
import { db } from "./db";
import type { Punto } from "./punto";
import type { Bi } from "./transporte-comun";
import { DIAS_VIAJE } from "./viajes";
import { SERVICIO_VIVO } from "./visible-publico";
/* Transporte TR-2 (regla 8) · Buscar por destino y día en la página de la categoría. Como FlixBus: a dónde vas y qué día, y salen los que de verdad tienen lugar. Los destinos son los que
   guardaron los negocios de la ciudad (nunca una lista escrita aquí) y los días, los mismos que se pueden reservar: un día pasado o fuera de esa ventana no se busca. */
export type Destino = { id: string; label: Bi; txt: string[] }; // txt: las maneras en que lo escribieron («Bogotá», «Bogota»)
export type BusquedaViaje = { destinos: Destino[]; dias: string[]; destino: Destino | null; dia: string | null; cond: Cond | null };
const CLAVE = (i: string) => `lower(btrim(${i}.svc_attrs->'to'->>'es'))`;
const id = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

export async function busquedaViaje(punto: Punto, sp: { destino?: string; dia?: string }): Promise<BusquedaViaje> {
  const [d, h] = await Promise.all([
    // nosemgrep: tolatino-sql-con-texto-interpolado — CTE validado y condiciones fijas; ninguna lleva texto de la persona
    db().query<{ txt: string; label: Bi }>(`${CTE(punto)} select x.txt, min(x.l::text)::jsonb as label from (select b.id ${DESDE} and b.category_id = 'NEG-TRANS') n join businesses b on b.id = n.id
       cross join lateral (select ${CLAVE("i")} as txt, i.svc_attrs->'to' as l from items i where i.business_id = b.id and ${SERVICIO_VIVO("i")} and i.svc_kind in ('asiento', 'priv') and ${CLAVE("i")} <> '' and viaje_permiso(i.id) <> 'no') x group by x.txt order by count(distinct b.id) desc, x.txt limit 40`, [punto.ciudad]),
    db().query<{ d: string }>(`select ((now() at time zone timezone)::date + g)::text as d from cities, generate_series(0, $2::int - 1) g where id = $1 order by g`, [punto.ciudad, DIAS_VIAJE])]);
  const destinos: Destino[] = [];
  for (const x of d.rows) { const k = id(x.txt), y = destinos.find((z) => z.id === k); if (y) y.txt.push(x.txt); else if (k) destinos.push({ id: k, txt: [x.txt], label: x.label }); }
  const dias = h.rows.map((x) => x.d), destino = destinos.find((x) => x.id === sp.destino) ?? null, dia = dias.find((x) => x === sp.dia) ?? null;
  /* Con día: una salida que no salió ni se canceló, con al menos un asiento (la que nadie ha mirado todavía no tiene fila y está entera), o un privado; y con su permiso vigente ESE día,
     como la reserva. No mira si el negocio reserva en la app (Citas, tope del mes): si no, su página dice que llames. Sin día: quien va a ese lugar. */
  const cond: Cond | null = !destino && !dia ? null : (add) => {
    const w: string[] = dia ? [] : ["viaje_permiso(i.id) <> 'no'"]; // sin día, el de hoy: con el permiso vencido no se anuncia a dónde va
    if (destino) w.push(`${CLAVE("i")} = any(${add(destino.txt)}::text[])`);
    if (dia) {
      const f = add(dia), z = "(select timezone from c)";
      w.push(`(case when i.svc_kind = 'asiento' then exists (select 1 from jsonb_array_elements_text(coalesce(i.svc_attrs->'sal', '[]'::jsonb)) s(h)
                 left join trip_runs r on r.item_id = i.id and r.run_at = (${f}::date + make_interval(hours => s.h::int)) at time zone ${z}
                where (${f}::date + make_interval(hours => s.h::int)) at time zone ${z} > now() and (r.id is null or (r.status = 'scheduled' and r.seats_total - r.seats_outside - r.seats_booked > 0)))
              else (${f}::date + interval '22 hours') at time zone ${z} > now() + interval '1 hour' end)`,
        `viaje_permiso(i.id, (${f}::date + interval '12 hours') at time zone ${z}) = 'ok'`);
    }
    return `exists (select 1 from items i where i.business_id = b.id and ${SERVICIO_VIVO("i")} and i.svc_kind in ('asiento', 'priv') and ${w.join(" and ")})`;
  };
  return { destinos, dias, destino, dia, cond };
}
