
const User = require("../models/User");
const Job = require("../models/Job");
const Application = require("../models/Application");

const Notification = require("../models/Notification");




// Recruiter Dashboard
const getRecruiterDashboard = async (req, res, next) => {
    try {
        const user = await User.findById(req.session.userId);

        if (!user) {
            return res.redirect("/login");
        }

        // Find jobs posted by this recruiter
        const recruiterJobs = await Job.find({
            postedBy: user._id
        })
            .select("_id title company status createdAt")
            .sort({ createdAt: -1 });

        const jobIds = recruiterJobs.map(job => job._id);

        // Count job statistics
        const totalJobs = recruiterJobs.length;

        const openJobs = recruiterJobs.filter(
            job => job.status === "open"
        ).length;

        const closedJobs = recruiterJobs.filter(
            job => job.status === "closed"
        ).length;

        // Application statistics
        const applicationFilter = {
            job: { $in: jobIds }
        };

        const [
            totalApplications,
            pendingApplications,
            acceptedApplications,
            rejectedApplications,
            recentApplications,
            notifications,
            unreadNotifications
        ] = await Promise.all([

            Application.countDocuments(applicationFilter),

            Application.countDocuments({
                ...applicationFilter,
                status: "pending"
            }),

            Application.countDocuments({
                ...applicationFilter,
                status: "accepted"
            }),

            Application.countDocuments({
                ...applicationFilter,
                status: "rejected"
            }),

            Application.find(applicationFilter)
                .populate("applicant", "name email")
                .populate("job", "title company")
                .sort({ _id: -1 })
                .limit(5),

            Notification.find({
                recipient: user._id
            })
                .sort({ createdAt: -1 })
                .limit(5),

            Notification.countDocuments({
                recipient: user._id,
                isRead: false
            })
        ]);

        // Latest 5 job posts
        const recentJobs = recruiterJobs.slice(0, 5);

        res.render("recruiter/dashboard", {
            user,
            totalJobs,
            openJobs,
            closedJobs,
            totalApplications,
            pendingApplications,
            acceptedApplications,
            rejectedApplications,
            recentApplications,
            recentJobs,
            notifications,
            unreadNotifications
        });

    } catch (error) {
        next(error);
    }
};

// Display Job Seeker Dashboard
const getJobSeekerDashboard = async (req, res, next) => {
    try {
        const userId = req.session.userId;

        const user = await User.findById(userId);

        if (!user) {
            return res.status(404).render("auth/accountStatus", {
                pageTitle: "Account Not Found",
                icon: "👤",
                heading: "Account Not Found",
                message: "We couldn't find your account.",
                description: "Your account may no longer exist.",
                instruction: "Please log in again.",
                actionUrl: "/login",
                actionLabel: "Login"
            });
        }

        // Get dashboard statistics and notifications
        const [
            totalApplications,
            pendingApplications,
            acceptedApplications,
            rejectedApplications,
            totalJobs,
            notifications,
            unreadNotifications
        ] = await Promise.all([

            // Application statistics
            Application.countDocuments({
                applicant: userId
            }),

            Application.countDocuments({
                applicant: userId,
                status: "pending"
            }),

            Application.countDocuments({
                applicant: userId,
                status: "accepted"
            }),

            Application.countDocuments({
                applicant: userId,
                status: "rejected"
            }),

            // Available jobs
            Job.countDocuments({
                status: "open"
            }),

            // Latest 5 notifications
            Notification.find({
                recipient: userId
            })
                .sort({ createdAt: -1 })
                .limit(5),

            // Unread notification count
            Notification.countDocuments({
                recipient: userId,
                isRead: false
            })
        ]);

        // Render Job Seeker Dashboard
        res.render("jobseeker/dashboard", {
            title: "Job Seeker Dashboard - JobConnect",
            user,

            // Statistics
            totalApplications,
            pendingApplications,
            acceptedApplications,
            rejectedApplications,
            totalJobs,

            // Notifications
            notifications,
            unreadNotifications
        });

    } catch (error) {
        next(error);
    }
};

module.exports = {
    getRecruiterDashboard,
    getJobSeekerDashboard
};
