// Text has its own space; the interval itself must never grow to fit a name.
export function layoutFeatureLabels(tracks, { rowStart, baseCount, cellWidth, measureText }) {
  const occupied = [];
  return tracks.map(track => {
    const start = track.segment.start - rowStart;
    const stop = track.segment.stop - rowStart;
    const anchor = (start + stop) / 2;
    const labelSpan = Math.min(baseCount, Math.max(1, Math.ceil((measureText(track.feature) + 12) / cellWidth)));
    const labelStart = Math.max(0, Math.min(baseCount - labelSpan, Math.floor(anchor - labelSpan / 2)));
    const left = Math.min(start, labelStart);
    const right = Math.max(stop, labelStart + labelSpan);
    let labelLane = occupied.findIndex(intervals => intervals.every(interval => right + 1 <= interval.start || left >= interval.stop + 1));
    if (labelLane < 0) { labelLane = occupied.length; occupied.push([]); }
    occupied[labelLane].push({ start: left, stop: right });
    return { ...track, labelLane, labelStart, labelSpan, anchor };
  });
}

export function featureColor(type) {
  switch (String(type).toLowerCase()) {
    case 'rbs': return '#286d9b';
    case 'cds': return '#347651';
    case 'promoter': return '#a76822';
    case 'terminator': return '#a04c65';
    default: return '#7961a0';
  }
}
