
const escapeRegex = (value) => {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

const User = require("../models/User");
const Job = require("../models/Job");
const Application = require("../models/Application");
const Report = require("../models/Report");

// Display pending recruiters
const getPendingRecruiters = async (req, res) => {
    try {
        const recruiters = await User.find({
            role: "recruiter",
            approvalStatus: "pending"
        }).select("-password");

        res.render("admin/pendingRecruiters", {
            title: "Pending Recruiters",
            recruiters
        });

    } catch (error) {
        console.error("Pending recruiters error:", error);
        res.status(500).send("Something went wrong.");
    }
};

// Allows an admin to approve a recruiter
const approveRecruiter = async (req, res) => {
    try {
        const recruiter = await User.findOneAndUpdate(
            {
                _id: req.params.id,
                role: "recruiter",
                approvalStatus: "pending"
            },
            {
                isApproved: true,
                approvalStatus: "approved"
            },
            { returnDocument: "after" }
        );

        if (!recruiter) {
            return res.status(404).send("Pending recruiter not found.");
        }

        res.redirect("/admin/pending-recruiters");

    } catch (error) {
        console.error("Approve recruiter error:", error);
        res.status(500).send("Something went wrong.");
    }
};

// Reject recruiter
const rejectRecruiter = async (req, res) => {
    try {
        const recruiter = await User.findOneAndUpdate(
            {
                _id: req.params.id,
                role: "recruiter",
                approvalStatus: "pending"
            },
            {
                isApproved: false,
                approvalStatus: "rejected"
            },
            { returnDocument: "after" }
        );

        if (!recruiter) {
            return res.status(404).send(
                "Pending recruiter not found."
            );
        }

        res.redirect("/admin/pending-recruiters");

    } catch (error) {
        console.error("Reject recruiter error:", error);
        res.status(500).send("Something went wrong.");
    }
};

// Get all users
const getAllUsers = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = 5;
        const skip = (page - 1) * limit;

        const search = req.query.search || "";
        const role = req.query.role || "";

        const filter = {};

        // Search by name or email
        if (search) {
            const safeSearch = escapeRegex(search);

            filter.$or = [
                { name: { $regex: safeSearch, $options: "i" } },
                { email: { $regex: safeSearch, $options: "i" } }
            ];
        }

        // Filter by role
        if (["jobSeeker", "recruiter", "admin"].includes(role)) {
            filter.role = role;
        }

        const totalUsers = await User.countDocuments(filter);
        const totalPages = Math.ceil(totalUsers / limit);

        const users = await User.find(filter)
            .select("-password")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit);

        res.render("admin/users", {
            title: "Manage Users",
            users,
            currentPage: page,
            totalPages,
            search,
            role
        });

    } catch (error) {
        console.error("Get all users error:", error);
        res.status(500).send("Something went wrong.");
    }
};

// Suspend user
const suspendUser = async (req, res) => {
    try {
        const user = await User.findOne({
            _id: req.params.id,
            role: { $in: ["jobSeeker", "recruiter"] }
        });

        if (!user) {
            return res.status(404).send("User not found.");
        }

        // Prevent admin from suspending their own account
        if (user._id.toString() === req.session.userId.toString()) {
            return res.status(403).send(
                "You cannot suspend your own account."
            );
        }

        user.isSuspended = true;
        await user.save();

        res.redirect("/admin/users");

    } catch (error) {
        console.error("Suspend user error:", error);
        res.status(500).send("Something went wrong.");
    }
};

// Reactivate user
const reactivateUser = async (req, res) => {
    try {
        const user = await User.findOne({
            _id: req.params.id,
            role: { $in: ["jobSeeker", "recruiter"] },
            isSuspended: true
        });

        if (!user) {
            return res.status(404).send("Suspended user not found.");
        }

        user.isSuspended = false;
        await user.save();

        res.redirect("/admin/users");

    } catch (error) {
        console.error("Reactivate user error:", error);
        res.status(500).send("Something went wrong.");
    }
};

