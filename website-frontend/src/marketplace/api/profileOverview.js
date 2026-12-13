const resultOf = response => response?.result ?? null;
const finiteNumber = value => value === null || value === undefined ? null : Number.isFinite(Number(value)) ? Number(value) : null;
const totalOf = response => finiteNumber(resultOf(response)?.totalElements);

export const profileOverview = (orders, wallet, addresses, reviews, myReviews) => {
  const walletData = resultOf(wallet);
  return {
    orders: totalOf(orders),
    balance: finiteNumber(walletData?.balance),
    currency: walletData?.currency || 'VND',
    addresses: totalOf(addresses),
    reviews: totalOf(reviews),
    writtenReviews: totalOf(myReviews),
  };
};

export const publicReviews = response => {
  const data = resultOf(response);
  const page = data?.reviews;
  return {
    ratingAvg: finiteNumber(data?.ratingAvg),
    ratingCount: finiteNumber(data?.ratingCount),
    totalPages: finiteNumber(page?.totalPages) ?? 0,
    items: Array.isArray(page?.data) ? page.data.filter(item => item?.isPublished) : [],
  };
};
