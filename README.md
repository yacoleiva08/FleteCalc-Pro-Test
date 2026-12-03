# FleteCalc Pro — versión de prueba para lanzamiento manual

**Sitio de prueba:** https://yacoleiva08.github.io/FleteCalc-Pro-Test/

## Disponible y comprobado
- Alta con correo y contraseña en Firebase Authentication.
- Activación manual por el administrador tras verificar pago de ARS $10.000 / 30 días.
- Panel de clientes: búsqueda, edición, suspensión, renovación y estados.
- Cotizador, flota, gastos individuales y compartidos, historial y exportación.
- Permisos empresariales: dueño, operador y lector.
- Gastos y viajes nuevos se guardan como documentos individuales.

**Importante: el sitio sigue conectado al proyecto `fletecalc-pro-test` y conserva cuentas y movimientos ficticios. No se debe ofrecer como servicio comercial real ni ingresar datos de clientes hasta separar el entorno de pruebas.**

## Lo que falta para lanzamiento comercial real
1. Crear o habilitar un entorno Firebase **de producción** con reglas de Firestore y acceso del administrador correcto. No reutilizar la base ficticia de test.
2. Configurar y probar dominios autorizados, recuperación de contraseña, política de privacidad, términos y canal de soporte.
3. Migrar y validar el esquema de suscripciones (UID + fecha de vencimiento) y no mezclarlo con el viejo sistema de códigos de la web `balanzaelmingo.com.ar`.
4. Probar con cuentas nuevas reales y verificar aislamiento, revocaciones, vencimientos y transacciones simultáneas.
5. Validar manualmente titular y alias de transferencia, comprobante y fecha de activación; publicar precios, condiciones y facturación.
6. Monitorear cuotas de Firebase Spark. El plan gratuito puede alcanzar sus límites.
7. Mercado Pago automático queda pendiente: su rama `feature/mercadopago-recurring` **no está fusionada ni desplegada**; requiere funciones con costo potencial y pruebas reales.
8. Antes de vincular desde la web principal, definir un dominio estable y auditar permisos y configuración de producción.

El repositorio `Balanza-El-Mingo` (dominio oficial) no se modifica en este trabajo.
