# Ideas investigadas para CasaPanel v0.6.0

Resumen breve de la investigación previa a ampliar la app: paneles familiares,
proyectos self-hosted y aplicaciones de organización del hogar. La idea no es
copiar una aplicación entera, sino quedarnos con lo que una familia usaría sin
tener que aprender un sistema nuevo.

## Qué se repite en los proyectos que funcionan

- **Calendario familiar compartido.** Cozi, FamilyWall, OpenFamily, Homi,
  FamilyOS y Lucarne ponen el calendario en el centro. En CasaPanel ya hay
  tareas con fecha, recordatorios y días especiales, pero estaban separados:
  juntarlos en un mes claro ayuda a ver la semana de un vistazo.
- **Menú semanal conectado con la compra.** Cozi, Mealie, Tandoor, Grocy,
  OpenFamily y Home Screens relacionan comidas e ingredientes. Para una casa
  no hace falta un recetario completo: basta escribir el plato y pasar sus
  ingredientes a la lista de la compra.
- **Reparto visible y justo.** Sweepy/Tody y los paneles con tareas muestran
  quién hizo qué. CasaPanel ya tiene «creado por» y actividad; el siguiente
  paso natural es convertir el sorteo de fregar en sorteos con historial,
  para que el reparto se vea y no recaiga siempre en la misma persona.
- **Pantalla de hoy sin buscar.** DAKboard, MagicMirror, Home Screens,
  Kinwall y HomeOS combinan reloj, tiempo, próximo recordatorio, compra y
  tareas. CasaPanel ya tiene saludo y resumen; añadir el tiempo de hoy y
  avisos de vencimientos lo acerca a esa idea sin convertirlo en un panel de
  pared complicado.
- **Fotos, texto grande y calma para padres mayores.** Family Frame,
  2life.app, CareMate365 y Claris Companion insisten en letra grande, pocos
  botones, recordatorios claros y animaciones tranquilas. Por eso las
  animaciones nuevas son cortas, útiles y se apagan en letra grande o si la
  persona lo prefiere.
- **Caducidades y mantenimiento.** Grocy destaca por despensa, caducidades,
  equipamiento y diario de tareas. Su interfaz completa es demasiado densa
  para esta familia, pero sí encaja una lista sencilla de «Casa al día»:
  caldera, filtros, ITV, seguros, DNI o pasaporte con próxima fecha y aviso.
- **Privacidad y sin suscripción.** Prism, OpenFamily, Homi, FamilyOS,
  Lucarne y HomeOS venden justo lo que ya tiene CasaPanel: datos en casa,
  sin nube obligatoria y sin pagar cada mes. La ubicación permanente de
  FamilyWall, en cambio, no encaja con esta filosofía sencilla.

## Qué hemos elegido para v0.6.0

1. **Sorteos de verdad**, editables y con historial: quién friega, basura,
   cocinar el domingo, elegir película y los que cree la familia.
2. **Calendario familiar mensual** que junta tareas con fecha,
   recordatorios, días especiales y vencimientos.
3. **Menú semanal** con comida y cena por día e ingredientes que pasan a la
   compra con un botón.
4. **Tiempo de hoy en Inicio** con Open-Meteo, ciudad elegida por la persona
   administradora, caché en el navegador y ningún bloqueo si no hay internet.
5. **Casa al día**: mantenimiento y documentos importantes con caducidad,
   aviso y botón para renovar sumando meses.
6. **Animaciones útiles y cortas**: entrar en una página, marcar una casilla,
   arrastrar, avisos, progreso y ruleta del sorteo; apagables por persona.

## Qué dejamos fuera por ahora

- Inventario completo de despensa tipo Grocy: potente, pero exige registrar
  entradas y salidas; demasiado trabajo diario.
- Ubicación en tiempo real: invasiva y no necesaria para organizar la casa.
- Recetario completo con importación web: Mealie/Tandoor ya lo hacen muy
  bien; CasaPanel solo necesita el menú de la semana.
- Puntos y competición agresiva: en una familia con padres mayores funciona
  mejor ver el reparto justo que una clasificación.

## Fuentes

- Home Screens, alternativa self-hosted a DAKboard/MagicMirror:
  https://github.com/home-screens/home-screens
- Comparativa de paneles familiares con calendario, tiempo y recordatorios:
  https://eztoolset.com/best-raspberry-pi-dashboard-software-for-calendars-weather-and-family-reminders-2026-guide/
- Prism frente a Skylight, DAKboard y MagicMirror:
  https://sandydargoport.github.io/prism/alternatives/
- OpenFamily, organizador familiar self-hosted:
  https://github.com/NexaFlowFrance/OpenFamily
- HomeOS, panel familiar para pantalla de cocina:
  https://github.com/danialkhilji/HomeOS
- Homi, organizador familiar self-hosted:
  https://github.com/thecybermacgyver/homi
- FamilyOS, organizador familiar self-hosted:
  https://github.com/onurceri/family-os
- Lucarne, centro familiar self-hosted:
  https://github.com/el-dud3rino/Lucarne
- Kinwall, calendario y rutinas para pantalla familiar:
  https://github.com/JohnDuprey/kinwall
- Comparativa de aplicaciones de organización del hogar:
  https://www.serplark.com/blog/best-household-management-apps/
- Grocy, gestión doméstica con caducidades y mantenimiento:
  https://freevpslab.com/posts/self-host-grocy-free-2026/
- Mealie frente a Tandoor y Grocy para menú y compra:
  https://sumguy.com/mealie-vs-tandoor-vs-grocy/
- Family Frame para padres mayores:
  https://ourfamilyframe.com/
- 2life.app, marco familiar con recordatorios suaves:
  https://www.2life.app/
- CareMate365 para familia y padres mayores:
  https://caremate365.com/
