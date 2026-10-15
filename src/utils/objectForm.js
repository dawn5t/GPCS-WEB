export function copyFormValue(value) {
    return value === undefined ? null : JSON.parse(JSON.stringify(value));
}

export function metadataErrors(specifications, values, message) {
    const errors = {};
    for (const entry of specifications) {
        const value = values[entry.ID];
        const empty = value == null || (typeof value === 'string' && !value.trim()) ||
            (Array.isArray(value) && !value.length);
        if (entry.mandatory && empty) errors[entry.ID] = message('required', entry);
        else if (!empty) {
            if (entry.type === 'int' && (!Number.isFinite(Number(value)) || !Number.isInteger(Number(value)))) errors[entry.ID] = message('integer', entry);
            if (entry.type === 'float' && !Number.isFinite(Number(value))) errors[entry.ID] = message('number', entry);
            if (entry.type === 'list' && (!Array.isArray(value) || value.some(item => item == null || String(item).trim() === ''))) errors[entry.ID] = message('list', entry);
        }
    }
    return errors;
}

export function formMetadata(specifications, values) {
    return specifications.map(entry => {
        const value = values[entry.ID];
        return { ID: String(entry.ID), value: entry.type === 'int' && value != null && String(value).trim() !== '' ? Number(value) : copyFormValue(value) };
    });
}
