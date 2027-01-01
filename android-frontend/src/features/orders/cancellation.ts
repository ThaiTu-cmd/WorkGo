import type { CancellationDto, CancellationStatus, OrderDto, OrderRole } from '@/api/types';
import { translate } from '@/i18n';

export const NOTE_MIN = 20;
export const NOTE_MAX = 500;

export const LATE_CANCEL_HOURS = 24;

export type CancelMode = 'immediate' | 'late' | 'request';
type Reason = { code: string; label: string };

// Same codes as the website, so both clients show the same reason.
export const CANCEL_REASONS: Record<OrderRole, Reason[]> = {
  CLIENT: [
    { code: 'CHANGED_MIND', get label() {
    return translate('cancellation.doi_y_khong_con_nhu');
  } },
    { code: 'LATE', get label() {
    return translate('cancellation.chuyen_gia_cham_tien_do');
  } },
    { code: 'QUALITY', get label() {
    return translate('cancellation.chat_luong_khong_nhu_mo');
  } },
    { code: 'NO_CONTACT', get label() {
    return translate('cancellation.khong_lien_lac_duoc_chuyen');
  } },
    { code: 'WRONG_ORDER', get label() {
    return translate('cancellation.dat_nham_goi_dich_vu');
  } },
    { code: 'OTHER', get label() {
    return translate('cancellation.ly_do_khac');
  } },
  ],
  PROVIDER: [
    { code: 'OVERLOADED', get label() {
    return translate('cancellation.qua_tai_lich_khong_kip');
  } },
    { code: 'OUT_OF_SCOPE', get label() {
    return translate('cancellation.yeu_cau_ngoai_pham_vi');
  } },
    { code: 'MISSING_INFO', get label() {
    return translate('cancellation.thieu_thong_tin_tu_khach');
  } },
    { code: 'OTHER', get label() {
    return translate('cancellation.ly_do_khac');
  } },
  ],
};

const REASON_LABELS = new Map([...CANCEL_REASONS.CLIENT, ...CANCEL_REASONS.PROVIDER].map((r) => [r.code, r.label]));

export function reasonLabel(code: string): string {
  return REASON_LABELS.get(code) ?? code;
}

// Mirrors order-service: unpaid orders cancel at once, a client leaves directly
// when the delivery is over 24 hours late, other paid orders ask the other side.
// Orders that have already been delivered (including during revision) cannot be cancelled.
export function cancelMode(order: OrderDto, role: OrderRole, cancellation: CancellationDto | null, lateHours = 0): CancelMode | null {
  if (order.deliveredAt) return null;
  if (order.orderStatus === 'IN_PROGRESS' && role === 'CLIENT' && lateHours >= LATE_CANCEL_HOURS) return 'late';
  if (cancellation && !canRequestAgain(cancellation, role)) return null;
  if (order.orderStatus === 'PENDING_PROVIDER') return 'immediate';
  if (order.orderStatus === 'PENDING_PAYMENT') return role === 'CLIENT' ? 'immediate' : null;
  return order.orderStatus === 'CONFIRMED' || order.orderStatus === 'IN_PROGRESS' ? 'request' : null;
}

// Closed by a delivery (nobody answered), or this side is the one that declined.
export function canRequestAgain(cancellation: CancellationDto, role: OrderRole): boolean {
  return cancellation.status === 'REJECTED' && (!cancellation.respondedBy || cancellation.requestedByRole !== role);
}

export function canConfirm(cancellation: CancellationDto, order: OrderDto): boolean {
  return cancellation.status === 'AWAITING_ADMIN_DECISION' && Boolean(cancellation.counterpartAgreed) && isRunning(order);
}

export function isBeforeDelivery(order: OrderDto): boolean {
  return (order.orderStatus === 'CONFIRMED' || order.orderStatus === 'IN_PROGRESS') && !order.deliveredAt;
}

export function isRunning(order: OrderDto): boolean {
  return ['CONFIRMED', 'IN_PROGRESS', 'DELIVERED'].includes(order.orderStatus);
}

export function canRespond(cancellation: CancellationDto | null, role: OrderRole): boolean {
  return cancellation?.status === 'PENDING' && cancellation.requestedByRole !== role;
}

export function noteRequired(mode: CancelMode, reasonCode: string): boolean {
  return mode === 'request' || reasonCode === 'OTHER';
}

export function noteError(mode: CancelMode, reasonCode: string, note: string): string | null {
  return noteRequired(mode, reasonCode) && note.trim().length < NOTE_MIN ? translate('cancellation.ghi_chu_can_it_nhat', { p0: NOTE_MIN }) : null;
}

const TITLES: Record<CancellationStatus, string> = {
  get PENDING() {
    return translate('cancellation.yeu_cau_huy_dang_cho');
  },
  get ACCEPTED() {
    return translate('cancellation.don_da_duoc_huy');
  },
  get AUTO_APPROVED() {
    return translate('cancellation.don_da_duoc_huy');
  },
  get REJECTED() {
    return translate('cancellation.yeu_cau_huy_da_bi');
  },
  get AWAITING_ADMIN_DECISION() {
    return translate('cancellation.awaitingConfirm');
  },
  get DECISION_LINKED() {
    return translate('cancellation.decided');
  },
};

export function cancellationTitle(status: CancellationStatus): string {
  return TITLES[status];
}
