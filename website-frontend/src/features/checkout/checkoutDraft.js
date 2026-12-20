export function readCheckoutDraft(storage, key) {
  try {
    const saved = storage.getItem(key);
    if (!saved) return null;
    const order = JSON.parse(saved);
    return order?.service?.serviceId && order?.pkg ? order : null;
  } catch {
    return null;
  }
}
