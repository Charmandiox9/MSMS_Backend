const reportDatasets = [
  'teachers',
  'courses',
  'assignments',
  'assistants',
  'assistantships',
  'semesters',
  'projects',
  'research',
  'researchOutputs',
  'hourlyContracts',
  'pduIndicators',
];

const reportParameters = [
  {
    name: 'dataset',
    in: 'query',
    required: true,
    schema: { type: 'string', enum: reportDatasets },
  },
  {
    name: 'semesterId',
    in: 'query',
    schema: { type: 'string', format: 'uuid' },
  },
  {
    name: 'reportingYear',
    in: 'query',
    schema: { type: 'integer', minimum: 1900, maximum: 2200 },
  },
  { name: 'search', in: 'query', schema: { type: 'string', maxLength: 200 } },
  { name: 'startsOn', in: 'query', schema: { type: 'string', format: 'date' } },
  { name: 'endsOn', in: 'query', schema: { type: 'string', format: 'date' } },
  { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } },
  {
    name: 'pageSize',
    in: 'query',
    schema: { type: 'integer', minimum: 1, maximum: 100 },
  },
];

const assistantshipParameters = [
  {
    name: 'semesterId',
    in: 'query',
    schema: { type: 'string', format: 'uuid' },
  },
  {
    name: 'teacherId',
    in: 'query',
    schema: { type: 'string', format: 'uuid' },
  },
  {
    name: 'state',
    in: 'query',
    schema: { type: 'string', enum: ['SCHEDULED', 'ACTIVE', 'COMPLETED'] },
  },
  { name: 'search', in: 'query', schema: { type: 'string', maxLength: 200 } },
];

const workbookParameters = [
  {
    name: 'labels',
    in: 'query',
    description: 'Etiquetas de columnas codificadas como un arreglo JSON.',
    schema: { type: 'string' },
  },
  {
    name: 'stateLabels',
    in: 'query',
    description: 'Etiquetas de estado codificadas como un arreglo JSON.',
    schema: { type: 'string' },
  },
  {
    name: 'dayLabels',
    in: 'query',
    description: 'Etiquetas de días codificadas como un arreglo JSON.',
    schema: { type: 'string' },
  },
  {
    name: 'noSchedule',
    in: 'query',
    schema: { type: 'string', maxLength: 80 },
  },
];

const unauthorizedResponse = {
  description: 'La sesión falta o ya no es válida.',
};
const forbiddenResponse = {
  description:
    'La cuenta no tiene permiso para consultar o exportar estos datos.',
};
const workbookResponse = {
  description: 'Libro Excel generado para todos los registros que coinciden.',
  content: {
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
      schema: { type: 'string', format: 'binary' },
    },
  },
};

