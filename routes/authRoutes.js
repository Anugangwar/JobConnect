
const express = require("express");
const router = express.Router();

const {rateLimit} = require("express-rate-limit");

const { body, validationResult } = require("express-validator");

const {
    showRegisterForm,
    registerUser,
    showLoginForm,
    loginUser,
    logoutUser
} = require("../controllers/authController");


// protect the login route against brute-force attacks
// step-1: npm install express-rate-limit

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,

    // Allow more attempts during automated tests
    limit: process.env.NODE_ENV === "test" ? 100 : 5,

    standardHeaders: true,
    legacyHeaders: false,

    handler(req, res) {
        return res.status(429).render("auth/login", {
            title: "Login - JobConnect",
            error: "Too many login attempts. Please try again after 15 minutes."
        });
    }
});




const validateRegistration = [
    body("name")
        .trim()
        .notEmpty()
        .withMessage("Name is required.")
        .isLength({ min: 2, max: 50 })
        .withMessage("Name must be between 2 and 50 characters.")
        .escape(),

    body("email")
        .trim()
        .notEmpty()
        .withMessage("Email is required.")
        .isEmail()
        .withMessage("Enter a valid email address.")
        .normalizeEmail(),

    body("password")
        .notEmpty()
        .withMessage("Password is required.")
        .isLength({ min: 8 })
        .withMessage("Password must contain at least 8 characters."),

    body("confirmPassword")
    .notEmpty()
    .withMessage("Please confirm your password.")
    .custom((value, { req }) => {
        if (value !== req.body.password) {
            throw new Error("Passwords do not match.");
        }

        return true;
    }),

    body("role")
        .isIn(["jobSeeker", "recruiter"])
        .withMessage("Invalid account role.")
];

const checkRegistrationValidation = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).render("auth/register", {
            title: "Register - JobConnect",
            error: errors.array()[0].msg
        });
    }

    next();
};

const validateLogin = [
    body("email")
        .trim()
        .notEmpty()
        .withMessage("Email is required.")
        .isEmail()
        .withMessage("Enter a valid email address.")
        .normalizeEmail(),

    body("password")
        .notEmpty()
        .withMessage("Password is required.")
];

const checkLoginValidation = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).render("auth/login", {
            title: "Login - JobConnect",
            error: errors.array()[0].msg
        });
    }

    next();
};




// Display registration page
router.get("/register", showRegisterForm);

// Handle registration
// router.post("/register", registerUser);
router.post(
    "/register",
    validateRegistration,
    checkRegistrationValidation,
    registerUser
);

// Display login page
router.get("/login", showLoginForm);


// router.post("/login", loginUser);
router.post(
    "/login",
    loginLimiter,
    validateLogin,
    checkLoginValidation,
    loginUser
);


// logout
router.post("/logout", logoutUser);


module.exports = router;
