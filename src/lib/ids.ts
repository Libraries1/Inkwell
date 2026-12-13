const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** ULID-style id: sortable by time, with a random tail. Prefix marks the kind, e.g. "r_". */
export function newId(prefix: string, now = Date.now()): string {
  let t = now;
  let time = '';
  for (let i = 0; i < 10; i++) {
    time = CROCKFORD[t % 32] + time;
    t = Math.floor(t / 32);
  }
  const rnd = new Uint8Array(16);
  crypto.getRandomValues(rnd);
  let tail = '';
  for (const b of rnd) tail += CROCKFORD[b % 32];
  return `${prefix}${time}${tail}`;
}

/** A short readable device id such as "phone-k3f9". */
export function newDeviceId(userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent): string {
  const kind = /Mobi|Android|iPhone|iPad/i.test(userAgent) ? 'phone' : 'laptop';
  return `${kind}-${newId('').slice(-4).toLowerCase()}`;
}

/** Small stable hash of a string, as hex. */
export function hashString(s: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}
