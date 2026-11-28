import { ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, type AssistantshipLoadConfirmation } from '@prisma/client';
import {
  NotificationRejectedError,
  NotificationsService,
} from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { assistantshipLoadEmail } from './assistantship-load-email';
import {
  buildAssistantshipLoad,
  type AssistantshipLoadScope,
} from './assistantship-load-preview';

const SEND_STATE_TIMEOUT_MS = 60_000;

type Load = Awaited<ReturnType<typeof buildAssistantshipLoad>>;

function confirmedRevision(confirmation: AssistantshipLoadConfirmation) {
  const { snapshot } = confirmation;
  return snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot)
    ? snapshot.revision
    : null;
}

function stateFor(
  load: Load,
  confirmation: AssistantshipLoadConfirmation | null,
) {
  if (confirmation?.sendState === 'SENT') return 'SENT';
  if (confirmation?.sendState === 'SENDING') {
    return confirmation.sendAttemptAt &&
      Date.now() - confirmation.sendAttemptAt.getTime() <= SEND_STATE_TIMEOUT_MS
      ? 'SENDING'
      : 'UNKNOWN';
  }
  if (confirmation?.sendState === 'UNKNOWN') return 'UNKNOWN';
  if (load.readiness !== 'READY') return load.readiness;
  if (!confirmation) return 'READY';
  if (confirmedRevision(confirmation) !== load.revision) return 'STALE';
  return confirmation.sendState === 'FAILED' ? 'FAILED' : 'CONFIRMED';
}

@Injectable()
export class AssistantshipLoadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService,
  ) {}

  async preview(scope: AssistantshipLoadScope) {
    const [load, confirmation] = await Promise.all([
      buildAssistantshipLoad(this.prisma, scope),
      this.findConfirmation(this.prisma, scope),
    ]);
    const state = stateFor(load, confirmation);
    return {
      state,
      ...load.snapshot,
      revision: load.revision,
      pendingCount: load.pendingCount,
      incompleteCount: load.incompleteCount,
      hasRecipient: Boolean(load.email),
      sentAt: confirmation?.sentAt ?? null,
    };
  }

  async confirm(
    scope: AssistantshipLoadScope,
    actorId: string,
    revision: string,
  ) {
    await this.transaction(async (prisma) => {
      const [load, confirmation] = await Promise.all([
        buildAssistantshipLoad(prisma, scope),
        this.findConfirmation(prisma, scope),
      ]);
      const state = stateFor(load, confirmation);
      if (
        load.revision !== revision ||
        (state !== 'READY' && state !== 'STALE' && state !== 'CONFIRMED')
      )
        throw new ConflictException('La carga no está lista para confirmar');
      if (state === 'CONFIRMED') return;

      const data = {
        confirmedById: actorId,
        confirmedAt: new Date(),
        snapshot: { ...load.snapshot, revision },
      };
      if (confirmation) {
        const changed = await prisma.assistantshipLoadConfirmation.updateMany({
          where: { id: confirmation.id, sendState: confirmation.sendState },
          data: { ...data, sendState: 'READY', sendAttemptAt: null },
        });
        if (!changed.count)
          throw new ConflictException(
            'La carga cambió durante la confirmación',
          );
      } else {
        await prisma.assistantshipLoadConfirmation.create({
          data: { ...scope, ...data },
        });
      }
    });
    return this.preview(scope);
  }

  async send(scope: AssistantshipLoadScope, revision: string) {
    const claim = await this.transaction(async (prisma) => {
      const [load, confirmation] = await Promise.all([
        buildAssistantshipLoad(prisma, scope),
        this.findConfirmation(prisma, scope),
      ]);
      if (confirmation?.sendState === 'SENT') return null;
      const state = stateFor(load, confirmation);
      if (
        !confirmation ||
        !load.email ||
        load.revision !== revision ||
        (state !== 'CONFIRMED' && state !== 'FAILED')
      )
        throw new ConflictException(
          'Confirma primero la carga actual del estudiante',
        );

      const changed = await prisma.assistantshipLoadConfirmation.updateMany({
        where: { id: confirmation.id, sendState: confirmation.sendState },
        data: { sendState: 'SENDING', sendAttemptAt: new Date() },
      });
      if (!changed.count)
        throw new ConflictException('El correo ya está en proceso');

      return {
        id: confirmation.id,
        message: assistantshipLoadEmail(
          load.email,
          load.snapshot,
          this.config.get<string>('ASSISTANTSHIP_LOAD_REPLY_TO')?.trim() ||
            undefined,
        ),
      };
    });
    if (!claim) return this.preview(scope);

    let sendState: 'SENT' | 'FAILED' | 'UNKNOWN' = 'SENT';
    try {
      await this.notifications.send(
        claim.message,
        `assistantship-load/${claim.id}`,
      );
    } catch (error) {
      sendState =
        error instanceof NotificationRejectedError ? 'FAILED' : 'UNKNOWN';
    }
    await this.prisma.assistantshipLoadConfirmation.update({
      where: { id: claim.id },
      data: { sendState, sentAt: sendState === 'SENT' ? new Date() : null },
    });
    return this.preview(scope);
  }

  private findConfirmation(
    prisma: Prisma.TransactionClient,
    scope: AssistantshipLoadScope,
  ) {
    return prisma.assistantshipLoadConfirmation.findUnique({
      where: { studentId_semesterId: scope },
    });
  }

  private async transaction<T>(
    work: (prisma: Prisma.TransactionClient) => Promise<T>,
  ) {
    try {
      return await this.prisma.$transaction(work, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2002', 'P2034'].includes(error.code)
      )
        throw new ConflictException('La carga cambió. Vuelve a revisarla');
      throw error;
    }
  }
}
