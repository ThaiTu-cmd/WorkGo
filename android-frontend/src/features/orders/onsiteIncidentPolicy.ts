import type { OnsiteIncident } from '@/api/trustApi';
import type { OrderDto, OrderRole } from '@/api/types';

function start(incident: OnsiteIncident): number {
  return Date.parse(incident.effectiveScheduledStart ?? incident.originalScheduledStart ?? '');
}

export function canRecordOnsiteContact(order: OrderDto, incident: OnsiteIncident, now: number): boolean {
  const scheduled = start(incident);
  return order.executionType === 'ONSITE' && ['CONFIRMED', 'IN_PROGRESS'].includes(order.orderStatus) &&
    !order.startedAt && incident.status !== 'CASE_OPENED' && Number.isFinite(scheduled) && now >= scheduled + 15 * 60_000;
}

export function canReportOnsiteNoShow(order: OrderDto, incident: OnsiteIncident, role: OrderRole, now: number): boolean {
  return canRecordOnsiteContact(order, incident, now) && now >= start(incident) + 30 * 60_000 &&
    incident.notices.filter(row => row.noticeType === 'CONTACT_ATTEMPT' && row.actorRole === role).length >= 2;
}

export function canConfirmOnsiteReschedule(incident: OnsiteIncident, role: OrderRole): boolean {
  return incident.rescheduleStatus === 'AWAITING_COUNTERPART_CONFIRMATION' &&
    incident.rescheduleProposedByRole !== role && Boolean(incident.proposedScheduledStart && incident.proposedScheduledEnd);
}
