import axios from 'axios';
import {throwIfRequestAborted} from './requestAbort.js';

const DEFAULT_BATCH_SIZE = 1;
const DEFAULT_PAGE_LIMIT = 60;
const DEFAULT_PAGE_SIZE = 20;
const PAGE_REQUEST_TIMEOUT = 10000;
const pageCache = new Map();

function cacheKey(filter, propertyFilter, pageSize, pageLimit) {
    return [filter, propertyFilter, pageSize, pageLimit].join('::');
}

export function clearPartSearchCache() {
    pageCache.clear();
}

async function fetchPartPage(filter, propertyFilter, pageIndex, pageSize, signal) {
    throwIfRequestAborted(signal);
    const response = await axios.get('/api/part/view', {
        params: {
            filter: filter,
            pageIndex: pageIndex,
            pageSize: pageSize,
            propertyFilter: propertyFilter
        },
        timeout: PAGE_REQUEST_TIMEOUT,
        signal
    });
    return response.data.items || [];
}

export async function collectPartPages({
    filter = '',
    propertyFilter = '',
    pageSize = DEFAULT_PAGE_SIZE,
    pageLimit = DEFAULT_PAGE_LIMIT,
    batchSize = DEFAULT_BATCH_SIZE,
    onProgress = null,
    signal
} = {}) {
    // A cancelable caller owns its requests; never share its promise or results.
    if (signal)
        return collectPages(filter, propertyFilter, pageSize, pageLimit, batchSize,
                            onProgress || (() => {}), signal);
    const key = cacheKey(filter, propertyFilter, pageSize, pageLimit);
    let entry = pageCache.get(key);
    if (!entry)
    {
        entry = {
            items: [],
            truncated: true,
            complete: false,
            listeners: new Set(),
            promise: null
        };
        entry.promise = collectPages(
            filter, propertyFilter, pageSize, pageLimit, batchSize,
            response => updateEntry(entry, response)
        ).then(response => {
            updateEntry(entry, response);
            return response;
        }).catch(error => {
            pageCache.delete(key);
            throw error;
        });
        pageCache.set(key, entry);
    }

    if (onProgress)
    {
        entry.listeners.add(onProgress);
        if (entry.items.length > 0)
            onProgress(entryResponse(entry));
    }
    try {
        return await entry.promise;
    } finally {
        if (onProgress)
            entry.listeners.delete(onProgress);
    }
}

function entryResponse(entry) {
    return {
        items: entry.items,
        truncated: entry.truncated,
        complete: entry.complete
    };
}

function updateEntry(entry, response) {
    entry.items = response.items;
    entry.truncated = response.truncated;
    entry.complete = response.complete;
    for (const listener of entry.listeners)
        listener(entryResponse(entry));
}

async function collectPages(filter, propertyFilter, pageSize, pageLimit, batchSize,
                            onProgress, signal) {
    throwIfRequestAborted(signal);
    const collectedItems = [];
    let truncated = true;

    for (let pageStart = 1; pageStart <= pageLimit; pageStart += batchSize)
    {
        throwIfRequestAborted(signal);
        const pageEnd = Math.min(pageStart + batchSize - 1, pageLimit);
        const requests = [];
        for (let pageIndex = pageStart; pageIndex <= pageEnd; pageIndex++)
            requests.push(fetchPartPage(filter, propertyFilter, pageIndex, pageSize, signal));

        const pageResults = await Promise.allSettled(requests);
        throwIfRequestAborted(signal);
        // Even a failed tail page is a failed search, never proof of completion.
        const failure = pageResults.find(result => result.status == 'rejected');
        if (failure)
            throw failure.reason;
        let reachedEnd = false;
        for (let index = 0; index < pageResults.length; index++)
        {
            const result = pageResults[index];
            collectedItems.push(...result.value);
            onProgress({
                items: [...collectedItems],
                truncated: false,
                complete: false
            });
            throwIfRequestAborted(signal);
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

    return {items: collectedItems, truncated: truncated, complete: true};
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

export async function searchPartItems(filter, {
    propertyFilter = '',
    onProgress = null,
    signal
} = {}) {
    throwIfRequestAborted(signal);
    const criteria = parseFilter(filter);
    if (!propertyFilter &&
        criteria.length == 1 &&
        criteria[0].field == 'ID' &&
        criteria[0].operator == '=' &&
        criteria[0].value)
    {
        const response = await axios.get('/api/part/detail/' +
                                         encodeURIComponent(criteria[0].value), {signal});
        return {items: [response.data], truncated: false, complete: true};
    }

    const filterResponse = response => ({
        items: filterPartItems(response.items, filter),
        truncated: response.truncated,
        complete: response.complete
    });
    const response = await collectPartPages({
        propertyFilter: propertyFilter,
        signal,
        onProgress: onProgress ? response => onProgress(filterResponse(response)) : null
    });
    return filterResponse(response);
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
