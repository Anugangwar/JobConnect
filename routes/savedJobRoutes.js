const express = require("express");
const router = express.Router();

const { param, validationResult } = require("express-validator");

const isLoggedIn = require("../middleware/isLoggedIn");
const authorizeRoles = require("../middleware/authorizeRoles");

const {
    saveJob,
    getSavedJobs,
    removeSavedJob
} = require("../controllers/savedJobController");


// Validate job ID
const validateSavedJobId = [
    param("jobId")
        .isMongoId()
        .withMessage("Invalid job ID"),

    (req, res, next) => {
        const errors = validationResult(req);

        if (!errors.isEmpty()) {
            return res.status(400).render("auth/accountStatus", {
                pageTitle: "Invalid Job",
                icon: "⚠️",
                heading: "Invalid Job Request",
                message: "The requested job ID is invalid.",
                description: "We couldn't process this request.",
                instruction: "Please return to the jobs page.",
                actionUrl: "/jobs",
                actionLabel: "Find Jobs"
            });
        }

        next();
    }
];


// Display saved jobs
router.get(
    "/saved-jobs",
    isLoggedIn,
    authorizeRoles("jobSeeker"),
    getSavedJobs
);


// Save a job
router.post(
    "/jobs/:jobId/save",
    isLoggedIn,
    authorizeRoles("jobSeeker"),
    validateSavedJobId,
    saveJob
);


// Remove a saved job
router.post(
    "/saved-jobs/:jobId/delete",
    isLoggedIn,
    authorizeRoles("jobSeeker"),
    validateSavedJobId,
    removeSavedJob
);


module.exports = router;