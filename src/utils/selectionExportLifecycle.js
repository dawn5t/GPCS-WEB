/** Shared cancellation and archive lifecycle; entity components own scope preparation. */
export function selectionExportLifecycle(createArchive, urls = URL) {
  return {
    clearDownload() {
      if (this.downloadUrl) urls.revokeObjectURL(this.downloadUrl);
      this.downloadUrl = ''; this.downloadFileName = '';
    },
    cancelPreparation() { this.clearPreview(); },
    async createArchive() {
      const selection = this.activeSelection ?? this.selection;
      if (!selection) return;
      if (this.includeRelatedData && this.sessionState && !this.sessionState.result) return;
      const generation = ++this.operationGeneration;
      this.clearDownload(); this.errorMessage = ''; this.state = 'packaging'; this.packagingPercent = 0;
      try {
        const result = await createArchive(selection.snapshot, {
          scope: selection.scope,
          relationshipCoverage: selection.relationshipCoverage ?? null,
          preparedManifest: selection.manifest ?? null,
          onProgress: percent => { if (generation === this.operationGeneration) this.packagingPercent = Math.round(percent); },
        });
        if (generation !== this.operationGeneration) return;
        this.downloadUrl = urls.createObjectURL(result.data); this.downloadFileName = result.fileName; this.state = 'ready';
      } catch (error) {
        if (generation !== this.operationGeneration) return;
        this.state = 'failed'; this.errorMessage = error?.message ?? String(error);
      }
    },
  };
}
