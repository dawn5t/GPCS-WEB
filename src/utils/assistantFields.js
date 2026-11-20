// Actions use verified object identities; downloads keep the existing authorized component.
export function assistantFieldActions(answer) {
  const sources = answer.sources || [];
  const valid = source => /^[1-9]\d*$/.test(source.entityId) && Number.isSafeInteger(Number(source.entityId)) && source.sourceId === `${source.entityType}:${source.entityId}`;
  const calibrations = sources.filter(source => source.entityType === 'calibration' && valid(source))
    .map(source => ({ id: Number(source.entityId), label: source.label }));
  const fields = answer.visibleFields;
  const original = fields?.entityType === 'part' && fields.fields.find(field => field.name === 'originals' && field.state === 'present');
  const verified = original && sources.some(source => source.entityType === 'part' && source.entityId === fields.entityId && valid(source));
  return { calibrations, originals: verified && Array.isArray(original.value)
    ? { partId: Number(fields.entityId), files: original.value } : null };
}

export function assistantFieldFollowup(turn) {
  const fields = turn.answer.visibleFields;
  const methods = turn.answer.methodSearch;
  const kind = fields && fields.page < fields.pageCount ? '段' : methods?.hasMore ? '页' : null;
  if (!kind) return null;
  const page = kind === '段' ? fields.page : methods.page;
  if (!Number.isSafeInteger(page) || page < 1) return null;
  const englishKind = kind === '段' ? 'segment' : 'page';
  const previous = new RegExp(`(?:[，,]\\s*)?(?:第\\s*[1-9]\\d*\\s*${kind}|\\b${englishKind}\\s+[1-9]\\d*)\\s*[?？。.!！]*$`, 'i');
  const suffix = turn.answer.answerLanguage === 'en' ? `, ${englishKind} ${page + 1}` : `，第${page + 1}${kind}`;
  return turn.message.replace(previous, '').replace(/[?？。.!！]+$/, '') + suffix;
}
