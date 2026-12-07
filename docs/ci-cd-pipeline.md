# CI y empaquetado en Jenkins

Cada repositorio tiene un `Jenkinsfile` propio. Configurar dos trabajos desde SCM: uno para `MSMS_Backend` y otro para `MSMS_Frontend`. Los agentes deben ser Linux y contar con Node.js 22, Corepack, acceso de red para instalar dependencias, Podman, Jenkins Pipeline y el plugin de limpieza del espacio de trabajo.

## Verificaciones automáticas

El trabajo backend instala el lockfile congelado, genera Prisma Client, ejecuta lint, pruebas unitarias/de integración y build de NestJS. Luego crea una imagen OCI con el destino `runtime` y la archiva con fingerprint en Jenkins.

El trabajo frontend instala el lockfile congelado, ejecuta lint, Vitest y build de Next.js. Luego crea una imagen OCI con el destino `runner` y la archiva con fingerprint en Jenkins.

Los trabajos no inician sesión en registries ni despliegan por sí solos. El contexto de ambas imágenes excluye `.env*`, y no deben agregarse claves, archivos de entorno ni credenciales al repositorio o al artefacto.

## Publicación y despliegue

La publicación y el despliegue a la VM UCN/EIC requieren decisiones del administrador institucional que no están versionadas aquí: registry y namespace, credencial de Jenkins almacenada en el gestor de credenciales, repositorio y tag de release, host y usuario de despliegue, archivo Compose validado, ubicación del entorno restringido, política de aprobación, proxy Nginx y certificados HTTPS.

Hasta que esos valores y permisos se configuren y prueben en Jenkins, el artefacto queda disponible para descarga autenticada desde Jenkins y su despliegue sigue siendo un paso operativo. No usar valores de producción en parámetros visibles ni copiar credenciales a los logs. Registrar la publicación y validación final con el [acta UAT](./user-acceptance-template.md) y el [plan de contingencia](./contingency-plan.md).
