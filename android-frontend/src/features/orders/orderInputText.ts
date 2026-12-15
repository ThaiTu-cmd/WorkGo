export function orderInputText(requirements: string, submittedValues: string | null | undefined) {
  let requirementText = '—';
  let submittedText = submittedValues ? '—' : '';
  try {
    const list = JSON.parse(requirements);
    if (Array.isArray(list) && list.every(value => typeof value === 'string')) requirementText = list.join('\n');
  } catch { /* Legacy data may contain invalid JSON. */ }
  if (submittedValues) {
    try { submittedText = JSON.stringify(JSON.parse(submittedValues), null, 2); }
    catch { /* Display a safe fallback instead of crashing the order. */ }
  }
  return { requirements: requirementText, submittedValues: submittedText };
}
