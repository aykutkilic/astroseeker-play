// A few places to be born in (lat, lon east-positive, IANA zone), and time-zone arithmetic.
export const CITIES = [
  ['Istanbul', 41.0082, 28.9784, 'Europe/Istanbul'], ['Ankara', 39.9334, 32.8597, 'Europe/Istanbul'], ['Izmir', 38.4237, 27.1428, 'Europe/Istanbul'],
  ['London', 51.5074, -0.1278, 'Europe/London'], ['Paris', 48.8566, 2.3522, 'Europe/Paris'], ['Berlin', 52.52, 13.405, 'Europe/Berlin'],
  ['Madrid', 40.4168, -3.7038, 'Europe/Madrid'], ['Rome', 41.9028, 12.4964, 'Europe/Rome'], ['Amsterdam', 52.3676, 4.9041, 'Europe/Amsterdam'],
  ['Vienna', 48.2082, 16.3738, 'Europe/Vienna'], ['Athens', 37.9838, 23.7275, 'Europe/Athens'], ['Moscow', 55.7558, 37.6173, 'Europe/Moscow'],
  ['Stockholm', 59.3293, 18.0686, 'Europe/Stockholm'], ['Lisbon', 38.7223, -9.1393, 'Europe/Lisbon'], ['Warsaw', 52.2297, 21.0122, 'Europe/Warsaw'],
  ['Cairo', 30.0444, 31.2357, 'Africa/Cairo'], ['Lagos', 6.5244, 3.3792, 'Africa/Lagos'], ['Nairobi', -1.2921, 36.8219, 'Africa/Nairobi'],
  ['Johannesburg', -26.2041, 28.0473, 'Africa/Johannesburg'], ['Dubai', 25.2048, 55.2708, 'Asia/Dubai'], ['Tehran', 35.6892, 51.389, 'Asia/Tehran'],
  ['Mumbai', 19.076, 72.8777, 'Asia/Kolkata'], ['Delhi', 28.6139, 77.209, 'Asia/Kolkata'], ['Bangkok', 13.7563, 100.5018, 'Asia/Bangkok'],
  ['Singapore', 1.3521, 103.8198, 'Asia/Singapore'], ['Beijing', 39.9042, 116.4074, 'Asia/Shanghai'], ['Hong Kong', 22.3193, 114.1694, 'Asia/Hong_Kong'],
  ['Seoul', 37.5665, 126.978, 'Asia/Seoul'], ['Tokyo', 35.6762, 139.6503, 'Asia/Tokyo'], ['Sydney', -33.8688, 151.2093, 'Australia/Sydney'],
  ['Melbourne', -37.8136, 144.9631, 'Australia/Melbourne'], ['Auckland', -36.8485, 174.7633, 'Pacific/Auckland'], ['Honolulu', 21.3069, -157.8583, 'Pacific/Honolulu'],
  ['Los Angeles', 34.0522, -118.2437, 'America/Los_Angeles'], ['San Francisco', 37.7749, -122.4194, 'America/Los_Angeles'], ['Denver', 39.7392, -104.9903, 'America/Denver'],
  ['Chicago', 41.8781, -87.6298, 'America/Chicago'], ['New York', 40.7128, -74.006, 'America/New_York'], ['Toronto', 43.6532, -79.3832, 'America/Toronto'],
  ['Mexico City', 19.4326, -99.1332, 'America/Mexico_City'], ['Bogotá', 4.711, -74.0721, 'America/Bogota'], ['Lima', -12.0464, -77.0428, 'America/Lima'],
  ['São Paulo', -23.5505, -46.6333, 'America/Sao_Paulo'], ['Buenos Aires', -34.6037, -58.3816, 'America/Argentina/Buenos_Aires'], ['Reykjavik', 64.1466, -21.9426, 'Atlantic/Reykjavik'],
].map(([name, lat, lon, zone]) => ({ name, lat, lon, zone }));

/** minutes east of UTC that `zone` keeps at the instant utcMs */
export function zoneOffset(zone, utcMs) {
  try {
    const part = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' }).formatToParts(new Date(utcMs)).find((p) => p.type === 'timeZoneName');
    const m = /GMT(?:([+-])(\d{1,2}):?(\d{2})?)?/.exec(part ? part.value : '');
    if (!m || !m[1]) return 0;
    return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] || 0));
  } catch { return null; }
}
/** the UTC instant of a wall-clock time (given as if it were UTC ms) in `zone` */
export function wallToUtc(wallMs, zone) {
  let off = zoneOffset(zone, wallMs) ?? 0;
  off = zoneOffset(zone, wallMs - off * 60000) ?? off;
  return { ms: wallMs - off * 60000, offset: off };
}
export function fmtOffset(min) {
  const s = min < 0 ? '−' : '+', a = Math.abs(min);
  return `UTC${s}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}
export function browserZone() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return 'UTC'; } }
