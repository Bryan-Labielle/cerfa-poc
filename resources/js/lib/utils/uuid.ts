/**
 * Generate a UUID v4
 * Uses crypto.randomUUID() when available (secure contexts),
 * falls back to a manual implementation otherwise.
 */
export function generateUUID(): string {
    // Use native crypto.randomUUID if available (secure contexts)
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }

    // Fallback implementation for non-secure contexts
    // This generates a UUID v4 compliant string
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}
