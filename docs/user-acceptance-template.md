# Acta de aceptación de usuario (UAT)

Plantilla para registrar la validación funcional de MARSYS por parte de la Facultad. Completarla en un ambiente de prueba antes de aprobar una entrega. No registra credenciales ni datos personales reales.

## Identificación de la ejecución

| Campo | Registro |
| --- | --- |
| Versión o commit validado |  |
| Ambiente y URL |  |
| Fecha y zona horaria |  |
| Responsable de coordinar la prueba |  |
| Datos de prueba usados | Sintéticos o anonimizados |

## Escenarios

Marcar cada resultado y anotar una referencia a evidencia sin nombres, RUT, correos, tokens ni documentos académicos reales.

| Rol | Escenario | Resultado esperado | Estado (aprobado / rechazado / bloqueado) | Evidencia o defecto |
| --- | --- | --- | --- | --- |
| Secretaría Académica | Ingresar, buscar y actualizar registros académicos con los permisos del rol | Puede completar las operaciones permitidas; el servidor deniega las no autorizadas |  |  |
| Secretaría Académica | Importar datos con CSV y Excel | Los formatos existentes siguen disponibles y los errores indican qué corregir |  |  |
| Coordinación de Apoyo Docente | Revisar postulaciones y registrar decisiones | Cada postulación se puede aprobar o rechazar de forma manual; el rol cliente define los cupos |  |  |
| Coordinación de Apoyo Docente | Consultar e importar la carga de ayudantías | Los filtros y resultados corresponden al período seleccionado |  |  |
| Analista de Procesos Académicos | Abrir informes y exportar CSV, Excel y salida imprimible | Los filtros se aplican al informe; los indicadores PDU muestran sus fórmulas y límites |  |  |
| Analista de Procesos Académicos | Consultar las métricas de cohortes | Los datos sin seguimiento, vínculo o malla se presentan según las reglas documentadas |  |  |
| Roles autorizados del repositorio | Buscar un resultado por autor y gestionar respaldos | La búsqueda encuentra autorías sin mostrar claves internas; solo se aceptan PDF/DOCX válidos |  |  |
| Roles autorizados del repositorio | Descargar los respaldos de un resultado | La descarga requiere sesión y el documento corresponde al registro solicitado |  |  |
| Todos los roles de prueba | Navegar con teclado, ampliar a 200 % y revisar un ancho de 320 px | El foco es visible, no hay trampas y el contenido conserva acceso y lectura |  |  |
| Todos los roles de prueba | Cambiar idioma y tema | Español e inglés, modo claro y oscuro conservan etiquetas y estados legibles |  |  |
| Responsable técnico | Abrir `GET /api/openapi` e importar el JSON en una herramienta OpenAPI | La especificación carga y describe los endpoints REST publicados |  |  |

## Defectos y seguimiento

| ID | Descripción sin datos personales | Severidad | Responsable | Estado o fecha de resolución |
| --- | --- | --- | --- | --- |
|  |  |  |  |  |

## Aceptación

| Campo | Registro |
| --- | --- |
| Decisión institucional | Aprobado / aprobado con observaciones / rechazado |
| Observaciones o condiciones |  |
| Nombre y rol de quien acepta |  |
| Firma o constancia institucional |  |
| Fecha |  |
