# Plan de contingencia de MARSYS

## Propósito y alcance

Este plan guía la respuesta ante indisponibilidad, pérdida o alteración de datos, fallos de infraestructura e incidentes de seguridad en MARSYS. Aplica a la aplicación Next.js, API NestJS, PostgreSQL, Redis y almacenamiento S3/MinIO.

El responsable institucional debe asignar las personas de contacto, aprobar los tiempos objetivo de recuperación (RTO/RPO) y confirmar la ubicación de los respaldos antes de declarar el plan operativo. Este documento no presupone valores ni credenciales del entorno institucional.

## Roles de respuesta

| Rol                       | Responsabilidad durante el incidente                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| Coordinador del incidente | Declara severidad, asigna tareas, mantiene el registro y autoriza el cierre.                |
| Responsable técnico       | Diagnostica servicios, conserva evidencia y ejecuta recuperación o reversión.               |
| Responsable de datos      | Valida integridad, período y punto de restauración de PostgreSQL.                           |
| Oficial de privacidad     | Evalúa exposición de datos personales y coordina el procedimiento institucional de brechas. |
| Enlace institucional      | Informa a usuarios y responsables de la Facultad por los canales aprobados.                 |

Una persona puede cubrir más de un rol si la institución lo dispone, manteniendo la responsabilidad de privacidad identificada.

## Severidad y registro

- **Crítica:** indisponibilidad general, sospecha de acceso no autorizado, pérdida de integridad o exposición de datos personales.
- **Alta:** falla de un módulo esencial o corrupción limitada que bloquea operaciones académicas.
- **Media:** degradación parcial con alternativa temporal segura.

Registrar hora de detección, servicios afectados, alcance estimado, decisiones, acciones y resultado. Usar identificadores técnicos y evitar copiar nombres, RUT, correos, tokens o contenido académico sensible al registro del incidente.

## Procedimiento inicial

1. Confirmar el síntoma desde una segunda observación y registrar hora, entorno y servicios afectados.
2. Designar coordinador y responsable técnico; declarar severidad según el impacto.
3. Preservar logs y métricas con acceso restringido. No reiniciar ni borrar evidencia si existe sospecha de compromiso.
4. Contener el impacto: detener el proceso defectuoso, aislar el servicio afectado o suspender escrituras cuando la integridad de datos esté en duda.
5. Informar a los responsables institucionales y al oficial de privacidad cuando corresponda.
6. Recuperar siguiendo la matriz de escenarios y validar con los criterios indicados.
7. Comunicar la restauración, documentar causas y acciones preventivas, y cerrar el incidente con aprobación del coordinador.

## Escenarios y recuperación

| Escenario                          | Contención y recuperación                                                                                                                                                                                                    | Criterio de recuperación                                                                                     |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| API o frontend no disponible       | Revisar readiness, logs y estado de contenedores. Revertir a la imagen estable anterior si el incidente sigue a una publicación.                                                                                             | Inicio de sesión, consultas principales y una operación de lectura responden correctamente.                  |
| PostgreSQL inaccesible             | Detener tareas que escriben y confirmar conectividad, espacio y estado del servicio. Escalar al administrador de infraestructura.                                                                                            | Conexiones estables y lecturas de validación correctas.                                                      |
| Datos dañados o borrado accidental | Suspender escrituras afectadas, identificar el último respaldo íntegro y acordar el punto de recuperación. Restaurar primero en un entorno aislado, validar conteos y relaciones y luego coordinar el cambio de servicio.    | Responsable de datos confirma integridad y alcance aceptable de la pérdida según RPO institucional aprobado. |
| Redis no disponible                | Confirmar el estado del servicio y recuperar la conexión. La pérdida de caché puede causar sesiones inválidas; pedir nuevo inicio de sesión tras la recuperación.                                                            | API estable y flujos de sesión operativos.                                                                   |
| S3/MinIO no disponible             | Detener nuevas cargas; conservar metadatos y claves de objetos. Revisar endpoint, política privada y conectividad. Reintentar cargas solo después de verificar la existencia del objeto.                                     | Carga y descarga autorizadas funcionan y los objetos previos continúan disponibles.                          |
| Publicación defectuosa             | Detener el despliegue, guardar la referencia de imagen y los logs, y volver a la imagen estable. Revisar compatibilidad de migraciones antes de cualquier reversión de base de datos.                                        | Health checks y flujos críticos pasan en la versión restaurada.                                              |
| Credencial comprometida            | Revocar o rotar la credencial desde el gestor institucional, invalidar sesiones cuando proceda y revisar accesos recientes. No copiar el secreto al ticket ni a los logs.                                                    | Credencial anterior inválida, accesos revisados y servicio operando con el nuevo secreto.                    |
| Incidente con datos personales     | Contener accesos, conservar evidencia restringida y avisar inmediatamente al oficial de privacidad. Seguir [protección de datos personales](./personal-data-protection.md) y el procedimiento institucional de notificación. | El responsable de privacidad confirma contención, evaluación y comunicaciones requeridas.                    |

## Respaldos y restauración

1. Mantener respaldos cifrados y separados de la VM de aplicación, con acceso mínimo y retención aprobada.
2. Verificar periódicamente la ejecución automática, el cifrado, la retención y la posibilidad de lectura de los archivos.
3. Ejecutar restauraciones de prueba en un entorno aislado y registrar fecha, versión del motor, duración, conteos de validación y resultado.
4. No considerar que un respaldo es recuperable hasta completar una restauración de prueba.
5. Antes de producción, documentar ubicación, frecuencia, retención, responsables y RPO/RTO aprobados.

El [procedimiento de despliegue](./deployment-dokploy.md) describe la topología prevista. El [pipeline CI de Jenkins](./ci-cd-pipeline.md) prueba y archiva imágenes, pero la publicación y el despliegue requieren configuración institucional del registry, host y credenciales. No contiene claves del entorno.

## Comunicación y continuidad

El enlace institucional informará inicio, impacto, alternativa temporal, estado de recuperación y cierre en los canales que la institución designe. Las alternativas manuales deben identificar quién conservará los registros, dónde se guardarán de forma segura y cómo se incorporarán de vuelta a MARSYS evitando duplicados.

## Pruebas y mantenimiento

- Realizar un ejercicio de mesa antes de la entrega y luego con la periodicidad que apruebe la institución.
- Probar al menos una restauración de PostgreSQL y una recuperación de objetos S3/MinIO antes de producción.
- Actualizar el plan después de cambios de infraestructura, responsables, dependencias o incidentes.
- Adjuntar a la bitácora la fecha del ejercicio, participantes por rol, resultados, defectos y acciones con responsable institucional.
