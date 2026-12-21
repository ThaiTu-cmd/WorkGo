export type OrderDetailEnvelope<T = Record<string, unknown>> = {
  order: T | null;
  items: unknown[];
  deliveries: unknown[];
  workEvidences: unknown[];
};

export function unwrapOrderDetail<T extends Record<string, unknown>>(
  raw: unknown,
): OrderDetailEnvelope<T> {
  if (!raw || typeof raw !== "object") {
    return { order: null, items: [], deliveries: [], workEvidences: [] };
  }
  const obj = raw as Record<string, unknown>;
  if ("order" in obj && obj.order && typeof obj.order === "object") {
    return {
      order: obj.order as T,
      items: Array.isArray(obj.items) ? obj.items : [],
      deliveries: Array.isArray(obj.deliveries) ? obj.deliveries : [],
      workEvidences: Array.isArray(obj.workEvidences) ? obj.workEvidences : [],
    };
  }
  return {
    order: obj as T,
    items: [],
    deliveries: [],
    workEvidences: [],
  };
}
