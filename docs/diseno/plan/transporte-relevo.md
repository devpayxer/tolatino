# Transporte · Relevo del carril (24 dic)

Rama `claude/carril-transporte`. Migraciones 0870–0899 y letras HA–HE. Transporte sigue **apagada**. Orden vigente: JV (después del reinicio siguen Autos, Comida, Hogar y Belleza, más seguridad y dinero).

## Hecho
- **TR-0** `778c4ebb` · **TR-1** hasta `2074c062` · **TR-2** de `ef8615915` a `37d3c8b34`, con las migraciones 0876 a 0879.
- **Seguridad · S-46, S-48 y S-62** `b78563843`. **Seguridad · S-56** `deba2f880` y `aefcd02b8` (migración 0880), revisado por otro modelo en dos miradas y corregido.
- **Encender o apagar juntos los sugeridos que piden un permiso** (Super Admin › Catálogo › Permisos por estado): `bc64b304e`.

## Falta antes de encender Viajes
1. **«No llegó» no avisa al pasajero**, y después recibe el aviso de llegada: `pasoSalida` (`lib/viajes.ts`) toma también los asientos `noshow`. Se le avisa en el momento, con «Sí viajé», y no recibe el otro.
2. **Seguridad · S-70** (función común de Servicios, `claude/carril-servicios` 248f40dbe).
3. **Seguridad · S-46**, lo que queda: espera `lib/frenar.ts` e `items.hidden_cause` (0992, de Planes).
4. **Horario del negocio:** la caja y la mudanza ofrecen recogida de 5 AM a 10 PM aunque el negocio cierre (S12). Va en TR-3.
5. **Al cierre:** encender la categoría y después, por grupo, los 153 sugeridos que piden permiso. Los 9 de abogado siguen apagados.
6. **Los aeropuertos dependen de la ciudad:** la lista de hoy es de la zona de Pensilvania; otra ciudad necesita la suya. Las demás opciones completadas quedan aprobadas en el sandbox (24 dic).

7. **Cupo del plan Free (sin construir).** Lo acordado: cuentan solo las reservas confirmadas; ni rechazadas, ni vencidas, ni canceladas antes de confirmar.
   - **Hoy no es así en ninguna categoría:** la operación guarda `free_quota_month` al crearse, y nada lo borra después. Pedidos, citas, visitas, inscripciones, fiestas, noche y viajes cuentan todas las del mes, también las rechazadas y las canceladas. Cambiarlo solo en Viajes la dejaría distinta de las demás: conviene una sola función para todas.
   - **Además, Super Admin › Planes** (`lib/admin-planes.ts:21`) cuenta por `sent_at` y no por `free_quota_month`: puede no coincidir con el tope que se aplica.
   - **Por decidir al construirlo:** si las que esperan respuesta apartan cupo. Si no lo apartan, un negocio puede recibir más solicitudes que su tope y confirmar solo hasta llegar a él.

## Falta del plan
TR-3 a TR-11. **TR-3 está planeada y no empezada** (`transporte-tr3-rutas-salidas.md`, migraciones 0881 a 0884). Borrador de su primera función, sin aplicar ni probar:

