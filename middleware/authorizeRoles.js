
const User = require("../models/User");

const authorizeRoles = (...allowedRoles) => {
    return async (req, res, next) => {
        try {
            // Find the logged-in user in MongoDB
            const user = await User.findById(req.session.userId)
                .select("role isApproved isSuspended");

            if (!user) {
                return res.redirect("/login");
            }

            // Check whether the account is suspended
            if (user.isSuspended) {
                return res.status(403).render("auth/accountStatus", {
                    pageTitle: "Account Suspended",
                    icon: "🚫",
                    heading: "Account Suspended",
                    message: "Your JobConnect account has been suspended.",
                    description: "Your account currently cannot access protected JobConnect features.",
                    instruction: "Please contact the administrator for more information about your account suspension."
                });
            }

            // Check whether the account is approved
            if (!user.isApproved) {
                return res.status(403).render("auth/accountStatus", {
                    pageTitle: "Approval Pending",
                    icon: "⏳",
                    heading: "Approval Pending",
                    message: "Your recruiter account is awaiting administrator approval.",
                    description: "You cannot access recruiter features such as posting jobs and managing applications until your account is approved.",
                    instruction: "Please wait while the administrator reviews your account. You can log in again after approval."
                });
            }

            // Check whether the user's role is permitted
            if (!allowedRoles.includes(user.role)) {
                return res.status(403).render("auth/accountStatus", {
                    pageTitle: "Access Denied",
                    icon: "🔒",
                    heading: "Access Denied",
                    message: "You are not authorized to access this page.",
                    description: "This page is available only to users with the appropriate account permissions.",
                    instruction: "Please return to your dashboard and access the features available for your account."
                });
            }

            next();

        } catch (error) {
            console.error("Authorization error:", error);
            return res.status(500).send("Server error.");
        }
    };
};

module.exports = authorizeRoles;
