# CUPFI · Red de Vinculación Empresarial FI-UNLZ

Plataforma web para conectar graduados y empresas vinculadas a la Facultad de
Ingeniería de la Universidad Nacional de Lomas de Zamora: cada graduado puede
cargar una o varias empresas propias, con sus servicios/productos y sus
necesidades, y el sistema detecta automáticamente qué empresas de otros
graduados pueden cubrir esas necesidades (y viceversa).

Es un sitio estático (HTML + CSS + TypeScript, sin backend propio) que usa
[Vite](https://vitejs.dev) como build tool y
[Supabase](https://supabase.com) como backend (autenticación, base de datos y
almacenamiento de archivos). El resultado del build sigue siendo HTML/CSS/JS
plano — Vite solo empaqueta, tipa y optimiza durante el desarrollo, no agrega
ningún servidor propio.

## Estructura del proyecto

```
CUPFI/
├── index.html                 # Punto de entrada de la app (lo usa Vite)
├── package.json                # Dependencias y scripts (dev/build/test)
├── vite.config.ts              # Configuración de Vite + Vitest
├── tsconfig.json                # Configuración de TypeScript (strict)
├── .github/workflows/deploy.yml # Build + deploy automático a GitHub Pages
├── assets/
│   ├── css/style.css          # Estilos (incluye responsive)
│   └── js/
│       ├── types.ts           # Tipos de la base (Database) + tipos de dominio de la app
│       ├── supabaseClient.ts  # Cliente de Supabase (URL + publishable key)
│       ├── auth.ts            # Registro / login / logout / perfil / recuperar contraseña
│       ├── empresas.ts        # CRUD de empresas, ofertas/necesidades (ítems), categorías y logos
│       ├── matching.ts        # Motor de conexiones (necesidades ↔ ofertas por categoría) y sus estados
│       ├── conexiones.ts      # Aceptar / rechazar / retirar conexiones + chat (datos)
│       ├── webmaster.ts       # Bitácora, resumen de contacto y permiso de webmaster (datos)
│       ├── contexto.ts        # Estado compartido entre main.ts y los módulos ui-*.ts
│       ├── ui-conexiones.ts   # Pantalla Vinculación, aviso de match y chat privado
│       ├── ui-webmaster.ts    # Pestaña Webmaster (bitácora, conexiones, solicitudes, categorías, sectores)
│       ├── directorio.ts      # Búsqueda de empresas en la base (buscar_empresas) y servicio Georef
│       ├── ui-directorio.ts   # Directorio: filtros combinables, chips, orden y "Ver más"
│       ├── ui-ubicacion.ts    # Formulario: sector de la lista, localidad oficial y mini mapa
│       ├── ui-admin.ts        # Pantalla Admin con búsqueda, filtros y páginas
│       ├── ui-graduados.ts    # Directorio de graduados (búsqueda y "Ver más")
│       ├── ui-listas.ts       # Paginador y buscador de usuarios con sugerencias
│       ├── paginar.ts         # Lecturas completas en tandas (sin el corte de 1000 filas)
│       ├── ui-guia.ts         # Guía tipo chatbot (primer ingreso + preguntas frecuentes)
│       ├── utils.ts           # Helpers (escape HTML, validaciones, mensajes de error)
│       ├── main.ts            # UI: navegación, renderizado, listeners
│       └── *.test.ts          # Tests (Vitest) de matching.ts y utils.ts
├── sql/
│   ├── 001_schema.sql                     # Esquema completo y consolidado (correr en un proyecto nuevo)
│   ├── 005_seed_demo_empresas.sql         # (Opcional) 17 empresas de ejemplo para poblar el directorio
│   ├── 011_empresa_uid_on_delete_set_null.sql # Migración para el proyecto ya existente (ver más abajo)
│   ├── 012_etapa1_conexiones.sql          # Categorías, conexiones, chat, webmaster, bitácora y guía
│   ├── 013_solicitudes.sql                # Solicitudes (buscar y pedir/ofrecer) y carga rápida de ítems
│   ├── 014_blog.sql                       # Blog: publicaciones, fotos/videos, comentarios, me gusta, moderación
│   ├── 015_normas_seguridad.sql           # Normas: contacto personal protegido, links seguros, claves temporales
│   ├── 016_busqueda_sectores_ubicacion.sql # Búsqueda escalable, sectores fijos, ubicación normalizada
│   ├── 017_sin_limite_red.sql             # Vinculaciones en la base, CUIT único, chats largos
│   ├── 018_resumen_red.sql                # Totales públicos para la página principal (sin nombres)
│   ├── 019_resumen_zonas.sql              # Zonas principales por partido (sin mapa)
│   └── historial/                         # Migraciones ya aplicadas al proyecto actual (solo referencia,
│                                           # no hace falta correrlas en un proyecto nuevo: 001 ya las incluye)
├── supabase/functions/admin-update-user/  # Edge Function (opcional): admin edita email/contraseña
│                                           # de cualquier usuario sin verificación (ver más abajo)
└── README.md
```

## Cómo funciona la vinculación (lo central del programa)

- Un graduado puede registrar **una o varias empresas propias** (pestaña
  "Agregar"). Cada empresa carga sus **servicios / productos** (lo que
  ofrece) y sus **necesidades sin cubrir**. Cada uno es un ítem con
  **categoría** y **subcategoría** (por ejemplo *Soldadura › TIG*). La
  subcategoría se elige de una lista sugerida o se escribe libremente; si
  ninguna categoría encaja se usa **Otros** describiendo qué es.
- Las categorías y sus subcategorías sugeridas viven en la base (tabla
  `categorias`) y las administran los **webmasters** desde su pestaña.
- **Conexión** = *A necesita [categoría] ← B la ofrece*. Se ramifica por
  subcategoría: misma subcategoría = **Coincidencia exacta**; misma
  categoría con distinta subcategoría = **Misma categoría**. En *Otros* solo
  hay conexión si el detalle es idéntico. Si B también necesita algo que A
  ofrece, es otra conexión aparte.
- **Doble aceptación:** cada empresa ve sus conexiones en "Vinculación →
  Mis conexiones" agrupadas por estado: *Sugerida*, *Esperando a la otra
  empresa* (yo acepté), *La otra empresa ya aceptó* (falta la mía),
  *Match* y *Rechazada*. Cualquier usuario de la empresa puede aceptar en su
  nombre. Antes del match se puede **retirar** la aceptación o
  **rechazar** (el rechazo no se puede deshacer y deja de sugerirse a ambas).
- Al llegar a un **match** se recomiendan las demás coincidencias abiertas
  entre esas dos empresas (en ambas direcciones) y se habilita el **chat
  privado**: uno por par de empresas, con una pestaña por cada conexión en
  match.
- "Vinculación → Toda la red" muestra, solo para consulta, todas las
  coincidencias detectadas entre todas las empresas.
- Nunca se conectan entre sí empresas que comparten algún usuario
  (administrador principal o asociado), igual que antes.
- Una empresa puede tener, además de su administrador principal, **otros
  usuarios asociados** (por ejemplo varios socios con cuentas
  separadas): un admin los agrega o quita desde "Gestión de empresas"
  → ícono de personas. Cualquiera de esos usuarios puede editar la
  empresa y responder sus conexiones.

## Webmaster, bitácora y guía

- **Webmaster** es un permiso que solo puede tener un admin. El primero se
  asigna una vez desde el SQL Editor (ver "Configuración inicial"); después
  solo un webmaster lo da o lo quita a otros admins, desde el panel Admin →
  Usuarios. Si a alguien le quitan el rol admin, pierde también el permiso.
- La pestaña **Webmaster** tiene:
  - **Bitácora**: todos los movimientos (inicio/cierre de sesión, registros,
    perfiles, roles y permisos, altas/ediciones/bajas de empresas y de sus
    ofertas/necesidades, asociaciones, categorías, aceptar/rechazar/retirar
    conexiones, match y "mensaje enviado"). Con filtros por usuario, acción y
    fechas. Nadie puede editarla ni borrarla desde la app.
  - **Conexiones**: todas, con su estado, quién aceptó y cuándo, y si hubo
    contacto (cantidad de mensajes por empresa, primer y último mensaje).
  - **Categorías**: alta, edición (renombrar actualiza todas las empresas) y
    baja (no se puede borrar una categoría en uso, ni "Otros").
- **Privacidad del chat:** el texto de los mensajes solo lo pueden leer los
  usuarios de las dos empresas de la conexión. Ni admins ni webmasters
  (lo hace cumplir la base con RLS, no la pantalla); la bitácora registra que
  se envió un mensaje, nunca su contenido. Dos salvedades a tener en cuenta:
  quien tenga acceso al dashboard de Supabase puede ver todas las tablas, y
  un admin que se agregue a sí mismo como usuario asociado de una empresa
  pasa a leer sus chats (queda registrado en la bitácora como
  "Usuario asociado a empresa").
- **Guía:** en el primer ingreso de cada usuario se abre un recorrido paso a
  paso (queda guardado en su cuenta, no reaparece en otros dispositivos).
  Después está siempre disponible en el botón **Guía** (abajo a la derecha)
  con preguntas frecuentes y la opción de repetir el recorrido. Las
  respuestas están en `assets/js/ui-guia.ts`; no usa IA ni servicios externos.

## Cómo funciona la seguridad

- La base de datos usa **Row Level Security (RLS)**: cada tabla define
  explícitamente quién puede leer, insertar, actualizar o borrar filas. El
  cliente nunca decide esto, lo decide Postgres.
- El modelo actual es **"todo requiere login"**: hace falta una cuenta y
  sesión iniciada para ver el directorio de empresas y de graduados, y para
  cargar organizaciones.
- La clave que usa el navegador (`sb_publishable_...`) es la **publishable
  key** de Supabase: está pensada para exponerse públicamente en el cliente.
  La protección real la da RLS, no el secreto de esa clave.
- La `service_role key` (secreta, se salta RLS por completo) **nunca debe
  estar en código que corre en el navegador**. La única excepción en este
  proyecto es la Edge Function opcional
  [`supabase/functions/admin-update-user`](supabase/functions/admin-update-user/index.ts)
  (ver "Edición de usuarios por un admin" más abajo): corre en el servidor
  de Supabase, no en el sitio, y valida que quien la llama sea admin antes
  de usar esa clave.
- Por eso, borrar cuentas de usuario (no solo empresas) **no está
  implementado en el navegador**: hacerlo requeriría la `service_role key`
  del lado del cliente, lo cual sería un riesgo de seguridad grave. Para dar
  de baja a un usuario, hacelo desde el dashboard de Supabase
  (Authentication → Users).
- Todo el HTML dinámico pasa por una función `esc()` que escapa caracteres
  especiales antes de insertarse en la página, para evitar XSS. El campo
  "sitio web" de una empresa valida que empiece con `http://` o `https://`
  antes de guardarse, para que no se pueda cargar un esquema de URL
  peligroso (por ejemplo `javascript:`).
- Los logos se validan en tamaño (máx. 800 KB) y tipo de archivo (imágenes
  únicamente) antes de subirse.
- Nadie puede auto-promoverse a admin ni "transferir" una empresa: dos
  triggers en la base de datos (`prevent_role_change` y
  `prevent_empresa_uid_change`, definidos en
  [`sql/001_schema.sql`](sql/001_schema.sql); su historia de refinamiento
  está en [`sql/historial/`](sql/historial/)) ignoran cualquier intento de
  cambiar `profiles.role` o `empresas.uid` desde el cliente, salvo un caso: un
  usuario que ya es admin sí puede cambiar el rol de **otro** usuario, desde
  el panel Admin de la app (buscar usuario → "Hacer admin" / "Quitar admin").
  Un usuario común nunca puede tocar su propio rol ni el de nadie más.

## Cuenta de usuario

- Cada graduado puede **editar su propio perfil** (nombre, apellido,
  teléfono, email) desde el botón de lápiz junto a su nombre en la barra
  superior. Si cambia el email, Supabase le manda un correo de
  confirmación a la dirección nueva; hasta que lo confirma, el login
  sigue siendo con el email anterior (esto depende de la opción
  "Confirm email change" en Authentication → Providers → Email; si está
  activada, según la versión del proyecto puede pedir confirmar también
  desde la casilla anterior).
- Desde el mismo modal de perfil hay un botón **"Cambiar contraseña por
  email"**: manda un correo con un link para definir una contraseña
  nueva, igual que la recuperación de contraseña del login.
- Hay **recuperación de contraseña** ("¿Olvidaste tu contraseña?" en la
  pantalla de login): envía un email con un link que trae de vuelta a la
  app para definir una contraseña nueva. Usa el mismo mecanismo nativo de
  Supabase Auth que la confirmación de cuenta, así que respeta el Site URL
  configurado (ver más abajo).

## Configuración inicial en Supabase (una sola vez)

`sql/001_schema.sql` define `profiles`, `empresas`, `empresa_usuarios`,
`roles`, sus políticas RLS, triggers, el bucket de Storage `logos` y las
funciones de validación. `sql/012_etapa1_conexiones.sql` agrega encima
categorías, ofertas/necesidades con categoría (`empresa_items`), conexiones,
mensajes, bitácora y el permiso de webmaster. Ambos son idempotentes (usan
`if not exists` / `or replace` / `drop ... if exists`), así que es seguro
correrlos más de una vez.

1. Entrá al [dashboard de Supabase](https://supabase.com/dashboard) → tu
   proyecto → **SQL Editor**.
2. Pegá y ejecutá el contenido completo de
   [`sql/001_schema.sql`](sql/001_schema.sql).
3. (Opcional) Pegá y ejecutá
   [`sql/005_seed_demo_empresas.sql`](sql/005_seed_demo_empresas.sql) si
   querés que el directorio no arranque vacío: carga 17 organizaciones de
   ejemplo sin asociarlas a ningún usuario real.
4. Pegá y ejecutá
   [`sql/012_etapa1_conexiones.sql`](sql/012_etapa1_conexiones.sql) (después
   del paso 3, así convierte también las empresas de ejemplo al formato con
   categorías; si cargás el ejemplo después, volvé a correr 012).
   Después, pegá y ejecutá [`sql/013_solicitudes.sql`](sql/013_solicitudes.sql)
   (solicitudes y carga rápida de ofertas/necesidades) y
   [`sql/014_blog.sql`](sql/014_blog.sql) (blog) y
   [`sql/015_normas_seguridad.sql`](sql/015_normas_seguridad.sql) (seguridad y datos personales) y
   [`sql/016_busqueda_sectores_ubicacion.sql`](sql/016_busqueda_sectores_ubicacion.sql) (búsqueda, sectores y ubicación) y
   [`sql/017_sin_limite_red.sql`](sql/017_sin_limite_red.sql) (vinculaciones, CUIT y chats) y
   [`sql/018_resumen_red.sql`](sql/018_resumen_red.sql) (números públicos de la página principal) y
   [`sql/019_resumen_zonas.sql`](sql/019_resumen_zonas.sql) (zonas principales).
5. Registrate normalmente desde la app (pestaña "Registrarse"). La
   **primera** cuenta de un proyecto nuevo no es admin automáticamente: hay
   que asignarle el rol manualmente (paso siguiente). A partir de ahí, ese
   primer admin puede promover a cualquier otro usuario desde la propia app,
   sin volver a tocar la base de datos.
6. Para convertirte en administrador la primera vez, en el **Table Editor**
   de Supabase abrí la tabla `profiles` y cambiá tu fila: `role = admin`. O
   corré en el SQL Editor:
   ```sql
   update public.profiles set role = 'admin' where email = 'tu-email@ejemplo.com';
   ```
7. Para darte el permiso de **webmaster** la primera vez (tenés que ser
   admin), en el SQL Editor:
   ```sql
   update public.profiles set is_webmaster = true where email = 'tu-email@ejemplo.com';
   ```
   A partir de ahí, los demás webmasters se asignan desde la app.

> Nota: en un proyecto **nuevo**, `sql/001_schema.sql` falla en la primera
> pasada porque crea una política de `empresas` que usa la tabla
> `empresa_usuarios` antes de crearla. Correrlo una segunda vez lo completa
> sin errores. No afecta al proyecto actual, que ya tiene todo creado.

### Migración pendiente en el proyecto ya existente

`sql/001_schema.sql` es seguro de re-correr, pero **no** actualiza
restricciones de columnas que ya existen (`create table if not exists` no
toca una tabla que ya está creada). Por eso, si tu proyecto de Supabase ya
tiene el esquema viejo aplicado, corré una sola vez además
[`sql/011_empresa_uid_on_delete_set_null.sql`](sql/011_empresa_uid_on_delete_set_null.sql):
corrige que borrar la cuenta del administrador principal de una empresa
borrara la empresa entera en cascada (ahora la deja "sin administrador
principal asignado" en vez de desaparecer). No borra ni modifica datos
existentes.

Este proyecto (CUPFI) ya tiene el esquema aplicado en producción: las
migraciones que lo fueron construyendo paso a paso quedaron archivadas en
[`sql/historial/`](sql/historial/) como referencia histórica — no hace falta
volver a correrlas, `001_schema.sql` ya representa el resultado final de
todas ellas combinadas. Si en algún momento hay dudas de si la base en vivo
quedó desalineada con `001_schema.sql`, correrlo de nuevo en el SQL Editor
es seguro (no destruye datos) y sirve como chequeo: si no tira errores, el
esquema está al día.

### Actualización a la etapa 1 (conexiones, chat, webmaster, guía) en el proyecto existente

1. En el SQL Editor de Supabase, pegá y ejecutá el contenido completo de
   [`sql/012_etapa1_conexiones.sql`](sql/012_etapa1_conexiones.sql). No
   borra datos: crea las tablas nuevas, carga las 28 categorías + "Otros" y
   convierte las ofertas y necesidades actuales (lo que coincide con el
   nombre de una categoría se asigna solo; el resto pasa a *Otros* y la
   empresa ve un aviso para recategorizarlo). Las columnas viejas
   `empresas.ofertas` y `empresas.needs_uncovered` quedan intactas como
   respaldo.
2. Asignate el permiso de webmaster (paso 7 de "Configuración inicial").
3. Inmediatamente después, publicá esta versión del sitio (merge a `main`).
   El sitio anterior sigue funcionando con la base ya actualizada mientras
   se publica; si alguien creó una empresa justo en ese intervalo, volver a
   correr `012` la convierte (es seguro repetirlo).

### Actualización: solicitudes y carga rápida (sql/013)

1. En el SQL Editor, pegá y ejecutá
   [`sql/013_solicitudes.sql`](sql/013_solicitudes.sql). Solo agrega
   (tablas `solicitudes` y `solicitud_mensajes` y sus funciones): no cambia
   ni borra nada de lo existente y se puede correr más de una vez.
2. Publicá el sitio (merge a `main`). Si el sitio nuevo llegara a
   publicarse antes que la base, sigue funcionando: solo no muestra
   solicitudes hasta que se corra 013.

Qué agrega:
- **Carga rápida**: en el detalle de su empresa, el usuario agrega o quita
  un servicio/producto o una necesidad sin abrir el formulario completo.
- **Buscar y solicitar** (pestaña Vinculación): busca por categoría y
  subcategoría quién ofrece o necesita algo, aunque no lo tenga cargado en
  su empresa, y le envía una **solicitud** en nombre de su empresa o a su
  nombre, con un mensaje inicial. La empresa la acepta (se abre un chat
  privado) o la rechaza. Si entre las dos empresas ya había una
  coincidencia automática en esa categoría, la solicitud cuenta como
  aceptación de esa conexión (no se duplica). El webmaster ve las
  solicitudes y si hubo contacto, nunca el contenido.

### Actualización: blog (sql/014)

1. En el SQL Editor, pegá y ejecutá [`sql/014_blog.sql`](sql/014_blog.sql).
   Solo agrega (tablas `blog_*`, sus funciones y el bucket privado `blog`
   de Storage): no cambia ni borra nada existente y se puede correr más de
   una vez.
2. Publicá el sitio (merge a `main`). Si el sitio llegara antes que la base,
   la pestaña Blog avisa que falta correr 014.

Qué agrega (pestaña **Blog**, solo para usuarios con cuenta):
- Publicar en nombre de una empresa propia o a título personal: texto
  (los links quedan clickeables), hasta 4 fotos (JPG/PNG/WebP/GIF, 5 MB
  c/u) **o** un video (MP4/WebM hasta 50 MB, o un link de YouTube/Vimeo que
  se reproduce al tocarlo). Los archivos quedan en un bucket privado y se
  muestran con links temporales.
- Me gusta (y ver quién), comentarios con un nivel de respuestas, me gusta
  en comentarios; cada uno edita o borra lo suyo.
- Se publica al instante y se modera después: cualquiera puede
  **denunciar**; solo el webmaster oculta, vuelve a mostrar o borra
  (Webmaster → Blog, o desde el mismo feed). La bitácora registra las
  acciones, nunca el texto publicado.
- Límites anti-spam: 10 publicaciones y 30 comentarios cada 10 minutos.
- Si se elimina una cuenta, sus publicaciones se borran pero los archivos
  ya subidos quedan en Storage (se pueden limpiar desde el panel de
  Supabase, carpeta con el id del usuario).

### Actualización: normas de seguridad, privacidad y accesibilidad (sql/015)

1. En el SQL Editor, pegá y ejecutá
   [`sql/015_normas_seguridad.sql`](sql/015_normas_seguridad.sql). Se puede
   correr más de una vez.
2. Publicá el sitio (merge a `main`).
3. En el panel de Supabase, **Authentication → Policies / Passwords**:
   - *Minimum password length*: **8**.
   - *Password requirements*: **Lowercase, uppercase letters, digits and
     symbols**. (La página ya lo exige; esto hace que también lo exija el
     servidor, aunque alguien use la API directamente.)
   - *Leaked password protection*: activarla si el plan lo permite (rechaza
     contraseñas que aparecieron en filtraciones públicas).

Qué agrega:
- **Contraseñas**: mínimo 8 caracteres con mayúscula, minúscula, número y
  símbolo, con requisitos y nivel de seguridad a la vista mientras se
  escribe, botón para ver/ocultar, y cambio de contraseña desde *Mi perfil*
  (pidiendo la actual). Aviso para quien tiene una **contraseña temporal**
  (tabla `claves_temporales`, la carga el administrador).
- **Cierre de sesión tras 30 minutos sin actividad**, con aviso un minuto
  antes. Queda en la bitácora, igual que cada cambio de contraseña.
- **Datos personales (Ley 25.326)**: aviso de privacidad (al registrarse hay
  que aceptarlo y queda la constancia con fecha y versión). El email y el
  teléfono personales solo los ven el propio usuario, los administradores y
  quienes tengan una vinculación o solicitud aceptada con él.
- **Seguridad**: política de seguridad de contenido (CSP), links de empresas
  solo `http/https`, logos limitados a imágenes de hasta 800 KB en la carpeta
  de cada usuario, el email del perfil siempre igual al de la cuenta,
  tipografía servida desde el propio sitio (sin enviar datos a Google).
- **Accesibilidad (WCAG 2.2 AA)**: contraste, foco visible, navegación
  completa con teclado, ventanas que se cierran con Esc, etiquetas y
  mensajes para lectores de pantalla, "Saltar al contenido", título por
  sección y respeto de "reducir movimiento".

### Actualización: zonas principales (sql/019)

La página principal ya no tiene mapa: muestra los 8 partidos con más
empresas (aunque tengan 1 o 2) y "Y N empresas en otras zonas". Ejecutá
[`sql/019_resumen_zonas.sql`](sql/019_resumen_zonas.sql) antes de publicar.

### Actualización: página principal, Inicio y "Agregar empresa" (sql/018)

- **Página principal** (antes de ingresar): qué es la red, una animación de
  cómo vincula empresas (se puede pausar; con "reducir movimiento" queda
  quieta), cómo funciona, **la red en números** (empresas, graduados,
  vinculaciones concretadas, zonas por partido, rubros y necesidades más
  pedidas con %) y el acceso.
- Los números salen de `resumen_red()`, la única función visible sin sesión:
  devuelve **solo totales**, nunca nombres, CUIT, emails ni ubicaciones
  exactas. Un partido aparece solo si tiene 3 o más empresas; si no, se suma a
  su provincia ("Resto de …") o a "Otras zonas". Las comunas de CABA cuentan
  como una sola zona.
- **Inicio** (con sesión, primera pestaña): vinculaciones pendientes,
  sugerencias, cada empresa propia con % de datos completos, lo que le falta
  y sus necesidades sin proveedor en la red; abajo, los números de la red.
- "Agregar empresa" pasa a ser un botón arriba de "Mis empresas". En el
  celular, Blog pasa a "Más".

Para aplicarla: ejecutá [`sql/018_resumen_red.sql`](sql/018_resumen_red.sql)
en el SQL Editor **antes** de publicar el sitio (sin la función, la página
principal muestra el acceso sin los números).

### Actualización: datos completos sin el corte de 1000 filas (sql/017)

Supabase entrega como máximo 1000 filas por pedido y corta sin avisar.
Desde esta versión:
- Las listas que la página necesita enteras (organizaciones, ofertas y
  necesidades, usuarios, conexiones, solicitudes) se piden **en tandas**
  hasta traerlas todas (`assets/js/paginar.ts`).
- Las **vinculaciones posibles** se calculan en la base
  (`sugerencias_conexion`): cada usuario recibe solo las de sus empresas; la
  vista "Toda la red" del admin va de a 50, con la búsqueda resuelta en la
  base. Mismas reglas que antes (verificado comparando ambos cálculos).
- El **CUIT** es único sin importar guiones o espacios, y el formulario lo
  controla contra la base antes de guardar.
- Los **chats** muestran los 100 mensajes más recientes y "Ver mensajes
  anteriores" (antes mostraban los 500 más viejos).

Para aplicarla: ejecutá [`sql/017_sin_limite_red.sql`](sql/017_sin_limite_red.sql)
en el SQL Editor y después publicá el sitio. El sitio anterior sigue
funcionando con la base nueva.

### Actualización: búsqueda escalable, sectores y ubicación (sql/016)

1. En el SQL Editor, pegá y ejecutá
   [`sql/016_busqueda_sectores_ubicacion.sql`](sql/016_busqueda_sectores_ubicacion.sql).
   Se puede correr más de una vez y no borra datos: el sector de texto
   anterior queda guardado en `sector_original`.
2. Solo en el proyecto CUPFI: ejecutá también
   [`sql/historial/016_datos_ubicaciones.sql`](sql/historial/016_datos_ubicaciones.sql)
   (localidades y coordenadas de las organizaciones ya cargadas).
3. Publicá el sitio (merge a `main`). El sitio anterior sigue funcionando
   con la base nueva mientras se publica.

Qué agrega:
- **Búsqueda en la base, no en el navegador**: el directorio, el mapa, Admin,
  Webmaster y Graduados piden solo la página que se ve. Probado con 20.000
  organizaciones y 100.000 ofertas/necesidades: cada búsqueda tarda menos de
  medio segundo. Busca sin importar acentos ni mayúsculas y, si no encuentra
  nada exacto, muestra resultados parecidos (errores de tipeo) avisándolo.
- **Filtros combinables** en el directorio: sector, ubicación (provincia →
  partido → localidad, o "cerca de" una localidad con distancia en km),
  qué ofrece y qué necesita (con subcategoría), tipo de organización,
  "compatibles conmigo", "con necesidades" y "mis empresas". Cada opción
  muestra cuántos resultados da; los filtros activos quedan como chips que se
  quitan con ✕. Orden: relevancia, cercanía, coincidencias, nombre o más
  recientes. "Ver más" de a 24.
- **Sectores**: lista fija de 9 que administra el webmaster (Webmaster →
  Sectores: crear, renombrar, ordenar; borrar solo si nadie lo usa). Cada
  organización elige uno principal y, opcionalmente, uno secundario.
- **Ubicación normalizada** con el servicio oficial Georef
  (apis.datos.gob.ar): al escribir la localidad se elige de la lista, la
  calle da el punto exacto y el marcador se puede arrastrar. Si el servicio
  no responde, se puede escribir a mano y marcar el punto en el mapa. Las
  coordenadas quedan guardadas: el mapa ya no depende de buscar direcciones
  cada vez y agrupa los puntos cercanos.
- **Graduados** incluye también a los administradores (son graduados).
- **Admin y Webmaster** con páginas numeradas (25/50/100 por página) y
  buscador de usuarios con sugerencias en lugar de listas con todos los
  usuarios.

### Confirmación de email

Por defecto Supabase Auth pide confirmar el email antes de poder iniciar
sesión. Podés dejarlo así (más seguro) o desactivarlo en
**Authentication → Providers → Email → Confirm email** si preferís que el
alta sea inmediata. La app ya contempla ambos casos.

El correo de confirmación (y el de recuperación de contraseña) lo envía el
propio Supabase (no hace falta, ni conviene, armar un servidor de mails
aparte solo para esto). Lo que sí hay que configurar es a dónde te lleva el
link una vez confirmado: **Authentication → URL Configuration**:
- **Site URL**: `https://<tu-usuario>.github.io/<tu-repo>/` (por ejemplo
  `https://robertosmyth.github.io/CUPFI/`). Si queda con el valor por
  defecto (`http://localhost:3000` o similar), el link del mail te va a
  llevar a una página que no existe — el mail y la confirmación en sí
  funcionan igual, solo cambia la redirección final.
- **Redirect URLs**: agregá esa misma URL a la lista permitida.

Si más adelante querés usar tu propio dominio o servicio de email (por
ejemplo para que los mails salgan desde una dirección propia en vez de la
genérica de Supabase), se configura en **Authentication → Settings → SMTP
Settings** con un proveedor externo (Resend, Postmark, SendGrid, etc.). No
afecta la seguridad ni requiere tocar código.

### SMTP propio (recomendado antes de tener usuarios reales)

El servicio de email que trae Supabase por defecto es solo para pruebas:
tiene un límite muy bajo de correos por hora (confirmación de cuenta, "olvidé
mi contraseña", cambio de email). Antes de que la app tenga usuarios de
verdad conviene conectar un proveedor SMTP propio — no cambia nada del
código, solo la configuración del proyecto de Supabase:

1. Crear cuenta gratis en [Resend](https://resend.com) (3000 emails/mes
   gratis; permite mandar a cualquier destinatario real desde su dominio de
   pruebas `onboarding@resend.dev`, sin necesitar dominio propio todavía).
2. En Resend → **API Keys** → crear una y copiarla.
3. En Supabase → **Authentication → Settings → SMTP Settings** → activar
   "Enable Custom SMTP" y cargar:
   - Host: `smtp.resend.com`
   - Puerto: `465` (SSL) o `587` (TLS)
   - Usuario: `resend`
   - Contraseña: la API key del paso 2
   - Sender email: `onboarding@resend.dev` (hasta tener dominio propio)
   - Sender name: por ejemplo `CUPFI`
4. Probar desde la app con "¿Olvidaste tu contraseña?".

Cuando el proyecto tenga un dominio propio: en Resend → **Domains**, agregar
el dominio y cargar los registros DNS (SPF/DKIM) que da Resend en el
proveedor donde está registrado el dominio; una vez verificado, cambiar el
"Sender email" en Supabase a una dirección de ese dominio (por ejemplo
`no-reply@turedcupfi.com`). No hace falta cambiar nada más.

### Edición de usuarios por un admin, sin verificación (opcional)

Desde el panel Admin → Usuarios registrados, un admin puede editar el
nombre/apellido/teléfono de cualquier usuario directamente (ya funciona sin
pasos extra: la política RLS de `profiles` ya lo permite). Además, con el
botón "Editar usuario" (ícono de lápiz) el admin puede cambiar también el
**email y la contraseña de cualquier cuenta, aplicándose al instante, sin
que Supabase mande ningún link de confirmación ni de restablecer
contraseña**.

**Trade-off de seguridad, a propósito:** ese link de confirmación existe
justamente para que nadie pueda "robarse" una cuenta ajena cambiándole el
email o la contraseña sin que su dueño se entere. Esta funcionalidad se
salta esa protección deliberadamente, para que un admin pueda resolver
casos como un usuario que perdió acceso a su email o escribió mal sus
datos al registrarse. Cualquier cuenta admin puede hacer esto sobre
cualquier otra cuenta (mismo nivel de confianza que ya existe hoy entre
admins para cambiar roles).

Técnicamente, cambiar el email/contraseña de OTRO usuario requiere la
Admin API de Supabase Auth, que solo funciona con la `service_role key` —
esa clave nunca debe estar en el navegador (ver "Cómo funciona la
seguridad" más arriba). Por eso esta pieza corre en una **Edge Function**
(código en el servidor de Supabase, no en el sitio):
[`supabase/functions/admin-update-user/index.ts`](supabase/functions/admin-update-user/index.ts).
Sin desplegarla, el resto de la app funciona igual, pero el botón "Editar
usuario" va a fallar al intentar cambiar email o contraseña.

**Desplegarla (una sola vez, desde el dashboard de Supabase, sin instalar
nada):**

1. Dashboard de tu proyecto → **Edge Functions** → **Create a new
   function**.
2. Nombre: `admin-update-user` (tiene que ser exactamente ese nombre).
3. Pegar el contenido completo de
   [`supabase/functions/admin-update-user/index.ts`](supabase/functions/admin-update-user/index.ts).
4. **Deploy**. No hace falta configurar ningún secreto a mano:
   `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` ya
   están disponibles automáticamente en toda Edge Function del proyecto.

**Probarla:** desde el panel Admin, abrí "Editar usuario" en una cuenta de
prueba (no una real) y cambiale el teléfono (debe aplicar al toque),
después el email (deberías poder loguearte YA con el email nuevo, sin
ningún click de confirmación) y la contraseña (ídem, login inmediato con
la nueva).

## Publicar el sitio (GitHub Pages)

El repo incluye [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml):
cada push a `main` corre los tests, tipa y compila el proyecto (`npm run
build`) y publica automáticamente la carpeta `dist/` resultante a GitHub
Pages. No hace falta compilar a mano ni commitear el build.

Paso único y manual (una sola vez por repositorio):

1. En GitHub: **Settings → Pages → Build and deployment → Source**: elegir
   **"GitHub Actions"** (no "Deploy from a branch" — ese modo viejo no sirve
   más porque ahora hay un paso de build antes de publicar).
2. Hacer push a `main`. A los pocos minutos el sitio queda publicado en
   `https://<usuario>.github.io/<repo>/` (podés ver el progreso en la pestaña
   **Actions** del repositorio).

No hace falta ninguna variable de entorno secreta en el workflow: la única
clave usada en el cliente es la publishable key de Supabase, que ya está en
el código fuente porque es segura de publicar (ver "Cómo funciona la
seguridad" más arriba).

## Desarrollo local

Requiere [Node.js](https://nodejs.org) 20.19+ o 22.12+ (lo que pide Vite 8).

```bash
npm install       # una sola vez
npm run dev       # levanta un servidor de desarrollo con recarga instantánea
```

Otros comandos útiles:

```bash
npm run build     # tipa con TypeScript y genera el sitio final en dist/
npm run preview   # sirve el contenido de dist/ para probarlo antes de publicar
npm test          # corre los tests (Vitest)
```

### Regenerar los tipos de la base de datos

`assets/js/types.ts` fue escrito a mano a partir de `sql/001_schema.sql`
porque este entorno no tenía credenciales de Supabase para generarlos
automáticamente. Si en algún momento se prefiere mantenerlos sincronizados
con el CLI oficial:

```bash
npx supabase login
npx supabase gen types typescript --project-id qxsqjufhkdmhowshspgb --schema public
```

Y pegar el resultado en `assets/js/types.ts` respetando la forma
`Database.public.Tables.<tabla>.Row/Insert/Update/Relationships` (ver el
comentario al principio de ese archivo — hay un detalle no obvio ahí sobre
por qué esos tipos tienen que ser `type` y no `interface`).
