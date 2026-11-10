// Older browsers provide AbortSignal without throwIfAborted or reason.
export function throwIfRequestAborted(signal) {
    if (signal?.aborted)
        throw signal.reason ?? new DOMException('The request was aborted.', 'AbortError');
}
