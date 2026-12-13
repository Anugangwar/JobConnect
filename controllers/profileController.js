
const User = require("../models/User");

// Display job seeker profile
const showProfile = async (req, res, next) => {
    try {
        const user = await User.findById(req.session.userId);

        if (!user) {
            return res.status(404).render("auth/accountStatus", {
                pageTitle: "User Not Found",
                icon: "👤",
                heading: "Account Not Found",
                message: "We couldn't find your account.",
                description: "Your account may no longer exist.",
                instruction: "Please log in again.",
                actionUrl: "/login",
                actionLabel: "Login"
            });
        }

        res.render("jobseeker/profile", {
            title: "My Profile - JobConnect",
            user,
            error: null,
            success: null
        });

    } catch (error) {
        next(error);
    }
};


// Update job seeker profile
const updateProfile = async (req, res, next) => {
    try {
        const { phone, location, skills, education, experience, about } = req.body;

        const user = await User.findById(req.session.userId);

        if (!user) {
            return res.status(404).render("auth/accountStatus", {
                pageTitle: "User Not Found",
                icon: "👤",
                heading: "Account Not Found",
                message: "We couldn't find your account.",
                description: "Your account may no longer exist.",
                instruction: "Please log in again.",
                actionUrl: "/login",
                actionLabel: "Login"
            });
        }

        user.profile.phone = phone || "";
        user.profile.location = location || "";

        user.profile.skills = skills
            ? skills.split(",").map(skill => skill.trim()).filter(Boolean)
            : [];

        user.profile.education = education || "";
        user.profile.experience = experience || "";
        user.profile.about = about || "";

        await user.save();

        res.render("jobseeker/profile", {
            title: "My Profile - JobConnect",
            user,
            error: null,
            success: "Your profile has been updated successfully!"
        });

    } catch (error) {
        next(error);
    }
};


module.exports = {
    showProfile,
    updateProfile
};
