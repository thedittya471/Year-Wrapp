const HEADERS = {
  vercel: ["x-vercel-ip-country", "x-vercel-ip-city", "x-vercel-ip-latitude", "x-vercel-ip-longitude"],
  cloudflare: ["cf-ipcountry", "cf-ipcity", "cf-iplatitude", "cf-iplongitude"],
};

function coordinate(value, limit) {
  if (!value?.trim()) return undefined;
  const number = Number(value);
  if (!Number.isFinite(number) || Math.abs(number) > limit) return undefined;
  return Math.round(number * 10) / 10;
}

export function visitorLocation(req, provider) {
  if (!Object.hasOwn(HEADERS, provider)) return undefined;
  const [countryHeader, cityHeader, latHeader, lonHeader] = HEADERS[provider];
  const country = req.get(countryHeader)?.trim().toUpperCase();
  if (!country || !/^[A-Z]{2}$/.test(country) || country === "XX" || country === "T1") return undefined;

  let city;
  try {
    city = decodeURIComponent(req.get(cityHeader) ?? "").trim().normalize("NFC");
  } catch {
    return { country };
  }
  if (!city || city.length > 100 || !/^[\p{L}\p{M}\p{N} .’'()-]+$/u.test(city)) return { country };
  const latitude = coordinate(req.get(latHeader), 90);
  const longitude = coordinate(req.get(lonHeader), 180);
  return latitude === undefined || longitude === undefined
    ? { country, city }
    : { country, city, latitude, longitude };
}
