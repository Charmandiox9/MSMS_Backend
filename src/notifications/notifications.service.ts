import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface NotificationMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
}

export class NotificationRejectedError extends Error {}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly configService: ConfigService) {}

  async send(
    message: NotificationMessage,
    idempotencyKey?: string,
  ): Promise<void> {
    const apiKey = this.configService.get<string>('RESEND_API_KEY');
    const from = this.configService.get<string>('NOTIFICATIONS_FROM');

    if (!apiKey || !from) {
      this.logger.warn(
        'Notificación no enviada: configura RESEND_API_KEY y NOTIFICATIONS_FROM.',
      );
      if (idempotencyKey)
        throw new NotificationRejectedError('Correo no configurado');
      return;
    }

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      ...(idempotencyKey ? { signal: AbortSignal.timeout(20_000) } : {}),
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        ...(message.html ? { html: message.html } : {}),
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
      }),
    });

    const responseBody = (await response.json().catch(() => null)) as {
      id?: string;
      message?: string;
    } | null;

    if (!response.ok) {
      this.logger.error(
        `Notificación rechazada por Resend: status=${response.status}`,
      );
      const error = `No se pudo enviar la notificación (${response.status})`;
      if ([400, 401, 403, 422, 429].includes(response.status))
        throw new NotificationRejectedError(error);
      throw new Error(error);
    }

    this.logger.log(
      `Notificación enviada: resendId=${responseBody?.id ?? 'sin-id'}`,
    );
  }
}
