#  Gran Rifa de Saha - Smartwatch HAVIT M9078

Talonario de rifa digital interactivo (números del `00` al `99`) diseñado para la **Gran Rifa de Saha**, con presentación multimedia automática del producto, reserva en tiempo real sobre **Google Sheets** mediante **Google Apps Script**, instrucciones de pago **Bre-B**, confirmación por **WhatsApp** y panel de administración.

---

##  Características principales

- **Presentación interactiva del producto:** Slider automático con video promocional (`reloj.mp4`) e imágenes (`reloj1.png`, `reloj2.png`) con transición suave y efecto *Ken Burns*.
- **Talonario digital (00–99):**
  - Selección múltiple de números disponibles.
  - Bloqueo atómico en servidor (`LockService` en Google Apps Script) para evitar que dos personas aparten el mismo número al mismo tiempo.
  - Estados visibles en tiempo real: **Disponible**, **Apartado** y **Pagado**.
- **Flujo de reserva y pago:**
  1. Selección de uno o varios números.
  2. Formulario rápido de **Nombre** y **Teléfono**.
  3. Registro inmediato en **Google Sheets**.
  4. Ventana de instrucciones de pago con llave **Bre-B** copiables en un clic y botón directo a **WhatsApp** con el resumen prellenado para enviar el comprobante.
- **Panel de Administrador:** Acceso protegido por PIN para confirmar pagos (`Pagado`) o liberar números no pagados (`Disponible`).
- **100% compatible con GitHub Pages:** Sin servidor propio, todo el frontend es estático (`HTML`, `CSS`, `JS`).

---

##  Estructura del proyecto

```text
├── index.html      # Interfaz principal, publicidad, talonario y modales
├── styles.css      # Estilos responsivos (blanco, rosado claro, gris y negro)
├── app.js          # Lógica del talonario, slider automático y conexión API
├── reloj.mp4       # Video promocional del Smartwatch HAVIT M9078
├── reloj1.png      # Imagen promocional 1
├── reloj2.png      # Imagen promocional 2
└── README.md       # Documentación del proyecto
```

---

## Configuración rápida

1. **Google Apps Script:**
   - Crea o abre tu hoja de cálculo en Google Sheets y ve a **Extensiones → Apps Script**.
   - Pega el script del backend (`Code.gs`), define tu `SPREADSHEET_ID` y tu `ADMIN_PIN`.
   - Ejecuta `setupSheet()` una vez para crear la pestaña `Rifa` con los números `00` al `99`.
   - Publica como **Aplicación web** (*Ejecutar como: Yo*, *Quién tiene acceso: Cualquier persona*).
2. **Frontend (`app.js`):**
   - Pega la URL `/exec` generada en `CONFIG.APPS_SCRIPT_URL`.
   - Ajusta `CONFIG.TICKET_PRICE`, `CONFIG.BRE_B_KEY` y `CONFIG.WHATSAPP_NUMBER` según tus datos.
3. **GitHub Pages:**
   - Sube los archivos estáticos al repositorio (sin exponer tu `ADMIN_PIN` en archivos públicos).
   - Ve a **Settings → Pages** y selecciona la rama `main` (`/ (root)`).

---

##  Premio de la Rifa

**Reloj Inteligente HAVIT M9078**
-  Llamadas inalámbricas (Wireless Call)
-  Linterna LED integrada
-  Protección IP68 Waterproof
-  Monitoreo inteligente y modos deportivos
