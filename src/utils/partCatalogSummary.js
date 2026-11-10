import { normalizeMeasurements, selectStrength } from './partStrength.js';

// Paging supplies only the chosen measurement; exact-ID searches may return a
// detail object. Older APIs remain usable without any extra detail requests.
export function catalogStrength(part) {
    if (part?.strengthSummary?.version === 1) {
        const summary = part.strengthSummary;
        const measurement = normalizeMeasurements({
            ID: part.ID,
            properties: { strength: summary.measurement ? [summary.measurement] : [] },
        })[0];
        return { measurement: measurement?.valid ? measurement : null, reason: summary.selectionOutcome };
    }
    if (part?.properties) {
        return selectStrength({
            measurements: normalizeMeasurements(part),
            displayDefault: part.strengthDisplayDefault,
        });
    }
    return { measurement: null, reason: 'summary-unavailable' };
}
