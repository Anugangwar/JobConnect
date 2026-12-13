
//  Import packages
const express = require("express");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const path = require("path");
const expressLayouts = require("express-ejs-layouts");
const session = require("express-session");
const {MongoStore} = require("connect-mongo");
const methodOverride = require("method-override");

const { csrfSync } = require("csrf-sync");   //CSRF protection package
const helmet = require("helmet");  //to protect application

//  Import routes
const jobRoutes = require("./routes/jobRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const profileRoutes = require("./routes/profileRoutes");
const savedJobRoutes = require("./routes/savedJobRoutes");
const companyRoutes = require("./routes/companyRoutes");
const notificationRoutes = require("./routes/notificationRoutes");

//middlewares
const resumeUpload = require("./middleware/resumeUpload");
const isLoggedIn = require("./middleware/isLoggedIn");
const authorizeRoles = require("./middleware/authorizeRoles");
const companyLogoUpload = require("./middleware/companyLogoUpload");

//models
const User = require("./models/User");
const Notification = require("./models/Notification");


//  Load environment variables
dotenv.config();

//  Initialize Express
const app = express();

//enable helmet
app.use(helmet());

// Disable Express fingerprinting
app.disable("x-powered-by");

// use it to convert put req to post
//  Body parsing middleware
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
// Method override middleware
// app.use(methodOverride("_method"));
app.use(
    methodOverride((req, res) => {
        return req.body && req.body._method;
    })
);

//  Static files
app.use(express.static(path.join(__dirname, "public")));

//  EJS configuration
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(expressLayouts);
app.set("layout", "layouts/main");


// Configure Express production proxy
if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
}


// Session configuration
const sessionOptions = {
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,

    cookie: {
        maxAge: 14 * 24 * 60 * 60 * 1000,
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax"
    }
};
// Use MongoDB sessions outside automated tests
if (process.env.NODE_ENV !== "test") {
    sessionOptions.store = MongoStore.create({
        mongoUrl: process.env.MONGO_URI,
        collectionName: "sessions",
        ttl: 14 * 24 * 60 * 60
    });
}

app.use(session(sessionOptions));



// CSRF protection configuration (This configures CSRF token generation and validation using your existing session.)
const {
    generateToken,
    csrfSynchronisedProtection
} = csrfSync({
    getTokenFromRequest: (req) => {
        return req.body?._csrf;
    }
});


// Make CSRF token available in all EJS views
app.use((req, res, next) => {
    res.locals.csrfToken = generateToken(req);
    next();
});


// Parse company logo upload before CSRF validation
app.use(
    "/recruiter/company-profile/logo/upload",
    isLoggedIn,
    authorizeRoles("recruiter"),
    companyLogoUpload.single("logo")
);

// Parse resume upload after authentication but before CSRF validation
app.use(
    "/jobseeker/resume/upload",
    isLoggedIn,
    authorizeRoles("jobSeeker"),
    resumeUpload.single("resume")
);

// Enable CSRF protection for state-changing requests
app.use(csrfSynchronisedProtection);


app.use(async (req, res, next) => {
    try {
        // Default values for guests
        res.locals.user = null;
        res.locals.unreadNotificationCount = 0;

        if (req.session.userId) {

            // Load logged-in user
            res.locals.user = await User.findById(req.session.userId);

            // Load unread notification count
            if (
                res.locals.user &&
                ["jobSeeker", "recruiter"].includes(res.locals.user.role)
            ) {
                res.locals.unreadNotificationCount =
                    await Notification.countDocuments({
                        recipient: req.session.userId,
                        isRead: false
                    });
            }
        }

        next();

    } catch (error) {
        next(error);
    }
});

app.use("/", jobRoutes);

// RBAC

app.use("/", dashboardRoutes);

//profile route
app.use("/", profileRoutes);


//If the user is logged in, user contains their ID.
// If the user is not logged in, user is null.

// app.use((req, res, next) => {
//     res.locals.user = req.session.userId || null;
//     next();
// });


//  Authentication routes
app.use("/", authRoutes);

//  Home route
app.get("/", (req, res) => {
    res.render("home", {
        title: "JobConnect - Find Your Dream Job"
    });
});

// admin route
app.use("/admin", adminRoutes);

// saved jobs
app.use("/", savedJobRoutes);

//cpmpany profile
app.use("/", companyRoutes);

//notification
app.use("/", notificationRoutes);


// //test error
// app.get("/test-server-error", (req, res, next) => {
//     const error = new Error("SECRET_INTERNAL_ERROR_TEST");
//     next(error);
// });


// Centralized error handling middleware
app.use((err, req, res, next) => {

    // Handle file upload errors
    if (err.code === "LIMIT_FILE_SIZE") {

        const isResumeUpload = req.originalUrl.includes(
            "/jobseeker/resume/upload"
        );

        return res.status(400).render("auth/accountStatus", {
            pageTitle: "File Upload Failed",
            icon: "📁",
            heading: "Unable to Upload File",
            message: isResumeUpload
                ? "Your resume exceeds the 5 MB file size limit."
                : "Your company logo exceeds the 2 MB file size limit.",
            description: "The selected file could not be uploaded.",
            instruction: isResumeUpload
                ? "Choose a PDF resume up to 5 MB."
                : "Choose a PNG, JPG, JPEG or WebP logo up to 2 MB.",
            actionUrl: isResumeUpload
                ? "/jobseeker/profile"
                : "/recruiter/company-profile",
            actionLabel: isResumeUpload
                ? "Back to Profile"
                : "Back to Company Profile"
        });
    }

    // Handle invalid file types
    if (
        err.message === "Only PDF resume files are allowed." ||
        err.message === "Only PNG, JPG, JPEG and WebP images are allowed."
    ) {
        const isResumeUpload =
            err.message === "Only PDF resume files are allowed.";

        return res.status(400).render("auth/accountStatus", {
            pageTitle: "File Upload Failed",
            icon: "📁",
            heading: "Invalid File",
            message: err.message,
            description: "The selected file could not be uploaded.",
            instruction: isResumeUpload
                ? "Choose a valid PDF file up to 5 MB."
                : "Choose a PNG, JPG, JPEG or WebP image up to 2 MB.",
            actionUrl: isResumeUpload
                ? "/jobseeker/profile"
                : "/recruiter/company-profile",
            actionLabel: isResumeUpload
                ? "Back to Profile"
                : "Back to Company Profile"
        });
    }

    // Handle CSRF errors
    if (err.code === "EBADCSRFTOKEN") {
        return res.status(403).render("auth/accountStatus", {
            pageTitle: "Invalid Request",
            icon: "🔒",
            heading: "Request Could Not Be Verified",
            message: "Your form session may have expired or the request is invalid.",
            description: "For your security, JobConnect blocked this request.",
            instruction: "Please go back, refresh the page, and try again.",
            actionUrl: "/",
            actionLabel: "Back to Home"
        });
    }

    // Log complete error on the server
    console.error(err);

    // Handle unexpected production errors
    if (process.env.NODE_ENV === "production") {
        return res.status(500).render("auth/accountStatus", {
            pageTitle: "Server Error",
            icon: "⚠️",
            heading: "Something Went Wrong",
            message: "We couldn't process your request.",
            description: "An unexpected server error occurred.",
            instruction: "Please try again later.",
            actionUrl: "/",
            actionLabel: "Back to Home"
        });
    }

    // Show detailed error during development
    const statusCode =
        Number.isInteger(err.status) &&
        err.status >= 400 &&
        err.status < 600
            ? err.status
            : 500;

    return res.status(statusCode).send(err.stack || err.message);
});


module.exports = app;
