# Informe técnico 01: Frontend

**Proyecto:** H-ISP – Plataforma Integral de Gestión Empresarial para cuatro empresas de telecomunicaciones  
**Tecnologías:** React + TypeScript + Vite + Tailwind CSS

## 1. Resumen ejecutivo
Se selecciona React, TypeScript, Vite y Tailwind CSS para construir la interfaz web administrativa de H-ISP. Esta combinación permite desarrollar una aplicación modular, con componentes reutilizables, tipado estático y ciclos de desarrollo rápidos. El frontend presentará las funcionalidades, pero no será responsable de garantizar la autorización ni el aislamiento de datos: esas obligaciones corresponden al backend y a PostgreSQL.

## 2. Contexto y requisitos
H-ISP será utilizado por cuatro empresas vinculadas al sector de telecomunicaciones. La primera fase considera clientes, proveedores, facturación, recibos y cobranza. En fases posteriores se incorporarán administración, contabilidad, NOC y otras áreas. El frontend debe permitir una experiencia común, mostrar el contexto de empresa, habilitar módulos según permisos y soportar el crecimiento funcional sin reconstruir la aplicación.

## 3. Justificación tecnológica

### 3.1 React
React permite construir interfaces mediante componentes reutilizables.
**Ventajas:** separación de pantallas y componentes; reutilización de tablas, formularios, selectores de empresa y paneles; ecosistema amplio; facilidad para mantener patrones visuales comunes; posibilidad de carga diferida de módulos.
**Justificación:** H-ISP tendrá módulos con patrones de interfaz similares, pero reglas y pantallas particulares. La composición por componentes facilita mantenerlos sin duplicar la interfaz.
**Consideraciones:** React no impone una arquitectura completa. Deben definirse convenciones de rutas, estado, formularios, errores y estructura por dominios. Evitar componentes monolíticos y lógica financiera en el navegador.

### 3.2 TypeScript
TypeScript añade tipado estático a JavaScript.
**Ventajas:** detección temprana de errores, contratos de datos explícitos, autocompletado, refactorización más segura y mayor mantenibilidad.
**Justificación:** entidades como empresas, clientes, proveedores, facturas y pagos tienen relaciones y estados que deben representarse claramente.
**Consideraciones:** los tipos no validan datos en tiempo de ejecución. Las respuestas de API y entradas externas deben validarse; TypeScript no sustituye las validaciones del backend.

### 3.3 Vite
Vite será la herramienta de desarrollo y construcción.
**Ventajas:** inicio rápido, actualización ágil durante desarrollo, configuración sencilla e integración con React y TypeScript.
**Justificación:** la primera versión es una aplicación administrativa autenticada; no necesita inicialmente renderizado del lado del servidor ni capacidades SEO avanzadas.
**Consideraciones:** Vite no es un servidor de producción. Los archivos compilados se servirán mediante Nginx. Si aparecen requisitos reales de SSR o SEO, se reevaluará la estrategia.

### 3.4 Tailwind CSS
Tailwind CSS permite construir estilos mediante clases utilitarias.
**Ventajas:** consistencia visual, velocidad de implementación, responsive design y facilidad para establecer un sistema de diseño.
**Justificación:** las distintas áreas deben compartir tipografía, espaciado, colores, formularios y estados visuales.
**Consideraciones:** definir tokens y componentes comunes; evitar valores arbitrarios y estilos duplicados.

## 4. Organización propuesta
```text
frontend/src/
├── app/                 # configuración, rutas y layouts
├── modules/
│   ├── customers/
│   ├── suppliers/
│   ├── billing/
│   └── collections/
├── shared/              # componentes y utilidades comunes
├── auth/
└── styles/
```
Cada módulo tendrá sus pantallas, componentes específicos, servicios, esquemas de formularios y tipos. Los elementos compartidos se ubicarán en `shared` solo cuando realmente sean reutilizables.

## 5. Consideraciones multiempresa
- Mostrar únicamente empresas autorizadas por el backend.
- Permitir seleccionar empresa activa si el usuario tiene acceso múltiple.
- Mostrar la empresa activa en operaciones y documentos.
- Enviar el contexto empresarial requerido por la API, sin considerarlo prueba de autorización.
- Evitar que una operación financiera se ejecute en una empresa equivocada.
- El backend debe validar nuevamente usuario, empresa, recurso y operación.

Un `company_id` recibido desde el navegador nunca debe aceptarse sin validación de permisos.

## 6. Rendimiento y crecimiento
- Paginación, filtros y ordenamiento en servidor para conjuntos grandes.
- Carga diferida de rutas y módulos.
- Evitar descargar todos los clientes o movimientos al navegador.
- Minimizar renders innecesarios mediante una gestión de estado adecuada.
- Optimizar paquetes y recursos estáticos.
- No persistir información financiera sensible innecesariamente en el navegador.
- Utilizar caché del cliente solo con políticas claras de invalidación.

## 7. Seguridad
- No incluir secretos ni credenciales de servicios externos.
- No considerar las rutas protegidas del frontend como control de autorización.
- Definir estrategia segura de sesión y protección CSRF si se usan cookies.
- Aplicar CSP y cabeceras de seguridad desde la capa web.
- Prevenir XSS mediante tratamiento seguro de contenido.
- No registrar datos personales o financieros en consola.
- No mostrar información de empresas no autorizadas.

## 8. Pruebas
Se recomienda utilizar pruebas unitarias y de componentes, pruebas de integración de flujos con API y pruebas E2E para autenticación, cambio de empresa, registro de clientes, emisión/consulta de documentos y registro de pagos. La integridad financiera debe probarse también en backend y base de datos.

## 9. Alternativas consideradas
- **Angular:** alternativa empresarial válida, pero no ofrece una ventaja decisiva que justifique preferirlo en este stack.
- **Vue:** alternativa sólida; React se elige por su ecosistema y disponibilidad de componentes y perfiles.
- **Next.js:** sus capacidades SSR/SSG no son prioritarias para una aplicación administrativa autenticada. Puede reevaluarse si surgen requisitos concretos.

## 10. Decisión
Se selecciona **React + TypeScript + Vite + Tailwind CSS**. La combinación ofrece modularidad, productividad y una base mantenible. La decisión queda sujeta a validar un prototipo con usuarios de las cuatro empresas y definir contratos de API y controles de autorización en servidor.
