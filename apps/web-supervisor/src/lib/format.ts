/** 24-hour clock (en-GB) — the convention on the African BPO floors this targets. */
export const clock24 = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
