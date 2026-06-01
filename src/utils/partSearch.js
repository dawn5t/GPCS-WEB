import axios from 'axios';

const DEFAULT_BATCH_SIZE = 1;
const DEFAULT_PAGE_LIMIT = 60;
const DEFAULT_PAGE_SIZE = 20;
const pageCache = new Map();

function cacheKey(filter, propertyFilter, pageSize, pageLimit) {
    return [filter, propertyFilter, pageSize, pageLimit].join('::');
}

async function fetchPartPage(filter, propertyFilter, pageIndex, pageSize) {
    const response = await axios.get('/api/part/view', {
        params: {
            filter: filter,
            pageIndex: pageIndex,
            pageSize: pageSize,
            propertyFilter: propertyFilter
        }
    });
    return response.data.items || [];
}

export async function collectPartPages({
    filter = '',
    propertyFilter = '',
    pageSize = DEFAULT_PAGE_SIZE,
    pageLimit = DEFAULT_PAGE_LIMIT,
    batchSize = DEFAULT_BATCH_SIZE
} = {}) {
    const key = cacheKey(filter, propertyFilter, pageSize, pageLimit);
    if (pageCache.has(key))
        return pageCache.get(key);

    const request = collectPages(filter, propertyFilter, pageSize, pageLimit, batchSize);
    pageCache.set(key, request);
    try {
        return await request;
    } catch (error) {
        pageCache.delete(key);
        throw error;
    }
}

async function collectPages(filter, propertyFilter, pageSize, pageLimit, batchSize) {
    const collectedItems = [];
    let truncated = true;

    for (let pageStart = 1; pageStart <= pageLimit; pageStart += batchSize)
    {
        const pageEnd = Math.min(pageStart + batchSize - 1, pageLimit);
        const requests = [];
        for (let pageIndex = pageStart; pageIndex <= pageEnd; pageIndex++)
            requests.push(fetchPartPage(filter, propertyFilter, pageIndex, pageSize));

        const pageResults = await Promise.allSettled(requests);
        let reachedEnd = false;
        for (let index = 0; index < pageResults.length; index++)
        {
            const result = pageResults[index];
            if (result.status == 'rejected')
            {
                const hasLaterItems = pageResults.slice(index + 1).some(laterResult =>
                    laterResult.status == 'fulfilled' && laterResult.value.length > 0
                );
                if (collectedItems.length == 0 || hasLaterItems)
                    throw result.reason;
                reachedEnd = true;
                break;
            }

            collectedItems.push(...result.value);
            if (result.value.length < pageSize)
            {
                reachedEnd = true;
                break;
            }
        }

        if (reachedEnd)
        {
            truncated = false;
            break;
        }
    }

    return {items: collectedItems, truncated: truncated};
}

export function filterPartItems(items, filter) {
    const criteria = parseFilter(filter);
    if (criteria.length == 0)
        return items;
    return items.filter(item => criteria.every(criterion => matchesCriterion(item, criterion)));
}

export function shouldFilterPartsLocally(filter) {
    return parseFilter(filter).some(criterion =>
        criterion.field == 'name' ||
        criterion.field == 'ID'
    );
}

export async function searchPartItems(filter, {propertyFilter = ''} = {}) {
    const criteria = parseFilter(filter);
    if (!propertyFilter &&
        criteria.length == 1 &&
        criteria[0].field == 'ID' &&
        criteria[0].operator == '=' &&
        criteria[0].value)
    {
        const response = await axios.get('/api/part/detail/' +
                                         encodeURIComponent(criteria[0].value));
        return {items: [response.data], truncated: false};
    }

    const response = await collectPartPages({propertyFilter: propertyFilter});
    return {
        items: filterPartItems(response.items, filter),
        truncated: response.truncated
    };
}

function parseFilter(filter) {
    if (!filter)
        return [];
    return filter.split(',')
        .map(criterion => criterion.match(/^([^=#@<>]+)(<=|>=|=|#|@|<|>)(.*)$/))
        .filter(Boolean)
        .map(match => ({
            field: match[1],
            operator: match[2],
            value: match[3]
        }));
}

function matchesCriterion(item, criterion) {
    const actualValue = item[criterion.field];
    if (actualValue == null)
        return false;

    const actualText = String(actualValue);
    const expectedText = criterion.value;
    if (criterion.operator == '=')
        return actualText == expectedText;
    if (criterion.operator == '#')
        return actualText.toLowerCase().includes(expectedText.toLowerCase());
    if (criterion.operator == '@')
        return actualText.includes(expectedText);

    const actualNumber = Number(actualValue);
    const expectedNumber = Number(expectedText);
    if (!Number.isFinite(actualNumber) || !Number.isFinite(expectedNumber))
        return false;
    if (criterion.operator == '<')
        return actualNumber < expectedNumber;
    if (criterion.operator == '>')
        return actualNumber > expectedNumber;
    if (criterion.operator == '<=')
        return actualNumber <= expectedNumber;
    if (criterion.operator == '>=')
        return actualNumber >= expectedNumber;
    return false;
}
