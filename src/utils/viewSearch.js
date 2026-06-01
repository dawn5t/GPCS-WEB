import axios from 'axios';

export async function collectViewPages(entityType, {
    filter = '',
    extraParameters = {},
    pageSize = 100,
    pageLimit = 60
} = {}) {
    const collectedItems = [];
    let truncated = true;

    for (let pageIndex = 1; pageIndex <= pageLimit; pageIndex++)
    {
        const response = await axios.get('/api/' + entityType + '/view', {
            params: {
                filter: filter,
                pageIndex: pageIndex,
                pageSize: pageSize,
                ...extraParameters
            }
        });
        const items = response.data.items || [];
        collectedItems.push(...items);
        if (items.length < pageSize)
        {
            truncated = false;
            break;
        }
    }

    return {items: collectedItems, truncated: truncated};
}

export function hasActiveExtraParameters(extraParameters) {
    return Object.values(extraParameters || {}).some(Boolean);
}
