
const escapeRegex = (value) => {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};


const mongoose = require("mongoose");
const Job = require("../models/Job");
const Application = require("../models/Application");
const Report = require("../models/Report");
const createNotification = require("../utils/createNotification");
const User = require("../models/User");
const fs = require("fs/promises");
const path = require("path");


// Reusable styled error page
const renderAccountStatus = (res, statusCode, data) => {
    return res.status(statusCode).render("auth/accountStatus", {
        pageTitle: data.pageTitle || "Something Went Wrong",
        icon: data.icon || "⚠️",
        heading: data.heading || "Something Went Wrong",
        message: data.message || "We couldn't complete your request.",
        description: data.description || "An unexpected issue occurred.",
        instruction: data.instruction || "Please try again later.",
        actionUrl: data.actionUrl || "/",
        actionLabel: data.actionLabel || "Back to Home"
    });
};



// Display job creation form
const showCreateJobForm = (req, res) => {
    res.render("jobs/create", {
        title: "Post a Job - JobConnect",
        error: null
    });
};

// Handle job creation
const createJob = async (req, res) => {
    try {
        const {
            title,
            description,
            company,
            location,
            employmentType,
            experienceLevel,
            salaryMin,
            salaryMax,
            skills,
            applicationDeadline
        } = req.body;

        // Check required fields
        if (
            !title ||
            !description ||
            !company ||
            !location ||
            !employmentType ||
            !experienceLevel
        ) {
            return res.status(400).render("jobs/create", {
                title: "Post a Job - JobConnect",
                error: "Please fill in all required fields."
            });
        }

        // Convert salary values into numbers
        const minSalary = salaryMin ? Number(salaryMin) : undefined;
        const maxSalary = salaryMax ? Number(salaryMax) : undefined;

        // Check salary range
        if (
            (minSalary !== undefined && !Number.isFinite(minSalary)) ||
            (maxSalary !== undefined && !Number.isFinite(maxSalary)) ||
            (minSalary !== undefined && minSalary < 0) ||
            (maxSalary !== undefined && maxSalary < 0) ||
            (
                minSalary !== undefined &&
                maxSalary !== undefined &&
                maxSalary < minSalary
            )
        ) {
            return res.status(400).render("jobs/create", {
                title: "Post a Job - JobConnect",
                error: "Please enter a valid salary range."
            });
        }

        // Convert skills into an array
        const skillsArray = skills
            ? skills.split(",").map(skill => skill.trim()).filter(Boolean)
            : [];

        // Create job
        const newJob = new Job({
            title,
            description,
            company,
            location,
            employmentType,
            experienceLevel,
            salaryMin: minSalary,
            salaryMax: maxSalary,
            skills: skillsArray,
            applicationDeadline: applicationDeadline || undefined,

            // Store the logged-in recruiter's ID
            postedBy: req.session.userId
        });

        // Save job in MongoDB
        await newJob.save();

        return res.redirect("/recruiter/jobs");

    } catch (error) {
        console.error("Job creation error:", error);

        if (error.name === "ValidationError") {
            const firstError = Object.values(error.errors)[0].message;

            return res.status(400).render("jobs/create", {
                title: "Post a Job - JobConnect",
                error: firstError
            });
        }

        return res.status(500).render("jobs/create", {
            title: "Post a Job - JobConnect",
            error: "Unable to publish job. Please try again."
        });
    }
};



const getRecruiterJobs = async (req, res) => {
    try {
        const jobs = await Job.find({
            postedBy: req.session.userId
        }).sort({ createdAt: -1 });

        res.render("jobs/myJobs", {
            title: "My Jobs - JobConnect",
            jobs
        });

    } catch (error) {
        console.error("Fetch recruiter jobs error:", error);

        return renderAccountStatus(res, 500, {
            pageTitle: "Unable to Load Jobs",
            icon: "⚠️",
            heading: "Unable to Load Your Jobs",
            message: "We couldn't retrieve your posted jobs.",
            description: "A server error prevented us from loading your job listings.",
            instruction: "Please try again. If the problem continues, contact support.",
            actionUrl: "/recruiter/jobs",
            actionLabel: "Try Again"
        });
    }
};


// showEditJobForm

