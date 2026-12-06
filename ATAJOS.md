# Configurar los atajos (entrega 1)

Los atajos no escriben directamente en la app (una web no puede recibir datos en segundo plano). Escriben una línea en el archivo **`bandeja.csv`**, dentro de la carpeta **iCloud Drive › Atajos**, sin abrir nada. Después, en la app, **Ajustes › Importar bandeja…** y eliges ese archivo: los movimientos nuevos entran como «pendientes de revisar» y los ya importados se ignoran, así que no hace falta vaciar el archivo.

Formato de cada línea (separado por punto y coma):

```
fecha;importe;origen;comercio;nota
2026-12-06T10:15:00+01:00;12,50 €;cartera;Mercadona;
```

Los nombres de las acciones pueden variar un poco según la versión de iOS; busca por la palabra en negrita en el buscador de acciones.

## 1. Atajo manual «Añadir gasto»

En la app Atajos, pulsa **+** y añade estas acciones en orden:

1. **Solicitar entrada** · tipo *Número* · pregunta «¿Importe?».
2. **Solicitar entrada** · tipo *Texto* · pregunta «¿Comercio?» (puedes dejarlo vacío al usarlo).
3. **Fecha actual**, y debajo **Formatear fecha** · formato *ISO 8601* · activa *Incluir hora*.
4. **Texto**, escribiendo exactamente (insertando las variables con el botón de variables):
   `[Fecha formateada];[Entrada proporcionada 1];atajo;[Entrada proporcionada 2];`
5. **Añadir al archivo** (*Append to File*) · archivo `bandeja.csv` en la carpeta *Atajos* · activa *Crear nueva línea*. Si te pide crear el archivo, acéptalo.
6. **Mostrar notificación** «Gasto guardado» (opcional).

Llámalo «Añadir gasto». Puedes lanzarlo diciendo «Oye Siri, añadir gasto», o asignarlo al botón de acción o a un widget de Atajos.

## 2. Automatización de Apple Pay (Cartera)

1. Atajos › **Automatización** › **+** › **Transacción**.
2. Elige las tarjetas que la activan y marca **Ejecutar inmediatamente**.
3. Crea un atajo nuevo con estas acciones:
   1. **Fecha actual** + **Formatear fecha** (ISO 8601, con hora).
   2. **Texto**: `[Fecha formateada];[Entrada del atajo › Importe];cartera;[Entrada del atajo › Comercio];`
      (pulsa sobre la variable *Entrada del atajo* para elegir la propiedad *Importe* o *Comercio*).
   3. **Añadir al archivo** `bandeja.csv` en *Atajos*, con *Crear nueva línea*.

Avisos conocidos: a veces la automatización no salta o se dispara con un pago rechazado. Por eso todo entra como pendiente de revisar.

## 3. Más adelante

Con la misma idea se pueden crear automatizaciones por **Mensaje** (SMS del banco) o, en iOS 27, por **Notificación** de la app del banco, extrayendo el importe del texto. Lo preparamos cuando la primera versión funcione.
