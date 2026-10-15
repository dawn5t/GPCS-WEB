/** One object request and its optional method request. Late responses never publish. */
export function createDetailState() {
    return { status: 'idle', item: {}, methodStatus: 'idle', method: null };
}

export function hasObjectID(value) {
    return value !== null && value !== undefined && String(value).trim() !== '';
}

function detailData(value) {
    if (value == null || value === '') return null;
    if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid detail response');
    return Object.keys(value).length ? value : null;
}

export function createObjectDetailLoader({ kind, state, get }) {
    let generation = 0;
    let methodGeneration = 0;
    let controller;
    let methodController;
    let disposed = false;

    function cancelMethod() {
        methodGeneration += 1;
        methodController?.abort();
        state.method = null;
        state.methodStatus = 'idle';
    }

    async function loadMethod() {
        if (disposed || kind !== 'experiment' || state.status !== 'ready') return;
        cancelMethod();
        const id = state.item.methodID;
        if (!hasObjectID(id)) {
            state.methodStatus = 'missing';
            return;
        }
        const parent = generation;
        const attempt = methodGeneration;
        methodController = new AbortController();
        state.methodStatus = 'loading';
        try {
            const response = await get(`/api/method/detail/${encodeURIComponent(id)}`, { signal: methodController.signal });
            if (disposed || parent !== generation || attempt !== methodGeneration) return;
            state.method = detailData(response.data);
            state.methodStatus = state.method ? 'ready' : 'missing';
        } catch (error) {
            if (disposed || parent !== generation || attempt !== methodGeneration) return;
            state.methodStatus = error?.response?.status === 404 ? 'missing' : 'error';
        }
    }

    async function load(id) {
        if (disposed) return;
        const attempt = ++generation;
        controller?.abort();
        cancelMethod();
        state.item = {};
        state.status = 'loading';
        if (!hasObjectID(id)) { state.status = 'empty'; return; }
        controller = new AbortController();
        try {
            const response = await get(`/api/${kind}/detail/${encodeURIComponent(id)}`, { signal: controller.signal });
            if (disposed || attempt !== generation) return;
            const item = detailData(response.data);
            state.item = item || {};
            state.status = item ? 'ready' : 'empty';
            if (item && kind === 'experiment') void loadMethod();
        } catch (error) {
            if (disposed || attempt !== generation) return;
            state.status = error?.response?.status === 404 ? 'empty' : 'error';
        }
    }

    function dispose() {
        disposed = true;
        generation += 1;
        controller?.abort();
        cancelMethod();
    }
    return { load, loadMethod, dispose };
}
