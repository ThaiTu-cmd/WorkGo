import type { PostingEligibilityDto } from '@/api/authApi';

export type PostingFieldErrors = {
  fullName?: 'nameInvalid';
  phone?: 'phoneInvalid';
};

export function validatePostingProfile(fullName: string, phone: string): PostingFieldErrors {
  const errors: PostingFieldErrors = {};
  if (String(fullName ?? '').replace(/<[^>]*>/g, '').trim().length < 2) {
    errors.fullName = 'nameInvalid';
  }
  if (!/^0\d{9}$/.test(String(phone ?? '').trim())) {
    errors.phone = 'phoneInvalid';
  }
  return errors;
}

export function mayPublishService(eligibility: PostingEligibilityDto | null | undefined): boolean {
  return (
    eligibility?.personal?.profileComplete === true &&
    eligibility.provider?.mayReceiveNewOrders === true &&
    !eligibility.financiallyRestricted
  );
}

export function mayCreatePost(
  eligibility: PostingEligibilityDto | null | undefined,
  asProvider = false
): boolean {
  return eligibility?.personal?.profileComplete === true && (!asProvider || mayPublishService(eligibility));
}
