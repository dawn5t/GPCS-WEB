export async function copyText(text) {
    if (navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return;
        } catch {
            // Some deployments expose the API but deny clipboard writes.
        }
    }

    // Run synchronously in the click handler when HTTP has no Clipboard API.
    const active = document.activeElement;
    const selection = document.getSelection();
    const ranges = [];
    for (let i = 0; selection && i < selection.rangeCount; i++)
        ranges.push(selection.getRangeAt(i).cloneRange());
    const input = document.createElement('textarea');
    input.value = text;
    input.readOnly = true;
    input.style.cssText = 'position:fixed;left:-9999px;top:0;';
    document.body.appendChild(input);
    try {
        input.select();
        if (!document.execCommand('copy')) throw new Error('Copy unavailable');
    } finally {
        input.remove();
        active?.focus({preventScroll: true});
        if (selection) {
            selection.removeAllRanges();
            for (const range of ranges) selection.addRange(range);
        }
    }
}
