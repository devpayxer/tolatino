# Comida hecha en casa: el permiso también por lo que declara (plan de una página)

24 dic 2026 · Carril Comida 2 · Encargo de la coordinación, de acuerdo con Productos. Permisos: lo revisa otro modelo y nace con su guardián y su «al revés».

## Qué hay hoy
- El permiso se pide por **especialidad** (`subcategory_controls`, 0570): cuatro de Comida piden `licencia_alimentos_casa`.
- En el alta, quien vende comida dice dónde cocina. «Cocino en mi casa» queda en `businesses.works_from_home` y ya lo usa DoorDash (`drive_cocina_casa`, 0421).
- Falta unirlos: la declaración tiene que pedir el permiso igual que la especialidad, y lo decide el servidor.

## Con quién se compara
- **DoorDash y Uber Eats:** piden el permiso de comida según dónde se cocina, no según el tipo de plato. Se toma: manda la cocina.
- **Castiron y Hotplate (venta de comida casera):** el vendedor declara que cocina en casa y ve qué le pide su estado. Se toma: decirle qué le falta en el mismo lugar donde lo resuelve.
(De conocimiento general; sin página abierta hoy.)

## Reglas (cada una es una prueba)
1. Un negocio de Comida que declara que cocina en su casa necesita el permiso de comida casera vigente para vender **cualquier** plato, tenga la especialidad que tenga.
2. Se suma a lo que ya pide su especialidad; nunca lo quita ni lo sustituye. Si es el mismo permiso, se pide una vez.
3. Solo cuenta con la lista de Comida encendida, como el resto de los permisos (`categories.catalog_on`).
4. Lo publicado antes de que empiece el permiso sigue saliendo, con la misma fecha y el mismo plazo que la especialidad «Comida casera» (`NEG-FOOD-01`). Lo nuevo, no.
5. Lo decide la base en un solo sitio (`articulo_permitido`): ficha, Buscar, pedido, combos, novedades y la fuerza del perfil dicen lo mismo.
6. El dueño lo ve en «Tus licencias» con lo que falta y qué platos no salen. El equipo lo ve en su cola, como las demás.
7. Un negocio que no es de Comida y trabaja desde casa (un taller, una estilista) no cambia.
8. El dueño no cambia la declaración: si pudiera, bastaría con desmarcarla. La corrige el equipo desde Negocios › su ficha › «Dónde cocina», con motivo y auditoría, cuando se muda a un local o lo dijo mal. Pasar a «local» enseña su dirección: la hoja lo avisa.

## Piezas
| Pieza | Archivos |
|---|---|
| 1. Base | migración 0859: `cocinas_de_casa()` (la lista, leída una vez por consulta), `articulo_permitido`, `articulo_en_estado`, `novedad_permitida`, `perfil_fuerza` |
| 2. Lo que se ve | `lib/visible-publico.ts` (el mismo texto en sus cuatro definiciones), `lib/permisos-negocio.ts` |
| 3. Guardián y prueba | `controlEnTodoLector` (se endurece), su «al revés», prueba contra la base |
| 4. Ayuda ES/EN y capturas | la del panel de licencias |

No toca `lib/pedir*`, `lib/mercado*` ni el alta: ya leen esas definiciones.

Costo estimado: medio día, alrededor del 2 % de los tokens de la semana.
