const Notification = require("../models/Notification");

const createNotification = async ({
    recipient,
    message,
    type,
    link = ""
}) => {
    try {
        await Notification.create({
            recipient,
            message,
            type,
            link
        });
    } catch (error) {
        console.error("Notification creation failed:", error);
        throw error;
    }
};

module.exports = createNotification;