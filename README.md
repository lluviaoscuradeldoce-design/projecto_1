# 📁 Gestor de Archivos de Diseño

Este es un sistema de gestión de flujo de trabajo diseñado para rastrear el ciclo de vida de los archivos de diseño, desde la carga hasta la producción y finalización. La aplicación proporciona una interfaz web para subir nuevos diseños, ver el estado de los trabajos actuales y comunicarse a través de un chat en tiempo real.

## ✨ Características Principales

-   **Carga de Archivos:** Sube nuevos diseños con metadatos importantes como prioridad, etiquetas personalizadas y notas de producción.
-   **Panel de Control de Archivos:** Visualiza todos los archivos en una lista clara y organizada.
-   **Seguimiento de Estado:** Cambia el estado de un archivo (`Nuevo`, `En Producción`, `Completado`, `Corrección`) para seguir su progreso.
-   **Descarga de Archivos:** Descarga los archivos directamente desde la interfaz. El estado cambia automáticamente a "En Producción" al descargar.
-   **Filtros y Ordenamiento:**
    -   Ordena los archivos por **Prioridad** y luego por **Fecha** (del más nuevo al más antiguo).
    -   Filtra los archivos por estado, prioridad o buscando por nombre.
-   **Chat en Tiempo Real:** Un chat general permite la comunicación instantánea entre los miembros del equipo.
-   **Actualizaciones en Tiempo Real:** Todos los cambios (nuevos archivos, cambios de estado, nuevos mensajes de chat) se reflejan instantáneamente para todos los usuarios conectados sin necesidad de recargar la página.

## 💻 Tecnologías Utilizadas

### Backend
-   **Node.js:** Entorno de ejecución de JavaScript del lado del servidor.
-   **Express.js:** Framework web para construir la API y servir la aplicación.
-   **Socket.IO:** Biblioteca para la comunicación en tiempo real entre el servidor y los clientes.
-   **Multer:** Middleware para manejar la subida de archivos (`multipart/form-data`).

### Frontend
-   **HTML5:** Lenguaje de marcado para la estructura de la página.
-   **CSS3:** Hojas de estilo para el diseño visual.
-   **JavaScript (Vanilla):** Lógica del lado del cliente, interacciones de la interfaz de usuario y comunicación con el servidor.
-   **Socket.IO Client:** Biblioteca del lado del cliente para conectarse con el servidor Socket.IO.

### Base de Datos
-   **Archivo JSON Plano (`db.json`):** Se utiliza como una base de datos simple para almacenar los metadatos de los archivos.
-   **Archivo JSON Plano (`chat_history.json`):** Almacena el historial de mensajes del chat.

## 📂 Estructura del Proyecto

```
/
├── public/
│   ├── index.html      # Interfaz principal de la aplicación
│   ├── app.js          # Lógica del frontend
│   └── styles.css      # Estilos visuales
├── uploads/            # Directorio donde se almacenan los archivos subidos
├── server.js           # Archivo principal del servidor (corazón de la aplicación)
├── db.json             # Base de datos de metadatos de archivos
├── chat_history.json   # Historial del chat
├── package.json        # Dependencias y scripts del proyecto
└── README.md           # Este archivo
```

## 🚀 Cómo Ejecutar el Proyecto

### Prerrequisitos
-   Tener instalado [Node.js](https://nodejs.org/) (que incluye npm).

### Pasos
1.  **Instalar dependencias:**
    Abre una terminal en el directorio del proyecto y ejecuta:
    ```bash
    npm install
    ```

2.  **Iniciar el servidor:**
    Una vez instaladas las dependencias, ejecuta:
    ```bash
    npm start
    ```

3.  **Acceder a la aplicación:**
    Abre tu navegador web y navega a:
    `http://localhost:3000`

    **Desde otros PCs de diseño (red local):** `http://192.168.40.16:3000`
    (el URL vigente se guarda en `URL_ACTUAL.txt`; ver `GUIA_DE_USO.md` → "Acceso desde otros dispositivos")

## 🔮 Futuras Mejoras

Este proyecto es funcional, pero aquí hay algunas recomendaciones para hacerlo más robusto y escalable:

1.  **Migrar a una Base de Datos Real:** Reemplazar `db.json` con **SQLite** o una base de datos más potente (como PostgreSQL o MongoDB) mejoraría drásticamente el rendimiento y la seguridad de los datos.
2.  **Implementar Autenticación:** Añadir un sistema de inicio de sesión para controlar quién puede acceder a la aplicación y realizar acciones (subir, borrar, etc.).
3.  **Validación Avanzada de Archivos:** Implementar una validación más estricta en el servidor para permitir solo ciertos tipos de archivos y tamaños.
4.  **Refactorizar el Código:** A medida que el proyecto crezca, separar la lógica de rutas y de base de datos en módulos diferentes hará el código más fácil de mantener.