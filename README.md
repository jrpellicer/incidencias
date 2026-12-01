# Incidencias · IES Camp de Morvedre

Aplicación web (responsive) para grabar y gestionar incidencias del centro.

- **web**: Node.js 22 + Express (API y páginas) — `app/`
- **base de datos**: MySQL 8.4 — tablas y datos de prueba en `db/init/`
- **correo**: SMTP configurable en `.env`; por defecto, buzón de pruebas Mailpit

## Puesta en marcha

Necesitas Docker con Docker Compose.

```bash
docker compose up -d --build
```

| Qué | Dirección |
|---|---|
| Aplicación | http://localhost:8080 (desde el móvil: `http://IP-del-servidor:8080`) |
| Correos de prueba (Mailpit) | http://localhost:8025 |

La primera vez MySQL crea la base de datos, las tablas (`db/init/01_esquema.sql`) y carga los
datos de prueba del Excel (`db/init/02_datos_prueba.sql`). Tarda en torno a medio minuto.

Usuarios de prueba: `jr.pellicermarco@edu.gva.es`, `mc.safontricharte@edu.gva.es`, `m.arnauhuerta@edu.gva.es`.

## Configuración (`.env`)

El fichero `.env` incluido trae valores de prueba. Antes de usarlo en serio cambia
`SESSION_SECRET`, `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD` y `APP_URL` (dirección real, para los enlaces de los correos).

### Enviar correos de verdad

En `.env` comenta el bloque "MODO PRUEBAS" (incluida la línea `COMPOSE_PROFILES=pruebas`) y rellena
el bloque "MODO REAL" con los datos de la cuenta que envía:

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=cuenta@gmail.com
SMTP_PASS=contraseña-de-aplicación
MAIL_FROM="Incidencias CAMP <cuenta@gmail.com>"
```

Después: `docker compose up -d` (y `docker compose stop mailpit` si seguía en marcha).
Con Gmail/Google Workspace hace falta una *contraseña de aplicación*, no la contraseña normal.

> Ojo: los usuarios de prueba tienen direcciones reales. En cuanto configures un SMTP real, los avisos les llegarán.

## Cómo funciona

- **Acceso**: solo el correo (sin contraseña de momento), con autocompletado sobre los usuarios de la base de datos.
- **Grabar incidencia**: tipo → aula (solo las aulas de los tipos de aula que admite ese tipo, tabla `incidencia_aula`) → descripción.
- **Responsable**: el del tipo de incidencia; si el tipo no tiene, el del aula. Si no hay ninguno se usa
  `RESPONSABLE_POR_DEFECTO` y, si está vacío, no se deja grabar.
- **Estados**: `Pendiente` (abierta), `Resuelta` o `No resuelta` (cerrada). Para cerrar es obligatorio el texto.
- **Propietario**: puede añadir información y cerrar. **Responsable**: añadir información, rebotar a otro usuario y cerrar.
- **Listados**: "Mis incidencias" y, si el usuario es responsable (aparece como tal en tipos o aulas, o tiene incidencias asignadas), "Recibidas".
- **Correos**: al grabar → propietario y responsable. En cada acción posterior → propietario; además se avisa
  al responsable (o al nuevo responsable, si se rebota) cuando la acción la ha hecho otra persona.
- Todo queda registrado en la tabla `seguimiento` y se ve en la ficha de la incidencia.

## Tareas habituales

```bash
docker compose logs -f app                 # ver actividad y envíos de correo
docker compose exec db mysql -uincidencias -p incidencias   # consola MySQL
docker compose down                        # parar (conserva los datos)
docker compose down -v                     # parar y BORRAR la base de datos (se recrea con los datos de prueba)
```

### Cambiar los datos de partida

Edita `datos/Base_de_Datos.xlsx` y regenera el SQL (requiere `pip install openpyxl`):

```bash
python3 tools/excel_a_sql.py datos/Base_de_Datos.xlsx db/init/02_datos_prueba.sql
docker compose down -v && docker compose up -d
```

Para añadir usuarios o aulas sin borrar nada, insértalos directamente en MySQL.

## Estructura

```
docker-compose.yml      servicios: db (MySQL), app (web), mailpit (solo pruebas)
.env / .env.example     configuración y credenciales SMTP
db/init/                esquema y datos de prueba (se ejecutan al crear la BD)
datos/                  Excel original
tools/excel_a_sql.py    genera el SQL de datos a partir del Excel
app/                    Dockerfile, servidor (src/) y web (public/)
```
