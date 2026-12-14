# Documentación de API

La API publica una especificación **OpenAPI 3.1** en `GET /api/openapi`. Puede importarse como JSON en Swagger UI o en cualquier herramienta compatible con OpenAPI. No incluye credenciales ni datos de usuarios.

La interfaz principal del sistema usa GraphQL en `POST /api/graphql`. La especificación describe la operación GraphQL genérica y los endpoints REST de consulta y exportación de informes. Los permisos del servidor siguen aplicándose al ejecutar cada operación.

## Informes académicos

- `GET /api/academic/reports`: página del informe activo.
- `GET /api/academic/reports/export`: todas las filas filtradas; el cliente las mantiene en formato CSV.
- `GET /api/academic/reports/export.xlsx`: libro Excel completo con etiquetas de columnas del idioma activo.
- `dataset=pduIndicators`: métricas de cohorte documentadas en [pdu-cohort-indicators.md](./pdu-cohort-indicators.md).

## Historial de ayudantías

- `GET /api/assistantships/export`: historial completo con los filtros de semestre, profesor, estado y búsqueda. El cliente conserva la descarga CSV.
- `GET /api/assistantships/export.xlsx`: el mismo conjunto filtrado en un libro Excel.

Las exportaciones requieren sesión y autorización del rol correspondiente. El XLSX se entrega como archivo binario y el nombre se elige en el cliente. Los límites y la estructura de cada operación se describen en el documento OpenAPI servido por la aplicación.

## Resultados académicos

- La búsqueda de resultados acepta título, DOI, revista y nombre de autor; los nombres se buscan mediante el índice PII sin exponer valores descifrados en la respuesta.
- `GET /api/academic/research-outputs/{id}/attachments`: lista metadatos de respaldos.
- `POST /api/academic/research-outputs/{id}/attachments`: recibe un PDF o DOCX de hasta 10 MiB en `multipart/form-data`.
- `GET /api/academic/research-outputs/{id}/attachments/{attachmentId}/file`: entrega el documento privado asociado al resultado.
- `DELETE /api/academic/research-outputs/{id}/attachments/{attachmentId}`: elimina el documento. Un resultado con documentos adjuntos no se puede eliminar hasta retirarlos.

Estos endpoints requieren uno de los roles con acceso al repositorio académico. El servidor valida tamaño, tipo y firma del archivo, usa objetos privados de almacenamiento y comprueba que el documento pertenezca al resultado solicitado.
