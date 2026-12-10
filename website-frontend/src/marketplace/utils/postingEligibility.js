export function validatePostingProfile(fullName, phone) {
  const errors = {};
  if (String(fullName ?? '').replace(/<[^>]*>/g, '').trim().length < 2) errors.fullName = 'nameInvalid';
  if (!/^0\d{9}$/.test(String(phone ?? '').trim())) errors.phone = 'phoneInvalid';
  return errors;
}

export const mayCreatePost = (eligibility, asProvider = false) =>
  eligibility?.personal?.profileComplete === true && (!asProvider || Boolean(eligibility.provider));

export const mayPublishService = eligibility =>
  mayCreatePost(eligibility, true) && eligibility.provider.mayReceiveNewOrders === true && !eligibility.financiallyRestricted;