// Get all jobs
const getAllJobs = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = 5;
        const skip = (page - 1) * limit;

        const search = req.query.search || "";
        const status = req.query.status || "";

        const filter = {};

        // Search by job title or company
        if (search) {
            const safeSearch = escapeRegex(search);

            filter.$or = [
                { title: { $regex: safeSearch, $options: "i" } },
                { company: { $regex: safeSearch, $options: "i" } }
            ];
        }

        // Filter by job status
        if (["open", "closed"].includes(status)) {
            filter.status = status;
        }

        const totalJobs = await Job.countDocuments(filter);
        const totalPages = Math.ceil(totalJobs / limit);

        const jobs = await Job.find(filter)
            .populate("postedBy", "name email")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit);

        res.render("admin/jobs", {
            title: "Manage Jobs",
            jobs,
            currentPage: page,
            totalPages,
            search,
            status
        });

    } catch (error) {
        console.error("Get all jobs error:", error);
        res.status(500).send("Something went wrong.");
    }
};

// Close suspicious jobs
const closeJob = async (req, res) => {
    try {
        const job = await Job.findOneAndUpdate(
            {
                _id: req.params.id,
                status: "open"
            },
            {
                status: "closed"
            },
            {
                returnDocument: "after"
            }
        );

        if (!job) {
            return res.status(404).send("Open job not found.");
        }

        res.redirect("/admin/jobs");

    } catch (error) {
        console.error("Close job error:", error);
        res.status(500).send("Something went wrong.");
    }
};

// Admin dashboard
const getDashboard = async (req, res) => {
    try {
        const [
            totalUsers,
            totalJobSeekers,
            totalRecruiters,
            pendingRecruiters,
            totalJobs,
            openJobs,
            closedJobs,
            totalApplications,
            pendingReports,
            resolvedReports
        ] = await Promise.all([
            User.countDocuments({}),
            User.countDocuments({ role: "jobSeeker" }),
            User.countDocuments({ role: "recruiter" }),
            User.countDocuments({
                role: "recruiter",
                approvalStatus: "pending"
            }),
            Job.countDocuments({}),
            Job.countDocuments({ status: "open" }),
            Job.countDocuments({ status: "closed" }),
            Application.countDocuments({}),
            Report.countDocuments({ status: "pending" }),
            Report.countDocuments({ status: "resolved" })
        ]);

        res.render("admin/dashboard", {
            title: "Admin Dashboard",
            totalUsers,
            totalJobSeekers,
            totalRecruiters,
            pendingRecruiters,
            totalJobs,
            openJobs,
            closedJobs,
            totalApplications,
            pendingReports,
            resolvedReports
        });

    } catch (error) {
        console.error("Admin dashboard error:", error);
        res.status(500).send("Something went wrong.");
    }
};

// Get all reports
const getAllReports = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = 5;
        const skip = (page - 1) * limit;

        const status = req.query.status || "";

        const filter = {};

        // Filter by report status
        if (["pending", "resolved", "dismissed"].includes(status)) {
            filter.status = status;
        }

        const totalReports = await Report.countDocuments(filter);
        const totalPages = Math.ceil(totalReports / limit);

        const reports = await Report.find(filter)
            .populate("job")
            .populate("reportedBy", "name email")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit);

        res.render("admin/reports", {
            title: "Manage Reports",
            reports,
            currentPage: page,
            totalPages,
            status
        });

    } catch (error) {
        console.error("Get all reports error:", error);
        res.status(500).send("Something went wrong.");
    }
};

// Resolve or dismiss reports
const updateReportStatus = async (req, res) => {
    try {
        const { status } = req.body;

        if (!["resolved", "dismissed"].includes(status)) {
            return res.status(400).send("Invalid report status.");
        }

        const report = await Report.findOneAndUpdate(
            {
                _id: req.params.id,
                status: "pending"
            },
            {
                status
            },
            {
                returnDocument: "after"
            }
        );

        if (!report) {
            return res.status(404).send("Pending report not found.");
        }

        res.redirect("/admin/reports");

    } catch (error) {
        console.error("Update report status error:", error);
        res.status(500).send("Something went wrong.");
    }
};

module.exports = {
    getPendingRecruiters,
    approveRecruiter,
    rejectRecruiter,
    getAllUsers,
    suspendUser,
    reactivateUser,
    getAllJobs,
    closeJob,
    getDashboard,
    getAllReports,
    updateReportStatus
};
