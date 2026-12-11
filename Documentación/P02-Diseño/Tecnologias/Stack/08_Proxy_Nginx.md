# Informe técnico 08: Proxy inverso

**Proyecto:** H-ISP – Plataforma Integral de Gestión Empresarial para cuatro empresas de telecomunicaciones  
**Tecnología:** Nginx

## 1. Resumen ejecutivo
Nginx será el proxy inverso y servidor de recursos estáticos de H-ISP. Recibirá solicitudes HTTP/HTTPS, servirá el frontend compilado y dirigirá las rutas API hacia NestJS. Aportará terminación TLS, enrutamiento, límites de solicitudes y balanceo básico. No sustituye autenticación ni autorización del backend.

## 2. Necesidades
Se requiere un punto de entrada controlado que exponga únicamente servicios necesarios, gestione HTTPS, dirija tráfico, sirva recursos estáticos, aplique límites y oculte la topología interna.

## 3. Justificación y ventajas
- Manejo eficiente de conexiones.
- Terminación TLS.
- Proxy inverso.
- Balanceo entre instancias.
- Servido de archivos estáticos.
- Compresión.
- Límites de tamaño y frecuencia.
- Amplia adopción y documentación.

## 4. Funciones previstas
### Terminación TLS
Gestionar certificados y conexiones HTTPS. El tráfico interno también debe protegerse si cruza redes no confiables o hosts distintos.

### Enrutamiento
```text
Cliente HTTPS
     |
   Nginx
   /   \
Frontend  /api/v1/* -> NestJS
```

### Balanceo
Cuando existan varias instancias stateless de API, Nginx podrá distribuir solicitudes. Antes se debe verificar manejo de sesiones, timeouts, healthchecks, retiro de instancias no disponibles y WebSocket si se incorpora.

### Controles de tráfico
Definir tamaño máximo de cuerpos, timeouts, rate limiting por rutas, cabeceras de seguridad y compresión apropiada. Los límites de negocio y por usuario/empresa deben aplicarse también en backend.

## 5. Seguridad
- Forzar HTTPS.
- Configurar protocolos TLS actuales.
- Renovar certificados.
- No exponer PostgreSQL ni Redis.
- Restringir administración.
- Configurar cabeceras de seguridad.
- Evitar confiar ciegamente en `X-Forwarded-*`.
- Configurar proxies de confianza.
- Limitar payloads excesivos.
El backend debe confiar en cabeceras de IP/proxy solo si la solicitud procede de proxies conocidos.

## 6. Rendimiento
- Servir recursos estáticos directamente.
- Configurar conexiones upstream y timeouts.
- Comprimir respuestas adecuadas.
- No cachear respuestas privadas o financieras sin política explícita.
- Dimensionar conexiones y descriptores.
- No usar timeouts elevados para ocultar procesos largos; esos procesos deben pasar a workers.

## 7. Multiempresa
Nginx no determina a qué empresa pertenece un usuario ni filtra datos empresariales. El contexto multiempresa se valida en backend. Una cabecera o parámetro no es prueba de autorización.

## 8. Disponibilidad
Una sola instancia Nginx puede ser punto único de fallo. Producción deberá evaluar redundancia de proxy, balanceador externo, certificados, healthchecks, despliegues y protección ante tráfico anómalo.

## 9. Alternativas
- **Traefik:** conveniente en entornos dinámicos de contenedores; Nginx se prefiere por control explícito y adopción amplia.
- **HAProxy:** excelente balanceador, pero Nginx combina proxy y servidor estático.
- **Caddy:** TLS sencillo; se mantiene Nginx por flexibilidad y adopción.
- **API expuesta directamente:** no recomendable como única entrada de producción.

## 10. Decisión
Se selecciona **Nginx** como punto de entrada web/API y servidor de recursos estáticos. La autenticación, autorización y separación multiempresa permanecen en backend y base de datos. La configuración deberá someterse a revisión de seguridad y pruebas de carga.
