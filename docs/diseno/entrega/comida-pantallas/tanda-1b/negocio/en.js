/* Inglés de la tanda 1b, negocio. Se suma al de la tanda 2. */
for (const l of `Comida: quién viene a recoger|Food: who's coming to pick up
Lo nuevo va dentro de tu panel aprobado. Toca una para verla.|What's new lives inside your approved dashboard. Tap one to see it.
Quién viene a recoger|Who's coming to pick up
Rosa llega en unos 5 min|Rosa arrives in about 5 min
Rosa ya llegó|Rosa is here
Llegó y no está listo|Arrived, not ready yet
La lista|The list
Nadie ha avisado|No one has checked in
Calificaciones e instrucciones|Ratings and instructions
En el pedido|On the order
Juan, en Equipo|Juan, in Team
Alguien nuevo|Someone new
Instrucciones|Instructions
Comparte su llegada mientras viene. Se corta al recoger.|Sharing their arrival on the way. It ends at pickup.
Tenle el pedido a mano.|Have the order ready.
Todavía no está listo.|Not ready yet.
«Carro gris, lugar 3»|"Gray car, spot 3"
Carro gris, lugar 3|Gray car, spot 3
Amable. Rápido.|Friendly. Fast.
Invitar|Invite
Cada persona ve en su panel solo lo que tú le prendas.|Each person's dashboard shows only what you turn on.
Cocina. Ve Pedidos, Menú.|Kitchen. Sees Orders, Menu.
Recepción|Front desk
Encargado|Manager
Solo ver lo suyo|Only their own
Qué hace quien viene a recoger|What people do at pickup
Sale en su pedido. Dile por dónde entrar o a quién preguntar.|It shows on their order. Tell them which door to use or who to ask.
Entra por la puerta de la Wyoming y pregunta en la caja.|Use the Wyoming St door and ask at the register.
Sin teléfonos ni enlaces: para eso tienen el botón de llamarte.|No phone numbers or links: they have a button to call you.`.split('\n')) { const i = l.indexOf('|'); EN[l.slice(0, i)] = l.slice(i + 1); }
FR.unshift([/^(.+Juan only sees the average\.)$/, (x) => x], [/^(Driver\. .+)\. Ve Delivery\.$/, (x) => `${x}. Sees Delivery.`], [/^(\w+ is here)\. (.+)$/, (a, b) => `${a}. ${EN[b] || b}`], [/^(Rosa is here|Carmen is here|Luis gave Juan .*|.+ arrives in about \d+ min|Already here)$/, (x) => x]);
