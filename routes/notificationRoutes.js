const express = require("express");
const router = express.Router();

const {
    markNotificationAsRead,
    getAllNotifications
} = require("../controllers/notificationController");

const isLoggedIn = require("../middleware/isLoggedIn");
const authorizeRoles = require("../middleware/authorizeRoles");

// Display all notifications
router.get(
    "/notifications",
    isLoggedIn,
    authorizeRoles("jobSeeker", "recruiter"),
    getAllNotifications
);

// Mark notification as read
router.post(
    "/notifications/:id/read",
    isLoggedIn,
    authorizeRoles("jobSeeker", "recruiter"),
    markNotificationAsRead
);

module.exports = router;