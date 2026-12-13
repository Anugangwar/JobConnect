const Notification = require("../models/Notification");
const User = require("../models/User");

// Mark notification as read
const markNotificationAsRead = async (req, res, next) => {
    try {
        const notification = await Notification.findOne({
            _id: req.params.id,
            recipient: req.session.userId
        });

        if (!notification) {
            return res.status(404).render("auth/accountStatus", {
                pageTitle: "Notification Not Found",
                icon: "🔔",
                heading: "Notification Not Found",
                message: "We couldn't find this notification.",
                description: "It may have been deleted or may not belong to your account.",
                instruction: "Return to your dashboard to view your notifications.",
                actionUrl: req.session.userRole === "recruiter"
                    ? "/recruiter/dashboard"
                    : "/jobseeker/dashboard",
                actionLabel: "Go to Dashboard"
            });
        }

        if (!notification.isRead) {
            notification.isRead = true;
            await notification.save();
        }

        // Redirect to the notification's destination
        return res.redirect(notification.link || "/jobseeker/dashboard");

    } catch (error) {
        next(error);
    }
};

// Display all notifications

const getAllNotifications = async (req, res, next) => {
    try {
        const userId = req.session.userId;

        // Get logged-in user
        const user = await User.findById(userId).select("-password");

        if (!user) {
            return res.redirect("/login");
        }

        // Get all notifications
        const notifications = await Notification.find({
            recipient: userId
        }).sort({ createdAt: -1 });

        // Count unread notifications
        const unreadNotifications = await Notification.countDocuments({
            recipient: userId,
            isRead: false
        });

        // Render notifications page
        res.render("notifications/index", {
            title: "My Notifications - JobConnect",
            user,
            notifications,
            unreadNotifications
        });

    } catch (error) {
        next(error);
    }
};
module.exports = {
    markNotificationAsRead,
    getAllNotifications
};