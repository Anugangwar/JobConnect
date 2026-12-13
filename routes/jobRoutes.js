
const express = require("express");
const router = express.Router();

const isLoggedIn = require("../middleware/isLoggedIn");
const authorizeRoles = require("../middleware/authorizeRoles");
const Job = require("../models/Job");
const applicationController = require("../controllers/applicationController");

const {
    body,
    param,
    query,
    validationResult
} = require("express-validator");


const {
    showCreateJobForm,
    createJob,
    getRecruiterJobs,
    showEditJobForm,
    updateJob,
    deleteJob,
    getAllJobs,
    showJobDetails,
    applyForJob,
    reportJob
} = require("../controllers/jobController");



const validateJobApplication = [
    param("jobId")
        .isMongoId()
        .withMessage("Invalid job ID.")
];


const checkJobApplicationValidation = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).render("auth/accountStatus", {
            pageTitle: "Invalid Job",
            icon: "⚠️",
            heading: "Invalid Job Request",
            message: "The job ID is invalid.",
            description: "We could not identify the job you are trying to apply for.",
            instruction: "Please browse available jobs and try again.",
            actionUrl: "/jobs",
            actionLabel: "Browse Jobs"
        });
    }

    next();
};




const validateJobReport = [
    param("id")
        .isMongoId()
        .withMessage("Invalid job ID."),

    body("reason")
        .trim()
        .notEmpty()
        .withMessage("Please provide a reason for reporting this job.")
        .isLength({ min: 5, max: 500 })
        .withMessage("Report reason must be between 5 and 500 characters.")
        .escape()
];

const checkJobReportValidation = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).render("auth/accountStatus", {
            pageTitle: "Invalid Report",
            icon: "📝",
            heading: "Invalid Report Details",
            message: errors.array()[0].msg,
            description: "Your report could not be submitted because its details are invalid.",
            instruction: "Please return to the jobs page and try again.",
            actionUrl: "/jobs",
            actionLabel: "Back to Jobs"
        });
    }

    next();
};




const validateJobCreation = [
    body("title")
        .trim()
        .notEmpty().withMessage("Job title is required.")
        .isLength({ min: 3, max: 100 })
        .withMessage("Job title must be between 3 and 100 characters."),

    body("company")
        .trim()
        .notEmpty().withMessage("Company name is required.")
        .isLength({ max: 100 })
        .withMessage("Company name cannot exceed 100 characters."),

    body("description")
        .trim()
        .notEmpty().withMessage("Job description is required.")
        .isLength({ min: 20, max: 5000 })
        .withMessage("Description must be between 20 and 5000 characters."),

    body("location")
        .trim()
        .notEmpty().withMessage("Location is required.")
        .isLength({ max: 100 })
        .withMessage("Location cannot exceed 100 characters."),

    body("employmentType")
        .isIn(["full-time", "part-time", "internship", "contract"])
        .withMessage("Please select a valid employment type."),

    body("experienceLevel")
        .isIn(["fresher", "1-3 years", "3-5 years", "5+ years"])
        .withMessage("Please select a valid experience level."),

    body("salaryMin")
       .optional({ values: "falsy" })
       .isFloat({ min: 0 })
       .withMessage("Minimum salary must be a valid non-negative number.")
       .toFloat(),

    body("salaryMax")
       .optional({ values: "falsy" })
       .isFloat({ min: 0 })
       .withMessage("Maximum salary must be a valid non-negative number.")
       .custom((value, { req }) => {
        const minValue = req.body.salaryMin;

        if (minValue !== undefined && minValue !== "" && value !== "") {
            const min = Number(minValue);
            const max = Number(value);

            if (
                Number.isFinite(min) &&
                Number.isFinite(max) &&
                min > max
            ) {
                throw new Error(
                    "Minimum salary cannot be greater than maximum salary."
                );
            }
        }

        return true;
    })
    .toFloat(),

    body("skills")
        .optional({ values: "falsy" })
        .isLength({ max: 500 })
        .withMessage("Skills cannot exceed 500 characters."),

body("applicationDeadline")
    .optional({ values: "falsy" })
    .isISO8601()
    .withMessage("Enter a valid application deadline.")
    .custom(value => {
        // Get today's date in local YYYY-MM-DD format
        const now = new Date();

        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const day = String(now.getDate()).padStart(2, "0");

        const today = `${year}-${month}-${day}`;

        // Compare date strings without timezone conversion
        if (value < today) {
            throw new Error("Application deadline cannot be in the past.");
        }

        return true;
    })
    .toDate()
];


