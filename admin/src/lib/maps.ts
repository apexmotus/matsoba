// Google Maps link helper for the branches editor (see README "Branch locations").

export type MapParse = { lat?: number; lng?: number; isDirections: boolean; isShortLink: boolean };

const num = (v: string) => Number.parseFloat(v);
const valid = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

export function parseMapsUrl(raw: string): MapParse {
  const text = raw.trim();
  let url: URL | null = null;
  try {
    url = new URL(text);
  } catch {
    /* not a URL: maybe plain "lat, lng" */
  }

  const isDirections = /\/maps\/dir\//.test(text) || /[?&](saddr|daddr|origin|destination)=/.test(text);
  const isShortLink = /(maps\.app\.goo\.gl|goo\.gl\/maps)/.test(text);

  const candidates: RegExp[] = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,      // place data in the path (most precise)
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,           // map centre
  ];
  for (const re of candidates) {
    const m = text.match(re);
    if (m && valid(num(m[1]), num(m[2]))) return { lat: num(m[1]), lng: num(m[2]), isDirections, isShortLink };
  }

  if (url) {
    for (const key of ['query', 'q', 'll', 'destination', 'daddr']) {
      const v = url.searchParams.get(key);
      const m = v?.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
      if (m && valid(num(m[1]), num(m[2]))) return { lat: num(m[1]), lng: num(m[2]), isDirections, isShortLink };
    }
  } else {
    const m = text.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (m && valid(num(m[1]), num(m[2]))) return { lat: num(m[1]), lng: num(m[2]), isDirections: false, isShortLink: false };
  }
  return { isDirections, isShortLink };
}

export const pinUrl = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
