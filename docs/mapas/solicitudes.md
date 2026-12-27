# Mapa · Solicitudes (cotización a hasta 3, pre-estimado, urgencia, pieza)

**Una sola tabla de rubros:** `SOL` (`apps/web/lib/solicitudes-comun.ts`). Un rubro que no está ahí no recibe solicitudes. Plan: `docs/diseno/plan/hogar-2.md`.

| Campo de `SOL` | Qué dice | Auto | Hogar |
|---|---|---|---|
| `cat` | la categoría | `NEG-AUTO` | `NEG-HOGAR` |
| `pq`, `cta` | la forma de cobro que admite «hasta 3» y el botón que le pide a su perfil (nulo: ninguno) | `cotiza`, `cotizar` | `pres`, nulo |
| `pre` | las formas que admiten pre-estimado con fotos | desde, cotiza | visita, hora, área |
| `va` | qué se liga a la solicitud | su vehículo | su casa |
| `una` | una abierta por… | servicio | especialidad (subcategoría) |
| `modos` | qué cuenta en los topes | `pq`, `pz` y `tr` | `pq` y `pre` juntos |
| `on`, `n`, `abiertas`, `dia`, `maxNeg` | sus claves de Configuración | `sol_pq_auto`, `sol_pq_*` | `sol_pq_hogar`, `sol_hg_*` (0756) |

## Dónde está cada cosa (`apps/web/lib/solicitudes.ts`)
| Qué | Dónde |
|---|---|
| Pedir a varios | `pedirPq` → `pedirPqAuto` o `pedirPqHogar` |
| La lista de Hogar | `candHogar`: subcategoría del servicio pedido, zona, millas y `motivo` (`fuera`, `sin_punto`, `duenos`) |
| Quién puede recibir en Hogar | `RECIBE_HOGAR(sub)`: activo, sin cierre, `solicitud_admitida`, cotizaciones sin pausa y bajo su tope. La usan la lista, el pre-estimado y el reenvío |
| Si la casa queda dentro | `MOTIVO_CASA`, con `ZONA` y `PUNTO_CASA` de `lib/zona-llega.ts`. Sin punto no se promete |
| Candados | `candadosHogar`: negocios en orden (`sol:<negocio>`), después la persona (`pq:<persona>`), después las filas |
| Topes de la persona | `topesHogar` y `cuentaPq`; cada reenvío (`form.re`) cuenta en el día |
| Mandar otra vez | `solicitudCliente`, acción `reenviar`: interruptor, zona, servicio vivo, una abierta y topes |
| Abierta (topes y repetida) | `ABIERTA_PQ`: sin respuesta, con un precio que vale (`valid_until`, desde el primer precio) o con alguien que todavía puede contestar; con puros «no» no cuenta |
| Vencer | `vencerSolicitudes`: sin ningún precio al pasar el plazo, aunque alguno dijera «no»; `pq_exp` avisa a la persona una vez, solo en «hasta 3» de Hogar |
| Urgencias | `candEm` y `llamarDesde`: los dos leen `ATIENDE_HOY` (abierto, no cerró hoy, no se fue) |

## La base
- `service_requests.subcategory_id` y `form.origen`: de qué servicio salió. La 0755 valida la subcategoría de Hogar; una urgencia no lleva.
- `customer_answers`: lo que contesta la persona. Nunca va dentro de `form`.
- `solicitud_admitida(negocio, subcategoría)` (0757, 0758): la mudanza, con su licencia declarada según `license_rules` (clase `licencia_mudanza`); sin subcategoría en el servicio, manda la del negocio.

Pruebas: `hogar-hasta-3.cjs` (Hogar), `c2a-cotizar.cjs` (Auto), `pq4e.cjs` y `pre4e.cjs` (pantallas). Guardianes: `pqTopesYUnaAbierta`, `solicitudHogarPorOficio`, `zonaUnaSolaRegla`.
