# DO-2 · Doctores: catálogo y alta (plan de una página)

Carril Doctores · migraciones 1071–1079 · sigue a DO-1. Sale de `doctores-completa.md` §6 y de `carril-servicios.md` S-3. Doctores sigue apagada.

## Qué deja hecho
| Pieza | Qué | Depende de |
|---|---|---|
| **1 · Formas** | `desde`, `cotiza` («se dice en la consulta») y `pack` (rótulo «6 sesiones $X»; se aparta la primera, se paga en el consultorio) en `lib/cobro/salud.ts`, `limpiarSP`, `precioSalud`, el panel y la ficha. `hora`, `visita` y `mes` entran como forma, pero sus sugeridos se quedan apagados con su motivo hasta DO-5 (dirección) y DO-6 (equipo). Ninguna crea retención ni cobro | — |
| **2 · Catálogo** | `packages/db/catalogo/doctores.json` desde el archivo de carga aprobado (rama de Integración, `plan/carga/doctores.json`), con el generador de siempre. Lo de permiso y lo de abogado, apagado con su motivo (DH). «Privado» pasa a ser marca de servicio | 1 |
| **3 · Preguntas** | Solo logística. Las que dicen algo de la salud («¿Es un caso de compensación del trabajo?», «¿Vas en silla de ruedas?», «¿Te indicaron ir en ayunas?») no se guardan como respuesta: pasan a aviso fijo (`notice`), como en Belleza | 2 |
| **4 · Alta** | Con la categoría encendida, publicar crea los servicios de verdad (S1); el alta pregunta idiomas y ya no nace «Habla español» sin decirlo; sugiere por especialidad; licencia **del negocio** para farmacia, laboratorio y agencia (S9) | 2, `license_rules` |
| **5 · Qué cubre cada seguro** | Por servicio, el consultorio marca con qué seguros es gratis (decisión 5). Sin marca, «Pregunta tu copago» | 1 |
| **6 · Aseguradoras por estado** | Llave (estado, clave), planes de Medicaid por estado, `user_insurances` con su estado, y su pantalla en el Super Admin | `estado_negocio` (País, 0782) |
| **7 · Palabras** | Farmacia, laboratorio, equipo y veterinario no leen preguntas de médico («¿para tu hijo?», dolor de pecho) | 2 |
| **8 · Buscar por necesidad** | «examen para el trabajo», «vacunas de la escuela», «limpieza dental»: por los sinónimos de los sugeridos | 2 |

## Comparado con (BU)
Zocdoc: motivo de visita y seguro antes de ver horas. Solv: precio sin seguro a la vista antes de reservar. Ninguna vende paquetes en la app: por eso aquí es solo un rótulo.

## Reglas que nacen con guardián y «al revés»
1. Ninguna forma de Salud crea depósito, retención ni cobro. 2. Un sugerido con permiso o de abogado no sale sin su permiso verificado (`control-en-todo-lector`). 3. Ninguna pregunta de un sugerido de Salud pide un dato de salud.
4. «Gratis con tu seguro» sale solo con el seguro que marcó el consultorio. 5. Una aseguradora se lee con su estado.

## Casos límite
«Desde» junto con «según tus ingresos»; un seguro que lo cubre (manda el seguro, no el «desde»); un paquete con seguro; una persona que se muda de estado con un seguro guardado; un consultorio que cambia de especialidad.

## Costo
11 a 13 horas y 27 % según el plan aprobado. Opus: 1, 2, 5 y 6; Sonnet: 4, 7 y 8. Revisión en dos miradas al final.
