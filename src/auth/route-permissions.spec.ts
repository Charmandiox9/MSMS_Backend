import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Type } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ProjectsController,
  ResearchController,
} from '../academic-repository/repository.controller';
import { AppController } from '../app.controller';
import { AcademicManagementController } from '../academic/academic-management.controller';
import { HourlyPaymentsController } from '../academic/hourly-payments.controller';
import { StudentsController } from '../students/students.controller';
import { CareersController } from '../careers/careers.controller';
import {
  AcademicController,
  AcademicCoursesController,
  AcademicSemestersController,
} from '../academic/academic.controller';
import { DashboardController } from '../dashboard/dashboard.controller';
import { JustificationsController } from '../justifications/justifications.controller';
import { StorageController } from '../storage/storage.controller';
import { StorageTransferController } from '../storage/storage-transfer.controller';
import { UsersController } from '../users/users.controller';
import { DataRightsController } from '../privacy-rights/data-rights.controller';
import { TitulationsController } from '../titulations/titulations.controller';
import { AuthController } from './auth.controller';
import { OpenApiController } from '../openapi/openapi.controller';
import { ResearchOutputAttachmentsController } from '../academic-repository/research-output-attachments.controller';
import { IS_PUBLIC_KEY } from './decorators/public.decorator';
import { ROLES_KEY } from './decorators/roles.decorator';

type Access = 'PUBLIC' | 'AUTHENTICATED' | string[];

const controllers: Type[] = [
  ProjectsController,
  ResearchController,
  ResearchOutputAttachmentsController,
  HourlyPaymentsController,
  StudentsController,
  CareersController,
  AcademicManagementController,
  AppController,
  OpenApiController,
  AuthController,
  UsersController,
  DataRightsController,
  AcademicController,
  AcademicCoursesController,
  AcademicSemestersController,
  DashboardController,
  JustificationsController,
  StorageController,
  StorageTransferController,
  TitulationsController,
];

const reflector = new Reflector();

function accessFor(controller: Type, method: string): Access {
  const handler = controller.prototype[method] as () => unknown;
  const targets = [handler, controller];
  if (reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets))
    return 'PUBLIC';
  const roles = reflector.getAllAndOverride<string[]>(ROLES_KEY, targets);
  return roles && roles.length > 0 ? [...roles].sort() : 'AUTHENTICATED';
}

function routeMatrix(): Record<string, Access> {
  return Object.fromEntries(
    controllers.flatMap((controller) =>
      Object.getOwnPropertyNames(controller.prototype)
        .filter(
          (method) =>
            method !== 'constructor' &&
            typeof controller.prototype[method] === 'function',
        )
        .filter(
          (method) =>
            Reflect.getMetadata('method', controller.prototype[method]) !==
            undefined,
        )
        .map((method) => [
          `${controller.name}.${method}`,
          accessFor(controller, method),
        ]),
    ),
  );
}

const SECRETARY = ['ACADEMIC_SECRETARY'];
const COORDINATOR = ['TEACHING_SUPPORT_COORDINATOR'];
const REPOSITORY = [
  'ACADEMIC_PROCESS_ANALYST',
  'ACADEMIC_SECRETARY',
  'SYSTEM_ADMIN',
];
const ACADEMIC_READERS = [
  'ACADEMIC_PROCESS_ANALYST',
  'ACADEMIC_SECRETARY',
  'TEACHING_SUPPORT_COORDINATOR',
];

