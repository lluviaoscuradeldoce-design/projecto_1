# Documentación del Sistema de Gestión de Archivos
## Proyecto: Gestor de Archivos de Diseño y Producción

**Fecha de creación:** Jueves, 23 de Abril de 2026
**Última actualización:** 23/04/2026

---

## 1. Resumen del Sistema

Sistema web para gestión de archivos de diseño y producción gráfica, con funcionalidades de seguimiento de estados, gamificación, dashboard de métricas y soporte offline.

---

## 2. Tecnologías Utilizadas

- **Frontend:** HTML5, CSS3, JavaScript (Vanilla)
- **Backend:** Node.js + Express
- **Tiempo Real:** Socket.IO
- **Base de Datos:** JSON (db.json)
- **Procesamiento de Imágenes:** Sharp
- **IA:** Google Gemini (para chat)

---

## 3. Estructura de Archivos

```
projecto_1/
├── public/
│   ├── index.html      # Interfaz principal
│   ├── styles.css      # Estilos (v=70)
│   ├── app.js          # Lógica cliente (v=70)
│   └── sw.js           # Service Worker (v=70)
├── server.js           # Servidor Node.js
├── db.json             # Base de datos de archivos
├── chat_history.json   # Historial del chat
├── uploads/            # Archivos subidos
├── alerta_mp3/         # Sonidos de notificación
└── package.json
```

---

## 4. Funcionalidades Implementadas

### 4.1 Gestión de Archivos

- **Subida de archivos** con arrastrar y soltar (drag & drop)
- **Estados del workflow:**
  - Nuevo → En Producción → En Impresión → En Corte → En Laminado → En Terminación → Completado → Corrección
- **Prioridades:** Baja, Normal, Alta, Urgente
- **Etiquetas:** Adhesivo, Lona, Acrílico, Corte Lámico, Laminado

### 4.2 Especificaciones de Impresión

Al subir un archivo se pueden agregar:
- **Cliente/Proyecto** - Nombre del cliente
- **Fecha Límite** - Fecha de entrega (con alerta si está vencida)
- **Material** - Ej: Vinil, Lona, Acrílico
- **Tamaño** - Ej: 100x50cm
- **Cantidad** - Número de copias
- **Acabado** - Brillante, Mate, Laminado, Sellado

### 4.3 Dashboard

**Fila 1 - Tres columnas iguales:**
- **🏆 Mi Progreso** - Gamificación con XP, nivel, puntos, racha y logros
- **💪 Motivación** - Citas motivacionales aleatorias
- **📊 Productividad** - Archivos hoy, esta semana, tasa de completación, total activos

**Fila 2:**
- **📈 Por Estado** - Gráfico de barras horizontales por cada estado
- **📋 Actividad Reciente** - Lista de últimos 10 archivos

### 4.4 Gamificación

**Sistema de puntos:**
- 25 XP por cada archivo completado
- Subida de nivel cada 100 XP

**Logros desbloqueables:**
- 📁 Primer Archivo - Completar 1 archivo
- 📚 10 Archivos - Completar 10 archivos
- 🔥 3 Días Seguidos - Usar el sistema 3 días consecutivos
- ⚡ 5 en un día - Completar 5 archivos en un día

**Efectos visuales:**
- Confeti al completar archivos
- Animación al subir de nivel

### 4.5 Modo Día/Noche

- Toggle en el header para cambiar tema
- Persistencia de la preferencia en localStorage
- Transiciones suaves entre temas

### 4.6 Atajos de Teclado

| Atajo | Función |
|-------|---------|
| Ctrl+F | Enfocar búsqueda |
| Ctrl+N | Enfocar chat |
| Ctrl+U | Abrir selector de archivo |
| 1-9 | Filtros rápidos por estado |
| C | Limpiar filtros |
| Escape | Cerrar modales/alertas |

### 4.7 Funciones Avanzadas

- **Selección múltiple** de archivos con checkboxes
- **Bulk actions:** Cambiar estado o eliminar varios archivos a la vez
- **Persistencia** de filtros, búsqueda y preferencias
- **Service Worker** para funcionamiento offline
- **Notificaciones push** (configurables)
- **Notificaciones de escritorio** para nuevos mensajes

---

## 5. Diseño Visual

