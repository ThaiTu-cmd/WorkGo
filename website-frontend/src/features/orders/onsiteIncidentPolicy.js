const scheduledAt = (incident) => Date.parse(incident?.effectiveScheduledStart ?? incident?.originalScheduledStart ?? '');
const isPending = (order, incident) => order?.executionType === 'ONSITE' &&
  ['CONFIRMED', 'IN_PROGRESS'].includes(order?.orderStatus) && !order?.startedAt && incident?.status !== 'CASE_OPENED';

export const canRecordContact = (order, incident, now) => isPending(order, incident) &&
  Number.isFinite(scheduledAt(incident)) && now >= scheduledAt(incident) + 15 * 60_000;

export const canReportNoShow = (order, incident, role, now) =>
  canRecordContact(order, incident, now) && now >= scheduledAt(incident) + 30 * 60_000 &&
  (incident?.notices ?? []).filter(n => n.noticeType === 'CONTACT_ATTEMPT' && n.actorRole === role).length >= 2;

export const canConfirmReschedule = (incident, role) => incident?.rescheduleStatus === 'AWAITING_COUNTERPART_CONFIRMATION' &&
  incident?.rescheduleProposedByRole !== role && Boolean(incident?.proposedScheduledStart && incident?.proposedScheduledEnd);
