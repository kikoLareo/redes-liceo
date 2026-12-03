# Redes · HC Liceo

Herramienta del equipo de redes del HC Liceo (Kiko, Adri y Gonga), pensada para el móvil: se instala en el iPhone como una app.

- **Inicio**: calendario de los próximos días y próximas tareas, filtrables por persona.
- **Calendario**: partidos (casa/fuera, OK Liga, Champions…), entrenos, trabajos y seguimientos, con filtros.
- **Sincronización** con el calendario de cada persona: `/cal/<token>.ics` (suscripción `webcal://`).
- **Tareas** (personas, fecha y hora, prioridad, partido, explicación y pasos) e **Ideas** de contenido. Se editan en un formulario con «Guardar» y «Descartar».
- **Partidos** editables uno a uno; OK Liga y Champions 2026/27 del Liceo incluidos (copiados a mano de los calendarios oficiales).
- **Vídeos de patrocinio 2026/27**: una tarea por patrocinador con un paso por vídeo y el progreso total.
- **Contactos y patrocinadores**, **archivos** (hasta 5 MB) y **equipo**.

## Estructura
- `public/`: la web (HTML, CSS y JS a mano, sin compilación) + manifest y service worker.
- `netlify/functions/api.mts`: datos y archivos en Netlify Blobs (`/api/datos`, `/api/escribir`, `/api/archivo`).
- `netlify/functions/cal.mts`: calendario `.ics` por persona.
- **Los datos no están en el repositorio**: viven en Netlify.

## Variables de entorno (Netlify)
- `CLAVE_EQUIPO`: clave que se comparte con el equipo. Enlace directo: `https://<web>/?k=<clave>`.
