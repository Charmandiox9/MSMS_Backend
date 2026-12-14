const ASSISTANTSHIP_QUESTIONS = [
  ['name', 'Nombre', false],
  ['rut', 'RUT', false],
  ['phone', 'Teléfono', false],
  ['submittedCareer', 'Carrera', false],
  ['address', 'Dirección', false],
  ['subject', 'Asignatura a la que postula como ayudante', false],
  ['motivation', 'Motivación', true],
  ['ppa', 'PPA', false],
];
const INDUCTION_QUESTION_TITLE = '¿Realizaste el Programa de Inducción de Ayudantes?';
const CERTIFICATE_QUESTION_TITLE = 'Certificado del Programa de Inducción de Ayudantes';

function obtenerFormularioPostulaciones_() {
  const activeForm = FormApp.getActiveForm();
  if (activeForm) return activeForm;

  const id = (PropertiesService.getScriptProperties().getProperty('MARSYS_ASSISTANTSHIP_FORM_ID') || '').trim();
  if (!id) throw new Error('Abre Apps Script desde el formulario o configura MARSYS_ASSISTANTSHIP_FORM_ID con el ID de su URL de edición.');
  return FormApp.openById(id);
}

function prepararFormularioVacio() {
  const form = obtenerFormularioPostulaciones_();
  if (form.getItems().length) throw new Error('Esta función requiere un formulario vacío.');
  form.setTitle('Postulación de ayudantía');
  form.setCollectEmail(true);
  for (const [, title, paragraph] of ASSISTANTSHIP_QUESTIONS) {
    const item = paragraph ? form.addParagraphTextItem() : form.addTextItem();
    item.setTitle(title).setRequired(true);
    if (title === 'RUT') item.setHelpText('Usa dígito verificador, por ejemplo 12345678-5.');
    if (title === 'PPA') item.setHelpText('Ingresa tu promedio con hasta dos decimales, por ejemplo 5,80.');
  }
}

function configurarInduccionPostulaciones() {
  const form = obtenerFormularioPostulaciones_();
  const sectionTitle = 'Certificado de inducción';
  const items = form.getItems();
  if (items.some((item) => [INDUCTION_QUESTION_TITLE, sectionTitle].includes(item.getTitle())))
    throw new Error('Ya existe una pregunta o sección de inducción. Revisa su configuración en Forms.');

  const upload = items[items.length - 1];
  if (!upload || upload.getTitle() !== CERTIFICATE_QUESTION_TITLE || upload.getType() !== FormApp.ItemType.FILE_UPLOAD)
    throw new Error('Agrega al final una pregunta de subida de archivos titulada «' + CERTIFICATE_QUESTION_TITLE + '».');

  const induction = form.addMultipleChoiceItem().setTitle(INDUCTION_QUESTION_TITLE).setRequired(true);
  const certificateSection = form.addPageBreakItem().setTitle(sectionTitle);
  form.moveItem(upload, items.length + 1);
  induction.setChoices([
    induction.createChoice('Sí', certificateSection),
    induction.createChoice('No', FormApp.PageNavigationType.SUBMIT),
  ]);
}

function instalarTriggerPostulaciones() {
  const form = obtenerFormularioPostulaciones_();
  if (!form.collectsEmail()) throw new Error('Activa la recopilación de correo verificado en Forms.');
  const exists = ScriptApp.getProjectTriggers().some((trigger) =>
    trigger.getHandlerFunction() === 'enviarPostulacion' &&
    trigger.getTriggerSourceId() === form.getId() &&
    trigger.getEventType() === ScriptApp.EventType.ON_FORM_SUBMIT
  );
  if (!exists) ScriptApp.newTrigger('enviarPostulacion').forForm(form).onFormSubmit().create();
}

function enviarPostulacion(event) {
  if (!event || !event.response) throw new Error('Usa el activador instalado del formulario.');
  entregarPostulacion_(event.source, event.response);
}

function reenviarPostulacionPorId() {
  const id = PropertiesService.getScriptProperties().getProperty('MARSYS_RETRY_RESPONSE_ID');
  if (!id) throw new Error('Configura MARSYS_RETRY_RESPONSE_ID con el ID de la respuesta a reenviar.');
  const form = obtenerFormularioPostulaciones_();
  entregarPostulacion_(form, form.getResponse(id));
}

