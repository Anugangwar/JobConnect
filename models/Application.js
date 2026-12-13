const mongoose = require("mongoose");

const applicationSchema = new mongoose.Schema({

    applicant: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    job: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Job",
        required: true
    },

    // Resume submitted with this application
    resume: {
        filename: {
            type: String,
            required: true
        },
        originalName: {
            type: String,
            required: true
        },
        contentType: {
            type: String,
            default: "application/pdf"
        },
        data: {
            type: Buffer,
            required: true
        }
    },

    status: {
    type: String,
    enum: ["pending", "accepted", "rejected", "withdrawn"],
    default: "pending"
}

}, { timestamps: true });

applicationSchema.index(
    { applicant: 1, job: 1 },
    { unique: true }
);

module.exports = mongoose.model("Application", applicationSchema);