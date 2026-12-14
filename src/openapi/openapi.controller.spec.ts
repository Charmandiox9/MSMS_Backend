import { OpenApiController } from './openapi.controller';

describe('OpenApiController', () => {
  it('serves a versioned OpenAPI document for reports and document attachments', () => {
    const document = new OpenApiController().getDocument();

    expect(document.openapi).toBe('3.1.0');
    expect(document.paths['/academic/reports/export.xlsx']).toBeDefined();
    expect(document.paths['/assistantships/export']).toBeDefined();
    expect(
      document.paths['/academic/research-outputs/{id}/attachments'],
    ).toMatchObject({ get: expect.any(Object), post: expect.any(Object) });
    expect(
      document.paths[
        '/academic/research-outputs/{id}/attachments/{attachmentId}/file'
      ],
    ).toHaveProperty('get');
    expect(
      document.paths[
        '/academic/research-outputs/{id}/attachments/{attachmentId}'
      ],
    ).toHaveProperty('delete');
    expect(document.paths['/graphql']).toBeDefined();
    expect(document.components.securitySchemes.sessionCookie).toMatchObject({
      type: 'apiKey',
      in: 'cookie',
      name: 'session',
    });
  });
});