const showEditJobForm = async (req, res) => {
    try {
        const job = await Job.findOne({
            _id: req.params.id,
            postedBy: req.session.userId
        });

        if (!job) {
            return renderAccountStatus(res, 404, {
                pageTitle: "Job Not Found",
                icon: "🔍",
                heading: "Job Not Found",
                message: "We couldn't find this job or you don't have permission to access it.",
                description: "The job may have been removed, or it may belong to another recruiter.",
                instruction: "Please return to your posted jobs and select a job that belongs to your account.",
                actionUrl: "/recruiter/jobs",
                actionLabel: "Back to My Jobs"
            });
        }

        return res.render("jobs/edit", {
            title: "Edit Job - JobConnect",
            job,
            error: null
        });

    } catch (error) {
        console.error("Edit job form error:", error);

        return renderAccountStatus(res, 500, {
            pageTitle: "Unable to Load Job",
            icon: "⚠️",
            heading: "Unable to Load Job",
            message: "We couldn't load the job editing page.",
            description: "A server error occurred while retrieving this job.",
            instruction: "Please return to your posted jobs and try again.",
            actionUrl: "/recruiter/jobs",
            actionLabel: "Back to My Jobs"
        });
    }
};

// update job controller

const updateJob = async (req, res) => {
    try {
        const {
            title,
            company,
            description,
            location,
            employmentType,
            experienceLevel,
            salaryMin,
            salaryMax,
            skills,
            applicationDeadline
        } = req.body;

        // Convert salary values into numbers
        const minSalary = salaryMin ? Number(salaryMin) : undefined;
        const maxSalary = salaryMax ? Number(salaryMax) : undefined;

        // Validate salary values
        if (
            (minSalary !== undefined && !Number.isFinite(minSalary)) ||
            (maxSalary !== undefined && !Number.isFinite(maxSalary)) ||
            (minSalary !== undefined && minSalary < 0) ||
            (maxSalary !== undefined && maxSalary < 0) ||
            (
                minSalary !== undefined &&
                maxSalary !== undefined &&
                maxSalary < minSalary
            )
        ) {
            return renderAccountStatus(res, 400, {
                pageTitle: "Invalid Salary",
                icon: "⚠️",
                heading: "Invalid Salary Range",
                message: "Please enter a valid salary range.",
                description: "Salary values must be non-negative, and maximum salary must not be less than minimum salary.",
                instruction: "Return to the edit form and correct the salary values.",
                actionUrl: "/recruiter/jobs",
                actionLabel: "Back to My Jobs"
            });
        }

        // Convert skills into an array
        const skillsArray = skills
            ? skills.split(",").map(skill => skill.trim()).filter(Boolean)
            : [];

        const updatedJob = await Job.findOneAndUpdate(
            {
                _id: req.params.id,
                postedBy: req.session.userId
            },
            {
                title,
                company,
                description,
                location,
                employmentType,
                experienceLevel,
                salaryMin: minSalary,
                salaryMax: maxSalary,
                skills: skillsArray,
                applicationDeadline: applicationDeadline || null
            },
            {
                returnDocument: "after",
                runValidators: true
            }
        );

        if (!updatedJob) {
            return renderAccountStatus(res, 404, {
                pageTitle: "Job Not Found",
                icon: "🔍",
                heading: "Job Not Found",
                message: "We couldn't update this job.",
                description: "The job may have been removed, or it may belong to another recruiter.",
                instruction: "Please return to your posted jobs and select a job that belongs to your account.",
                actionUrl: "/recruiter/jobs",
                actionLabel: "Back to My Jobs"
            });
        }

        return res.redirect("/recruiter/jobs");

    } catch (error) {
        console.error("Update job error:", error);

        return renderAccountStatus(res, 500, {
            pageTitle: "Update Failed",
            icon: "⚠️",
            heading: "Unable to Update Job",
            message: "We couldn't save your job changes.",
            description: "A server error occurred while updating this job.",
            instruction: "Please return to your posted jobs and try again.",
            actionUrl: "/recruiter/jobs",
            actionLabel: "Back to My Jobs"
        });
    }
};



// deletejob controller

