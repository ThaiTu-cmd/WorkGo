export const reputationCap = (score, isNew) => {
  if (!Number.isInteger(score) || score < 0 || score > 100) return null;
  if (score < 20) return 0;
  if (isNew && score >= 80) return 1;
  return score >= 80 ? 5 : score >= 60 ? 3 : score >= 40 ? 2 : 1;
};

export const canAppealSanction = (sanction, now = Date.now()) => {
  const effective = Date.parse(sanction?.effectiveAt ?? '');
  return Number.isFinite(effective) && !sanction?.revokedAt &&
    now >= effective && now <= effective + 7 * 24 * 60 * 60 * 1000;
};
