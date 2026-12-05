const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const script = readFileSync(join(__dirname, 'google-forms.gs'), 'utf8');
const uploadTitle = 'Certificado del Programa de Inducción de Ayudantes';

function mockItem(type, title) {
  return {
    title,
    getTitle() { return this.title; },
    getType() { return type; },
    setTitle(value) { this.title = value; return this; },
    setRequired(value) { this.required = value; return this; },
    createChoice(value, destination) { return { value, destination }; },
    setChoices(choices) { this.choices = [...choices]; },
  };
}

function mockForm(items) {
  function append(type) {
    const item = mockItem(type);
    items.push(item);
    return item;
  }

  const form = {
    getItems: () => [...items],
    addMultipleChoiceItem: () => append('MULTIPLE_CHOICE'),
    addPageBreakItem: () => append('PAGE_BREAK'),
    moveItem(item, index) {
      assert.ok(index < items.length);
      items.splice(items.indexOf(item), 1);
      items.splice(index, 0, item);
    },
  };
  return runInNewContext(`${script}\nconfigurarInduccionPostulaciones`, {
    FormApp: {
      getActiveForm: () => form,
      ItemType: { FILE_UPLOAD: 'FILE_UPLOAD' },
      PageNavigationType: { SUBMIT: 'SUBMIT' },
    },
  });
}

test('Solo la opción Sí abre la sección con la carga del certificado', () => {
  const ppa = mockItem('TEXT', 'PPA');
  const upload = mockItem('FILE_UPLOAD', uploadTitle);
  const items = [ppa, upload];
  const configure = mockForm(items);

  configure();

  const [, question, section] = items;
  assert.deepEqual(items, [ppa, question, section, upload]);
  assert.equal(question.required, true);
  assert.equal(section.getType(), 'PAGE_BREAK');
  assert.deepEqual(question.choices.map(({ value }) => value), ['Sí', 'No']);
  assert.equal(question.choices[0].destination, section);
  assert.equal(question.choices[1].destination, 'SUBMIT');
  assert.throws(configure, /Ya existe/);
  assert.equal(items.length, 4);
});

test('Exige una pregunta de carga al final antes de modificar el formulario', () => {
  const text = mockItem('TEXT', uploadTitle);
  const items = [text];

  assert.throws(mockForm(items), /subida de archivos/);
  assert.deepEqual(items, [text]);
});

function submitInduction(answer, files) {
  const properties = {
    MARSYS_API_BASE_URL: 'https://marsys.example.test/api',
    ASSISTANTSHIP_FORMS_WEBHOOK_SECRET: 'test-secret',
  };
  const requests = [];
  const context = {
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: (key) => properties[key] }),
    },
    UrlFetchApp: {
      fetch(url, { payload }) {
        requests.push(JSON.parse(payload));
        return { getResponseCode: () => 201 };
      },
    },
  };
  const titles = runInNewContext(`${script}\nASSISTANTSHIP_QUESTIONS`, context);
  const answers = titles.map(([, title]) => [title, 'respuesta']);
  if (answer) answers.push(['¿Realizaste el Programa de Inducción de Ayudantes?', answer]);
  if (files) answers.push([uploadTitle, files]);
  context.enviarPostulacion({
    source: { getId: () => 'form' },
    response: {
      getId: () => 'response',
      getRespondentEmail: () => 'student@example.test',
      getTimestamp: () => new Date('2026-12-05T15:00:00.000Z'),
      getItemResponses: () => answers.map(([title, value]) => ({
        getItem: () => ({ getTitle: () => title }),
        getResponse: () => value,
      })),
    },
  });
  assert.equal(requests.length, 1);
  return requests[0];
}

test('Entrega el identificador del archivo cuando la respuesta es Sí', () => {
  assert.equal(submitInduction('Sí', ['drive_file-id']).inductionCertificateFileId, 'drive_file-id');
  assert.throws(() => submitInduction('Sí', []), /archivo de certificado/);
});

test('Conserva la entrega de respuestas No y formularios anteriores', () => {
  assert.equal(submitInduction('No', ['drive_file-id']).inductionCertificateFileId, undefined);
  assert.equal(submitInduction().inductionCertificateFileId, undefined);
});