const deleteJob = async (req, res) => {
    try {
        const deletedJob = await Job.findOneAndDelete({
            _id: req.params.id,
            postedBy: req.session.userId
        });

        if (!deletedJob) {
            return renderAccountStatus(res, 404, {
                pageTitle: "Job Not Found",
                icon: "🔍",
                heading: "Job Not Found",
                message: "We couldn't delete this job.",
                description: "The job may have already been removed, or it may belong to another recruiter.",
                instruction: "Please return to your posted jobs and check your job listings.",
                actionUrl: "/recruiter/jobs",
                actionLabel: "Back to My Jobs"
            });
        }

        return res.redirect("/recruiter/jobs");

    } catch (error) {
        console.error("Delete job error:", error);

        return renderAccountStatus(res, 500, {
            pageTitle: "Delete Failed",
            icon: "⚠️",
            heading: "Unable to Delete Job",
            message: "We couldn't delete this job.",
            description: "A server error occurred while deleting your job listing.",
            instruction: "Please return to your posted jobs and try again.",
            actionUrl: "/recruiter/jobs",
            actionLabel: "Back to My Jobs"
        });
    }
};


// open job listings

const getAllJobs = async (req, res) => {
    try {
        const search = req.query.search || "";

        const filter = {
            status: "open"
        };

        if (search) {
            filter.title = {
                $regex: escapeRegex(search),
                $options: "i"
            };
        }

        const location = req.query.location || "";

        if (location) {
            filter.location = {
                $regex: escapeRegex(location),
                $options: "i"
            };
        }

        const employmentType = req.query.employmentType || "";

        if (employmentType) {
            filter.employmentType = {
                $regex: escapeRegex(employmentType),
                $options: "i"
            };
        }

        // Pagination
        const page = Number(req.query.page) || 1;
        const limit = 3;
        const skip = (page - 1) * limit;

        const totalJobs = await Job.countDocuments(filter);
        const totalPages = Math.ceil(totalJobs / limit);

        const jobs = await Job.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit);

        return res.render("jobs/index", {
            title: "Find Jobs - JobConnect",
            jobs,
            search,
            location,
            employmentType,
            page,
            totalPages
        });

    } catch (error) {
        console.error("Fetch jobs error:", error);

        return renderAccountStatus(res, 500, {
            pageTitle: "Unable to Load Jobs",
            icon: "⚠️",
            heading: "Unable to Load Jobs",
            message: "We couldn't retrieve the available job listings.",
            description: "A server error prevented us from loading the jobs.",
            instruction: "Please return to the jobs page and try again.",
            actionUrl: "/jobs",
            actionLabel: "Try Again"
        });
    }
};



// Job details
const showJobDetails = async (req, res) => {
    try {
        // Check whether the ID is a valid MongoDB ObjectId
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return renderAccountStatus(res, 404, {
                pageTitle: "Job Not Found",
                icon: "🔍",
                heading: "Job Not Found",
                message: "This job is unavailable.",
                description: "The job ID is invalid or the job may have been removed.",
                instruction: "Explore other available opportunities on JobConnect.",
                actionUrl: "/jobs",
                actionLabel: "Browse Jobs"
            });
        }

        const job = await Job.findOne({
            _id: req.params.id,
            status: "open"
        });

        if (!job) {
            return renderAccountStatus(res, 404, {
                pageTitle: "Job Not Found",
                icon: "🔍",
                heading: "Job Not Found",
                message: "This job is unavailable.",
                description: "The job may have been removed or is no longer accepting applications.",
                instruction: "Explore other available opportunities on JobConnect.",
                actionUrl: "/jobs",
                actionLabel: "Browse Jobs"
            });
        }

        return res.render("jobs/show", {
            title: "Job Details - JobConnect",
            job
        });

    } catch (error) {
        console.error("Job details error:", error);

        return renderAccountStatus(res, 500, {
            pageTitle: "Unable to Load Job",
            icon: "⚠️",
            heading: "Unable to Load Job Details",
            message: "We couldn't retrieve this job's details.",
            description: "A server error occurred while loading the job information.",
            instruction: "Please browse other jobs or try again later.",
            actionUrl: "/jobs",
            actionLabel: "Browse Jobs"
        });
    }
};

// applicants- apply for a job

