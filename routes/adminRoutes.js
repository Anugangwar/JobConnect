const express = require("express");
const router = express.Router();

const isLoggedIn = require("../middleware/isLoggedIn");
const authorizeRoles = require("../middleware/authorizeRoles");

const adminController = require("../controllers/adminController");

const {
    param,
    body,
    query,
    validationResult
} = require("express-validator");


const validateAdminId = [
    param("id")
        .isMongoId()
        .withMessage("Invalid resource ID.")
];

const checkAdminIdValidation = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).render("auth/accountStatus", {
            pageTitle: "Invalid Request",
            icon: "⚠️",
            heading: "Invalid Request",
            message: errors.array()[0].msg,
            description: "The requested resource could not be identified.",
            instruction: "Return to the admin dashboard and try again.",
            actionUrl: "/admin/dashboard",
            actionLabel: "Back to Dashboard"
        });
    }

    next();
};


const validateAdminReportStatus = [
    param("id")
        .isMongoId()
        .withMessage("Invalid report ID."),

    body("status")
        .isIn(["resolved", "dismissed"])
        .withMessage("Please select a valid report status.")
];

const checkAdminReportStatusValidation = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).render("auth/accountStatus", {
            pageTitle: "Invalid Report",
            icon: "⚠️",
            heading: "Invalid Report Update",
            message: errors.array()[0].msg,
            description: "The report status could not be updated.",
            instruction: "Return to the reports page and try again.",
            actionUrl: "/admin/reports",
            actionLabel: "Back to Reports"
        });
    }

    next();
};


const validateAdminUsersQuery = [
    query("search")
        .optional({ values: "falsy" })
        .trim()
        .isLength({ max: 100 })
        .withMessage("Search must not exceed 100 characters."),

    query("role")
        .optional({ values: "falsy" })
        .isIn(["jobSeeker", "recruiter", "admin"])
        .withMessage("Invalid user role."),

    query("page")
        .optional({ values: "falsy" })
        .isInt({ min: 1, max: 10000 })
        .withMessage("Invalid page number.")
];

const checkAdminUsersQueryValidation = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).render("auth/accountStatus", {
            pageTitle: "Invalid Search",
            icon: "⚠️",
            heading: "Invalid User Search Request",
            message: errors.array()[0].msg,
            description: "Your search or filter contains invalid information.",
            instruction: "Correct your filters and try again.",
            actionUrl: "/admin/users",
            actionLabel: "Back to Manage Users"
        });
    }

    next();
};


const validateAdminJobsQuery = [
    query("search")
        .optional({ values: "falsy" })
        .trim()
        .isLength({ max: 100 })
        .withMessage("Search must not exceed 100 characters."),

    query("status")
        .optional({ values: "falsy" })
        .isIn(["open", "closed"])
        .withMessage("Invalid job status."),

    query("page")
        .optional({ values: "falsy" })
        .isInt({ min: 1, max: 10000 })
        .withMessage("Invalid page number.")
];

const checkAdminJobsQueryValidation = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).render("auth/accountStatus", {
            pageTitle: "Invalid Search",
            icon: "⚠️",
            heading: "Invalid Job Search Request",
            message: errors.array()[0].msg,
            description: "Your search or filter contains invalid information.",
            instruction: "Correct your filters and try again.",
            actionUrl: "/admin/jobs",
            actionLabel: "Back to Manage Jobs"
        });
    }

    next();
};


const validateAdminReportsQuery = [
    query("status")
        .optional({ values: "falsy" })
        .isIn(["pending", "resolved", "dismissed"])
        .withMessage("Invalid report status."),

    query("page")
        .optional({ values: "falsy" })
        .isInt({ min: 1, max: 10000 })
        .withMessage("Invalid page number.")
];

const checkAdminReportsQueryValidation = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).render("auth/accountStatus", {
            pageTitle: "Invalid Search",
            icon: "⚠️",
            heading: "Invalid Report Filter",
            message: errors.array()[0].msg,
            description: "Your report filter or page number is invalid.",
            instruction: "Correct your filters and try again.",
            actionUrl: "/admin/reports",
            actionLabel: "Back to Manage Reports"
        });
    }

    next();
};



