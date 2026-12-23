# Recordatorios de auto y vehículos de una persona · Auto reminders and a person's vehicles

_Pantallas: Super Admin › Configuración (**Recordatorios de tu carro** e intervalos) y Super Admin › Personas › la ficha de una persona › **Vehículos**. Versión: 21 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
Controla los recordatorios que reciben los dueños de vehículos y te deja ver los vehículos de una persona al atender un caso.

**Configuración.**
- **Interruptor Recordatorios de tu carro.** Encendido, el barrido central manda recordatorios de servicio y avisos de retiros nuevos. Apagado, no sale ninguno, aunque la persona lo tenga encendido. Se lee antes de reclamar cada recordatorio.
- **Intervalos por omisión:** aceite (meses y millas), rotación (meses y millas) e inspección del estado (meses). Cada valor tiene límites; fuera de ellos no se guarda. Al cambiar un intervalo valen para ciclos nuevos; los ciclos en curso no se mueven.
- **Hora de los avisos:** los recordatorios salen solo dentro de una ventana de hora local de la ciudad, nunca fuera de las 7 AM y las 9 PM.

**Ficha de la persona.** Lista sus vehículos con año, marca, modelo, tipo, millaje y predeterminado. **Placa y VIN salen enmascarados: solo los últimos 4 caracteres**, y solo con el permiso de la sección que ya ve datos personales de esa persona. En modo solo lectura («ver como») no aparecen.

## Cómo se usa
1. **Configuración › Recordatorios de tu carro:** enciende o apaga el interruptor y guarda.
2. Cambia un intervalo, escribe el valor y guarda; si sale del límite, el mensaje dice el rango.
3. Para atender a una persona, abre **Personas › su ficha › Vehículos**.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Apagas el interruptor | Se detienen recordatorios y avisos de retiros nuevos. Los avisos del progreso del taller siguen. |
| Lo vuelves a encender | Lo vencido sale en la siguiente ventana de hora, sin repetir lo ya avisado en ese ciclo. |
| Un valor fuera de límites | No se guarda; se ve el rango permitido. |
| Persona con más de 10 vehículos (cuenta fusionada) | Los ves todos; solo uno queda como predeterminado. |
| Persona con cuenta en borrado, fusionada o sancionada | No recibe recordatorios ni retiros. |
| Vehículo quitado por la persona | No se le avisa; en la ficha sale como quitado, con sus datos enmascarados. |
| Entras con solo lectura | No ves placa ni VIN. |
| Persona borra su cuenta | Sus lecturas, servicios propios y recordatorios se eliminan en la purga y van en su archivo de datos. |

Cada cambio de Configuración queda en la auditoría.

## Preguntas frecuentes
**¿Puedo ver la placa completa?** No. Solo los últimos 4 caracteres.
**¿Puedo editar el vehículo de una persona?** No; la ficha solo muestra.
**¿Dónde veo si un aviso salió?** En los avisos enviados de esa persona.
**¿El negocio ve estos datos?** No; solo ve su propia cita.

## English

### What it does
It controls the reminders that vehicle owners receive and lets you see a person's vehicles when handling a case.

**Settings.**
- **Reminders for your car switch.** On, the central sweep sends service reminders and new recall notices. Off, none go out, even if the person has it on. It is read before each reminder is claimed.
- **Default intervals:** oil (months and miles), rotation (months and miles) and state inspection (months). Each value has limits; outside them it is not saved. Changing an interval applies to new cycles; cycles in progress do not move.
- **Notice hour:** reminders go out only within a local-time window of the city, never outside 7 AM and 9 PM.

**The person's record.** It lists their vehicles with year, make, model, type, mileage and default. **Plate and VIN are masked: last 4 characters only**, and only with the permission of the section that already sees that person's personal data. In read-only mode («view as») they do not show.

### How to use it
1. **Settings › Reminders for your car:** turn the switch on or off and save.
2. To change an interval, type the value and save; if it is out of limits, the message gives the range.
3. To help a person, open **People › their record › Vehicles**.

### What happens in each case
| Case | What happens |
|---|---|
| You turn the switch off | Reminders and new recall notices stop. Shop progress notices continue. |
| You turn it back on | What is due goes out in the next hour window, without repeating what was already sent in that cycle. |
| A value out of limits | It is not saved; the allowed range shows. |
| Person with more than 10 vehicles (merged account) | You see all of them; only one stays as default. |
| Person whose account is being deleted, merged or sanctioned | They get no reminders or recall notices. |
| Vehicle removed by the person | They are not notified; in the record it shows as removed, with its data masked. |
| You enter read-only | You do not see plate or VIN. |
| Person deletes their account | Their readings, own services and reminders are removed in the purge and go in their data file. |

Every Settings change is logged in the audit.

### FAQ
**Can I see the full plate?** No. Only the last 4 characters.
**Can I edit a person's vehicle?** No; the record only displays.
**Where do I see whether a notice went out?** In that person's sent notices.
**Does the business see this data?** No; it sees only its own appointment.