const applyForJob = async (req, res) => {
    try {
        // Check whether job exists and is open
        const job = await Job.findOne({
            _id: req.params.jobId,
            status: "open"
        });

        if (!job) {
            return renderAccountStatus(res, 404, {
                pageTitle: "Job Unavailable",
                icon: "🔍",
                heading: "Job Unavailable",
                message: "You cannot apply for this job.",
                description: "The job may have been removed or is no longer accepting applications.",
                instruction: "Browse other available opportunities on JobConnect.",
                actionUrl: "/jobs",
                actionLabel: "Browse Jobs"
            });
        }

        // Check whether application deadline has passed

if (job.applicationDeadline) {

    const deadline = new Date(job.applicationDeadline);

    // Allow applications until the end of the deadline date
    deadline.setHours(23, 59, 59, 999);

    if (new Date() > deadline) {
        return renderAccountStatus(res, 400, {
            pageTitle: "Application Deadline Passed",
            icon: "⏰",
            heading: "Application Deadline Passed",
            message: "This job is no longer accepting applications.",
            description: "The application deadline for this position has expired.",
            instruction: "Explore other available opportunities on JobConnect.",
            actionUrl: "/jobs",
            actionLabel: "Browse Other Jobs"
        });
    }
}

        // Check duplicate application
        const existingApplication = await Application.findOne({
            applicant: req.session.userId,
            job: req.params.jobId
        });

        if (existingApplication) {
            return renderAccountStatus(res, 409, {
                pageTitle: "Already Applied",
                icon: "📋",
                heading: "Already Applied",
                message: "You have already applied for this job.",
                description: "Our records show that you have previously submitted an application for this position.",
                instruction: "You can check the status of your application in your account.",
                actionUrl: "/my-applications",
                actionLabel: "My Applications"
            });
        }

        // Find job seeker
        const user = await User.findById(req.session.userId);

        if (!user) {
            return renderAccountStatus(res, 404, {
                pageTitle: "Account Not Found",
                icon: "👤",
                heading: "Account Not Found",
                message: "We couldn't find your account.",
                description: "Your account may no longer exist.",
                instruction: "Please log in again.",
                actionUrl: "/login",
                actionLabel: "Login"
            });
        }

        // Check whether resume is uploaded
        if (!user.resume?.filename) {
            return renderAccountStatus(res, 400, {
                pageTitle: "Resume Required",
                icon: "📄",
                heading: "Upload Your Resume First",
                message: "You need to upload a resume before applying.",
                description: "Your resume will be attached to your job application.",
                instruction: "Visit your profile and upload a PDF resume.",
                actionUrl: "/jobseeker/profile",
                actionLabel: "Upload Resume"
            });
        }

        // Safely get the stored filename
        const filename = path.basename(user.resume.filename);

        if (!filename.endsWith(".pdf")) {
            return renderAccountStatus(res, 400, {
                pageTitle: "Invalid Resume",
                icon: "📄",
                heading: "Invalid Resume",
                message: "Your stored resume is not a valid PDF file.",
                description: "Please upload your resume again.",
                instruction: "Choose a valid PDF document.",
                actionUrl: "/jobseeker/profile",
                actionLabel: "Upload Resume"
            });
        }

        // Read the existing PDF
        const resumePath = path.join(
            __dirname,
            "../uploads/resumes",
            filename
        );

        const resumeData = await fs.readFile(resumePath);

        // Validate PDF signature
        if (!resumeData.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
            return renderAccountStatus(res, 400, {
                pageTitle: "Invalid Resume",
                icon: "📄",
                heading: "Invalid Resume File",
                message: "Your stored resume could not be validated.",
                description: "Please upload a valid PDF resume again.",
                instruction: "Visit your profile to replace your resume.",
                actionUrl: "/jobseeker/profile",
                actionLabel: "Upload Resume"
            });
        }

        // Create application with resume snapshot
        const application = new Application({
            applicant: user._id,
            job: job._id,

            resume: {
                filename: filename,
                originalName: path.basename(user.resume.originalName),
                contentType: "application/pdf",
                data: resumeData
            }
        });

        await application.save();

        // Create notifications without affecting application success
        await Promise.allSettled([
            createNotification({
                recipient: job.postedBy,
                message: `A new application has been received for ${job.title}.`,
                type: "new_application",
                link: "/recruiter-applications"
            }),

            createNotification({
                recipient: req.session.userId,
                message: `Your application for ${job.title} was submitted successfully.`,
                type: "application_submitted",
                link: "/my-applications"
            })
        ]);

        return res.status(200).render("auth/accountStatus", {
            pageTitle: "Application Submitted",
            icon: "🎉",
            heading: "Application Submitted Successfully!",
            message: "Your job application has been submitted.",
            description: `Your application for ${job.title} has been sent successfully to the recruiter.`,
            instruction: "You can track your application status from your My Applications page.",
            actionUrl: "/my-applications",
            actionLabel: "View My Applications"
        });

    } catch (error) {
        console.error("Apply for job error:", error);

        if (error.code === "ENOENT") {
            return renderAccountStatus(res, 404, {
                pageTitle: "Resume Not Found",
                icon: "📄",
                heading: "Resume File Not Found",
                message: "Your uploaded resume file could not be found.",
                description: "Please upload your resume again.",
                instruction: "Visit your profile and upload a new PDF resume.",
                actionUrl: "/jobseeker/profile",
                actionLabel: "Upload Resume"
            });
        }

        return renderAccountStatus(res, 500, {
            pageTitle: "Application Failed",
            icon: "⚠️",
            heading: "Unable to Submit Application",
            message: "Something went wrong while submitting your application.",
            description: "A server error prevented us from completing your request.",
            instruction: "Please try applying again later.",
            actionUrl: "/jobs",
            actionLabel: "Browse Jobs"
        });
    }
};

