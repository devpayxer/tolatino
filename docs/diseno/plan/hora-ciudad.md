# La hora de cada ciudad (OA) · plan de una página (2 ene) · espera el SÍ

Sigue a `todo-el-pais.md` (23 dic): la pieza única y el guardián **ya existen**. Los «~150 archivos» son de antes; queda menos.

## 1. Lo que queda (contado el 2 ene sobre esta rama)
- **App:** 183 líneas con la zona escrita en 80 archivos, y 8 fechas sin zona en 7 (`node guardianes/fragmentos/todo-el-pais.mjs --contar`). Fuera de `apps/web/app` y `lib`, ninguna.
- Por dueño (un archivo cuenta una vez, por su uso principal; aproximado):

| Dueño | Archivos | Líneas | Zona |
|---|---|---|---|
| (a) negocio | 22 | 31 | la de su ciudad |
| (b) evento, cita a domicilio, entrega, viaje, puerta | 16 | 27 | la del lugar; en un viaje, salida en la del origen y llegada en la del destino |
| (c) ciudad que mira la persona | 4 | 5 | la de esa ciudad |
| (d) equipo To'Latino | 22 | 72 | `ZONA_CASA`, con nombre |
| (e) plazos de dinero | 23 | 56 | la del negocio o de la cuenta que cobra; lo global (conciliación), casa |

- **Base:** 39 funciones o vistas vivas nombran la zona o usan «hoy» sin zona. 27 solo como respaldo (bien). De 12 fijas, 9 son de la casa (resúmenes y costos); **3 hay que cambiarlas**: `link_confirmar_pasa` (ciudad del envío), `plazos_alargar` y `refrescar_filtros_hogar` (`current_date`). Valores por defecto `day`: casa. `cities.timezone` **nace con Este** si se olvida: se quita ese valor por defecto.
- **Zonas escondidas:** sin desfases fijos (-5, -4). Los `toISOString().slice(0,10)` revisados suman días a una fecha sin hora (bien); dudosos: `ninos-sigue.ts:25` y `alcohol-ramp.ts:43` (día UTC). `evt-liquidacion.ts:640` hace `to_char` sin zona. Los `getUTC*` y `timeZone:"UTC"` (243 líneas) solo los miré por encima: se repasan en cada tanda. Base y servidor corren con `TZ=America/New_York`, que hoy tapa lo que no dice zona.
- **Tareas:** las que van a un negocio o persona ya miran `cities.timezone` en lo visto; las globales (reporte diario, conciliación, métricas) son de la casa. Los relojes de GitHub (UTC) no los ve ningún usuario.

## 2. La pieza única (ya está)
`lib/zona.ts` (`fechaEn`, `fechaConSigla`, `instanteEn`, `minutoEn`), `hoyEn` y, en la base, `zona_ciudad/negocio/persona`. La zona sale de `cities.timezone` y la manda el servidor; nunca la del teléfono.
- **Si falta:** para mostrar, la de la casa; para calcular, error (`zonaExacta`).
- **Hueco por cerrar:** la sigla («CST») se compara hoy contra la casa; en las pantallas del cliente debe compararse contra **su** ciudad (alguien de Los Ángeles no necesita leer «PST» en un negocio de Los Ángeles).

## 3. Casos
| Caso | Qué pasa |
|---|---|
| Marzo (2:30 no existe) / noviembre (1:30 dos veces) | 3:30 una vez / la primera; 24 h son 24 h |
| Medianoche | «hoy», cupo por día y cierre del día (4 AM) son los del lugar |
| Arizona | `America/Phoenix`: verano como Los Ángeles, invierno una hora más |
| Negocio en una ciudad, persona en otra | la hora del negocio, con sigla si su reloj difiere; no se convierte |
| Avisos | el texto en la hora del lugar; las horas de silencio, en la de la persona |
| Recibos, horarios, boletos y puerta | la del lugar; la puerta sin señal usa la zona que bajó con el evento |
| Pagos programados | la ciudad de la cuenta que cobra; en Stripe, la fecha tal como la manda |

Las cinco ciudades de hoy: **nada cambia**. Se demuestra con `pais-zona` (texto idéntico en 400 instantes, ES/EN) y, en cada tanda, comparando antes y después con sus pruebas. Pruebas nuevas: negocios en Chicago, Phoenix y Los Ángeles, con el navegador en otra zona (`timezoneId`).

## 4. Comparación (fuentes consultadas el 23 dic, no releídas hoy; enlaces en `todo-el-pais.md` §3)
- **Square:** el día de un local es el de su zona y una suma de locales suma días locales. Su tablero usa la zona del aparato y se quejan: no se copia.
- **DoorDash** y **Uber Eats:** informes en la hora local del comercio, y el archivo dice la zona.

## 5. Tandas (primero lo que nadie más toca)
| # | Qué | Quién | Peso |
|---|---|---|---|
| 0 | Guardián: además caza `to_char` sin zona y el día UTC de «ahora», con su «al revés». La lista solo baja (`TOPES` al número nuevo tras cada tanda) | Sonnet | 5 % |
| 1 | Pantallas que leen negocio y cliente (a, b, c) y la sigla contra su ciudad | Sonnet | 20 % |
| 2 | Reparto, Mandao, envío, viaje, puerta | Sonnet; topes de cobro, Opus | 15 % |
| 3 | Dinero y plazos (e) | Opus + una revisión | 20 % |
| 4 | Base: 1528 (tres funciones) y 1529 (`cities.timezone` sin defecto); 1530-1531 de reserva. Aviso antes de usarlas | Opus + una revisión | 10 % |
| 5 | Super Admin e informes (d) | Sonnet | 20 % |
| 6 | Lo ocupado: `admin/Colas`, `admin-colas`, `comision-aviso`, `dinero-alertas`, `pedir.ts`, `panel/Pedidos`, y lo que toquen los carriles al entregar | Sonnet | 5 % |
| 7 | Verificación NY y recorrido como persona | yo | 5 % |

**Costo:** unas 12 a 14 horas de sesión, **2 días**. Por tanda, en el orden de la tabla: 0,7 · 2,5 · 2 · 2,5 · 1,5 · 2,5 · 0,5 · 1 h (es estimación). El **% de los tokens de la semana no lo puedo medir desde aquí**; la columna «Peso» es la parte de este mandato. Tras las tandas 0 y 1 mido con `scripts/medir/proceso.py` y corrijo.

## 6. Dos cosas que necesitan tu sí aparte
1. Hay guardianes que exigen el literal del Este. Los de la casa (reporte diario, cobros por día, índices) **se quedan**, y esas líneas pasan de «pendiente» a la lista de la casa de `todoElPais`, cada una con motivo: esa lista crece. El de `link_confirmar_pasa` pasa a exigir la ciudad del envío (vigila más), en commit aparte; te enseño antes el texto viejo y el nuevo.
2. Quitar el valor por defecto de `cities.timezone` puede pedir que alguna semilla o prueba diga la zona al crear una ciudad. Solo se añade el dato; no se toca lo que comprueba.