export const OPENAPI_DOCUMENT = {
  openapi: '3.1.0',
  info: {
    title: 'MARSYS Academic Management API',
    version: '1.0.0',
    description:
      'Documentación OpenAPI de informes y exportaciones REST. El resto de las operaciones académicas se ofrece mediante GraphQL.',
  },
  servers: [{ url: '/api' }],
  tags: [
    { name: 'Academic reports' },
    { name: 'Assistantship history' },
    { name: 'Research output attachments' },
    { name: 'GraphQL' },
  ],
  paths: {
    '/openapi': {
      get: {
        tags: ['OpenAPI'],
        operationId: 'getOpenApiDocument',
        summary: 'Obtener esta especificación OpenAPI',
        responses: {
          '200': {
            description: 'Especificación OpenAPI 3.1 en JSON.',
            content: { 'application/json': { schema: { type: 'object' } } },
          },
        },
      },
    },
    '/academic/reports': {
      get: {
        tags: ['Academic reports'],
        operationId: 'listAcademicReport',
        summary: 'Consultar una página del informe académico',
        security: [{ sessionCookie: [] }],
        parameters: reportParameters,
        responses: {
          '200': {
            description: 'Columnas y filas de la página solicitada.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ReportTable' },
              },
            },
          },
          '401': unauthorizedResponse,
          '403': forbiddenResponse,
        },
      },
    },
    '/academic/reports/export': {
      get: {
        tags: ['Academic reports'],
        operationId: 'exportAcademicReportCsvData',
        summary: 'Consultar todas las filas filtradas para exportación CSV',
        security: [{ sessionCookie: [] }],
        parameters: reportParameters.slice(0, 6),
        responses: {
          '200': {
            description:
              'Datos completos del informe; el cliente los serializa como CSV.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ReportTable' },
              },
            },
          },
          '401': unauthorizedResponse,
          '403': forbiddenResponse,
        },
      },
    },
    '/academic/reports/export.xlsx': {
      get: {
        tags: ['Academic reports'],
        operationId: 'exportAcademicReportExcel',
        summary: 'Descargar el informe académico completo como XLSX',
        security: [{ sessionCookie: [] }],
        parameters: [
          ...reportParameters.slice(0, 6),
          {
            name: 'labels',
            in: 'query',
            description:
              'Etiquetas de columnas codificadas como un arreglo JSON.',
            schema: { type: 'string' },
          },
        ],
        responses: {
          '200': workbookResponse,
          '400': { description: 'Filtros o etiquetas no válidos.' },
          '401': unauthorizedResponse,
          '403': forbiddenResponse,
        },
      },
    },
    '/assistantships/export': {
      get: {
        tags: ['Assistantship history'],
        operationId: 'exportAssistantshipHistoryCsvData',
        summary: 'Consultar todas las ayudantías que coinciden con los filtros',
        security: [{ sessionCookie: [] }],
        parameters: assistantshipParameters,
        responses: {
          '200': {
            description: 'Historial completo para serializar como CSV.',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['items'],
                  properties: {
                    items: {
                      type: 'array',
                      items: {
                        $ref: '#/components/schemas/AssistantshipHistoryItem',
                      },
                    },
                  },
                },
              },
            },
          },
          '401': unauthorizedResponse,
          '403': forbiddenResponse,
        },
      },
    },
    '/assistantships/export.xlsx': {
      get: {
        tags: ['Assistantship history'],
        operationId: 'exportAssistantshipHistoryExcel',
        summary: 'Descargar el historial completo de ayudantías como XLSX',
        security: [{ sessionCookie: [] }],
        parameters: [...assistantshipParameters, ...workbookParameters],
        responses: {
          '200': workbookResponse,
          '400': { description: 'Filtros o etiquetas no válidos.' },
          '401': unauthorizedResponse,
          '403': forbiddenResponse,
        },
      },
    },
    '/academic/research-outputs/{id}/attachments': {
      get: {
        tags: ['Research output attachments'],
        operationId: 'listResearchOutputAttachments',
        summary: 'Listar los respaldos documentales de un resultado académico',
        security: [{ sessionCookie: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': {
            description:
              'Metadatos de los documentos, sin claves de almacenamiento.',
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: {
                    $ref: '#/components/schemas/ResearchOutputAttachment',
                  },
                },
              },
            },
          },
          '401': unauthorizedResponse,
          '403': forbiddenResponse,
          '404': { description: 'Resultado académico no encontrado.' },
        },
      },
      post: {
        tags: ['Research output attachments'],
        operationId: 'uploadResearchOutputAttachment',
        summary: 'Adjuntar un respaldo PDF o DOCX a un resultado académico',
        security: [{ sessionCookie: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['file'],
                properties: {
                  file: { type: 'string', format: 'binary' },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description:
              'Documento validado y almacenado en un objeto privado.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/ResearchOutputAttachment',
                },
              },
            },
          },
          '400': { description: 'Formato o contenido del archivo no válido.' },
          '401': unauthorizedResponse,
          '403': forbiddenResponse,
          '404': { description: 'Resultado académico no encontrado.' },
        },
      },
    },
    '/academic/research-outputs/{id}/attachments/{attachmentId}/file': {
      get: {
        tags: ['Research output attachments'],
        operationId: 'downloadResearchOutputAttachment',
        summary: 'Descargar un respaldo del resultado académico',
        security: [{ sessionCookie: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
          {
            name: 'attachmentId',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': {
            description:
              'Archivo original servido desde almacenamiento privado.',
            content: {
              'application/pdf': {
                schema: { type: 'string', format: 'binary' },
              },
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
                {
                  schema: { type: 'string', format: 'binary' },
                },
            },
          },
          '401': unauthorizedResponse,
          '403': forbiddenResponse,
          '404': {
            description: 'Documento no encontrado para este resultado.',
          },
        },
      },
    },
    '/academic/research-outputs/{id}/attachments/{attachmentId}': {
      delete: {
        tags: ['Research output attachments'],
        operationId: 'deleteResearchOutputAttachment',
        summary: 'Eliminar un respaldo documental',
        security: [{ sessionCookie: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
          {
            name: 'attachmentId',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': {
            description:
              'Documento eliminado del almacenamiento y del registro.',
            content: { 'application/json': { schema: { type: 'boolean' } } },
          },
          '401': unauthorizedResponse,
          '403': forbiddenResponse,
          '404': {
            description: 'Documento no encontrado para este resultado.',
          },
        },
      },
    },
    '/graphql': {
      post: {
        tags: ['GraphQL'],
        operationId: 'executeGraphqlOperation',
        summary: 'Ejecutar una consulta o mutación GraphQL',
        security: [{ sessionCookie: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['query'],
                properties: {
                  query: { type: 'string' },
                  operationName: { type: 'string' },
                  variables: { type: 'object' },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description:
              'Resultado GraphQL. Los errores de dominio usan el campo errors.',
            content: { 'application/json': { schema: { type: 'object' } } },
          },
          '401': unauthorizedResponse,
        },
      },
    },
  },
  components: {
    securitySchemes: {
      sessionCookie: {
        type: 'apiKey',
        in: 'cookie',
        name: 'session',
        description:
          'Cookie de sesión HttpOnly creada por el inicio de sesión de MARSYS.',
      },
    },
    schemas: {
      ReportTable: {
        type: 'object',
        required: ['columns', 'rows'],
        properties: {
          columns: { type: 'array', items: { type: 'string' } },
          rows: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: {
                oneOf: [
                  { type: 'string' },
                  { type: 'number' },
                  { type: 'null' },
                ],
              },
            },
          },
          totalRows: { type: 'integer', minimum: 0 },
          page: { type: ['integer', 'null'] },
          pageSize: { type: ['integer', 'null'] },
        },
      },
      AssistantshipHistoryItem: {
        type: 'object',
        required: [
          'assistantName',
          'assistantEmail',
          'courseName',
          'semesterName',
          'state',
          'schedules',
        ],
        properties: {
          assistantName: { type: 'string' },
          assistantEmail: { type: 'string' },
          studentCode: { type: ['string', 'null'] },
          courseName: { type: 'string' },
          courseCode: { type: ['string', 'null'] },
          nrc: { type: ['string', 'null'] },
          assistantshipNrc: { type: ['string', 'null'] },
          teacherName: { type: ['string', 'null'] },
          semesterName: { type: 'string' },
          approvedOn: { type: 'string', format: 'date' },
          startsOn: { type: 'string', format: 'date' },
          endsOn: { type: ['string', 'null'], format: 'date' },
          weeklyHours: { type: ['number', 'null'] },
          tariffName: { type: ['string', 'null'] },
          estimatedAmountClp: { type: ['number', 'null'] },
          state: {
            type: 'string',
            enum: ['SCHEDULED', 'ACTIVE', 'COMPLETED'],
          },
          schedules: {
            type: 'array',
            items: {
              type: 'object',
              required: [
                'weekday',
                'startsAtMinute',
                'endsAtMinute',
                'location',
              ],
              properties: {
                weekday: { type: 'integer', minimum: 1, maximum: 7 },
                startsAtMinute: { type: 'integer', minimum: 0 },
                endsAtMinute: { type: 'integer', minimum: 1 },
                location: { type: ['string', 'null'] },
              },
            },
          },
        },
      },
      ResearchOutputAttachment: {
        type: 'object',
        required: ['id', 'originalName', 'contentType', 'size', 'createdAt'],
        properties: {
          id: { type: 'string', format: 'uuid' },
          originalName: { type: 'string' },
          contentType: {
            type: 'string',
            enum: [
              'application/pdf',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            ],
          },
          size: { type: 'integer', minimum: 0 },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
} as const;
