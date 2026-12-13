
const express = require("express");
const router = express.Router();

const isLoggedIn = require("../middleware/isLoggedIn");
const authorizeRoles = require("../middleware/authorizeRoles");
const resumeUpload = require("../middleware/resumeUpload");

const {
    showProfile,
    updateProfile
} = require("../controllers/profileController");

const { uploadResume, deleteResume, viewResume } =  require("../controllers/resumeController");

const { body, validationResult } = require("express-validator");


// Profile update validation
const validateProfile = [
    body("phone")
        .trim()
        .isLength({ max: 20 })
        .withMessage("Phone number cannot exceed 20 characters.")
        .matches(/^[0-9+\-\s()]*$/)
        .withMessage("Please enter a valid phone number."),

    body("location")
        .trim()
        .isLength({ max: 100 })
        .withMessage("Location cannot exceed 100 characters.")
        .escape(),

    body("skills")
        .trim()
        .isLength({ max: 500 })
        .withMessage("Skills cannot exceed 500 characters.")
        .escape(),

    body("education")
        .trim()
        .isLength({ max: 150 })
        .withMessage("Education cannot exceed 150 characters.")
        .escape(),

    body("experience")
        .trim()
        .isLength({ max: 100 })
        .withMessage("Experience cannot exceed 100 characters.")
        .escape(),

    body("about")
        .trim()
        .isLength({ max: 1000 })
        .withMessage("About section cannot exceed 1000 characters.")
        .escape()
];


// Check profile validation errors
const checkProfileValidation = async (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        try {
            const User = require("../models/User");
            const user = await User.findById(req.session.userId);

            return res.status(400).render("jobseeker/profile", {
                title: "My Profile - JobConnect",
                user,
                error: errors.array()[0].msg,
                success: null
            });

        } catch (error) {
            return next(error);
        }
    }

    next();
};


// Display profile
router.get(
    "/jobseeker/profile",
    isLoggedIn,
    authorizeRoles("jobSeeker"),
    showProfile
);


// Update profile
router.post(
    "/jobseeker/profile",
    isLoggedIn,
    authorizeRoles("jobSeeker"),
    validateProfile,
    checkProfileValidation,
    updateProfile
);


// Upload or replace resume
router.post(
    "/jobseeker/resume/upload",
    isLoggedIn,
    authorizeRoles("jobSeeker"),
    uploadResume
);



// Delete resume
router.post(
    "/jobseeker/resume/delete",
    isLoggedIn,
    authorizeRoles("jobSeeker"),
    deleteResume
);

// view resume
router.get(
    "/jobseeker/resume/view",
    isLoggedIn,
    authorizeRoles("jobSeeker"),
    viewResume
);


module.exports = router;