describe('Matriz de permisos por endpoint', () => {
  it('cada endpoint declara exactamente el acceso esperado', () => {
    expect(routeMatrix()).toEqual({
      'ProjectsController.list': REPOSITORY,
      'ProjectsController.get': REPOSITORY,
      'ProjectsController.create': REPOSITORY,
      'ProjectsController.update': REPOSITORY,
      'ProjectsController.remove': REPOSITORY,
      'ResearchController.list': REPOSITORY,
      'ResearchController.get': REPOSITORY,
      'ResearchController.create': REPOSITORY,
      'ResearchController.update': REPOSITORY,
      'ResearchController.remove': REPOSITORY,
      'ResearchOutputAttachmentsController.list': REPOSITORY,
      'ResearchOutputAttachmentsController.upload': REPOSITORY,
      'ResearchOutputAttachmentsController.download': REPOSITORY,
      'ResearchOutputAttachmentsController.remove': REPOSITORY,
      'HourlyPaymentsController.catalog': REPOSITORY,
      'HourlyPaymentsController.teacherContracts': REPOSITORY,
      'HourlyPaymentsController.setRate': REPOSITORY,
      'HourlyPaymentsController.preview': REPOSITORY,
      'StudentsController.list': ACADEMIC_READERS,
      'StudentsController.get': ACADEMIC_READERS,
      'StudentsController.progress': ACADEMIC_READERS,
      'StudentsController.recordAttempt': SECRETARY,
      'StudentsController.create': SECRETARY,
      'StudentsController.update': SECRETARY,
      'StudentsController.importCsv': SECRETARY,
      'StudentsController.importXlsx': SECRETARY,
      'CareersController.courseOptions': REPOSITORY,
      'TitulationsController.search': ACADEMIC_READERS,
      'TitulationsController.filterOptions': ACADEMIC_READERS,
      'TitulationsController.findStudents': [...SECRETARY, ...COORDINATOR],
      'TitulationsController.get': ACADEMIC_READERS,
      'TitulationsController.create': [...SECRETARY, ...COORDINATOR],
      'TitulationsController.update': [...SECRETARY, ...COORDINATOR],
      'TitulationsController.delete': [...SECRETARY, ...COORDINATOR],
      'TitulationsController.downloadDraft': [...SECRETARY, ...COORDINATOR],
      'TitulationsController.listAttachments': [...SECRETARY, ...COORDINATOR],
      'TitulationsController.uploadAttachment': [...SECRETARY, ...COORDINATOR],
      'TitulationsController.downloadAttachment': [
        ...SECRETARY,
        ...COORDINATOR,
      ],
      'CareersController.options': [
        ...REPOSITORY,
        'TEACHING_SUPPORT_COORDINATOR',
      ],
      'CareersController.list': [
        'ACADEMIC_PROCESS_ANALYST',
        'ACADEMIC_SECRETARY',
        'SYSTEM_ADMIN',
        'TEACHING_SUPPORT_COORDINATOR',
      ],
      'CareersController.create': SECRETARY,
      'CareersController.update': SECRETARY,
      'CareersController.delete': SECRETARY,
      'CareersController.addCurriculumVersion': SECRETARY,
      'CareersController.importCurriculum': SECRETARY,
      'CareersController.updateCurriculumVersion': SECRETARY,
      'AcademicManagementController.currentCourses': ACADEMIC_READERS,
      'AcademicManagementController.createTeacher': REPOSITORY,
      'AcademicManagementController.updateTeacher': REPOSITORY,
      'AcademicManagementController.setTeacherStatus': REPOSITORY,
      'AcademicManagementController.createCourse': SECRETARY,
      'AcademicManagementController.setCourseTeachers': SECRETARY,
      'AppController.getHello': 'PUBLIC',
      'OpenApiController.getDocument': 'AUTHENTICATED',

      'AuthController.googleAuth': 'PUBLIC',
      'AuthController.googleAuthRedirect': 'PUBLIC',
      'AuthController.getSession': 'PUBLIC',
      'AuthController.logout': 'PUBLIC',

      'UsersController.listPreloads': ['SYSTEM_ADMIN'],
      'UsersController.preload': ['SYSTEM_ADMIN'],
      'UsersController.cancelPreload': ['SYSTEM_ADMIN'],
      'UsersController.list': ['SYSTEM_ADMIN'],
      'UsersController.assign': ['SYSTEM_ADMIN'],
      'UsersController.revoke': ['SYSTEM_ADMIN'],
      'UsersController.setActive': ['SYSTEM_ADMIN'],
      'UsersController.permanentlyDelete': ['SYSTEM_ADMIN'],

      'DataRightsController.create': 'AUTHENTICATED',
      'DataRightsController.listMine': 'AUTHENTICATED',
      'DataRightsController.listQueue': ['PRIVACY_OFFICER'],
      'DataRightsController.updateStatus': ['PRIVACY_OFFICER'],
      'DataRightsController.extendDeadline': ['PRIVACY_OFFICER'],

      'AcademicController.listTeachers': REPOSITORY,
      'AcademicController.getTeacher': REPOSITORY,
      'AcademicController.getTeacherSchedule': REPOSITORY,
      'AcademicController.importCsv': REPOSITORY,
      'AcademicController.importRoster': REPOSITORY,
      'AcademicController.importRosterXlsx': REPOSITORY,
      'AcademicCoursesController.listCourseSchedules': ACADEMIC_READERS,
      'AcademicCoursesController.scheduleOptions': ACADEMIC_READERS,
      'AcademicCoursesController.updateCourse': SECRETARY,
      'AcademicCoursesController.importCourseSchedules': SECRETARY,
      'AcademicCoursesController.importCourseSchedulesXlsx': SECRETARY,
      'AcademicSemestersController.listSemesters': ACADEMIC_READERS,
      'AcademicSemestersController.activateSemester': SECRETARY,
      'AcademicSemestersController.updateActiveSemester': SECRETARY,

      'DashboardController.systemAdmin': ['SYSTEM_ADMIN'],
      'DashboardController.academicSecretary': SECRETARY,
      'DashboardController.academicProcessAnalyst': [
        'ACADEMIC_PROCESS_ANALYST',
      ],
      'DashboardController.teachingSupportCoordinator': COORDINATOR,
      'DashboardController.privacyOfficer': ['PRIVACY_OFFICER'],

      'JustificationsController.receiveFormSubmission': 'PUBLIC',
      'JustificationsController.listInbox': COORDINATOR,
      'JustificationsController.list': [
        'ACADEMIC_PROCESS_ANALYST',
        'ACADEMIC_SECRETARY',
        'TEACHING_SUPPORT_COORDINATOR',
      ],
      'JustificationsController.open': COORDINATOR,
      'JustificationsController.decide': COORDINATOR,
      'JustificationsController.evidenceUrl': [
        'ACADEMIC_SECRETARY',
        'TEACHING_SUPPORT_COORDINATOR',
      ],

      'StorageController.createPresignedUpload': COORDINATOR,
      'StorageController.createFormsPresignedUpload': 'PUBLIC',
      'StorageTransferController.upload': 'PUBLIC',
      'StorageTransferController.download': 'PUBLIC',
    });
  });

  it('los endpoints públicos que reciben datos externos validan un secreto de webhook', () => {
    const source = (file: string) =>
      readFileSync(join(process.cwd(), 'src', file), 'utf8');

    expect(source('justifications/justifications.controller.ts')).toMatch(
      /@Public\(\)\s*@Post\('inbox'\)[\s\S]*?GOOGLE_FORMS_WEBHOOK_SECRET/,
    );
    expect(source('storage/storage.controller.ts')).toMatch(
      /@Public\(\)\s*@Post\('presigned-upload\/forms'\)[\s\S]*?GOOGLE_FORMS_UPLOAD_SECRET/,
    );
  });
});