// View pending recruiters
router.get(
    "/pending-recruiters",
    isLoggedIn,
    authorizeRoles("admin"),
    adminController.getPendingRecruiters
);

// // Approve recruiter
// router.post(
//     "/recruiters/:id/approve",
//     isLoggedIn,
//     authorizeRoles("admin"),
//     adminController.approveRecruiter
// );

// // Reject recruiter
// router.post(
//     "/recruiters/:id/reject",
//     isLoggedIn,
//     authorizeRoles("admin"),
//     adminController.rejectRecruiter
// );
// Approve recruiter
router.post(
    "/recruiters/:id/approve",
    isLoggedIn,
    authorizeRoles("admin"),
    validateAdminId,
    checkAdminIdValidation,
    adminController.approveRecruiter
);

// Reject recruiter
router.post(
    "/recruiters/:id/reject",
    isLoggedIn,
    authorizeRoles("admin"),
    validateAdminId,
    checkAdminIdValidation,
    adminController.rejectRecruiter
);


// View all users
// router.get(
//     "/users",
//     isLoggedIn,
//     authorizeRoles("admin"),
//     adminController.getAllUsers
// );
router.get(
    "/users",
    isLoggedIn,
    authorizeRoles("admin"),
    validateAdminUsersQuery,
    checkAdminUsersQueryValidation,
    adminController.getAllUsers
);

// Suspend a user
// router.post(
//     "/users/:id/suspend",
//     isLoggedIn,
//     authorizeRoles("admin"),
//     adminController.suspendUser
// );
router.post(
    "/users/:id/suspend",
    isLoggedIn,
    authorizeRoles("admin"),
    validateAdminId,
    checkAdminIdValidation,
    adminController.suspendUser
);


// Reactivate a suspended user
// router.post(
//     "/users/:id/reactivate",
//     isLoggedIn,
//     authorizeRoles("admin"),
//     adminController.reactivateUser
// );
router.post(
    "/users/:id/reactivate",
    isLoggedIn,
    authorizeRoles("admin"),
    validateAdminId,
    checkAdminIdValidation,
    adminController.reactivateUser
);

//get all posted jobs

// router.get(
//     "/jobs",
//     isLoggedIn,
//     authorizeRoles("admin"),
//     adminController.getAllJobs
// );
router.get(
    "/jobs",
    isLoggedIn,
    authorizeRoles("admin"),
    validateAdminJobsQuery,
    checkAdminJobsQueryValidation,
    adminController.getAllJobs
);


//close job route
// router.post(
//     "/jobs/:id/close",
//     isLoggedIn,
//     authorizeRoles("admin"),
//     adminController.closeJob
// );
router.post(
    "/jobs/:id/close",
    isLoggedIn,
    authorizeRoles("admin"),
    validateAdminId,
    checkAdminIdValidation,
    adminController.closeJob
);

// get dashboard
router.get(
    "/dashboard",
    isLoggedIn,
    authorizeRoles("admin"),
    adminController.getDashboard
);


// retrieve all submitted reports
// router.get(
//     "/reports",
//     isLoggedIn,
//     authorizeRoles("admin"),
//     adminController.getAllReports
// );
router.get(
    "/reports",
    isLoggedIn,
    authorizeRoles("admin"),
    validateAdminReportsQuery,
    checkAdminReportsQueryValidation,
    adminController.getAllReports
);



// resolve and dismiss reports
// router.post(
//     "/reports/:id/status",
//     isLoggedIn,
//     authorizeRoles("admin"),
//     adminController.updateReportStatus
// );
router.post(
    "/reports/:id/status",
    isLoggedIn,
    authorizeRoles("admin"),
    validateAdminReportStatus,
    checkAdminReportStatusValidation,
    adminController.updateReportStatus
);

module.exports = router;
