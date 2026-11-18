export function contextTypeOptions(available = [], selected = []) {
  return [...new Set(['replication', 'transcription', 'translation', 'other', ...available, ...selected])];
}
