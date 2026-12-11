# Frontend H-ISP

Aplicación administrativa con React, TypeScript, Vite y Tailwind. La autorización real vive en el backend. Esta base muestra el estado de la plataforma y deja el cliente HTTP, el enrutador y la identidad visual listos para el acceso autenticado.

## Comandos

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run dev
```

`VITE_API_BASE_URL` vacío usa el mismo origen. En desarrollo, Vite redirige `/api` a `http://127.0.0.1:3000`. Una variable `VITE_` es pública: no pongas secretos ahí.

El linter es Oxlint, el que entrega la plantilla actual de Vite con TypeScript 7. El script `lint` es real y forma parte de la verificación.
