const profileMediaPath = /^\/api\/v1\/identity\/profile-media\/[0-9a-f]{8}-[0-9a-f-]{27,36}\/content$/i;
const isStoredImage = value => typeof value === 'string' && profileMediaPath.test(value);

export const portfolioMediaUrls = raw => {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed.filter(isStoredImage).slice(0, 8) : [];
  } catch { return []; }
};

export const certificationNames = raw => {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed.filter(value => typeof value === 'string')
      .map(value => value.trim()).filter(Boolean) : [];
  } catch { return []; }
};

export const portfolioDraftBody = draft => {
  const title = String(draft?.title ?? '').trim();
  const description = String(draft?.description ?? '').trim();
  const coverUrl = draft?.coverUrl || null;
  const mediaUrls = draft?.mediaUrls ?? [];
  const projectUrl = String(draft?.projectUrl ?? '').trim() || null;
  const completedDate = draft?.completedDate || null;
  const status = draft?.status || 'PUBLISHED';
  if (!title || title.length > 160 || description.length > 10000 ||
      coverUrl && !isStoredImage(coverUrl) || !Array.isArray(mediaUrls) || mediaUrls.length > 8 ||
      mediaUrls.some(url => !isStoredImage(url)) ||
      projectUrl && (projectUrl.length > 500 || !/^https?:\/\/[^\s]+$/i.test(projectUrl)) ||
      completedDate && !/^\d{4}-\d{2}-\d{2}$/.test(completedDate) ||
      !['DRAFT', 'PUBLISHED'].includes(status)) return null;
  return { title, description, coverUrl, mediaUrls, projectUrl, completedDate, status };
};

export const skillSelectionBody = (selected, catalog) => {
  if (!Array.isArray(selected) || !Array.isArray(catalog) || selected.length > 15) return null;
  const known = new Set(catalog.map(skill => skill.skillId));
  const ids = new Set();
  for (const item of selected) {
    if (!known.has(item?.skillId) || ids.has(item.skillId) ||
        !['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'].includes(item.level)) return null;
    ids.add(item.skillId);
  }
  return selected.map(item => ({ skillId: item.skillId, level: item.level }));
};
