import mongoose from "mongoose";
import { afterAll, describe, expect, it } from "vitest";
import { wrappedProfileSchema } from "../src/models/wrapped-profile.schema.js";

const connection = mongoose.createConnection();
const WrappedProfile = connection.model("WrappedProfile", wrappedProfileSchema);
afterAll(() => connection.destroy());

describe("wrapped profile schema", () => {
  it("keeps the existing collection, account ID, normalized username and first-seen index", async () => {
    const firstSeenAt = new Date("2026-12-04T12:00:00Z");
    const profile = new WrappedProfile({ _id: "U_meera", username: " Meera-Builds ", firstSeenAt });
    await expect(profile.validate()).resolves.toBeUndefined();
    expect(WrappedProfile.collection.name).toBe("wrapped_profiles");
    expect(profile.toObject()).toEqual({ _id: "U_meera", username: "meera-builds", firstSeenAt });
    expect(wrappedProfileSchema.indexes().map(([fields]) => fields)).toContainEqual({ firstSeenAt: 1 });
  });

  it("requires a GitHub account ID, username and valid first-seen date", async () => {
    const profile = new WrappedProfile({ username: "invalid name", firstSeenAt: "bad date" });
    await expect(profile.validate()).rejects.toMatchObject({
      errors: { _id: expect.any(Error), username: expect.any(Error), firstSeenAt: expect.any(Error) },
    });
  });
});
