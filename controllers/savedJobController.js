const User = require("../models/User");
const Job = require("../models/Job");

// Save a job
const saveJob = async (req, res, next) => {
    try {
        const { jobId } = req.params;

        const job = await Job.findOne({
            _id: jobId,
            status: "open"
        });

        if (!job) {
            return res.status(404).render("auth/accountStatus", {
                pageTitle: "Job Not Found",
                icon: "💼",
                heading: "Job Not Available",
                message: "This job is no longer available.",
                description: "Only open jobs can be saved.",
                instruction: "Explore other available opportunities.",
                actionUrl: "/jobs",
                actionLabel: "Find Jobs"
            });
        }

        const user = await User.findById(req.session.userId);

        if (!user) {
            return res.redirect("/login");
        }

        const alreadySaved = user.savedJobs.some(
            savedJob => savedJob.toString() === jobId
        );

        if (alreadySaved) {
            return res.redirect("/saved-jobs");
        }

        user.savedJobs.push(job._id);

        await user.save();

        res.redirect("/saved-jobs");

    } catch (error) {
        next(error);
    }
};


// Display saved jobs
const getSavedJobs = async (req, res, next) => {
    try {
        const user = await User.findById(req.session.userId)
            .populate({
                path: "savedJobs",
                select: "title company location employmentType status postedBy"
            });

        if (!user) {
            return res.redirect("/login");
        }

        res.render("jobseeker/savedJobs", {
            savedJobs: user.savedJobs
        });

    } catch (error) {
        next(error);
    }
};


// Remove a saved job
const removeSavedJob = async (req, res, next) => {
    try {
        const { jobId } = req.params;

        const user = await User.findById(req.session.userId);

        if (!user) {
            return res.redirect("/login");
        }

        user.savedJobs = user.savedJobs.filter(
            savedJob => savedJob.toString() !== jobId
        );

        await user.save();

        res.redirect("/saved-jobs");

    } catch (error) {
        next(error);
    }
};


module.exports = {
    saveJob,
    getSavedJobs,
    removeSavedJob
};