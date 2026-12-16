# Nomo

Finanzas personales casi sin tipear: gastos, cuentas, tarjetas e inversiones, en [nomouy.com](https://nomouy.com).

Web app instalable (PWA) hecha con React y Vite, con Firebase (Authentication y Firestore, plan gratuito) y publicada en GitHub Pages. Costo mensual: $0.

## Qué hace la etapa 1

- Login con email y contraseña, solo para personas invitadas. Cada persona ve únicamente lo suyo.
- Cuentas y tarjetas (débito, crédito, billetera, inversión, efectivo) en pesos o dólares.
- Carga rápida con teclado grande, categoría sugerida y cuenta preelegida.
- Hoy: lo gastado en el mes, comparado con el mes pasado al mismo día, y los últimos movimientos.
- Mes: gastos por categoría, ingresos, porcentaje de ahorro y consumos con crédito.
- Tarjetas de crédito: el consumo cuenta como gasto el día de la compra y se asigna al resumen que se paga (cierre el día 28 por defecto).
- Exportar a Excel (.xlsx) desde el iPhone, sin pasar por ningún servidor.
- Atajos de iOS y automatización de Apple Pay: `https://nomouy.com/nuevo?cuenta=prex&origen=wallet&monto=…&comercio=…`

## Dónde está publicada

- **Versión de prueba (privada)**: https://nomo-90bf7.web.app, en Firebase Hosting. Solo entran personas invitadas y no se indexa en buscadores.
- **nomouy.com**: por ahora muestra una página "Próximamente" (carpeta `proximamente/`, GitHub Pages). La app se pasa al dominio cuando Gero la apruebe.

## Automatización

- Workflow `Firebase`: en cada push a `main` compila, publica las reglas de Firestore, habilita email y contraseña, autoriza los dominios, borra lo de la versión anterior, crea la invitación de administrador y publica la versión de prueba. Usa los secrets `FIREBASE_SERVICE_ACCOUNT` y `ADMIN_EMAIL`.
- Workflow `Publicar nomouy.com (próximamente)`: publica `proximamente/` en GitHub Pages.

## Desarrollo

```bash
npm install
npm run dev        # servidor local
npm run build      # compila a dist/
```

## Estructura de datos

Todo vive bajo `usuarios/{uid}`: `cuentas`, `movimientos`, `categorias`. Los montos se guardan en centésimos enteros. Las invitaciones están en `invitaciones/{email}`. El diseño completo está en el documento de diseño del proyecto.
