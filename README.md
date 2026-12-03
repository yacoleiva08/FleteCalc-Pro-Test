# FleteCalc Pro — entorno de pruebas

Esta copia usa el proyecto Firebase `fletecalc-pro-test`. No ingresar datos reales ni usarla para cobrar suscripciones.

## Estado
- Código de interfaz copiado desde la rama de desarrollo de Balanza El Mingo.
- Autenticación y Firestore de pruebas configurados en el código.
- Reglas en `firestore.rules` para cotejar con las publicadas manualmente en Firebase.
- **No está validada la seguridad empresarial, la concurrencia ni el vencimiento de licencias.**
- No hay integración automática con Mercado Pago.
- Nunca desplegar este `index.html` como reemplazo del sitio productivo.

## Publicación de pruebas
En GitHub: Settings → Pages → Build and deployment → Deploy from a branch → `main` / `/ (root)`. Esto da una URL bajo `github.io` independiente del dominio productivo. Antes de probar Authentication, autorizar ese dominio en Firebase Authentication → Settings → Authorized domains.

## Pruebas mínimas pendientes
1. Administrador inicia sesión y ve panel de suscriptores.
2. Un usuario nuevo queda pendiente hasta que el administrador activa su UID.
3. Un usuario activo puede registrar y leer datos propios.
4. Otro usuario no puede leer ni modificar esos datos.
5. Empresa dueña puede asignar y revocar permisos.
6. Operador puede escribir movimientos de la empresa, lector no.
7. Revocación y vencimiento bloquean accesos aun con sesión abierta.
8. Dos usuarios simultáneos no deben sobrescribir movimientos.
