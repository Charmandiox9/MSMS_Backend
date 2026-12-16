# Postulaciones de ayudantía por Google Forms

El activador del formulario entrega cada respuesta a `POST /api/academic/assistantship-applications/inbox`. La bandeja aparece en **Ayudantías → Postulaciones de ayudantía** para quienes tienen permiso de gestión.

## Formulario

Usa un Google Form institucional con **Recopilar direcciones de correo electrónico → Verificado**. El correo recopilado se envía junto con estas ocho preguntas obligatorias:

| Pregunta | Tipo |
| --- | --- |
| Nombre | Respuesta corta |
| RUT | Respuesta corta, con dígito verificador |
| Teléfono | Respuesta corta, admite prefijo internacional |
| Carrera | Respuesta corta o lista de carreras |
| Dirección | Respuesta corta |
| Asignatura a la que postula como ayudante | Respuesta corta o lista de asignaturas |
| Motivación | Párrafo |
| PPA | Respuesta corta, con coma o punto decimal y hasta dos decimales |

Usa un formulario vacío y ejecuta `prepararFormularioVacio` para crear las preguntas, o configura los títulos de la tabla en el formulario existente. Confirma el modo **Verificado** en la interfaz de Forms. El script obtiene el correo desde la respuesta, sin agregar una pregunta de correo editable.

### Inducción y certificado

