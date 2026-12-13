
const User = require("../models/User");
const bcrypt = require("bcryptjs");

// Display registration page
const showRegisterForm = (req, res) => {
    res.render("auth/register", {
        title: "Register - JobConnect",
        error: null
    });
};


// Display login page
const showLoginForm = (req, res) => {
    res.render("auth/login", {
        title: "Login - JobConnect",
        error: null
    });
};


// Handle registration form submission
const registerUser = async (req, res) => {
    try {
        const { name, email, password, confirmPassword, role } = req.body;

        // 1. Check required fields
        if (!name || !email || !password || !confirmPassword) {
            return res.status(400).render("auth/register", {
                title: "Register - JobConnect",
                error: "All fields are required."
            });
        }

        if (!["jobSeeker", "recruiter"].includes(role)) {
           return res.status(400).render("auth/register", {
             title: "Register - JobConnect",
             error: "Please select a valid role."
           });
        }

        // 2. Check password confirmation
        if (password !== confirmPassword) {
            return res.status(400).render("auth/register", {
                title: "Register - JobConnect",
                error: "Passwords do not match."
            });
        }

        // 3. Check if email already exists
        const existingUser = await User.findOne({
            email: email.trim().toLowerCase()
        });

        if (existingUser) {
            return res.status(409).render("auth/register", {
                title: "Register - JobConnect",
                error: "An account with this email already exists."
            });
        }

        // 4. Hash password
        const hashedPassword = await bcrypt.hash(password, 12);

        // 5. Create user
        const newUser = new User({
           name,
           email,
           password: hashedPassword,
           role,
           isApproved: role === "jobSeeker",
           approvalStatus: role === "jobSeeker" ? "approved" : "pending"
       });

        // 6. Save user in MongoDB
        await newUser.save();

        // 7. Redirect after successful registration
        return res.redirect("/login");

    } catch (error) {
        console.error("Registration error:", error);

        // Handle duplicate email database error
        if (error.code === 11000) {
            return res.status(409).render("auth/register", {
                title: "Register - JobConnect",
                error: "An account with this email already exists."
            });
        }

        // Handle Mongoose validation errors
        if (error.name === "ValidationError") {
            const firstError = Object.values(error.errors)[0].message;

            return res.status(400).render("auth/register", {
                title: "Register - JobConnect",
                error: firstError
            });
        }

        return res.status(500).render("auth/register", {
            title: "Register - JobConnect",
            error: "Something went wrong. Please try again."
        });
    }
};




const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body;

        // 1. Check required fields
        if (!email || !password) {
            return res.status(400).render("auth/login", {
                title: "Login - JobConnect",
                error: "Please enter email and password."
            });
        }

        // 2. Find user and include password hash
        const user = await User.findOne({
            email: email.trim().toLowerCase()
        }).select("+password");

        // 3. Check whether user exists
        if (!user) {
            return res.status(401).render("auth/login", {
                title: "Login - JobConnect",
                error: "Invalid email or password."
            });
        }

        // 4. Compare entered password with stored hash
        const isMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!isMatch) {
            return res.status(401).render("auth/login", {
                title: "Login - JobConnect",
                error: "Invalid email or password."
            });
        }

        // 5. Regenerate session ID after successful authentication
        req.session.regenerate((error) => {

            if (error) {
                console.error("Session regeneration error:", error);

                return res.status(500).render("auth/login", {
                    title: "Login - JobConnect",
                    error: "Unable to complete login. Please try again."
                });
            }

            // 6. Store authenticated user information
            req.session.userId = user._id;
            req.session.userRole = user.role;

            // 7. Save the new session
            req.session.save((error) => {

                if (error) {
                    console.error("Session save error:", error);

                    return res.status(500).render("auth/login", {
                        title: "Login - JobConnect",
                        error: "Unable to complete login. Please try again."
                    });
                }

                // 8. Redirect after successful login
                return res.redirect("/");
            });
        });

    } catch (error) {
        console.error("Login error:", error);

        return res.status(500).render("auth/login", {
            title: "Login - JobConnect",
            error: "Something went wrong. Please try again."
        });
    }
};

// logout controller

const logoutUser = (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            console.error("Logout error:", error);
            return res.status(500).send("Unable to logout.");
        }

        res.clearCookie("connect.sid");
        return res.redirect("/login");
    });
};


module.exports = {
    showRegisterForm,
    registerUser,
    showLoginForm,
    loginUser,
    logoutUser
};
