# FleteCalc Pro — versión comercial sin pagos automáticos (Spark)

## IMPORTANTE: entorno nuevo y separado
Este directorio es un **paquete de preparación**, NO un sitio comercial publicado. La URL de pruebas y el sitio oficial de Balanza El Mingo conservan sus respectivas bases.

Para habilitar usuarios reales hay que crear un proyecto Firebase **nuevo y vacío**, por ejemplo `fletecalc-pro-clientes`, en plan Spark. No usar `fletecalc-pro-test` ni reemplazar reglas de `balanza-el-mingo`: la web oficial todavía usa un esquema de códigos anterior, incompatible con el sistema nuevo basado en UID.

## Configuración que requiere acceso del dueño (sin enviar claves por chat)

1. Crear proyecto Firebase nuevo en Spark y registrar una aplicación **Web**; copiar los 6 campos de configuración de Firebase desde su consola.
2. En Firebase Authentication, habilitar **Email/Password**. Crear o registrar **una cuenta personal de administrador** usando la aplicación web o Authentication. Copiar su UID desde Authentication → Users.
3. En `index.html`, reemplazar estos valores: `REEMPLAZAR_API_KEY_PRODUCCION`, `REEMPLAZAR_PROYECTO`, `REEMPLAZAR_SENDER_ID`, `REEMPLAZAR_APP_ID`, `REEMPLAZAR_UID_ADMIN_PRODUCCION`. Los dominios y bucket deben corresponder al **nuevo** proyecto, no al de test. El Firebase Web config no es un secreto; las contraseñas y Access Tokens sí.
4. Reemplazar **solo en el nuevo Firebase** `REEMPLAZAR_UID_ADMIN_PRODUCCION` en `firestore.rules` por el mismo UID de administrador.
5. Crear Firestore en modo producción y publicar `firestore.rules` **en ese nuevo proyecto**. No copiar encima de las reglas de la web oficial.
6. Publicar `index.html` en un repositorio GitHub Pages **separado** del repo de pruebas y de la web principal. Autorizar el dominio de GitHub Pages en Authentication → Settings → Authorized domains.
7. Entrar con el administrador, verificar que ve la tabla de clientes. Crear un usuario de prueba nuevo y comprobar que **sin suscripción queda bloqueado**.
8. Verificar el alias, titular y canal de pago con Balanza El Mingo antes de comunicarlo. Activar 30 días desde panel administrativo únicamente después de comprobar efectivamente el pago. No hay débito automático ni validación automática de comprobantes.
9. Probar registro, inicio, recuperación de contraseña, vencimiento, renovación, suspensión, revocación empresarial, aislamiento de datos y movimientos desde dos cuentas. Corroborar los permisos en **Firestore del nuevo proyecto**.
10. Completar y publicar términos de contratación, política de privacidad, identificación y datos de contacto del prestador, facturación y procedimiento de baja/reembolsos antes de incorporar clientes. No inventar datos legales.
11. Monitorear límites gratuitos de Firebase Spark. Si se superan pueden fallar funcionalidades; no se garantiza disponibilidad comercial.
12. Agregar enlace desde `balanzaelmingo.com.ar` solo después de aprobar todo lo anterior. No sustituir el viejo acceso sin plan de migración de clientes y códigos.

## Lo que NO está activado
- Mercado Pago automático, Cloud Functions y plan Blaze. La integración experimental está en una rama aislada y no debe usarse para cobrar.
- Migración de usuarios o datos ficticios desde Firebase Test.
- Envío automático de facturas o correos de cobranza.
- Garantía de uptime/soporte o cumplimiento normativo: requieren verificación del titular del servicio.

## Política de datos y permisos
Las reglas permiten acceso particular solamente al UID dueño con licencia, y acceso empresarial al dueño con licencia y miembros registrados. El administrador tiene permisos especiales para gestionar `subscribers`. Es esencial que el UID de administrador **no sea uno de los usuarios de prueba**.

No publicitar el producto como «listo» hasta comprobar la infraestructura del proyecto nuevo con una cuenta de prueba real. Estos archivos no contienen credenciales reales de producción ni conceden acceso sin instalar las reglas.
