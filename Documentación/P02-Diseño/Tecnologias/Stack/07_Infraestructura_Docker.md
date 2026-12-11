# Informe técnico 07: Infraestructura

**Proyecto:** H-ISP – Plataforma Integral de Gestión Empresarial para cuatro empresas de telecomunicaciones  
**Tecnología:** Docker

## 1. Resumen ejecutivo
Docker se utilizará para empaquetar y ejecutar los componentes de H-ISP en contenedores reproducibles. Facilitará la consistencia entre desarrollo, pruebas y producción, el aislamiento de procesos y los despliegues. Docker no es por sí solo un orquestador ni garantiza alta disponibilidad.

## 2. Necesidades
H-ISP tendrá frontend, API, workers, PostgreSQL, Redis y Nginx. Se necesita estandarizar entornos, separar procesos, gestionar configuración, desplegar versiones y escalar API y workers de forma independiente.

## 3. Justificación y ventajas
- Entornos reproducibles.
- Aislamiento de procesos.
- Imágenes versionadas.
- Integración con CI/CD.
- Facilidad para ejecutar réplicas.
- Uso eficiente de recursos en comparación con máquinas virtuales completas en muchos escenarios.
- Ecosistema amplio.

## 4. Componentes desplegables
```text
H-ISP
├── frontend-web
├── backend-api
├── worker-billing
├── worker-documents
├── worker-notifications
├── nginx
├── postgresql
└── redis
```
Los módulos de negocio pueden residir inicialmente en una sola aplicación backend. Los workers pueden utilizar la misma imagen del backend y ejecutar procesos distintos.

## 5. Docker Compose
Compose puede utilizarse para desarrollo, integración y un despliegue inicial controlado. Facilita configuración declarativa, redes internas, volúmenes y arranque coordinado. No debe confundirse con una plataforma completa de alta disponibilidad o de orquestación multi-host.

## 6. Persistencia
- PostgreSQL debe usar almacenamiento persistente y backups externos.
- Redis se configurará según su función de caché y colas.
- PDFs y documentos deben residir en almacenamiento persistente administrado o almacenamiento de objetos.
- Los backups no deben quedar únicamente en el mismo host.
Reemplazar un contenedor no debe borrar datos persistentes.

## 7. Seguridad
- Imágenes oficiales o verificadas.
- Versiones fijadas y digest cuando proceda.
- Procesos no-root.
- No incluir secretos en Dockerfile o imágenes.
- Limitar capacidades y privilegios.
- Healthchecks.
- Escaneo de imágenes.
- Actualizaciones controladas.
- Exponer solo puertos necesarios.
- Redes internas para PostgreSQL y Redis.

## 8. Entornos
Separar desarrollo, pruebas, staging y producción. Los secretos se suministrarán mediante mecanismos seguros del entorno. Los `.env` locales no deben subirse al repositorio.

## 9. Escalabilidad
Docker facilita ejecutar más instancias, pero la distribución de tráfico y el ciclo de vida necesitan una estrategia de despliegue. Se podrá replicar API, aumentar workers y separar componentes en hosts distintos. PostgreSQL requiere una estrategia propia de respaldo, recuperación y disponibilidad.

## 10. Kubernetes
No se recomienda Kubernetes en la primera fase sin evidencia de necesidad. Aporta programación, autorrecuperación y escalamiento, pero exige operación especializada. Evaluarlo cuando existan múltiples hosts, más servicios, despliegues complejos y capacidad para mantener el clúster.

## 11. Alternativas
- **Máquinas virtuales:** aislamiento, pero más consumo y trabajo para replicar entornos.
- **Instalación directa:** simple inicialmente, pero propensa a diferencias de dependencias.
- **Kubernetes inicial:** agrega complejidad prematura.
- **Docker:** equilibrio entre reproducibilidad, aislamiento y simplicidad.

## 12. Decisión
Se selecciona **Docker**, con Docker Compose para desarrollo y despliegues iniciales controlados. La producción debe definir hosts, redes, almacenamiento, backups, recuperación y redundancia; Docker no resuelve automáticamente esos aspectos.
