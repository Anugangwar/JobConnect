
const mongoose = require("mongoose");

const reportSchema = new mongoose.Schema(
    {
        job: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Job",
            required: true
        },

        reportedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        reason: {
            type: String,
            required: true,
            trim: true,
            maxlength: 500
        },

        status: {
            type: String,
            enum: ["pending", "resolved", "dismissed"],
            default: "pending"
        }
    },
    { timestamps: true }
);

reportSchema.index(
    { job: 1, reportedBy: 1 },
    { unique: true }
);

module.exports = mongoose.model("Report", reportSchema);
