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

## Puesta en marcha (una sola vez)

1. **Pages**: en GitHub, Settings → Pages → Source, elegir **GitHub Actions**. Hacerlo antes de fusionar, porque la app ya no vive en la raíz de `main`.
2. **Reglas de Firestore**: en la [consola de Firebase](https://console.firebase.google.com/project/nomo-90bf7/firestore/rules), pegar el contenido de `firestore.rules` y Publicar. Mantienen accesibles los datos de la versión anterior (`users/`).
3. **Tu invitación de administrador**: en Firestore → Datos, crear la colección `invitaciones` con un documento cuyo ID sea tu email en minúsculas y un campo `admin` de tipo booleano en `true`.
4. **Authentication**: confirmar que el proveedor Email/contraseña está habilitado y que `nomouy.com` figura en Settings → Authorized domains.
5. Fusionar el PR. El workflow `Publicar en nomouy.com` compila y publica solo.
6. En el iPhone: abrir nomouy.com en Safari → Compartir → Agregar a pantalla de inicio. Crear la cuenta, confirmar el mail y entrar.

## Desarrollo

```bash
npm install
npm run dev        # servidor local
npm run build      # compila a dist/
```

## Estructura de datos

Todo vive bajo `usuarios/{uid}`: `cuentas`, `movimientos`, `categorias`. Los montos se guardan en centésimos enteros. Las invitaciones están en `invitaciones/{email}`. El diseño completo está en el documento de diseño del proyecto.