// report job

const reportJob = async (req, res) => {
    try {
        const { reason } = req.body;

        // Validate report reason
        if (!reason || !reason.trim()) {
            return renderAccountStatus(res, 400, {
                pageTitle: "Report Reason Required",
                icon: "📝",
                heading: "Report Reason Required",
                message: "Please provide a reason for reporting this job.",
                description: "A report must include a reason so the administrator can review it.",
                instruction: "Return to the jobs page and submit your report with a valid reason.",
                actionUrl: "/jobs",
                actionLabel: "Back to Jobs"
            });
        }

        // Check whether job exists and is open
        const job = await Job.findOne({
            _id: req.params.id,
            status: "open"
        });

        if (!job) {
            return renderAccountStatus(res, 404, {
                pageTitle: "Job Not Found",
                icon: "🔍",
                heading: "Job Not Found",
                message: "You cannot report this job.",
                description: "The job may have been removed or is no longer available.",
                instruction: "Browse other available jobs on JobConnect.",
                actionUrl: "/jobs",
                actionLabel: "Browse Jobs"
            });
        }

        // Create report
        await Report.create({
            job: job._id,
            reportedBy: req.session.userId,
            reason: reason.trim()
        });

       return res.status(200).render("auth/accountStatus", {
    pageTitle: "Job Report Submitted",
    icon: "🚩",
    heading: "Job Report Submitted Successfully!",
    message: "Thank you for helping us maintain a safe job portal.",
    description: "Your report has been submitted successfully and will be reviewed by our administration team.",
    instruction: "You can continue exploring available job opportunities.",
    actionUrl: "/jobs",
    actionLabel: "Explore Jobs"
});

    } catch (error) {
        // Handle duplicate report
        if (error.code === 11000) {
            return renderAccountStatus(res, 409, {
                pageTitle: "Already Reported",
                icon: "📋",
                heading: "Already Reported",
                message: "You have already reported this job.",
                description: "Our records show that you have previously submitted a report for this job.",
                instruction: "You can browse other jobs on JobConnect.",
                actionUrl: "/jobs",
                actionLabel: "Browse Jobs"
            });
        }

        console.error("Report job error:", error);

        return renderAccountStatus(res, 500, {
            pageTitle: "Report Failed",
            icon: "⚠️",
            heading: "Unable to Submit Report",
            message: "Something went wrong while submitting your report.",
            description: "A server error prevented us from completing your request.",
            instruction: "Please try again later.",
            actionUrl: "/jobs",
            actionLabel: "Browse Jobs"
        });
    }
};

module.exports = {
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
};
