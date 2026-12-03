# Integración de suscripciones recurrentes: SOLO FIREBASE TEST

**Estado: preparada en una rama; NO está activada ni lista para cobrar.**

## Cómo funciona

- Cliente crea cuenta Firebase Authentication, verifica su correo y elige **Suscribirme con Mercado Pago**.
- La callable `createMercadoPagoSubscription` crea una suscripción mensual en Mercado Pago con **ARS $10.000** definidos EN EL SERVIDOR. El navegador recibe únicamente el enlace `init_point`, no el Access Token.
- Mercado Pago dirige el usuario a su checkout. Volver del checkout **nunca activa la licencia**.
- El webhook firmado `mercadoPagoWebhook` escucha `subscription_authorized_payment`, consulta la factura y suscripción nuevamente en la API de Mercado Pago y comprueba el pago **approved**, el plan ARS $10.000 y el UID vinculado.
- Una transacción Firestore deduplica por ID de factura en `mpPayments/{invoiceId}` y agrega 30 días a `subscribers/{uid}`.
- La renovación recurrente de Mercado Pago debe generar eventos de nueva factura. El estado de acceso depende de la fecha `expiresAt`, no del regreso a la página.

## Requisitos antes del despliegue

1. Tener una cuenta de vendedor de Mercado Pago con una **aplicación de desarrollador**, e integración de suscripciones habilitada.
2. **No compartas ni pegues los secretos en ChatGPT, HTML, GitHub ni Firebase Web config.**
3. Firebase **fletecalc-pro-test**, con facturación Cloud Functions habilitada (puede requerir Blaze y generar costos). No usar `balanza-el-mingo`.
4. En una terminal autenticada por el dueño y dentro del repositorio de **pruebas**:

```bash
npm install -g firebase-tools
firebase login
firebase use fletecalc-pro-test
firebase functions:secrets:set MP_ACCESS_TOKEN_TEST
firebase functions:secrets:set MP_WEBHOOK_SECRET_TEST
cd functions
npm install
npm test
cd ..
firebase deploy --only functions:mercadopago --project fletecalc-pro-test
```

Usá las **credenciales de prueba** durante la validación. El valor de `MP_WEBHOOK_SECRET_TEST` debe coincidir con la clave secreta configurada en Mercado Pago para ese entorno.

5. Una vez desplegadas las funciones, obtené su URL HTTPS `mercadoPagoWebhook` en los resultados de Firebase CLI. Configurá esa **URL exacta** en [Tus integraciones de Mercado Pago](https://www.mercadopago.com.ar/developers/panel/app), eventos **Pagos recurrentes de suscripciones** (`subscription_authorized_payment`). La URL de webhook no es la del sitio GitHub Pages.
6. Publicar la rama con el frontend **solo después de desplegar y validar** la función de pago en Firebase Test.

## Pruebas necesarias antes de usar dinero real

- Cuenta nueva sin licencia y correo verificado ve el botón.
- Una solicitud sin sesión recibe `unauthenticated`.
- No se puede manipular el importe desde navegador.
- El checkout devuelve enlace `https://mercadopago...`.
- Antes del cobro confirmado, no se habilita acceso.
- Notificación falsa o firma inválida recibe HTTP 401.
- Factura pendiente/rechazada no habilita acceso.
- Primer cobro aprobado crea `subscribers/{uid}` y `mpPayments/{invoiceId}`.
- Webhook duplicado no suma 30 días dos veces.
- Segundo pago mensual aprobado suma otros 30 días.
- Al vencer sin nuevo pago se bloquea; al cobrar nuevamente se recupera.
- Cobro/estado equivocado, UID extraño y otra empresa no acceden.
- Comprobar devoluciones, contracargos y cancelaciones **antes de vender**; por ahora no existe procesamiento automático de esos casos.

## Limitaciones que impiden considerarla producción

- Sin credenciales ni despliegue real no hay integración operativa.
- El webhook procesa pagos aprobados. **No se automatizaron reembolsos, contracargos, conciliación periódica, cancelación desde la app ni reportes de ingresos**.
- Si Mercado Pago cambia montos, endpoints o esquema de notificaciones se requiere reconfirmar API.
- No usar con clientes reales ni cambiar secretos por los de producción sin una auditoría y pruebas integrales.
