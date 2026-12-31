const mongoose = require("mongoose");

const cloudDatabaseSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  slug: { type: String, required: true, trim: true, lowercase: true, match: /^[a-z0-9][a-z0-9-]{1,62}$/ },
  ownerId: { type: String, required: true, index: true },
  description: { type: String, trim: true, maxlength: 500, default: "" },
  status: { type: String, enum: ["active", "suspended", "provisioning"], default: "provisioning", index: true },
  tier: { type: String, enum: ["free", "starter", "developer", "business"], default: "free" },
  quotaBytes: { type: Number, min: 0, default: 104857600 },
  usedBytes: { type: Number, min: 0, default: 0 }
}, { timestamps: true, versionKey: false });

cloudDatabaseSchema.index({ ownerId: 1, slug: 1 }, { unique: true });

module.exports = mongoose.models.CloudDatabase ||
  mongoose.model("CloudDatabase", cloudDatabaseSchema);
