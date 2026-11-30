import { Prisma } from '@prisma/client';
import {
  calculateAssistantshipPayment,
  type ScheduledAssistantshipRate,
} from './assistantship-payment-calculator';

const date = (value: string) => new Date(value + 'T00:00:00Z');
const hourly = (amountClp: number): ScheduledAssistantshipRate => ({
  basis: 'SCHEDULED_HOURLY',
  amountClp: new Prisma.Decimal(amountClp),
});
const monday = { weekday: 1, startsAtMinute: 540, endsAtMinute: 630 };
const thursday = { weekday: 4, startsAtMinute: 540, endsAtMinute: 570 };

describe('calculateAssistantshipPayment', () => {
  it('counts the sessions on inclusive start and end dates in their calendar months', () => {
    expect(
      calculateAssistantshipPayment({
        startsOn: date('2026-03-30'),
        endsOn: date('2026-04-09'),
        schedules: [monday, thursday],
        rate: hourly(6000),
      }),
    ).toEqual({
      months: [
        { month: '2026-03', scheduledMinutes: 90, amountClp: '9000' },
        { month: '2026-04', scheduledMinutes: 150, amountClp: '15000' },
      ],
      totalScheduledMinutes: 240,
      totalAmountClp: '24000',
    });
  });

  it('counts each scheduled session and includes months with zero scheduled minutes', () => {
    const noOverlap = {
      weekday: 1,
      startsAtMinute: monday.endsAtMinute,
      endsAtMinute: monday.endsAtMinute + 15,
    };
    const result = calculateAssistantshipPayment({
      startsOn: date('2026-08-31'),
      endsOn: date('2026-09-01'),
      schedules: [noOverlap, monday],
      rate: hourly(4800),
    });
    expect(result.months).toEqual([
      { month: '2026-08', scheduledMinutes: 105, amountClp: '8400' },
      { month: '2026-09', scheduledMinutes: 0, amountClp: '0' },
    ]);
    expect(result.totalAmountClp).toBe('8400');
  });

  it('prices a monthly amount proportionately to its configured reference hours', () => {
    expect(
      calculateAssistantshipPayment({
        startsOn: date('2026-02-01'),
        endsOn: date('2026-03-31'),
        schedules: [monday, thursday],
        rate: {
          basis: 'SCHEDULED_MONTHLY_REFERENCE',
          amountClp: new Prisma.Decimal(40000),
          referenceMonthlyHours: new Prisma.Decimal(8),
        },
      }),
    ).toEqual({
      months: [
        { month: '2026-02', scheduledMinutes: 480, amountClp: '40000' },
        { month: '2026-03', scheduledMinutes: 570, amountClp: '47500' },
      ],
      totalScheduledMinutes: 1050,
      totalAmountClp: '87500',
    });
  });

  it('rounds each month in whole CLP and reconciles the total to the displayed amounts', () => {
    const result = calculateAssistantshipPayment({
      startsOn: date('2024-02-29'),
      endsOn: date('2024-03-07'),
      schedules: [thursday],
      rate: hourly(101),
    });
    expect(result.months).toEqual([
      { month: '2024-02', scheduledMinutes: 30, amountClp: '51' },
      { month: '2024-03', scheduledMinutes: 30, amountClp: '51' },
    ]);
    expect(result.totalAmountClp).toBe('102');
  });

  it('counts Sunday sessions across a year boundary', () => {
    const result = calculateAssistantshipPayment({
      startsOn: date('2026-12-27'),
      endsOn: date('2027-01-03'),
      schedules: [{ weekday: 7, startsAtMinute: 1380, endsAtMinute: 1440 }],
      rate: hourly(1000),
    });
    expect(result.totalScheduledMinutes).toBe(120);
    expect(result.totalAmountClp).toBe('2000');
  });

  it('rejects overlapping weekly sessions', () => {
    expect(() =>
      calculateAssistantshipPayment({
        startsOn: date('2026-03-30'),
        endsOn: date('2026-03-30'),
        schedules: [monday, { ...monday, startsAtMinute: 600 }],
        rate: hourly(6000),
      }),
    ).toThrow('Los horarios de la ayudantía se superponen');
  });

  it('rejects invalid ranges and monthly rates without positive reference hours', () => {
    const zeroReference = {
      basis: 'SCHEDULED_MONTHLY_REFERENCE' as const,
      amountClp: new Prisma.Decimal(40000),
      referenceMonthlyHours: new Prisma.Decimal(0),
    };
    const valid = {
      startsOn: date('2026-03-30'),
      endsOn: date('2026-04-09'),
      schedules: [monday],
      rate: hourly(6000),
    };
    expect(() =>
      calculateAssistantshipPayment({ ...valid, rate: zeroReference }),
    ).toThrow('La tarifa de la ayudantía no es válida');
    expect(() =>
      calculateAssistantshipPayment({ ...valid, endsOn: date('2026-03-29') }),
    ).toThrow('La vigencia de la ayudantía no es válida');
  });
});