### Colores
- **Modo claro:** Fondo gris claro (#f5f5f5), acentos en negro
- **Modo oscuro:** Fondo #121212, acentos en blanco

### Responsive
- Optimizado para escritorio (1400px+)
- Tablets (768px - 1024px)
- Móviles (320px - 768px)

### Animaciones
- FadeInUp al cargar elementos
- Transiciones suaves en hover
- Efecto confeti en logros

---

## 6. API Endpoints

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | /files | Listar todos los archivos |
| POST | /upload | Subir nuevo archivo |
| PATCH | /files/:filename | Actualizar archivo |
| DELETE | /files/:filename | Eliminar archivo |
| POST | /files/:filename/comments | Agregar comentario |
| GET | /download/:filename | Descargar archivo |

---

## 7. Historial de Versiones

| Versión | Fecha | Cambios |
|---------|-------|---------|
| v=1-20 | - | Versiones iniciales de desarrollo |
| v=30 | 23/04/2026 | Agregados campos de especificaciones (cliente, deadline, specs) |
| v=40-50 | 23/04/2026 | Dashboard, gamificación, citas motivacionales |
| v=60-70 | 23/04/2026 | Fix de bugs, layout optimizado |
| v=71 | 11/05/2026 | Documentación de acceso en red local y firewall |

---

## 8. Uso del Sistema

### Para usuarios
1. Seleccionar área (Diseño, Producción, Taller, Ventas) o ingresar nombre
2. Subir archivos con sus especificaciones
3. Actualizar estado a medida que avanza el trabajo
4. Ver progreso en el dashboard y ganar logros

### Para administración
1. Monitorear productividad desde el dashboard
2. Revisar actividad reciente
3. Gestionar archivos con selección múltiple

---

## 9. Comandos para Iniciar

```bash
# Instalar dependencias
npm install

# Iniciar servidor
node server.js
```

---

## 10. Acceso desde la Red Local

### 10.1 Conectar desde otros dispositivos

Abre en el navegador:

```
http://192.168.40.16:3000
```

**Topología (importante):** el router nuevo de Claro (NL-WR8103 / OpenWrt) está **en cascada detrás del router principal** (`192.168.40.1`). El servidor vive en la red del router de Claro (`192.168.81.70`, IP fija) y los PCs de diseño en la red del router principal (`192.168.40.x`). Como son subredes distintas, el acceso se resuelve con una redirección del puerto 3000 por UPnP en el router de Claro:

- Cara hacia los PCs de diseño: `192.168.40.16` (puerto 3000 → `192.168.81.70:3000`)
- Tarea programada **"GestorDiseno - Puerto UPnP"**: re-crea la regla al iniciar sesión y cada 10 minutos (script `mantener_acceso_red.ps1`).
- URL vigente guardado en `URL_ACTUAL.txt`.

### 10.2 Solucionar Firewall (si no abre)

Si desde otros equipos no se puede acceder, agregar regla en el **Firewall de Windows**:

1. Abrir **PowerShell como Administrador**
2. Ejecutar:
   ```powershell
   New-NetFirewallRule -DisplayName "Gestor 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow
   ```
3. Reintentar desde el otro equipo

---

## 10. Notas Adicionales

- Los datos se guardan en `db.json` (no requiere base de datos externa)
- Los archivos subidos se almacenan en la carpeta `uploads/`
- El chat funciona en tiempo real con Socket.IO
- La IA Gemini responde automáticamente en el chat cuando se menciona

---

## 11. Historial de correcciones

### 11.1 Fix 13/10/2026 — Eliminar archivos "nuevo" y cambio a "completado" no se reflejaba

**Causa 1 — Caracteres `# ? % & +` en nombres de archivo rompian las URLs.**
Los endpoints usan el nombre como segmento de ruta (`DELETE /files/:filename`,
`PATCH /files/:filename`, `GET /download/:filename`). Un nombre como
`#767 ADH REFLECTIVO-....jpg` hace que el navegador corte la URL en el `#`
(lo trata como fragmento) y el servidor recibia una ruta vacia -> 404.
Por eso los 2 archivos en estado "nuevo" no se podian eliminar ni descargar.

**Causa 2 — La UI dependia solo del socket para refrescar.**
Despues de PATCH/DELETE el cliente no actualizaba nada localmente, solo esperaba
el evento `refresh files` de Socket.IO. Si el socket tardaba o estaba caido,
el cambio de estado (ej. a "completado") parecia no aplicarse.

**Solucion aplicada:**
- `public/app.js`: todas las llamadas usan `encodeURIComponent(filename)`
  (eliminar, cambiar estado, comentar, operaciones masivas) y el enlace de
  descarga tambien. Actualizacion optimista de la UI + `loadFiles()` para
  confirmar, con mensajes de error si el servidor falla. Boton eliminar usa
  `e.currentTarget` y selector de comentarios usa `CSS.escape`.
- `server.js`: al subir, el nombre guardado se sanitiza
  (`# ? % & + / : * ? " < > |` -> `-`) para que no se creen mas archivos
  con nombres que rompan las URLs. Los archivos existentes con `#` ya
  funcionan gracias al `encodeURIComponent` del frontend.
- `public/sw.js` / `public/index.html`: version de cache subida a `v74`
  para que los clientes reciban el `app.js` corregido (hacer Ctrl+F5 si
  alguno sigue viendo el problema).

**Nota de uso:** con el filtro en "En Produccion", al marcar un archivo como
completado es normal que desaparezca de esa vista filtrada; aparece en
"Completados" y en las estadisticas.

**Documento generado automáticamente el 23 de Abril de 2026**
Actualizado el 13/10/2026 con fix de estados/eliminacion.