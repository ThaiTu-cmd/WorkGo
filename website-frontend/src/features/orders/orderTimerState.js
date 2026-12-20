export const remainingTimerSeconds = (timer, now = Date.now()) => {
  if (!timer) return null;
  if (timer.paused || !timer.resumeAt) return Math.max(0, Number(timer.remainingSeconds) || 0);
  const due = Date.parse(timer.resumeAt);
  return Number.isFinite(due) ? Math.max(0, Math.ceil((due - now) / 1000)) : null;
};

export const canExtendTimer = (order, role, timer, now = Date.now()) =>
  role === 'CLIENT' && order?.orderStatus === 'DELIVERED' && Boolean(timer) &&
  !timer.paused && !timer.requiresNewDelivery && !timer.extensionUsed &&
  remainingTimerSeconds(timer, now) > 0;

export const canSubmitProgress = (order, role, lateness, now = Date.now()) =>
  role === 'PROVIDER' && order?.executionType === 'DIGITAL' &&
  lateness?.late === true && !lateness.officialProgressResponded &&
  Number.isFinite(Date.parse(lateness.progressResponseDueAt ?? '')) &&
  now <= Date.parse(lateness.progressResponseDueAt);

export const canSubmitExplanation = (order, role, lateness, now = Date.now()) =>
  role === 'PROVIDER' && order?.executionType === 'DIGITAL' &&
  lateness?.verificationOpened === true && !lateness.explanationSubmitted &&
  (!lateness.explanationDueAt || now <= Date.parse(lateness.explanationDueAt));
