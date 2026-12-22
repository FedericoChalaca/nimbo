# Nimbo ☁️

[English](README.md) · **Español**

<p>
  <a href="https://github.com/FedericoChalaca/nimbo/releases/latest"><img alt="Última versión" src="https://img.shields.io/github/v/release/FedericoChalaca/nimbo?color=9d95ff&label=release"></a>
  <img alt="Windows · Linux · macOS" src="https://img.shields.io/badge/Windows%20%C2%B7%20Linux%20%C2%B7%20macOS-preview-1f2937">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-3ddc84"></a>
  <img alt="Sin clave de API" src="https://img.shields.io/badge/clave%20de%20API-no%20hace%20falta-f5b942">
</p>

Un compañero flotante para [Claude Code](https://claude.com/claude-code) en Windows, y en vista previa en Linux y macOS. Vive en el borde de arriba de tu pantalla, te muestra qué está haciendo cada uno de tus chats y te deja aprobar permisos sin ir a la terminal.

No necesita API key: usa el `claude` que ya tienes instalado y con sesión iniciada.

[![Mira la intro de 10 segundos](docs/media/nimbo-intro.jpg)](docs/media/nimbo-intro.mp4)

*▶ Haz clic para ver la intro (10 s). Es un video conceptual generado con IA; la interfaz real es la de abajo.*

![Nimbo en acción](docs/media/nimbo.gif)

## Características

| | |
|---|---|
| 👀 **Tus chats, en vivo** | Todas tus sesiones de Claude Code a la vez: pensando, trabajando, te necesita, listo. El paso actual, los cambios y la salida de la terminal. |
| ✅ **Aprueba desde la isla** | Permitir, Denegar o Siempre, viendo el comando completo. ¿Lejos del PC? Respondes desde el celular. |
| 💬 **Habla con Claude** | Escribe, dicta (Whisper local), pega imágenes, suelta archivos o di **«Oye Nimbo»**. Comandos con / que no gastan nada. |
| 🧭 **Orquestador** | Pide algo que es de otro proyecto: Nimbo le arma el encargo a ese chat y lo envía cuando confirmas. |
| 🗂️ **Tu barra de tareas, reinventada** | Tus programas abiertos y anclados junto a Nimbo, con buscador. Arriba, abajo, a un lado, en una esquina o flotando, en cualquier pantalla. |
| 🕒 **Reloj y permisos en fila** | La franja de programas termina con la hora (tu barra de Windows está escondida) y, en la esquina, la franja de *mostrar el escritorio*: un clic minimiza todo y otro lo devuelve. Con varios chats preguntando a la vez, los permisos esperan su turno (hasta 4) en vez de irse a la terminal. |
| 🌡️ **Siente tu PC** | Gráfica muy caliente o procesador a tope dos lecturas seguidas: Nimbo se sonroja y te lo dice (jugando, una notificación silenciosa). Nada sale de tu PC. |
| 🎵 **Isla de música** | Cualquier reproductor (Spotify, Apple Music, tu navegador): barra de avance para saltar, **letra sincronizada** y volumen de la app. Nimbo se hace a un lado mientras suena. |
| 🧩 **Widgets, también en tu escritorio** | Reloj y calendario, clima, los medidores de tu PC, un temporizador de enfoque y una nota rápida en una pastilla. En Windows pueden vivir sobre tu fondo de pantalla, debajo de tus ventanas: los arrastras, les cambias el tamaño o les dejas solo las letras. |
| 🌌 **Fondo de pantalla animado** | Seis estilos dibujados por Nimbo (Aurora, Cumbres, Nebulosa, Lluvia en la ventana, Seda y Luciérnagas) detrás de tus widgets, que toman su color y se vuelven de vidrio. Se detiene cuando un programa lo tapa, baja a 15 cuadros por segundo con batería y no cambia tu fondo de Windows. Mientras está puesto, los iconos del escritorio se esconden. *Clic derecho en Nimbo → Fondo de pantalla animado* (solo Windows). |
| 🎮 **Preparar el PC para jugar** | En Windows, una lista de lo que tienes abierto con la memoria que usa cada cosa y un botón que lo cierra antes de abrir el juego. Tú marcas qué se va; nada se cierra solo. |
| 📅 **Tu Google** | Tu agenda de la semana y una carpeta de Drive para trabajar con tu IA de WhatsApp, con tu propia app de Google y los permisos mínimos. |
| 📱 **WhatsApp, con cuidado** | Resúmenes de lo urgente (solo lectura) y un puente opcional con tu IA de WhatsApp (p. ej. Instinct): tus notas le llegan a Nimbo en segundos, Nimbo te puede preguntar por WhatsApp y puedes mandar órdenes a tus chats de Claude, **siempre con un código de un solo uso**. |
| 🔔 **Avisos al celular** | Tu propio bot de Telegram te avisa cuando termina un trabajo largo o un chat te necesita, solo si estás lejos. |
| 🏆 **Logros** | Una pastilla (y una ventanita encima del juego) con los logros que te faltan y cómo sacarlos, desde la app Platino. |
| ⚙️ **Una ventana de opciones de verdad** | Cada ajuste explicado y cada conexión con su paso a paso. |
| 🪶 **Liviano y privado** | Sin servidores, sin telemetría, sin clave de API: usa el `claude` que ya tienes. Las claves quedan cifradas por Windows. |

## Instalar

1. Descarga **[Nimbo-Setup.exe](https://github.com/FedericoChalaca/nimbo/releases/latest/download/Nimbo-Setup.exe)** y ábrelo.
2. Windows puede mostrar "Windows protegió su PC" porque el instalador no está firmado. Elige **Más información → Ejecutar de todas formas**.
3. Nimbo se abre y muestra el panel **Conexiones**. Pulsa **Conectar** junto a Claude Code y listo.

No necesitas Node.js. Sí necesitas Claude Code instalado y con sesión iniciada (`claude` en una terminal).

### Linux y macOS (vista previa)

Nimbo también funciona en Linux y macOS. Estas versiones son más nuevas que la de Windows: GitHub arranca cada versión de verdad en Ubuntu y en macOS antes de publicarla (la ventana carga, el panel responde y un evento de hook de Claude Code llega a la isla), pero nadie las ha usado todavía en el día a día. Si algo falla, [abre un issue](https://github.com/FedericoChalaca/nimbo/issues).

| | Windows | Linux | macOS |
|---|---|---|---|
| Descarga | [Nimbo-Setup.exe](https://github.com/FedericoChalaca/nimbo/releases/latest/download/Nimbo-Setup.exe) | [.deb](https://github.com/FedericoChalaca/nimbo/releases/latest/download/Nimbo-linux-x64.deb) (Ubuntu, Debian…) o [AppImage](https://github.com/FedericoChalaca/nimbo/releases/latest/download/Nimbo-linux-x64.AppImage) | [Apple Silicon](https://github.com/FedericoChalaca/nimbo/releases/latest/download/Nimbo-mac-arm64.dmg) o [Intel](https://github.com/FedericoChalaca/nimbo/releases/latest/download/Nimbo-mac-x64.dmg) |
| Claude Code, chats, permisos | ✅ | ✅ | ✅ |
| Telegram, otras IAs, correo, Trello, GitHub | ✅ | ✅ | ✅ |
| Barra de música y botones de Spotify | incluido | necesita `playerctl` | pide permiso para controlar Spotify |
| Resúmenes de WhatsApp | ✅ | — (lee las notificaciones de Windows) | — |
| Iniciar con el sistema | ✅ | ✅ | ✅ |

- **Linux:** mejor el **.deb** (`sudo apt install ./Nimbo-linux-x64.deb`): su ruta no cambia nunca y los hooks de Claude Code se quedan conectados. El **AppImage** también sirve, pero necesita Node.js instalado para los hooks. La transparencia y "siempre encima" dependen de tu escritorio (X11 con compositor funciona mejor; Wayland puede ignorar algo). Instala `playerctl` para la barra de música.
- **macOS:** abre el `.dmg`, arrastra Nimbo a Aplicaciones y la primera vez usa **clic derecho → Abrir** (la app no está firmada por Apple; solo lleva una firma "ad hoc", así macOS dice "desarrollador no identificado" en vez de "dañada"). macOS pedirá permiso para controlar Spotify, usar el micrófono (dictado) y grabar la pantalla (el botón 🖥) la primera vez que uses cada cosa. Nimbo no tiene icono en el Dock: búscalo arriba en la pantalla.
- El resto de esta guía es igual en los tres sistemas, salvo las rutas: tus ajustes viven en `~/.config/nimbo` en Linux y en `~/Library/Application Support/nimbo` en macOS (en vez de `%APPDATA%\nimbo`).

Para quitarlo, desinstala Nimbo desde Configuración de Windows → Aplicaciones. El desinstalador también quita los hooks de Nimbo de Claude Code; tus ajustes en `%APPDATA%\nimbo` se conservan.

> Nimbo usa el idioma de tu Windows (español o inglés). Cámbialo cuando quieras: clic derecho → **Idioma / Language**.

## Conectar todo

Todo se conecta desde un solo lugar: clic derecho en Nimbo → **Conexiones y ajustes** (la primera vez se abre solo). Cada fila tiene un punto y un botón:

- 🟢 verde: conectado y funcionando
- 🟠 ámbar: falta un paso tuyo
- ⚪ gris: opcional, sin configurar

Solo Claude Code es obligatorio. Lo demás es opcional y lo puedes agregar cuando quieras.

### 1. Claude Code (obligatorio)

Qué te da: tus chats en vivo en la isla y los permisos como tarjetas.

1. Comprueba que Claude Code funciona: abre una terminal, escribe `claude` e inicia sesión si te lo pide.
2. En el panel Conexiones de Nimbo, pulsa **Conectar**.
3. Escribe cualquier mensaje en una sesión de Claude Code (terminal, app de escritorio o editor). La isla muestra el nombre del chat y lo que está haciendo.

Si no aparece nada, cierra y vuelve a abrir la sesión de Claude Code que ya tenías abierta: toma la conexión al arrancar.

Qué hace **Conectar**: agrega los hooks de Nimbo a `~/.claude/settings.json`. Antes hace una copia con fecha y no toca los hooks que ya tuvieras. **Desconectar** los quita.

### 2. Tu nombre

Escríbelo en la casilla para que Nimbo te salude por tu nombre.

### 3. GitHub (opcional)

Qué te da: una píldora morada con tus notificaciones de GitHub sin leer, y un aviso cuando llega una nueva.

1. Instala [GitHub CLI](https://cli.github.com):

```bash
winget install --id GitHub.cli
```

2. Inicia sesión:

```bash
gh auth login
```

3. Vuelve a abrir el panel Conexiones: la fila de GitHub queda en verde. Nimbo consulta cada 5 minutos con esa sesión; nunca ve tu contraseña ni tu token.

### 4. Trello (opcional)

Qué te da: una píldora azul con tus tableros. Tócala, elige un tablero y ves sus tarjetas pendientes (las que vencen antes primero; las de listas de terminado como Hecho quedan ocultas), y un aviso cuando una pendiente de un tablero que abriste vence en menos de 24 horas. Solo lectura: Nimbo no puede crear, mover ni borrar tarjetas.

1. Abre [claude.ai → Ajustes → Conectores](https://claude.ai/settings/connectors), busca **Trello**, pulsa **Conectar** y autoriza tu cuenta de Trello. Usa la misma cuenta de Claude que usas en Claude Code.
2. En el panel Conexiones de Nimbo, pulsa **Probar**. La primera lectura tarda cerca de un minuto.
3. La fila queda en verde con el número de tableros. La lista de tableros se actualiza una vez al día, o al momento con clic derecho → **Actualizar Trello**. Las tarjetas de un tablero se cargan al abrirlo (cerca de un minuto la primera vez; después quedan guardadas y **Actualizar** dentro del tablero las vuelve a pedir).

Una tarjeta cuenta como pendiente si está abierta y tiene fecha de vencimiento sin completar, o está en una lista como Por hacer, En proceso, Bloqueado o Inbox.

### 5. WhatsApp (opcional, solo lectura)

Tiene dos niveles. El primero no te pide nada.

**Nivel 1: cuántos chats sin leer.** Abre WhatsApp de escritorio (la app de Microsoft Store). Nimbo lee el número del título de la ventana y lo muestra en la píldora de WhatsApp.

**Nivel 2: quién escribió y qué es urgente.** Apagado hasta que lo actives.

1. En el panel Conexiones, en la fila de WhatsApp, pulsa **Activar**.
2. Comprueba que Windows muestra las notificaciones de WhatsApp con su texto: Configuración de Windows → Sistema → Notificaciones → WhatsApp activado, y en WhatsApp → Ajustes → Notificaciones, la vista previa del mensaje activada. Nimbo lee esas notificaciones; sin notificación no hay resumen.
3. Dile qué te importa: pulsa **Reglas** (o clic derecho → **Reglas de WhatsApp**). Es un archivo de texto; escríbelo con tus palabras y guarda. Por ejemplo:

```text
Trabajo: Laura (mi jefa), Andrés (cliente), el grupo "Equipo Rocket".
Grupos que no me importan: Fútbol los jueves, Vecinos del edificio.
Urgente: algo de trabajo que pide respuesta hoy, un cliente molesto, un pago, algo caído, o una emergencia de familia.
```

4. Recomendado: que sea 100 % local. Instala [Ollama](https://ollama.com) y descarga un modelo pequeño (2 GB, una sola vez):

```bash
ollama pull llama3.2:3b
```

Deja Ollama abierto. La fila de WhatsApp dirá "Lo resume un modelo local": cerca de un segundo por chat, sin gastar tokens, y los mensajes no salen de tu PC. Sin Ollama lo hace tu propio Claude (Haiku): entre 10 y 20 segundos por tanda, y cuenta contra tu uso de Claude.

Qué vas a ver:

| En la isla | Qué significa |
|---|---|
| Botón verde con un número | Chats con resumen que no has visto. Tócalo para abrirlo. |
| El botón gira, "WhatsApp · resumiendo…" | El modelo está leyendo los mensajes nuevos. |
| "WhatsApp · Laura: pide el informe" | El resumen, que sale unos segundos cuando está listo. |
| Isla roja que late, tres avisos | Algo urgente según tus reglas. |
| ↩ una línea debajo de cada chat, con **Copiar** | Una respuesta sugerida. Cópiala y pégala en WhatsApp si te sirve; Nimbo nunca envía nada. |
| **Visto** (dentro del resumen) | Ya lo leíste: se cierra y esos mensajes no vuelven a salir. También pasa solo al cerrar el resumen. |
| **Resumir ahora** (dentro del resumen) | Pedirlo otra vez, por ejemplo tras cambiar tus reglas. |

Ten en cuenta:

- Las respuestas son sugerencias de un modelo pequeño: léelas antes de pegar. Puedes describir tu estilo en el archivo de reglas ("contesto corto e informal").
- Lo que ya viste no se vuelve a resumir ni a anunciar, aunque reinicies Nimbo. Solo vuelve a avisar cuando llega un mensaje nuevo.
- Los chats silenciados, y los mensajes que llegan con la ventana de WhatsApp al frente, no dejan notificación, así que Nimbo no los ve.
- Los grupos que marcaste como sin importancia se cuentan, pero nunca suenan.
- En modo mini los resúmenes se pausan y se ponen al día al salir.
- Para forzar uno u otro, pon `waModel` en `%APPDATA%\nimbo\prefs.json` con `"claude"` o con el nombre de un modelo de Ollama.

**Privacidad.** Nimbo no tiene servidores ni telemetría: nada llega al autor de Nimbo ni a nadie más. Lee las notificaciones que Windows ya te mostró, con la API oficial de Windows; no abre tu sesión de WhatsApp, no usa librerías no oficiales, y nunca envía ni marca nada como leído en WhatsApp. Con un modelo local el texto se queda en tu PC. Sin él, el texto de esas notificaciones (escrito por otras personas) va a Anthropic a través de **tu** cuenta de Claude, igual que cualquier cosa que le escribes a Claude. Nimbo guarda los mensajes solo en memoria, nunca en disco (en disco solo quedan los números internos de las notificaciones que ya viste, sin texto).

### 6. Iniciar con Windows

Pulsa **Activar** y Nimbo arranca al prender el equipo.

### 7. Tus notas (opcional)

Si tienes tus notas en una carpeta (un vault de Obsidian, por ejemplo), el chat de Nimbo puede leerlas para responder cosas como "¿qué proyectos tengo en pausa?". Agrega la carpeta en `%APPDATA%\nimbo\prefs.json` y reinicia Nimbo:

```json
{ "vault": "D:\\mis-notas" }
```

### 8. Voz (opcional)

Nimbo puede leer sus respuestas en voz alta, con una voz distinta para cada apariencia (nube y JARVIS). Lee solo su respuesta corta, nunca los prompts que propone para otros chats.

Nimbo no habla con ningún proveedor de voces ni guarda claves. Manda el texto a un servicio de texto a voz que tú eliges y reproduce el audio que vuelve:

¿Aún no tienes un servicio? [examples/tts-service](examples/tts-service) es uno listo para desplegar con ElevenLabs: le pones tu propia clave y los ids de las dos voces que te gusten.

1. Pon la dirección de tu servicio en `%APPDATA%\nimbo\prefs.json` y reinicia Nimbo:

```json
{ "ttsUrl": "https://tu-servicio.example/api/tts" }
```

2. En el panel Conexiones, en la fila Voz, pulsa **Activar** (o clic derecho → **Leer las respuestas en voz alta**).

El servicio recibe `POST {"text": "..."}` para la apariencia JARVIS y `POST {"text": "...", "voz": "nube"}` para la nube, y debe responder con `audio/mpeg`. Los textos se cortan en un punto para que quepan en 1500 caracteres.

Se calla cuando llega otra respuesta, cuando empiezas a dictar, cuando cambias de apariencia o cuando apagas la voz o todos los sonidos. Si el servicio está caído, tarda más de 10 segundos o no hay internet, Nimbo sigue en silencio: una sola petición por respuesta, sin reintentos y sin errores en pantalla.

Ten en cuenta que el texto de cada respuesta se envía a ese servicio.

### 9. Plan del día (opcional)

Si otra herramienta tuya deja cada día un plan como archivo JSON en una rama de un repositorio git de tu PC, Nimbo puede mostrarlo, decirlo en voz alta la primera vez que lo abres cada día y dártelo cuando escribes "dame el plan de hoy". Solo lee (`git fetch` y `git show`), con el git que ya tienes. Dile dónde está el plan en `%APPDATA%\nimbo\prefs.json`:

```json
{ "planRepo": "D:\\mi-repo", "planBranch": "plan-diario", "planFile": "plan.json" }
```

El formato del archivo está explicado al inicio de [plan.js](src/main/plan.js).

### 10. Spotify (opcional)

**Lo que suena, sin configurar nada.** Con la app de Spotify abierta en tu PC, al pasar el mouse sale la píldora **Spotify**: carátula, canción, artista y botones de anterior, pausa y siguiente. Usa los controles multimedia de Windows (los mismos de las teclas de música): no pide cuenta, claves ni Premium.

**Buscar canciones.** Nimbo no guarda ninguna clave: la búsqueda la hace tu Claude con el conector oficial de Spotify, al que solo se le deja buscar.

1. Abre [claude.ai → Ajustes → Conectores](https://claude.ai/settings/connectors), busca **Spotify**, pulsa **Conectar** y autoriza tu cuenta. Usa la misma cuenta de Claude que usas en Claude Code.
2. En el chat de Nimbo escribe (o dicta) `spotify` y lo que buscas: `spotify bohemian rhapsody`. También sirven `reproduce …` y `pon … en spotify`.
3. A los 20–30 segundos sale la lista. Toca una canción y Spotify abre su página; el play se lo das allá.

**Que la canción elegida suene (necesita Spotify Premium).** Spotify solo deja que otra app arranque una canción por su API, y esa API exige Premium y que cada persona registre su propia "app" (gratis, 5 minutos). Con esto la búsqueda además es instantánea. No se usa contraseña ni "client secret".

1. Entra a [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) con tu cuenta de Spotify y pulsa **Create app**.
2. Llena el formulario:
   - **App name:** `Nimbo` (o el que quieras). **App description:** cualquier texto.
   - **Redirect URIs:** `http://127.0.0.1:47823/spotify` y pulsa **Add**. Tiene que quedar exactamente así.
   - **Which API/SDKs are you planning to use?** marca **Web API**.
   - Acepta los términos y pulsa **Save**.
3. En la app que se creó, copia el **Client ID** (32 letras y números). El "Client secret" no hace falta: no lo copies a ningún lado.
4. En Nimbo: clic derecho → **Conexiones** → fila **Spotify** → pega el Client ID y pulsa Enter. La fila cambia y aparece **Conectar**.
5. Pulsa **Conectar**: se abre Spotify en tu navegador, pulsas **Aceptar** y la pestaña dice que quedó conectado. Si se abre en un navegador donde no tienes tu sesión de Spotify, pega el enlace en el que sí usas: Nimbo lo deja copiado.
6. Listo: `spotify bohemian rhapsody` responde al instante y al tocar una canción suena en tu Spotify.

Qué queda guardado: el Client ID en `prefs.json` y un token de renovación en `%APPDATA%\nimbo\spotify.bin`, cifrado por Windows (solo tu usuario en ese equipo puede leerlo). Nimbo solo pide permiso para ver y controlar la reproducción; Spotify le suma siempre tu perfil público (nombre y foto), que Nimbo no lee. Nada de tus listas privadas ni tu biblioteca. Para quitarlo, pulsa **Desconectar** en Conexiones y, si quieres, **Remove access** en [spotify.com/account/apps](https://www.spotify.com/account/apps/).

Si la app de Spotify estaba cerrada, la primera canción solo la abre: cuando cargue, tócala otra vez.

### 11. Telegram (opcional)

Habla con Nimbo desde el celular. Le escribes a tu propio bot de Telegram y la respuesta sale del mismo chat que tienes en la isla (puede leer tus notas, responder y crear recordatorios). Nimbo no necesita un servidor ni abre ningún puerto: le pregunta a Telegram cada pocos segundos si hay mensajes nuevos.

1. En Telegram abre **@BotFather**, envía `/newbot` y elige un nombre y un usuario que termine en `bot`. Te da un **token** (algo como `123456789:AAH…`). Trátalo como una contraseña: quien lo tenga controla el bot.
2. En Nimbo: clic derecho → **Conexiones** → fila **Telegram** → pega el token y pulsa Enter. Nimbo lo comprueba con Telegram y lo guarda cifrado por Windows.
3. Pulsa **Vincular**. Nimbo muestra un código de 6 cifras. Abre tu bot (BotFather te dio su enlace `t.me/…`), pulsa **Iniciar** y envíale ese código. Dura 10 minutos y admite 5 intentos.
4. Listo. Escríbele a tu bot como lo harías en el chat de Nimbo. `/plan` te da el plan de hoy.

Qué conviene saber:
- **Solo tu cuenta.** Tras vincular, los mensajes de cualquier otra cuenta, grupo o bot se ignoran en silencio. Para cambiar de cuenta, pulsa **Desconectar** y vincula de nuevo.
- **Los encargos para otros chats no se envían desde Telegram.** Si Nimbo redacta una tarea para otro chat, Telegram solo te avisa que existe; la confirmas en la isla.
- **Telegram ve el texto.** Los chats con bots no están cifrados de punta a punta: no envíes por ahí lo que no enviarías normalmente por Telegram. Nimbo guarda el token cifrado en tu PC (`%APPDATA%\nimbo\telegram.bin`) y nada más.
- **Con Nimbo apagado no responde.** Al arrancar descarta lo que enviaste mientras tanto (un mensaje viejo no debe ejecutarse horas después) y te avisa; reenvía lo importante.
- **Bandeja de pendientes.** `/pendiente comprar pan` (o `/p …`) agrega un pendiente a la lista de Pendientes de Nimbo. Si tu PC estaba apagado, Nimbo anota lo que le enviaste apenas enciende y te lo confirma en Telegram. `/pendientes` los lista y `/hecho 2` marca uno. Telegram guarda los mensajes 24 horas, y solo estas notas se conservan: todo lo demás que enviaste con Nimbo apagado se descarta.
- **Avisos al celular.** Clic derecho → **Avisos al celular (Telegram)** elige qué te llega: un chat de Claude Code terminó un trabajo de un minuto o más o te necesita, recordatorios, correos importantes y (apagado por defecto) WhatsApp urgente. Solo se manda el título del chat y el nombre de la herramienta, nunca un comando ni el texto de un mensaje, y por defecto solo cuando llevas 2 minutos lejos del PC.
- `/correo` te dice qué correos importan (paso 13).
- **Cada mensaje cuesta como uno en el chat de Nimbo.** El chat de Nimbo (la isla y Telegram) corre con Sonnet por defecto, un buen equilibrio entre calidad y costo. Puedes cambiarlo en `%APPDATA%\nimbo\prefs.json`: `"chatModel": "haiku"` gasta aún menos, y vacío `""` usa el que tu Claude tenga por defecto (normalmente el más caro).

### 12. Otras IAs (opcional)

Además de Claude, el chat puede hablar con otros modelos. Junto al cuadro del chat aparece un selector cuando hay más de uno. Son solo conversación: no leen tus archivos, no crean recordatorios ni ven tus otros chats, y los adjuntos siempre van a Claude.

- **Ollama (gratis, local).** En la fila **Otras IAs** Nimbo te guía: **Instalar Ollama** abre su página de descarga, **Abrir Ollama** lo enciende y **Descargar modelo gratis** baja `llama3.2:3b` (unos 2 GB, una sola vez) con su porcentaje. No se descarga nada hasta que pulses, y después nada sale de tu PC. O hazlo a mano: Instala [Ollama](https://ollama.com) y un modelo pequeño, por ejemplo `ollama pull llama3.2:3b` (unos 2 GB). Nimbo lo detecta solo; nada sale de tu PC. Tu tarjeta de video decide qué tan grande puede ser cómodo el modelo.
- **Gemini.** Crea una clave en [Google AI Studio](https://aistudio.google.com/apikey) (Google decide sus límites gratuitos). En Nimbo: clic derecho → **Conexiones** → fila **Otras IAs** → elige Gemini, pega la clave y pulsa Enter.
- **OpenAI.** Igual, con una clave de tu cuenta de OpenAI (de pago).
- **Claude (API).** No es otro proveedor de chat sino otro *motor* para el propio Nimbo. Por defecto Nimbo habla con Claude con tu suscripción (ejecuta `claude -p`). Si tienes una clave de API de la [Consola de Claude](https://platform.claude.com) (los planes Claude Max y Team traen créditos mensuales de API que vinculas a una organización de la Consola), pégala en la fila **Otras IAs** (elige **Claude (API)**) y luego clic derecho → **Motor de Nimbo** → **API de Claude**. El chat (también desde Telegram) y los resúmenes de WhatsApp llaman entonces directo a la API: responden más o menos al doble de rápido y gastan tus créditos de API en vez del cupo de tu plan (el chat usa Sonnet y WhatsApp usa Haiku: unos centavos por mil resúmenes). En este motor Claude no tiene herramientas de archivos: sigue viendo las imágenes, los archivos de texto/código y los PDF que adjuntes, pero no puede leer tu vault de notas ni tus carpetas de código; para eso vuelve a **Suscripción**. Gmail, Trello, Spotify y el entrenador de entrevistas siguen con tu suscripción. Si se acaban los créditos Nimbo te avisa y no cambia solo de motor.

Las claves se comprueban con el proveedor y se guardan cifradas por Windows (`%APPDATA%\nimbo\ai-keys.bin`). Para cambiar un modelo, fíjalo en `prefs.json`, por ejemplo `"aiModels": { "gemini": "gemini-2.5-flash" }`. Lo que escribes (y los últimos mensajes de esa conversación) va al proveedor que elegiste.

**Claude le encarga a Gemini (encargos a otras IAs).** Claude no sabe dibujar. Si le pides al chat una imagen o un logo, o le dices que Gemini haga algo, redacta el encargo y te lo muestra en una tarjeta (puedes editarlo). Dos botones: **Abrir en Gemini** copia el encargo y abre gemini.google.com, así que funciona con tu cuenta o tu plan de estudiante de Gemini y no necesita clave; **Generar aquí** se lo pide a Gemini directamente con la clave de arriba, guarda las imágenes en `Imágenes\Nimbo` y las muestra en la tarjeta. **Dárselo a Claude** adjunta el resultado a tu siguiente mensaje. No se envía nada hasta que pulses un botón. Google puede exigir facturación para generar imágenes con una clave de API; si es así Nimbo lo dice, y **Abrir en Gemini** sigue sirviendo. (Solo Gemini por ahora.)

### 13. Correo (opcional)

Nimbo revisa tu Gmail sin leer y te dice cuáles correos importan, con un resumen de una línea de cada uno. Es solo lectura: al conector de Gmail de tu Claude se le permite una sola cosa, buscar, y todo lo que envía, responde, reenvía, borra o etiqueta está prohibido por nombre. Nimbo nunca abre el cuerpo de un mensaje.

1. Abre [claude.ai → Ajustes → Conectores](https://claude.ai/settings/connectors), busca **Gmail**, pulsa **Conectar** y autoriza tu cuenta.
2. En el panel Conexiones de Nimbo, busca **Correo** y pulsa **Activar**. Lo comprueba de verdad (cerca de un minuto) antes de dejarlo encendido.
3. Cuando haya algo sin leer aparece una píldora roja **Correo**; tócala para ver la lista, los importantes primero, y toca una fila para abrirla en Gmail. Escribe `revisa mi correo` en el chat o `/correo` en Telegram para verla.

Solo revisa cuando tú lo pides: toca el botón **✉** de la barra (aparece cuando el correo está activo), escribe `revisa mi correo` en el chat, usa **Revisar correo** en el menú o envía `/correo` en Telegram. Cada revisión tarda cerca de un minuto y cuesta unos 5 centavos de dólar. El remitente, el asunto y una vista previa van a Anthropic a través de tu propio Claude, como todo lo del chat. Al apagarlo se borra lo que Nimbo había guardado.

### 14. Tu Google y tu IA de WhatsApp (opcional)

Nimbo puede ver tu Google Calendar y compartir una carpeta de Drive con una IA que vive en tu WhatsApp (por ejemplo Instinct). Todo está en **Opciones → Conexiones**, con los pasos y las instrucciones para pegar:

1. **Tu Google.** Crea tu propia app gratis en [Google Cloud](https://console.cloud.google.com) (un proyecto, las API de Drive, Docs y Calendar, una pantalla de permisos y un ID de cliente de tipo *App de escritorio*), pega su ID y su secreto en Nimbo e inicia sesión. Nimbo solo recibe `drive.file` (solo los archivos que crea él, no el resto de tu Drive) y tus eventos de Calendar. El secreto y la sesión quedan cifrados por Windows.
2. **La carpeta.** Toca *Crear la carpeta con Instinct*: Nimbo hace «Nimbo e Instinct» con dos documentos, uno donde escribe tu IA y otro donde escribe Nimbo.
3. **Tu IA de WhatsApp.** Conéctale Google Drive y Calendar (la misma cuenta de Google), toca *Copiar instrucciones* en Nimbo y pégaselas en su chat.
4. **Control remoto (opcional).** Opciones → Avisos → *Control remoto por WhatsApp*: le dices a tu IA «[orden] chat :: mensaje» y Nimbo se lo manda a ese chat de Claude solo cuando le respondes con el código de un solo uso que te envía. Si un chat pide permiso mientras estás lejos, lo puedes PERMITIR o DENEGAR igual.

Nada revisa cada tanto: Google Drive le avisa a Nimbo cuando el documento cambia (por un tema de ntfy.sh con nombre aleatorio, que solo se entera de *que* algo cambió), y Nimbo le avisa a tu IA con un evento corto «Pregunta de Nimbo» en tu Calendar que borra a las dos horas.

### Si algo no funciona

| Problema | Qué revisar |
|---|---|
| La isla no reacciona a mis chats | Conexiones → Claude Code debe estar en verde. Luego reinicia la sesión de Claude Code. |
| La fila de Claude Code dice "apunta a otra carpeta" | Moviste o reinstalaste Nimbo. Pulsa **Reconectar**. |
| Falta una píldora | Las píldoras solo aparecen cuando tienen algo: con cero notificaciones o cero tarjetas se ocultan. |
| WhatsApp dice "Sin vista previa" | Esos chats no dejaron notificación en Windows. Mira el paso 2 de WhatsApp. |
| Los resúmenes de WhatsApp tardan | Estás usando Claude. Instala Ollama y un modelo pequeño (paso 4 de WhatsApp). |
| El dictado no hace nada la primera vez | Descarga el modelo de voz una sola vez (unos 76 MB). La isla muestra el avance. |

## Qué hace

- **Ve tus chats en vivo.** Reacciona a cada sesión de Claude Code (varias a la vez): pensando, trabajando, esperándote, listo o error. Muestra el paso actual y el diff o la terminal del chat activo.
- **Aprueba permisos desde la isla.** Permitir, Denegar, Siempre o mandarlo a la terminal. La tarjeta muestra el comando completo.
- **Chatea con tu Claude.** Escribe, dicta (Whisper local, el audio no sale de tu PC), pega imágenes o suéltale archivos encima.
- **Ve tu pantalla cuando se lo pides.** Pulsa 🖥 en el chat: toma un pantallazo, te muestra la miniatura y le preguntas lo que necesites ("¿qué significa este error?", "¿dónde hago clic para exportar?"). No hay vista en vivo ni nada automático: una sola foto, solo cuando pulsas el botón, y se envía a tu Claude solo cuando mandas el mensaje.
- **Otras IAs.** Junto a Claude, el chat puede hablar con un modelo local por Ollama (gratis, nada sale de tu PC), con Gemini o con OpenAI usando tu propia clave. En el chat aparece un selector pequeño. Ver el paso 12.
- **Correo.** Opcional: cuando lo pides (un botón **✉** en la barra), Nimbo revisa tu Gmail sin leer (solo lectura, con el conector de Gmail de tu Claude) y te dice cuáles correos importan. Ver el paso 13.
- **Avisos al celular.** Por tu propio bot de Telegram, Nimbo te avisa cuando un chat de Claude Code termina un trabajo largo o te necesita, además de recordatorios y correos importantes, solo cuando estás lejos del PC. Telegram también tiene una bandeja de pendientes que se llena aunque tu PC esté apagado. Ver el paso 11.
- **Isla de música.** Lo que esté sonando (Spotify primero, pero también Apple Music o YouTube en tu navegador): carátula, controles, una barra de avance donde haces clic para saltar, el volumen de esa app (no el general de Windows) y la **letra sincronizada** de LRCLIB (solo cuando tocas *Letra*; se manda solo el título, el artista y la duración). El botón ⤢ convierte a Nimbo en una islita de música que arrastras a donde quieras; un clic y vuelve Nimbo.
- **Widgets.** La pastilla *Widgets* trae reloj y calendario (marca los días con eventos si conectaste tu Google), el clima de la ciudad que escribas (Open-Meteo: solo viajan el nombre de la ciudad y sus coordenadas, sin cuenta), los medidores de tu PC (procesador, memoria, gráfica, disco y batería), un temporizador de enfoque (pomodoro) que Nimbo te avisa cuando termina y una nota rápida que se guarda solo en tu PC. En Windows, **En el escritorio** los pone sobre tu fondo de pantalla, encima de tus iconos y debajo de tus ventanas: clic derecho en uno para organizarlos (arrástralo, la rueda del mouse le cambia el tamaño, ◐ le deja solo las letras, ✕ lo quita) y sumar un reloj de agujas, lo que suena con sus botones o cuánto va del día y del año. Pasan al frente con *Mostrar escritorio* (Win+D) y nunca toman el teclado. Clic derecho en Nimbo → *Widgets en el escritorio* los prende y los apaga. Ahí mismo puedes poner **carpetas**: organizando, *+ Carpeta* crea una y con ✎ eliges qué lleva de lo que tienes en el escritorio de Windows (accesos directos, archivos, carpetas). Pequeña o mediana asoma sus primeros iconos y un clic la despliega; grande o enorme queda siempre abierta. Un clic abre lo que toques, igual que el doble clic del escritorio. El nombre se elige de una lista o se escribe en la pastilla *Widgets*. Las carpetas no mueven ni borran nada: tus iconos siguen donde están. Si ya no los quieres ver dos veces, **despeja el escritorio**: organizando, *Esconder los iconos de Windows* (o clic derecho en Nimbo → *Widgets en el escritorio* → *Despejar el escritorio*) deja a la vista solo tus widgets y lo que pusiste en tus carpetas. No cambia ningún ajuste de Windows ni toca tus archivos: los iconos vuelven con el mismo botón, al apagar los widgets y siempre que Nimbo se cierra.
- **Preparar el PC para jugar (Windows).** Clic derecho en Nimbo → *Preparar el PC para jugar…* (o `/jugar` en el chat, o el menú de inicio de Nimbo). La tarjeta lista tus programas con la memoria que usa cada uno: los **abiertos** vienen marcados (menos los juegos, sus lanzadores y lo que esté a pantalla completa) y de ellos se recuerda lo que marques o desmarques; los de **segundo plano** nunca vienen marcados: esos los eliges cada vez. *Cerrar lo marcado* les pide cerrar a los abiertos como si tocaras la X y nunca los termina por su cuenta: si uno pregunta si guardas, se queda abierto esperándote (*Forzar cierre*, con dos toques, queda para el que no quiera irse), y si cierra su ventana pero sigue encendido junto al reloj, te lo dice y lo terminas con *Cerrarlo del todo*. Lo de segundo plano sí se cierra de una. Si tienes Linux (WSL) o Docker prendidos, puedes apagarlos ahí mismo. Nimbo nunca toca los programas de Windows, el antitrampas de los juegos ni lo que corre como administrador, y no promete milagros: lo que hace es devolverte memoria y procesador. La lista se lee en tu PC y no sale de él.
- **Te entrena para entrevistas.** Escribe `entrenar entrevista para desarrollador junior` (o `practice interview for …`): Nimbo hace una pregunta a la vez, tú contestas escribiendo o dictando, y tu Claude califica la respuesta, te da un consejo y una versión mejor que nunca inventa experiencia, y hace la siguiente pregunta. Di "terminar" para ver tu promedio. Es solo práctica: no se guarda nada. Con Sonnet (el modelo por defecto) una pregunta cuesta menos de un centavo y una evaluación unos 2 centavos.
- **Te avisa de las versiones nuevas.** La primera vez Nimbo te pregunta una sola vez si puede mirar su página de versiones en GitHub (un par de veces al día, sin enviar nada tuyo). Cuando sale una más nueva, una tarjeta te cuenta qué trae; con la app instalada en Windows, **Actualizar ahora** baja el instalador, comprueba su SHA-256 contra el que publica GitHub y lo abre. En otros casos abre la página de la versión. Clic derecho → *Buscar actualizaciones* o *Avisarme de versiones nuevas*. Tras actualizar, una tarjeta te muestra las novedades.
- **Silencio si estás mirando.** Si un trabajo termina mientras la terminal, tu editor o la app de Claude están al frente, Nimbo solo cambia de estado: sin sonido. Clic derecho → *Silencio si estoy mirando la terminal* (activado por defecto).
- **Planes en la tarjeta de permisos.** Cuando Claude Code te pide aprobar un plan, la tarjeta muestra el plan.
- **Aldea de agentes.** Clic derecho → *Aldea de agentes*, `/aldea` en el chat o **🏡 Aldea** en la lista de chats abre una aldea de píxeles (arte original, dibujado con código): cada tema o proyecto es una casita y cada chat de Claude Code, un aldeano. Las casas viven en `%APPDATA%\nimbo\aldea.json` (texto editable: nombre, tema, color, carpetas y palabras del título). Un chat va, en orden, a donde lo mudaste, a donde apuntan las palabras de su título, a la casa de su carpeta (o de las carpetas donde trabajó); un chat con carpeta nueva funda su propia casa y el resto vive en la plaza. Desde un aldeano: *Mudarme…* o *＋ Casa nueva*. Los aldeanos martillan en su mesa mientras su chat trabaja (sale humo de la chimenea), esperan en la plaza con un "!" cuando te necesitan, celebran al terminar y conversan entre ellos sobre lo que de verdad están haciendo. Caminas con WASD o las flechas (Nimbo flota detrás de ti), con E hablas o entras, o haces clic. Dentro de cada casa: la carpeta, su rama y último commit de git, botones para abrir la carpeta o GitHub, quién vive ahí y fotos que encuentra en el proyecto (capturas e imágenes; nunca dentro de node_modules ni build). La aldea sigue la hora real del día, con ventanas encendidas de noche. Va en una ventana normal aparte (barata de dibujar) y deja de dibujar cuando la minimizas.
- **Contexto, modo y tiempo de cada chat.** Como el indicador de Claude Code, cada chat de la lista muestra un anillo con cuánto de su ventana de contexto lleva (ámbar desde 60 %, rojo desde 80 %), su modo de permisos cuando no es el normal (Plan, Auto, Edita solo, Sin permisos) y, al terminar, cuánto tardó el turno.
- **Actividad.** Una píldora con lo último de tus chats mientras no mirabas: qué terminó (y cuánto tardó), qué te necesita o pidió permiso, qué falló, recordatorios y GitHub. Vive solo en memoria.
- **Comandos con barra.** Escribe `/` en el chat: `/nuevo` (conversación nueva), `/pantalla`, `/modelo haiku|sonnet|opus`, `/actividad`, `/plan`, `/correo`, `/tema`, `/mini`, `/jugar` (Windows), `/ajustes`, `/ayuda`. Se resuelven al instante, sin gastar a Claude.
- **Lo que costó cada respuesta.** Debajo de cada respuesta: el modelo, cuánto tardó y cuánto costó en USD (lo que reporta tu Claude).
- **«Oye Nimbo» (Windows).** Como «Oye Siri»: actívalo en Conexiones o con clic derecho → *«Oye Nimbo»: escuchar siempre* y di «Oye Nimbo». Nimbo te saluda, abre el chat y te escucha; cuando te callas, lo que dijiste se envía solo. La frase la oye el reconocedor de voz de Windows, sin internet y con una gramática cerrada (solo distingue esa frase, no transcribe nada más) y nada sale de tu PC; tu pedido lo transcribe después el dictado local con Whisper. En modo mini y mientras dictas no escucha. Medido: ~1,6 % de un núcleo y 106 MB escuchando. Apagado hasta que lo actives.
- **Preguntar desde cualquier lado.** `Ctrl+Alt+Espacio` abre el chat de Nimbo listo para escribir, estés en el programa que estés.
- **Liviano.** La ventana es transparente y Windows copia la ventana entera en cada cuadro animado; por eso las animaciones que no paran van a 6–30 cuadros por segundo, la ventana mide solo lo que ocupa la isla y la esfera de JARVIS dibuja solo los píxeles que se ven. Medido en el portátil del autor: el proceso que dibuja pasó de un núcleo entero de la CPU a ~14 % (Nube) y 21–26 % (JARVIS).
- **Orquesta.** Conoce tus chats: si pides algo que le toca a otro proyecto, redacta el prompt para ese chat y lo envía solo cuando tú confirmas.
- **Recordatorios.** "Recuérdame mañana a las 9 enviar la factura": avisa en la isla y con una notificación de Windows.
- **Dos apariencias.** Una nube con cara o una esfera de puntos estilo JARVIS.
- **Modo mini.** `Ctrl+Alt+N` lo encoge a una esquina para cuando juegas.
- **Se mueve.** Arrástralo por el borde de arriba; recuerda dónde lo dejaste.

## Usarlo

| Acción | Qué pasa |
|---|---|
| Pasar el mouse | Aparecen las píldoras (Chats, Trello, GitHub, Spotify, WhatsApp, Pendientes). Toca una para ver su detalle. Como barra de tareas viven guardadas detrás de Nimbo: salen de él, una tras otra, al pasarle el mouse y se guardan solas al alejarlo. |
| Un clic | Abre o cierra el chat. |
| Clic en el botón verde | Abre el resumen de WhatsApp. |
| 🖥 en el chat | Toma un pantallazo de la pantalla donde está el cursor y lo adjunta. Toca la miniatura para quitarlo. |
| Clic derecho | Menú: conexiones, idioma, apariencia, modo mini, WhatsApp, voz, silenciar, salir. |
| ⋮ en el extremo derecho de la isla | La ventana de **Opciones**: cada ajuste explicado y cada conexión con su paso a paso. |
| Icono de Nimbo junto al reloj | Clic: Opciones. Clic derecho: el menú rápido. Windows puede dejarlo detrás de la flechita (^) de la barra de tareas. |
| Arrastrar la barra | Lo mueve por el borde de arriba. |
| Soltar un archivo encima | Se lo "come" y lo adjunta al chat. |
| `Ctrl+Alt+N` | Modo mini. |
| `Ctrl+Alt+Espacio` | Abre el chat desde cualquier lado. |
| `/` en el chat | Comandos (`/ayuda` los lista). |

## Seguridad

Nimbo se sienta entre tú y los permisos de Claude Code, así que esto importa:

- El servidor local solo escucha en `127.0.0.1` y solo acepta mensajes firmados (HMAC-SHA256) por `hook.js` con un secreto que cambia en cada arranque. Una página web u otro programa no puede aprobar comandos por ti.
- La tarjeta de permiso muestra el comando o el cambio completo. Lee antes de permitir.
- El chat de Nimbo solo puede leer archivos. Para cambiar algo en un proyecto, te propone un prompt y lo envía únicamente cuando haces clic.
- Los resúmenes de Trello y WhatsApp corren sin herramientas: un texto ajeno no puede hacer que un modelo ejecute nada.
- Nimbo no guarda contraseñas, tokens ni API keys. GitHub usa tu sesión de `gh`; Trello, el conector de tu Claude. Las excepciones son opcionales y van cifradas por Windows: el token de renovación de Spotify Premium, el token de tu bot de Telegram y las claves de Gemini u OpenAI que pegues.

Si encuentras un problema de seguridad, abre un issue.

## Firma del instalador

El instalador **todavía no está firmado**. Esa es la única razón por la que Windows muestra "Windows protegió su PC" al abrirlo: no conoce al autor. Firmarlo requiere un certificado de una autoridad reconocida, y lo solicitamos a la [SignPath Foundation](https://signpath.org), que firma gratis proyectos de código abierto. Por ahora dijo que no: el proyecto es muy nuevo para mostrar la visibilidad pública que pide el programa (estrellas, menciones, actividad sostenida). Volveremos a solicitarlo cuando crezca. Si Nimbo te sirve, una estrella en GitHub es justo el tipo de señal que cuenta.

Mientras tanto, hay dos cosas que te permiten confiar en lo que descargas:

- El instalador de cada versión lo arma [GitHub Actions](.github/workflows/build.yml) directamente desde este repositorio, sin pasos manuales.
- Puedes saltarte el instalador y [correrlo desde el código](#correrlo-desde-el-código).

Política de firma de código:

- Autores, revisores y aprobadores: [@FedericoChalaca](https://github.com/FedericoChalaca). Los cambios de cualquier otra persona se revisan antes de aceptarlos.
- Privacidad: en [PRIVACY.md](PRIVACY.md) está cada caso en el que Nimbo se conecta a la red.

## Correrlo desde el código

Requiere [Node.js](https://nodejs.org) 20 o superior.

```bash
git clone https://github.com/FedericoChalaca/nimbo.git
```

```bash
cd nimbo
```

```bash
npm install
```

```bash
npm start
```

Después conecta Claude Code desde el panel Conexiones (o con `npm run install-hooks`).

Otros comandos: `npm test`, `npm run dist` (arma el instalador), `npm run promo` (graba el video de demostración), `npm run promo:gif` (regenera el GIF de arriba).

Dónde está cada cosa:

| Carpeta | Qué tiene |
|---|---|
| `src/main/` | El proceso principal: ventana, servidor de hooks, chat con tu Claude, recordatorios, plan del día, voz. |
| `src/integrations/` | WhatsApp, Trello, Spotify y lo que suena. |
| `src/renderer/` | La isla: HTML, estilos y su código. |
| `src/shared/` | Los textos de la interfaz. |
| `hook.js` | Lo que Claude Code ejecuta en cada evento. Se queda en la raíz porque su ruta queda escrita en tu configuración de Claude Code. |
| `scripts/promo/`, `docs/media/` | Los generadores del video y el GIF de demostración, y los archivos que producen. |

Tus ajustes viven en `%APPDATA%\nimbo\`, nunca en la carpeta del proyecto. Los textos de la interfaz están en `src/shared/i18n.js` (español en el código, inglés en ese archivo). `CLAUDE.md` explica la arquitectura, los flujos y las lecciones aprendidas (sirve tanto a personas como a Claude Code).

Si tu `claude.exe` no está donde lo dejan npm o el instalador nativo, define la variable de entorno `NIMBO_CLAUDE` con su ruta.

## Créditos

La idea y varias técnicas de la interfaz de isla vienen de [Coucou](https://github.com/louis-cfm/coucou) de Louis Raillé (MIT), un compañero para la muesca del Mac. Nimbo es una implementación independiente para Windows, con su propio personaje, sonidos y código.

## Licencia

MIT. Ver [LICENSE](LICENSE) y [NOTICE.md](NOTICE.md).
