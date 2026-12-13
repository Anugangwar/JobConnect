
const express = require("express");
const router = express.Router();

const isLoggedIn = require("../middleware/isLoggedIn");
const authorizeRoles = require("../middleware/authorizeRoles");

const adminController  = require("../controllers/adminController");
const dashboardController = require("../controllers/dashboardController");


// Job Seeker Dashboard
router.get(
    "/jobseeker/dashboard",
    isLoggedIn,
    authorizeRoles("jobSeeker"),
    dashboardController.getJobSeekerDashboard
);

// Recruiter dashboard
router.get(
    "/recruiter/dashboard",
    isLoggedIn,
    authorizeRoles("recruiter"),
    dashboardController.getRecruiterDashboard
);

// Admin dashboard
router.get(
    "/dashboard",
    isLoggedIn,
    authorizeRoles("admin"),
    adminController.getDashboard
);

module.exports = router;
