import { Schema } from "mongoose";

export const wrappedProfileSchema = new Schema({
  _id: { type: String, required: true },
  username: {
    type: String, required: true, trim: true, lowercase: true,
    match: /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}$/,
  },
  firstSeenAt: { type: Date, required: true, immutable: true },
  location: {
    country: String,
    city: String,
    latitude: Number,
    longitude: Number,
  },
}, {
  collection: "wrapped_profiles",
  versionKey: false,
  autoCreate: false,
  autoIndex: false,
  bufferCommands: false,
});

wrappedProfileSchema.index({ firstSeenAt: 1 });
wrappedProfileSchema.index({ "location.country": 1 }, { sparse: true });
