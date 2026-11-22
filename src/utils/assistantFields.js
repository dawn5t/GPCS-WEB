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