function entregarPostulacion_(form, response) {
  const properties = PropertiesService.getScriptProperties();
  const baseUrl = (properties.getProperty('MARSYS_API_BASE_URL') || '').trim().replace(/\/+$/, '');
  const secret = (properties.getProperty('ASSISTANTSHIP_FORMS_WEBHOOK_SECRET') || '').trim();
  const uploadSecret = (properties.getProperty('GOOGLE_FORMS_UPLOAD_SECRET') || '').trim();
  if (!baseUrl.startsWith('https://') || !secret)
    throw new Error('Configura la URL HTTPS y el secreto de postulaciones.');
  if (!response.getId() || !response.getRespondentEmail())
    throw new Error('Se requiere el ID de respuesta y el correo recopilado por Forms.');

  const externalResponseId = form.getId() + ':' + response.getId();
  const itemResponses = response.getItemResponses();
  const answers = Object.fromEntries(
    itemResponses.map((item) => [item.getItem().getTitle().trim(), item.getResponse()])
  );
  const payload = {
    externalResponseId: externalResponseId,
    studentEmail: response.getRespondentEmail(),
    submittedAt: response.getTimestamp().toISOString(),
  };
  for (const [field, title] of ASSISTANTSHIP_QUESTIONS) {
    if (typeof answers[title] !== 'string' || !answers[title].trim())
      throw new Error('Falta la respuesta a ' + title + '. Revisa el título de la pregunta.');
    payload[field] = answers[title].trim();
  }
  const inductionAnswer = typeof answers[INDUCTION_QUESTION_TITLE] === 'string'
    ? answers[INDUCTION_QUESTION_TITLE].trim().toLowerCase()
    : '';
  if (inductionAnswer === 'sí' || inductionAnswer === 'si') {
    const uploadItem = itemResponses.find(
      (item) => item.getItem().getType() === FormApp.ItemType.FILE_UPLOAD
    );
    const files = answers[CERTIFICATE_QUESTION_TITLE] ?? (uploadItem ? uploadItem.getResponse() : undefined);
    if (!Array.isArray(files) || files.length !== 1 || typeof files[0] !== 'string' || !/^[A-Za-z0-9_-]{1,255}$/.test(files[0]))
      throw new Error('Se requiere un archivo de certificado de inducción. Revisa la pregunta de carga.');
    if (!uploadSecret)
      throw new Error('Configura GOOGLE_FORMS_UPLOAD_SECRET para subir certificados al almacenamiento del sistema.');
    payload.inductionCertificateKey = subirCertificado_(baseUrl, uploadSecret, externalResponseId, files[0]);
  }
  const result = UrlFetchApp.fetch(baseUrl + '/academic/assistantship-applications/inbox', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-marsys-forms-secret': secret },
    payload: JSON.stringify(payload),
    followRedirects: false,
    muteHttpExceptions: true,
  });
  const status = result.getResponseCode();
  if (status < 200 || status >= 300)
    throw new Error('MARSYS rechazó la entrega con estado HTTP ' + status + '.');
}

function subirCertificado_(baseUrl, uploadSecret, externalResponseId, fileId) {
  const file = DriveApp.getFileById(fileId);
  const blob = file.getBlob();
  const rawType = (blob.getContentType() || '').toLowerCase();
  const contentType = rawType === 'image/jpg' ? 'image/jpeg' : rawType;
  if (!['application/pdf', 'image/jpeg', 'image/png'].includes(contentType))
    throw new Error('El certificado debe ser PDF, JPG o PNG (recibido: ' + rawType + ').');

  const grantResponse = UrlFetchApp.fetch(baseUrl + '/storage/presigned-upload/forms', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-marsys-forms-secret': uploadSecret },
    payload: JSON.stringify({
      fileName: file.getName() || 'certificado-induccion',
      contentType: contentType,
      externalResponseId: externalResponseId,
    }),
    followRedirects: false,
    muteHttpExceptions: true,
  });
  const grantStatus = grantResponse.getResponseCode();
  if (grantStatus < 200 || grantStatus >= 300)
    throw new Error('MARSYS rechazó la autorización de subida (' + grantStatus + ').');

  const grant = JSON.parse(grantResponse.getContentText());
  const uploadResponse = UrlFetchApp.fetch(grant.uploadUrl, {
    method: 'put',
    contentType: contentType,
    payload: blob.getBytes(),
    followRedirects: false,
    muteHttpExceptions: true,
  });
  const uploadStatus = uploadResponse.getResponseCode();
  if (uploadStatus < 200 || uploadStatus >= 300)
    throw new Error('Falló la subida del certificado al almacenamiento (' + uploadStatus + ').');

  return grant.key;
}