describe('Coherencia entre la matriz RBAC sembrada y los endpoints', () => {
  const migration = readFileSync(
    join(
      process.cwd(),
      'prisma/migrations/20260906010000_seed_rbac_permission_matrix/migration.sql',
    ),
    'utf8',
  );
  const grants = [...migration.matchAll(/\('([A-Z_]+)', '([A-Z_]+)'\)/g)].map(
    ([, role, permission]) => ({
      role,
      permission,
    }),
  );
  const repositoryMigration = readFileSync(
    join(
      process.cwd(),
      'prisma/migrations/20261014010000_encrypt_personal_data_and_repository_access/migration.sql',
    ),
    'utf8',
  );
  const repositoryRoles = [
    ...(
      repositoryMigration.match(/WHERE r\."code" IN \(([^)]+)\)/)?.[1] ?? ''
    ).matchAll(/'([A-Z_]+)'/g),
  ]
    .map(([, role]) => role)
    .sort();
  const rolesWith = (permission: string) =>
    permission.startsWith('ACADEMIC_REPOSITORY_')
      ? repositoryRoles
      : grants
          .filter((grant) => grant.permission === permission)
          .map(({ role }) => role);

  function rolesAllowed(route: string): string[] {
    const access = routeMatrix()[route];
    return Array.isArray(access) ? [...access, 'SYSTEM_ADMIN'] : [];
  }
  it('la migración concede consulta y edición exactamente a los tres roles del repositorio', () => {
    expect(repositoryRoles).toEqual(REPOSITORY);
    expect(repositoryMigration).toContain(
      "AND p.\"code\" IN ('ACADEMIC_REPOSITORY_VIEW', 'ACADEMIC_REPOSITORY_MANAGE')",
    );
  });

  it.each([
    ['JUSTIFICATIONS_VIEW', 'JustificationsController.list'],
    ['JUSTIFICATIONS_CREATE', 'JustificationsController.listInbox'],
    ['JUSTIFICATIONS_CREATE', 'JustificationsController.open'],
    ['JUSTIFICATIONS_CREATE', 'StorageController.createPresignedUpload'],
    ['ACADEMIC_REPOSITORY_VIEW', 'AcademicController.listTeachers'],
    ['ACADEMIC_RECORDS_VIEW', 'StudentsController.list'],
    ['ACADEMIC_RECORDS_MANAGE', 'StudentsController.create'],
    ['ACADEMIC_REPOSITORY_VIEW', 'AcademicController.getTeacherSchedule'],
    ['ACADEMIC_RECORDS_VIEW', 'AcademicCoursesController.listCourseSchedules'],
    ['ACADEMIC_RECORDS_VIEW', 'AcademicSemestersController.listSemesters'],
    ['ACADEMIC_REPOSITORY_MANAGE', 'AcademicController.importCsv'],
    ['USERS_MANAGE', 'UsersController.list'],
    ['ROLES_MANAGE', 'UsersController.assign'],
  ])('todo rol con %s puede usar %s', (permission, route) => {
    const allowed = rolesAllowed(route);

    expect(
      rolesWith(permission).filter((role) => !allowed.includes(role)),
    ).toEqual([]);
  });

  // Decisión de mínimo privilegio: JUSTIFICATIONS_VIEW permite consultar las
  // justificaciones, pero las evidencias (certificados médicos y otros
  // documentos personales) solo las ven quienes gestionan el proceso.
  it('las evidencias solo las descargan secretaría y coordinación', () => {
    expect(rolesAllowed('JustificationsController.evidenceUrl').sort()).toEqual(
      ['ACADEMIC_SECRETARY', 'SYSTEM_ADMIN', 'TEACHING_SUPPORT_COORDINATOR'],
    );
    expect(rolesWith('JUSTIFICATIONS_VIEW')).toContain(
      'ACADEMIC_PROCESS_ANALYST',
    );
  });

  it('los adjuntos de titulación solo los gestiona secretaría y coordinación', () => {
    const expected = [
      'ACADEMIC_SECRETARY',
      'SYSTEM_ADMIN',
      'TEACHING_SUPPORT_COORDINATOR',
    ];
    for (const route of [
      'TitulationsController.listAttachments',
      'TitulationsController.uploadAttachment',
      'TitulationsController.downloadAttachment',
    ])
      expect(rolesAllowed(route).sort()).toEqual(expected);
  });
});