const checkJobCreationValidation = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).render("jobs/create", {
            title: "Post a Job - JobConnect",
            error: errors.array()[0].msg
        });
    }

    next();
};


const checkJobEditValidation = async (req, res, next) => {
    //  console.log("Submitted application deadline:", req.body.applicationDeadline);

    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        try {
            const job = await Job.findOne({
                _id: req.params.id,
                postedBy: req.session.userId
            });

            if (!job) {
                return res.status(404).render("auth/accountStatus", {
                    pageTitle: "Job Not Found",
                    icon: "🔍",
                    heading: "Job Not Found",
                    message: "We couldn't find this job or you don't have permission to edit it.",
                    description: "The job may have been removed or may belong to another recruiter.",
                    instruction: "Return to your posted jobs and try again.",
                    actionUrl: "/recruiter/jobs",
                    actionLabel: "Back to My Jobs"
                });
            }

            return res.status(400).render("jobs/edit", {
                title: "Edit Job - JobConnect",
                job,
                error: errors.array()[0].msg
            });

        } catch (error) {
            console.error("Job edit validation error:", error);
            return next(error);
        }
    }

    next();
};

const validateApplicationStatus = [
    param("id")
        .isMongoId()
        .withMessage("Invalid application ID."),

    body("status")
        .isIn(["accepted", "rejected"])
        .withMessage("Please select a valid application status.")
];

const checkApplicationStatusValidation = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).render("auth/accountStatus", {
            pageTitle: "Invalid Application Status",
            icon: "⚠️",
            heading: "Invalid Application Update",
            message: errors.array()[0].msg,
            description: "The application status could not be updated.",
            instruction: "Please return to the applications page and try again.",
            actionUrl: "/recruiter/applications",
            actionLabel: "Back to Applications"
        });
    }

    next();
};


const validateJobSearch = [
    query("search")
        .optional()
        .trim()
        .isLength({ max: 100 })
        .withMessage("Job search must not exceed 100 characters."),

    query("location")
        .optional()
        .trim()
        .isLength({ max: 100 })
        .withMessage("Location must not exceed 100 characters."),

    query("employmentType")
    .optional({ values: "falsy" })
    .trim()
    .isIn(["full-time", "part-time", "internship", "contract"])
    .withMessage("Invalid employment type."),

    query("page")
        .optional()
        .isInt({ min: 1, max: 10000 })
        .withMessage("Invalid page number.")
];

const checkJobSearchValidation = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).render("auth/accountStatus", {
            pageTitle: "Invalid Search",
            icon: "🔍",
            heading: "Invalid Search Request",
            message: errors.array()[0].msg,
            description: "Your search or filter contains invalid information.",
            instruction: "Please correct your search filters and try again.",
            actionUrl: "/jobs",
            actionLabel: "Back to Jobs"
        });
    }

    next();
};


// =====================================
// RECRUITER JOB MANAGEMENT
// =====================================

// Display job creation form
router.get(
    "/recruiter/jobs/create",
    isLoggedIn,
    authorizeRoles("recruiter"),
    showCreateJobForm
);

// Handle job creation
// router.post(
//     "/recruiter/jobs",
//     isLoggedIn,
//     authorizeRoles("recruiter"),
//     createJob
// );

router.post(
    "/recruiter/jobs",
    isLoggedIn,
    authorizeRoles("recruiter"),
    validateJobCreation,
    checkJobCreationValidation,
    createJob
);

// View recruiter's posted jobs
router.get(
    "/recruiter/jobs",
    isLoggedIn,
    authorizeRoles("recruiter"),
    getRecruiterJobs
);

// Display edit job form
router.get(
    "/recruiter/jobs/:id/edit",
    isLoggedIn,
    authorizeRoles("recruiter"),
    showEditJobForm
);

