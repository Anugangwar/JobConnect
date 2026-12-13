
const mongoose = require("mongoose");

const jobSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true
        },

        description: {
            type: String,
            required: true
        },

        company: {
            type: String,
            required: true,
            trim: true
        },

        location: {
            type: String,
            required: true
        },

        employmentType: {
            type: String,
            enum: ["full-time", "part-time", "internship", "contract"],
            required: true
        },

        experienceLevel: {
            type: String,
            enum: ["fresher", "1-3 years", "3-5 years", "5+ years"],
            required: true
        },

        salaryMin: {
            type: Number,
            min: 0
        },

        salaryMax: {
            type: Number,
            min: 0
        },

        skills: [{
            type: String,
            trim: true
        }],

        postedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        status: {
            type: String,
            enum: ["open", "closed"],
            default: "open"
        },

        applicationDeadline: {
            type: Date
        }
    },
    {
        timestamps: true
    }
);

const Job = mongoose.model("Job", jobSchema);

module.exports = Job;