```sql
-- 23 dic · Transporte TR-3 (reglas 1 y 2 de docs/diseno/plan/transporte-tr3-rutas-salidas.md) · ¿Esta ruta sale ese día? Una sola respuesta para la ficha, la búsqueda, el panel y la reserva
-- (apps/web/lib/transporte.ts, viajes.ts y viajes-buscar.ts): los días que marcó el negocio en la ruta (svc_attrs.dias, 0 = domingo); si no marcó, los días en que abre; y nunca un feriado,
-- unas vacaciones ni un cierre temporal. Antes salía todos los días. Lo ya vendido en un día que después se cierra no se borra: esta función solo dice si se vende.
-- compatible: una función nueva; la app anterior no la llama, y un servicio sin `dias` sigue valiendo.
-- Vuelta atrás: nada que deshacer.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function salida_ese_dia(p_item bigint, p_dia date) returns boolean language sql stable as $$
  select coalesce((
    select case when jsonb_typeof(i.svc_attrs->'dias') = 'array' and jsonb_array_length(i.svc_attrs->'dias') > 0
                then i.svc_attrs->'dias' @> to_jsonb(extract(dow from p_dia)::int)
                else coalesce((select h.open from business_hours h where h.business_id = i.business_id and h.module = '' and h.weekday = extract(dow from p_dia)::int), true) end
           and not negocio_dia_cerrado(i.business_id, p_dia)
           and not exists (select 1 from businesses b where b.id = i.business_id and b.closed_on = p_dia)
      from items i where i.id = p_item), false)
$$;

select tolatino_privilegios();

commit;
```

Funciones comunes, **avisadas ya en `main`** (8374bb4de, según Auto): `tope_persona` (0720), `plazo_negocio` (0596–0599, `lib/plazo-negocio.ts`) y `VE_LA_NOTA`/`VE_LA_NOTA_FECHA` (`lib/lugar-pedido.ts`). Falta usarlas en Viajes.
Por llegar: `negocio_llega` (0730, próxima subida de Auto), `licencia_vale` (1234), los 30 días de fotos y `CampoDinero`/`CampoCantidad`.
Al juntar: `cancelarSalida` lo cambió Cursos (`9b94c6d2d`); quedarse con los dos cambios.
Al juntar con Confianza (`claude/carril-confianza`): **Seguridad · S-58** en `lib/transporte.ts`. `LIC_TRANS` ya no existe: el permiso sale de `viaje_permiso`. Las pruebas que insertan una licencia «valid» necesitan `expires_on` (1235).

## No está probado
- La batería completa, los 9 dispositivos y una base recién sembrada: aquí corrieron las pruebas de lo tocado, todos los guardianes y los «al revés» de Transporte y de permisos.
- Todo junto con `main`: esta rama no lo ha juntado.
- **Dos guardianes en rojo, solo por el reparto** (`dirigidaEnPartes`, 11 suites; `repartoAsignado`, 9 pruebas): `pruebas/reparto*.json` los regenera Integración.

## Al cerrar la sesión (24 dic)
- Transporte sigue guardada: TR-3 a TR-11 sin empezar. La rama no está unida al 5b; al unirla chocan 33 archivos (dinero y citas incluidos): se hace con sus pruebas, no a la ligera.
- La migración 0881 la usa el parche de Autos (`docs/diseno/plan/entregas/autos-1.patch`). La siguiente libre de este carril es la 0882.
- Seguridad · S-117 y S-122: parches en `docs/diseno/plan/entregas/`. `s-117.patch` va sobre `claude/integracion`; `s-122-y-s-117-sobre-confianza.patch`, sobre `claude/carril-confianza` (S-122 solo existe ahí). Sin migraciones. Al juntar las dos ramas, vale la versión de Confianza.
- El Paquete 6 trae la 0617 (Seguridad · S-98), que toca la devolución de un tramo: leer `4a5f0c752` antes de seguir con el dinero de los viajes.
- Seguridad · S-126 y S-127: `docs/diseno/plan/entregas/s-126-y-s-127-sobre-confianza.patch`, sobre `claude/carril-confianza` y **después** de `s-122-y-s-117-sobre-confianza.patch` (`git am -3`, probado sobre 575a7f793). Sin migraciones: 1363–1365 quedan sin usar. Dos pruebas nuevas (`sin-costo-vuelve-solo`, `plan-visita-repuesta`) entran en el reparto al regenerarlo.
- Inestable de antes, también sin este parche: `noche-cuentas` («dos pasadas a la vez: un aviso a cada uno») falla a ratos con un servidor encendido contra la misma base. `viaje-salidas` necesita que alguien haya abierto antes las salidas de `van-express-nyc` en una base recién sembrada.
