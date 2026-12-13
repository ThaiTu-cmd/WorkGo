export function moderationActions(section, item, roles, userId) {
  if (!roles.includes('ADMIN') || !item) return [];
  if (section === 'jobs') return [item.moderationHidden ? 'show' : 'hide'];
  if (section === 'reviews') {
    if (item.moderationStatus === 'REJECTED') return [];
    return ['APPROVED', 'REJECTED', 'HIDDEN'].filter(status => status !== item.moderationStatus);
  }
  if (section === 'reports') {
    if (['RESOLVED', 'REJECTED'].includes(item.status)) return [];
    return ['REVIEWING', 'RESOLVED', 'REJECTED'].filter(status => status !== item.status);
  }
  if (section !== 'disputes') return [];
  if (item.status === 'OPEN' && !item.assignedAdminId) return ['takeOver'];
  if (item.assignedAdminId !== userId) return [];
  if (item.status === 'UNDER_REVIEW' && !item.decisionId) {
    return item.evidenceRequest ? [
      ...((item.clientEvidenceDeadline && !item.clientExtensionUsed) || (item.providerEvidenceDeadline && !item.providerExtensionUsed) ? ['extendEvidence'] : []),
      'resolve',
    ] : ['requestEvidence', 'resolve'];
  }
  const decision = item.decision;
  if (item.status === 'UNDER_REVIEW' && decision?.executionStatus === 'NEEDS_RECONCILIATION' && !decision.terminalConflict) return ['retry'];
  return [];
}

export function moderationDetailVisible(detail, selectedId, userId) {
  return Boolean(detail && detail.id === selectedId && detail.userId === userId);
}

export function disputeDecisionBody(form) {
  const reason = form.reason?.trim();
  const evidenceSummary = form.evidenceSummary?.trim();
  const operation = form.operation;
  const branch = ['REFUND', 'SUPPORT'].includes(operation) ? form.branch : 'NONE';
  const faultType = form.faultType || 'NONE';
  const lateCycles = faultType === 'LATE' ? Number(form.lateCycles) : 0;
  const supersedesDecisionId = form.supersedesDecisionId?.trim();
  const cash = form.cash;
  const supportCase = ['CASH_PAYMENT', 'POST_PAYMENT'].includes(form.caseType);
  const cashValid =
    !cash ||
    (typeof cash.workAccepted === 'boolean' &&
      typeof cash.paymentReceived === 'boolean' &&
      Number.isSafeInteger(Number(cash.actualReceivedAmount)) &&
      Number(cash.actualReceivedAmount) >= 0);
  if (!reason || reason.length > 1000 || !evidenceSummary || evidenceSummary.length > 2000
    || !Number.isInteger(form.expectedVersion) || form.expectedVersion < 0
    || !['REJECT', 'RELEASE', 'REFUND', 'SUPPORT'].includes(operation)
    || supportCase && !['REJECT', 'SUPPORT'].includes(operation)
    || !supportCase && operation === 'SUPPORT'
    || form.caseType === 'CASH_PAYMENT' && operation === 'SUPPORT' && !cash
    || operation === 'REFUND' && !['CLIENT', 'PROVIDER'].includes(branch)
    || operation === 'SUPPORT' && !['NONE', 'CLIENT', 'PROVIDER'].includes(branch)
    || !['NONE', 'LATE', 'ABANDONMENT', 'CAPABILITY', 'CORRECTION'].includes(faultType)
    || faultType === 'LATE' && (!Number.isInteger(lateCycles) || lateCycles < 1 || lateCycles > 6)
    || ['ABANDONMENT', 'CAPABILITY'].includes(faultType) && (!['REFUND', 'SUPPORT'].includes(operation) || branch !== 'PROVIDER')
    || faultType === 'CORRECTION' && (operation !== 'REJECT' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(supersedesDecisionId || ''))
    || !cashValid)
    return null;
  return { reason, evidenceSummary, expectedVersion: form.expectedVersion, operation, branch, faultType, lateCycles,
    ...(faultType === 'CORRECTION' ? { supersedesDecisionId } : {}),
    ...(faultType === 'CORRECTION' && form.seriousEvidenceError ? { seriousEvidenceError: true } : {}),
    ...(cash ? { cash: { workAccepted: cash.workAccepted, paymentReceived: cash.paymentReceived, actualReceivedAmount: Number(cash.actualReceivedAmount) } } : {}) };
}