1. En el editor de Forms, agrega al final una pregunta de tipo **Subir archivos** llamada **Certificado del Programa de Inducción de Ayudantes**. Márcala como **Obligatoria**, permite solo **Imagen** y **PDF**, y limita la carga a **1 archivo**. La pregunta de carga se crea desde el editor. [Tipos de pregunta de Google Forms](https://support.google.com/docs/answer/7322334)
2. Copia la versión actualizada de [google-forms.gs](google-forms.gs) en Apps Script y ejecuta `configurarInduccionPostulaciones`. El script agrega **¿Realizaste el Programa de Inducción de Ayudantes?** y coloca la carga en la sección final **Certificado de inducción**. Con **Sí** se abre la sección y se exige el archivo. Con **No** se pasa directamente al envío.
3. Prueba ambas opciones desde la vista del postulante. Comprueba que **Sí** exige adjuntar el certificado, que **No** permite enviar sin archivo y que ambas postulaciones llegan a MARSYS. La respuesta de inducción se consulta en **Respuestas** de Google Forms.

En **Ayudantías → Postulaciones de ayudantía**, abre la postulación y selecciona **Ver certificado en Drive**. El archivo se abre en una pestaña nueva con la cuenta de Google que tiene permiso en Drive. La cuenta propietaria del formulario debe dar acceso de lectura a las cuentas institucionales que revisan postulaciones. Al completar el registro de una postulación aprobada, MARSYS guarda en la ayudantía si se adjuntó un certificado.

Si el formulario ya tiene la pregunta de inducción, aplica primero la migración `20261205210000_add_assistantship_induction_certificate` y despliega la API actualizada. Después reemplaza el código de Apps Script y guarda el proyecto. Puedes seguir usando el activador instalado. Para recuperar un certificado de una respuesta recibida con el script anterior, usa `reenviarPostulacionPorId`. El reenvío agrega un certificado faltante, incluso si la ayudantía ya está registrada, y conserva la decisión y los datos de la postulación original.

## Conexión

1. Aplica la migración `20261119190000_add_assistantship_applications` en el entorno de destino y configura un secreto propio de esta integración en `ASSISTANTSHIP_FORMS_WEBHOOK_SECRET`. El backend debe estar disponible por HTTPS.
2. Copia [google-forms.gs](google-forms.gs) en el proyecto abierto desde el formulario o en tu proyecto independiente de Apps Script.
3. En **Configuración del proyecto → Propiedades del script**, agrega `MARSYS_API_BASE_URL` con la URL HTTPS del backend incluyendo `/api`, y `ASSISTANTSHIP_FORMS_WEBHOOK_SECRET` con el mismo valor del backend. Si el proyecto es independiente, agrega también `MARSYS_ASSISTANTSHIP_FORM_ID` con el ID que figura entre `/d/` y `/edit` en el enlace de edición. Usa una cuenta con acceso de edición. [Documentación de FormApp](https://developers.google.com/apps-script/reference/forms/form-app#getactiveform)
4. Ejecuta `instalarTriggerPostulaciones` y autoriza el activador desde la cuenta propietaria o encargada. Envía una respuesta de prueba desde la vista de usuario y comprueba que aparece en la bandeja. El identificador de formulario y respuesta evita duplicados al reenviar.
5. Para recuperar una respuesta individual, agrega su ID de Google Forms a la propiedad `MARSYS_RETRY_RESPONSE_ID` y ejecuta `reenviarPostulacionPorId`. Consulta los errores de activación desde **Ejecuciones** en Apps Script.

La API busca una ficha por correo normalizado. Las respuestas sin coincidencia quedan disponibles para revisión y pueden vincularse cuando se registra la ayudantía. La convocatoria se identifica por semestre. Si la integración proporciona un `teachingAssignmentId`, la API obtiene el semestre de esa asignación. Si no se proporciona el identificador, MARSYS busca una carga con docente activo y NRC en el semestre activo al recibir la respuesta.

## Opciones de asignatura en Forms

Conserva el título **Asignatura a la que postula como ayudante**. El script identifica la pregunta por el título y envía la opción completa como `subject`. En **Varias opciones** usa una opción por sección, por ejemplo **Biología Marina I · NRC 12345**. Actualiza las opciones al cambiar el semestre. El script también admite el nombre solo.

MARSYS compara el nombre completo sin distinguir mayúsculas, tildes ni espacios repetidos. Si la opción trae NRC, exige que también coincida y conserva los ceros iniciales. Vincula únicamente cuando queda una sola carga. Si dos docentes comparten la misma asignatura y NRC, o si el NRC no corresponde al nombre, se requiere revisión manual. Se conserva el texto original. Reenviar una respuesta ya registrada no recalcula el vínculo.

Coordinación registra la decisión comunicada por el docente. Aprobar requiere vincular la postulación a la asignación exacta y deja un registro pendiente de completar. En el registro formal se confirma la ficha y se cargan NRC, vigencia, tarifa, horas y horario según las reglas vigentes. Registrar una decisión no envía correo. El informe de postulantes se filtra por semestre, NRC, asignación y un estado por consulta. Incluye nombre, carrera declarada y PPA.

Consulta la documentación de Google sobre [activadores instalables](https://developers.google.com/apps-script/guides/triggers/installable) y [respuestas de formularios](https://developers.google.com/apps-script/reference/forms/form-response).

## Selección y comunicación

1. En **Ayudantías → Postulaciones de ayudantía**, revisa las cargas vinculadas y completa las que aparecen sin NRC. Para exportar todo el estado seleccionado, elige CSV, Excel o **Imprimir o guardar PDF**.
2. Abre **Nómina de postulantes pendientes**, elige semestre y NRC y confirma el docente cuando el NRC sea compartido. Comparte la tabla imprimible o el CSV con el docente por el canal institucional.
3. Registra el resultado de la selección en la postulación. Consulta aprobadas y rechazadas por separado. La decisión no envía correos.
4. Completa las ayudantías aprobadas con fechas, horario y una tarifa por horas programadas. Desde una postulación aprobada, abre **Revisar carga y correo**, verifica el desglose y pulsa **Confirmar carga**.
5. Pulsa **Enviar correo** para enviar un solo resumen de las aprobadas del estudiante en el semestre. Un cambio en la carga antes del envío requiere otra confirmación. Si se perdió la respuesta del proveedor, verifica su estado en el correo institucional antes de tomar otra acción.

El cálculo usa las sesiones programadas dentro de la vigencia de cada ayudantía. Las tarifas oficiales se cargan para el semestre. El envío utiliza `RESEND_API_KEY` y `NOTIFICATIONS_FROM`. Si se configura `ASSISTANTSHIP_LOAD_REPLY_TO`, el estudiante puede responder al correo para comunicar su conformidad.
