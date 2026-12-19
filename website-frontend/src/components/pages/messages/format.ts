const dayDiff = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  return Math.round((start(today) - start(d)) / 86_400_000);
};

export const formatTime = (iso: string, locale="vi") => new Intl.DateTimeFormat(locale,{hour:"2-digit",minute:"2-digit"}).format(new Date(iso));

export const formatDay = (iso: string, t:(key:string)=>string, locale="vi") => {
  const diff = dayDiff(iso);
  if (diff === 0) return t("today");
  if (diff === 1) return t("yesterday");
  return new Intl.DateTimeFormat(locale,{day:"numeric",month:"numeric",year:"numeric"}).format(new Date(iso));
};

// List timestamp: time today, "Hôm qua", else the date.
export const formatListTime = (iso: string,t:(key:string)=>string,locale="vi") => (dayDiff(iso) === 0 ? formatTime(iso,locale) : formatDay(iso,t,locale));

// Vietnamese names put the given name last: "Nguyễn Minh Anh" → "A".
export const initialOf = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return (parts[parts.length - 1]?.[0] ?? "?").toUpperCase();
};

const AVATAR_COLORS = ["#147a49", "#0f766e", "#15803d", "#b45309", "#435048", "#be123c"];
export const avatarColor = (seed: string) => {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
};

export const ROLE_LABEL = { CLIENT: "CLIENT", PROVIDER: "PROVIDER" } as const;

export const ORDER_STATUS_LABEL: Record<string, string> = {
  PENDING_PROVIDER: "PENDING_PROVIDER",
  PENDING_PAYMENT: "PENDING_PAYMENT",
  CONFIRMED: "CONFIRMED",
  IN_PROGRESS: "IN_PROGRESS",
  DELIVERED: "DELIVERED",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
};
