/** Internal coordinates are zero-based, half-open; display coordinates are inclusive. */
export function toDisplayRange({ start, stop }) {
    return { start: start + 1, end: stop, length: stop - start };
}

/** Features v1 carry explicit coordinates; historical regions remain unverified. */
export function normalizeFeatures(part = {}) {
    part = part ?? {};
    const modern = Array.isArray(part.features);
    const records = modern ? part.features : (Array.isArray(part.regions) ? part.regions : []);
    const usedIDs = new Set();
    const sequence = typeof part.sequence === 'string' ? part.sequence : '';
    const validSequence = /^[ACGTRYSWKMBDHVN]+$/i.test(sequence);
    return records.map((raw, index) => {
        const record = raw && typeof raw === 'object' ? raw : {};
        const segments = Array.isArray(record.segments)
            ? record.segments.map(segment => ({ start: segment?.start, stop: segment?.stop }))
            : [{ start: record.start, stop: record.stop }];
        const coordinateSystem = record.coordinateSystem ?? part.featureCoordinateSystem ?? null;
        const verifiedCoordinates = coordinateSystem === 'zero-based-half-open';
        const diagnostics = verifiedCoordinates ? [] : ['coordinate-system-unverified'];
        const sequenceLength = sequence.length;
        const validBounds = segments.length > 0 && segments.every(({ start, stop }) =>
            Number.isSafeInteger(start) && Number.isSafeInteger(stop) && start >= 0 && stop > start && stop <= sequenceLength);
        if (!validBounds) diagnostics.push('invalid-range');
        // A reversed/circular ordering or overlapping join needs an explicit future adapter.
        const supportedOrder = segments.every((segment, i) => i === 0 || segment.start >= segments[i - 1].stop);
        if (!supportedOrder) diagnostics.push('unsupported-compound-order');
        if (!validSequence) diagnostics.push('non-iupac-sequence');
        const unsupportedVersion = part.featuresVersion != null && part.featuresVersion !== 1;
        const hashMismatch = !!(part.sequenceSha256 && record.sequenceSha256 && part.sequenceSha256 !== record.sequenceSha256);
        if (unsupportedVersion) diagnostics.push('unsupported-feature-version');
        if (hashMismatch) diagnostics.push('sequence-hash-mismatch');
        const blockedStatus = unsupportedVersion || hashMismatch || ['unverified', 'invalid', 'stale', 'partial'].includes(String(record.status ?? '').toLowerCase());
        if (blockedStatus) diagnostics.push('source-status-unverified');
        // Value annotations use a key local to this response. Older APIs may provide an ID.
        let id = String(record.id ?? record.ID ?? `${modern ? 'feature' : 'region'}-${index}`);
        if (usedIDs.has(id)) {
            diagnostics.push('duplicate-id');
            while (usedIDs.has(id)) id += `-${index}`;
        }
        usedIDs.add(id);
        const mappable = verifiedCoordinates && validBounds && supportedOrder && validSequence && !blockedStatus;
        return {
            id,
            label: String(record.label ?? record.annotation ?? record.name ?? ''),
            type: String(record.type ?? ''),
            strand: record.strand === 1 ? 1 : record.strand === -1 ? -1 : 0,
            segments,
            raw,
            provenance: record.provenance ?? record.source ?? null,
            sourceMetadata: record.source ?? null,
            sourceStatus: record.status ?? null,
            source: modern ? 'features' : 'regions',
            coordinateSystem,
            mappable,
            status: !verifiedCoordinates || blockedStatus ? 'unverified' : mappable ? 'verified' : 'invalid',
            diagnostics,
        };
    });
}

const COMPLEMENTS = { A: 'T', C: 'G', G: 'C', T: 'A', R: 'Y', Y: 'R', S: 'S', W: 'W', K: 'M', M: 'K', B: 'V', D: 'H', H: 'D', V: 'B', N: 'N' };

/** Unknown characters remain in place; this function never removes sequence offsets. */
export function complementSequence(sequence) {
    return sequence.replace(/[ACGTRYSWKMBDHVN]/gi, base => {
        const complement = COMPLEMENTS[base.toUpperCase()];
        return base === base.toLowerCase() ? complement.toLowerCase() : complement;
    });
}

export function reverseComplement(sequence) {
    return complementSequence(sequence).split('').reverse().join('');
}

/** Reference copy joins ascending segments; feature copy follows a known strand. */
export function getFeatureSequence(sequence, feature, scope = 'reference') {
    if (!feature?.mappable || (scope !== 'reference' && scope !== 'feature')) return null;
    if (scope === 'feature' && feature.strand !== 1 && feature.strand !== -1) return null;
    if (feature.segments.some(segment => segment.stop > sequence.length)) return null;
    const joined = feature.segments.map(({ start, stop }) => sequence.slice(start, stop)).join('');
    return scope === 'feature' && feature.strand === -1 ? reverseComplement(joined) : joined;
}

/** Allocate overlapping feature extents to separate lanes, including gaps in joins. */
export function assignFeatureLanes(features) {
    const ends = [];
    return features.filter(feature => feature.mappable).slice()
        .sort((a, b) => a.segments[0].start - b.segments[0].start)
        .map(feature => {
            const start = feature.segments[0].start;
            const stop = feature.segments.at(-1).stop;
            let lane = ends.findIndex(end => end <= start);
            if (lane < 0) lane = ends.length;
            ends[lane] = stop;
            return { feature, lane };
        });
}

/** Clip to a displayed row, without inventing direction arrows at wrap boundaries. */
export function clipFeatureTracks(lanes, start, stop) {
    return lanes.flatMap(({ feature, lane }) => feature.segments.flatMap((segment, index) => {
        const clipped = { start: Math.max(start, segment.start), stop: Math.min(stop, segment.stop) };
        if (clipped.stop <= clipped.start) return [];
        const terminal = feature.strand === -1 && index === 0 && clipped.start === segment.start ? -1
            : feature.strand === 1 && index === feature.segments.length - 1 && clipped.stop === segment.stop ? 1 : 0;
        return [{ feature, lane, segment: clipped, segmentIndex: index, terminal,
            continuesBefore: clipped.start > segment.start, continuesAfter: clipped.stop < segment.stop }];
    }));
}
