const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
    {
        recipient: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        message: {
            type: String,
            required: true,
            trim: true,
            maxlength: 300
        },

        type: {
            type: String,
            enum: [
                "application_submitted",
                "application_accepted",
                "application_rejected",
                "new_application",
                "application_withdrawn",
                "account_approved",
                "account_rejected"
            ],
            required: true
        },

        link: {
            type: String,
            default: ""
        },

        isRead: {
            type: Boolean,
            default: false
        }
    },
    {
        timestamps: true
    }
);

notificationSchema.index({ recipient: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);