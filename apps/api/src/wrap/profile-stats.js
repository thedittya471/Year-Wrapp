import mongoose from "mongoose";
import { wrappedProfileSchema } from "../models/wrapped-profile.schema.js";

const DAY_MS = 86_400_000;
const MIN_CITY_PROFILES = 3;

function countSince(date) {
  return { $sum: { $cond: [{ $gte: ["$firstSeenAt", date] }, 1, 0] } };
}

function summarizeLocations(rows) {
  return Object.fromEntries(["total", "today", "last7Days", "last30Days"].map((period) => {
    const countryCounts = new Map();
    const cities = [];
    for (const { _id: { country, city }, [period]: count, latitude, longitude } of rows) {
      if (!count) continue;
      countryCounts.set(country, (countryCounts.get(country) ?? 0) + count);
      if (city && count >= MIN_CITY_PROFILES) {
        cities.push({ country, city, count, ...(Number.isFinite(latitude) && Number.isFinite(longitude) && {
          latitude: Math.round(latitude * 10) / 10, longitude: Math.round(longitude * 10) / 10,
        }) });
      }
    }
    const countries = Array.from(countryCounts, ([country, count]) => ({ country, count }));
    countries.sort((a, b) => b.count - a.count || a.country.localeCompare(b.country));
    cities.sort((a, b) => b.count - a.count || a.country.localeCompare(b.country) || a.city.localeCompare(b.city));
    return [period, { countries: countries.slice(0, 5), cities: cities.slice(0, 8) }];
  }));
}

export function createProfileStats(uri, { clock = Date.now } = {}) {
  const connection = mongoose.createConnection();
  const WrappedProfile = connection.model("WrappedProfile", wrappedProfileSchema);
  let connecting;

  function connect() {
    connecting ??= connection.openUri(uri, {
      dbName: "year_wrapp",
      maxPoolSize: 5,
      maxIdleTimeMS: 60_000,
      serverSelectionTimeoutMS: 1_000,
      connectTimeoutMS: 1_000,
      waitQueueTimeoutMS: 500,
      socketTimeoutMS: 1_500,
    }).catch((error) => {
      connecting = undefined;
      throw error;
    });
    return connecting;
  }

  let preparing;

  async function loadTotals() {
    await connect();
    preparing ??= WrappedProfile.createIndexes({ maxTimeMS: 1_000 }).catch((error) => {
      preparing = undefined;
      throw error;
    });
    await preparing;
    const now = clock();
    const startOfToday = new Date(Math.floor(now / DAY_MS) * DAY_MS);
    const pastWeek = new Date(now - 7 * DAY_MS);
    const pastMonth = new Date(now - 30 * DAY_MS);
    const recentTotals = WrappedProfile.aggregate([
      { $match: { firstSeenAt: { $gte: pastMonth } } },
      { $group: {
        _id: null,
        today: countSince(startOfToday),
        last7Days: countSince(pastWeek),
        last30Days: { $sum: 1 },
      } },
    ]).hint("firstSeenAt_1").option({ maxTimeMS: 1_000 }).exec();
    const allTimeTotal = WrappedProfile.countDocuments({}).hint("_id_").maxTimeMS(1_000).exec();
    const locations = WrappedProfile.aggregate([
      { $match: { "location.country": { $exists: true } } },
      { $group: {
        _id: { country: "$location.country", city: "$location.city" },
        total: { $sum: 1 },
        today: countSince(startOfToday),
        last7Days: countSince(pastWeek),
        last30Days: countSince(pastMonth),
        latitude: { $avg: "$location.latitude" },
        longitude: { $avg: "$location.longitude" },
      } },
    ]).hint("location.country_1").option({ maxTimeMS: 1_000 }).exec();
    const [[recent], total, rows] = await Promise.all([recentTotals, allTimeTotal, locations]);
    return { total, today: recent?.today ?? 0, last7Days: recent?.last7Days ?? 0,
      last30Days: recent?.last30Days ?? 0, locations: summarizeLocations(rows) };
  }

  return {
    async record(id, username, firstSeenAt, location) {
      await connect();
      return WrappedProfile.updateOne({ _id: id }, { $setOnInsert: { username, firstSeenAt, ...(location && { location }) } },
        { upsert: true, runValidators: true, maxTimeMS: 750 }).exec();
    },
    totals: loadTotals,
  };
}
