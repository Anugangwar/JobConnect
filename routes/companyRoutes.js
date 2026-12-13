const express = require("express");
const router = express.Router();


const {
    body,
    validationResult
} = require("express-validator");

const User = require("../models/User");

const isLoggedIn = require("../middleware/isLoggedIn");
const authorizeRoles = require("../middleware/authorizeRoles");
const companyLogoUpload = require("../middleware/companyLogoUpload");


const {
    showCompanyProfile,
    updateCompanyProfile,
    uploadCompanyLogo,
    deleteCompanyLogo,
    viewCompanyLogo
} = require("../controllers/companyController");


// Company profile validation
const validateCompanyProfile = [
    body("name")
        .trim()
        .notEmpty()
        .withMessage("Company name is required.")
        .isLength({ min: 2, max: 100 })
        .withMessage("Company name must be between 2 and 100 characters."),

    body("website")
        .trim()
        .optional({ checkFalsy: true })
        .isURL({ require_protocol: true })
        .withMessage("Please enter a valid website URL including https://."),

    body("industry")
        .trim()
        .optional({ checkFalsy: true })
        .isLength({ max: 100 })
        .withMessage("Industry cannot exceed 100 characters."),

    body("location")
        .trim()
        .optional({ checkFalsy: true })
        .isLength({ max: 100 })
        .withMessage("Company location cannot exceed 100 characters."),

    body("description")
        .trim()
        .optional({ checkFalsy: true })
        .isLength({ max: 2000 })
        .withMessage("Company description cannot exceed 2000 characters.")
];


// Check validation errors
const checkCompanyValidation = async (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        const user = await User.findById(req.session.userId);

        return res.status(400).render("recruiter/companyProfile", {
            company: {
                ...req.body,
                logo: user?.company?.logo || {}
            },
            errors: errors.array(),
            success: null
        });
    }

    next();
};


// Display company profile
router.get(
    "/recruiter/company-profile",
    isLoggedIn,
    authorizeRoles("recruiter"),
    showCompanyProfile
);


// Update company profile
router.post(
    "/recruiter/company-profile",
    isLoggedIn,
    authorizeRoles("recruiter"),
    validateCompanyProfile,
    checkCompanyValidation,
    updateCompanyProfile
);

// Upload or replace company logo
router.post(
    "/recruiter/company-profile/logo/upload",
    isLoggedIn,
    authorizeRoles("recruiter"),
    uploadCompanyLogo
);


// Delete company logo
router.post(
    "/recruiter/company-profile/logo/delete",
    isLoggedIn,
    authorizeRoles("recruiter"),
    deleteCompanyLogo
);


// View company logo
router.get(
    "/recruiter/company-profile/logo/view",
    isLoggedIn,
    authorizeRoles("recruiter"),
    viewCompanyLogo
);

module.exports = router;