export function validatePostingProfile(fullName, phone) {
  const errors = {};
  if (String(fullName ?? '').replace(/<[^>]*>/g, '').trim().length < 2) errors.fullName = 'nameInvalid';
  if (!/^0\d{9}$/.test(String(phone ?? '').trim())) errors.phone = 'phoneInvalid';
  return errors;
}

export const mayCreatePost = (eligibility, asProvider = false) =>
  eligibility?.personal?.profileComplete === true && (!asProvider || mayPublishService(eligibility));

export const mayPublishService = eligibility =>
  eligibility?.personal?.profileComplete === true && eligibility.provider?.mayReceiveNewOrders === true && !eligibility.financiallyRestricted;

// Every new-service entry must pass setup, including direct links and history navigation.
export const serviceEntryPage = (page, serviceId = '') =>
  page === 'service-form' && !serviceId ? 'service-setup' : page;