// Update job
// router.put(
//     "/recruiter/jobs/:id",
//     isLoggedIn,
//     authorizeRoles("recruiter"),
//     updateJob
// );

router.put(
    "/recruiter/jobs/:id",
    isLoggedIn,
    authorizeRoles("recruiter"),
    validateJobCreation,
    checkJobEditValidation,
    updateJob
);


// Delete job
router.delete(
    "/recruiter/jobs/:id",
    isLoggedIn,
    authorizeRoles("recruiter"),
    deleteJob
);


// =====================================
// PUBLIC JOB ROUTES
// =====================================


// Display all open jobs
// router.get("/jobs", getAllJobs);
router.get(
    "/jobs",
    validateJobSearch,
    checkJobSearchValidation,
    getAllJobs
);

// Display job details
router.get("/jobs/:id", showJobDetails);


// =====================================
// JOB SEEKER ROUTES
// =====================================

// Apply for a job
// router.post(
//     "/jobs/:jobId/apply",
//     isLoggedIn,
//     authorizeRoles("jobSeeker"),
//     applyForJob
// );

router.post(
    "/jobs/:jobId/apply",
    isLoggedIn,
    authorizeRoles("jobSeeker"),
    validateJobApplication,
    checkJobApplicationValidation,
    applyForJob
);

// View candidate's applications
router.get(
    "/my-applications",
    isLoggedIn,
    authorizeRoles("jobSeeker"),
    applicationController.myApplications
);


// Withdraw a pending job application
router.post(
    "/applications/:id/withdraw",
    isLoggedIn,
    authorizeRoles("jobSeeker"),
    param("id").isMongoId().withMessage("Invalid application ID."),
    (req, res, next) => {
        const errors = validationResult(req);

        if (!errors.isEmpty()) {
            return res.status(400).render("auth/accountStatus", {
                pageTitle: "Invalid Application",
                icon: "⚠️",
                heading: "Invalid Application Request",
                message: "The application ID is invalid.",
                description: "We could not identify this application.",
                instruction: "Please return to your applications.",
                actionUrl: "/my-applications",
                actionLabel: "My Applications"
            });
        }

        next();
    },
    applicationController.withdrawApplication
);

// =====================================
// RECRUITER APPLICATION ROUTES
// =====================================

// View applications for recruiter's jobs
router.get(
    "/recruiter-applications",
    isLoggedIn,
    authorizeRoles("recruiter"),
    applicationController.recruiterApplications
);

// Download resume attached to an application
router.get(
    "/recruiter-applications/:applicationId/resume",
    isLoggedIn,
    authorizeRoles("recruiter"),
    param("applicationId")
        .isMongoId()
        .withMessage("Invalid application ID."),
    (req, res, next) => {
        const errors = validationResult(req);

        if (!errors.isEmpty()) {
            return res.status(400).render("auth/accountStatus", {
                pageTitle: "Invalid Application",
                icon: "⚠️",
                heading: "Invalid Application Request",
                message: "The application ID is invalid.",
                description: "We could not identify this application.",
                instruction: "Please return to the applications page.",
                actionUrl: "/recruiter-applications",
                actionLabel: "Back to Applications"
            });
        }

        next();
    },
    applicationController.downloadApplicationResume
);

// Accept or reject an application
// router.post(
//     "/applications/:id/status",
//     isLoggedIn,
//     authorizeRoles("recruiter"),
//     applicationController.updateApplicationStatus
// );

router.post(
    "/applications/:id/status",
    isLoggedIn,
    authorizeRoles("recruiter"),
    validateApplicationStatus,
    checkApplicationStatusValidation,
    applicationController.updateApplicationStatus
);



// Report job by job seeker
// router.post(
//     "/jobs/:id/report",
//     isLoggedIn,
//     authorizeRoles("jobSeeker"),
//     reportJob
// );


router.post(
    "/jobs/:id/report",
    isLoggedIn,
    authorizeRoles("jobSeeker"),
    validateJobReport,
    checkJobReportValidation,
    reportJob
);

module.exports = router;
