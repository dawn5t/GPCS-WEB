import axios from 'axios';
import {throwIfRequestAborted} from './requestAbort.js';
import {collectPartPages, filterPartItems} from './partSearch.js';

const TEXT_FIELDS = new Set(['name', 'note', 'functionality', 'sequence']);
const REQUEST_TIMEOUT = 10000;
// Python's int/float parser also accepts digit separators and Unicode digits.
const NUMERIC_TEXT = /^[+-]?(?:\p{Decimal_Number}[\p{Decimal_Number}_]*(?:\.[\p{Decimal_Number}_]*)?|\.[\p{Decimal_Number}_]+)(?:[eE][+-]?[\p{Decimal_Number}_]+)?$/u;

function requiresLocalComparison(clause) {
    const match = clause.match(/^([^=#@<>]+)(<=|>=|=|#|@|<|>)(.*)$/);
    if (!match)
        return false;
    const [, field, operator, value] = match;
    if (field == 'ID')
        return operator == '#' || operator == '@';
    // The API converts numeric-looking strings and selects an operator by
    // precedence, including operators inside the value. Preserve legacy text
    // matching for those inputs instead of asking that parser to reinterpret it.
    return TEXT_FIELDS.has(field) &&
        (value.trim() == '' || NUMERIC_TEXT.test(value) ||
         /[=<>@#]/.test(value) || value != value.trim());
}

function compatibilityPage(response, page, pageSize) {
    const start = (page - 1) * pageSize;
    return {
        items: response.items.slice(start, start + pageSize),
        total: response.complete && !response.truncated ? response.items.length : null,
        hasNext: start + pageSize < response.items.length,
        limited: response.truncated,
        mode: 'compatibility'
    };
}

export async function fetchPartCatalogPage({
    filter = '',
    propertyFilter = '',
    page = 1,
    pageSize = 20,
    signal,
    onProgress
} = {}) {
    throwIfRequestAborted(signal);
    const exactID = !propertyFilter && filter.match(/^ID=(\d+)$/);
    if (exactID) {
        let items;
        try {
            const response = await axios.get('/api/part/detail/' + exactID[1], {
                signal, timeout: REQUEST_TIMEOUT
            });
            items = [response.data];
        } catch (error) {
            if (error.response?.status != 404)
                throw error;
            items = [];
        }
        throwIfRequestAborted(signal);
        return {
            items: page == 1 ? items : [], total: items.length,
            hasNext: false, limited: false, mode: 'page'
        };
    }

    const clauses = filter.split(',');
    const localClauses = clauses.filter(requiresLocalComparison);
    if (localClauses.length) {
        // List previews omit note, so this fallback cannot evaluate it faithfully.
        if (localClauses.some(clause => clause.startsWith('note'))) {
            const error = new Error('This note filter cannot be evaluated from catalog previews.');
            error.code = 'UNSUPPORTED_CATALOG_FILTER';
            throw error;
        }
        // Retain other clauses at the endpoint, including unknown field names.
        // Silently dropping one would turn an invalid query into wider results.
        const serverFilter = clauses.filter(clause => !requiresLocalComparison(clause)).join(',');
        const localFilter = localClauses.join(',');
        const toPage = response => compatibilityPage({
            ...response, items: filterPartItems(response.items, localFilter)
        }, page, pageSize);
        const response = await collectPartPages({
            filter: serverFilter, propertyFilter, signal,
            onProgress: onProgress ? response => onProgress(toPage(response)) : null
        });
        throwIfRequestAborted(signal);
        return toPage(response);
    }

    const response = await axios.get('/api/part/view', {
        params: {filter, propertyFilter, pageIndex: page, pageSize},
        signal, timeout: REQUEST_TIMEOUT
    });
    throwIfRequestAborted(signal);
    const items = response.data.items || [];
    // itemCount counts the whole database even when the endpoint filters items.
    const count = response.data.pagination?.itemCount;
    const total = !filter && !propertyFilter && Number.isInteger(count) && count >= 0
        ? count : null;
    return {
        items, total,
        hasNext: total == null ? items.length == pageSize : page * pageSize < total,
        limited: false, mode: 'page'
    };
}
