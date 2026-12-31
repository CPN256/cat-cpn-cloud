const mongoose = require("mongoose");

const cloudRecordSchema = new mongoose.Schema({
  databaseId: { type: mongoose.Schema.Types.ObjectId, ref: "CloudDatabase", required: true },
  ownerId: { type: String, required: true },
  collection: { type: String, required: true, trim: true, minlength: 1, maxlength: 80, match: /^[a-zA-Z0-9_-]+$/ },
  record: { type: mongoose.Schema.Types.Mixed, required: true },
  createdBy: { type: String, default: null }
}, { timestamps: true, versionKey: false, minimize: false });

cloudRecordSchema.index({ databaseId: 1, collection: 1, createdAt: -1 });
cloudRecordSchema.index({ ownerId: 1, databaseId: 1 });

module.exports = mongoose.models.CloudRecord ||
  mongoose.model("CloudRecord", cloudRecordSchema);
