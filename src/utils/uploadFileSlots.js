/** Each slot accepts alternatives; only the last slot may contain multiple files. */
export function uploadFileSlots(format = {}) {
    if (Array.isArray(format.acceptedSuffixes) && format.acceptedSuffixes.length) {
        return format.acceptedSuffixes.map(slot => [...slot]);
    }
    return (format.defaultSuffixes || []).map(suffix =>
        suffix.toLowerCase() === '.gb' || suffix.toLowerCase() === '.gbk'
            ? ['.gb', '.gbk'] : [suffix]);
}

export function filesForSlot(files, suffixes, multiple = false) {
    const accepted = Array.from(files || []).filter(file =>
        suffixes.some(suffix => file.name.toLowerCase().endsWith(suffix.toLowerCase())));
    return multiple ? accepted : accepted.slice(0, 1);
}

export function flattenFileSlots(slots) {
    return slots.flatMap(files => files || []);
}
