const Application = require("../models/Application");
const createNotification = require("../utils/createNotification");
const path = require("path");
const Job = require("../models/Job");


const myApplications = async (req, res) => {
    try{

        const applications = await Application.find(
            {
                applicant: req.session.userId
            }

        ).populate("job");

        res.render("applications/index.ejs", {
            applications
    });
    }catch (err) {
        console.log(err);
        res.send("Something went wrong");
    }
};


// controller for recruiter application management
const recruiterApplications = async (req, res, next) => {
    try {
        // Find jobs posted by the logged-in recruiter
        const recruiterJobs = await Job.find({
            postedBy: req.session.userId
        }).select("_id");

        const jobIds = recruiterJobs.map(job => job._id);

        // Find applications for those jobs
        const applications = await Application.find({
            job: { $in: jobIds }
        })
            .select("-resume.data")
            .populate("job")
            .populate("applicant")
            .sort({ createdAt: -1 });

        res.render("applications/recruiter.ejs", {
            applications
        });

    } catch (error) {
        next(error);
    }
};

//update application status accept or reject for job applicants
const updateApplicationStatus = async (req, res, next) => {
    try {
        const application = await Application.findById(req.params.id)
            .populate("job");

        // Application not found
        if (!application || !application.job) {
            return res.status(404).render("auth/accountStatus", {
                pageTitle: "Application Not Found",
                icon: "📄",
                heading: "Application Not Found",
                message: "We couldn't find this application.",
                description: "The application or its associated job may no longer exist.",
                instruction: "Return to your applications dashboard.",
                actionUrl: "/recruiter-applications",
                actionLabel: "View Applications"
            });
        }

        // Verify recruiter owns this job
        if (
            application.job.postedBy.toString() !== req.session.userId
        ) {
            return res.status(403).render("auth/accountStatus", {
                pageTitle: "Access Denied",
                icon: "🔒",
                heading: "Access Denied",
                message: "You are not authorized to update this application.",
                description: "You can only manage applications submitted to your own jobs.",
                instruction: "Return to your recruiter dashboard.",
                actionUrl: "/recruiter/dashboard",
                actionLabel: "Go to Dashboard"
            });
        }

        const { status } = req.body;

        // Validate status
        if (!["accepted", "rejected"].includes(status)) {
            return res.status(400).render("auth/accountStatus", {
                pageTitle: "Invalid Application Status",
                icon: "⚠️",
                heading: "Invalid Status",
                message: "The requested application status is invalid.",
                description: "Please select either Accepted or Rejected.",
                instruction: "Return to your applications and try again.",
                actionUrl: "/recruiter-applications",
                actionLabel: "View Applications"
            });
        }

        // Remember previous status
        const previousStatus = application.status;

        application.status = status;

        await application.save();

        // Notify applicant only when status actually changes
        if (previousStatus !== status) {
            const message = status === "accepted"
                ? `Congratulations! Your application for ${application.job.title} has been accepted.`
                : `Your application for ${application.job.title} has been rejected.`;

            await Promise.allSettled([
                createNotification({
                    recipient: application.applicant,
                    message,
                    type: status === "accepted"
                        ? "application_accepted"
                        : "application_rejected",
                    link: "/my-applications"
                })
            ]);
        }

        // Styled success response
        return res.status(200).render("auth/accountStatus", {
            pageTitle: "Application Updated",
            icon: status === "accepted" ? "✅" : "📋",
            heading: "Application Status Updated!",
            message: `The application has been ${status} successfully.`,
            description: `You have successfully updated the application for ${application.job.title}.`,
            instruction: "You can continue managing your applicants.",
            actionUrl: "/recruiter-applications",
            actionLabel: "View Applications"
        });

    } catch (error) {
        next(error);
    }
};



//download resume of applicants
const downloadApplicationResume = async (req, res, next) => {
    try {
        // Find the application and populate its job
        const application = await Application.findById(req.params.applicationId)
            .select("+resume.data")
            .populate("job");

        if (!application || !application.job) {
            return res.status(404).render("auth/accountStatus", {
                pageTitle: "Application Not Found",
                icon: "📄",
                heading: "Application Not Found",
                message: "The requested application could not be found.",
                description: "It may have been removed.",
                instruction: "Return to your applications.",
                actionUrl: "/recruiter-applications",
                actionLabel: "Back to Applications"
            });
        }

        // Verify recruiter owns the job
        if (
            application.job.postedBy.toString() !==
            req.session.userId
        ) {
            return res.status(403).render("auth/accountStatus", {
                pageTitle: "Access Denied",
                icon: "🔒",
                heading: "Access Denied",
                message: "You cannot access this application resume.",
                description: "This application belongs to another recruiter.",
                instruction: "Return to your applications.",
                actionUrl: "/recruiter-applications",
                actionLabel: "Back to Applications"
            });
        }

        // Check resume availability
        if (
            !application.resume ||
            !application.resume.data ||
            !application.resume.filename
        ) {
            return res.status(404).render("auth/accountStatus", {
                pageTitle: "Resume Not Found",
                icon: "📄",
                heading: "Resume Not Available",
                message: "No resume was attached to this application.",
                description: "The applicant may have applied before resume submission was implemented.",
                instruction: "Contact the applicant if you need their resume.",
                actionUrl: "/recruiter-applications",
                actionLabel: "Back to Applications"
            });
        }

        // Validate PDF signature
        if (
            !application.resume.data
                .subarray(0, 5)
                .equals(Buffer.from("%PDF-"))
        ) {
            return res.status(400).render("auth/accountStatus", {
                pageTitle: "Invalid Resume",
                icon: "📄",
                heading: "Invalid Resume File",
                message: "The attached file is not a valid PDF.",
                description: "The resume could not be downloaded.",
                instruction: "Contact the applicant if necessary.",
                actionUrl: "/recruiter-applications",
                actionLabel: "Back to Applications"
            });
        }

        const safeFilename = path.basename(
            application.resume.originalName || "resume.pdf"
        ).replace(/[^a-zA-Z0-9._-]/g, "_");

        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
            "Content-Disposition",
            `attachment; filename="${safeFilename}"`
        );

        return res.send(application.resume.data);

    } catch (error) {
        next(error);
    }
};

// withdrawal application by jobseeker

const withdrawApplication = async (req, res, next) => {
    try {
        const application = await Application.findOne({
            _id: req.params.id,
            applicant: req.session.userId
        }).populate("job");

        if (!application) {
            return res.status(404).render("auth/accountStatus", {
                pageTitle: "Application Not Found",
                icon: "🔍",
                heading: "Application Not Found",
                message: "We couldn't find this application.",
                description: "This application may have been removed or may not belong to your account.",
                instruction: "Please return to your applications.",
                actionUrl: "/my-applications",
                actionLabel: "My Applications"
            });
        }

        if (application.status !== "pending") {
            return res.status(400).render("auth/accountStatus", {
                pageTitle: "Cannot Withdraw Application",
                icon: "⚠️",
                heading: "Application Cannot Be Withdrawn",
                message: "Only pending applications can be withdrawn.",
                description: "Accepted, rejected, or already withdrawn applications cannot be withdrawn.",
                instruction: "Return to your applications to review their current status.",
                actionUrl: "/my-applications",
                actionLabel: "My Applications"
            });
        }

       const updateResult = await Application.updateOne(
    {
        _id: application._id,
        applicant: req.session.userId,
        status: "pending"
    },
    {
        $set: {
            status: "withdrawn"
        }
    },
    {
        runValidators: false
    }
);

if (updateResult.modifiedCount === 0) {
    return res.status(400).render("auth/accountStatus", {
        pageTitle: "Withdrawal Failed",
        icon: "⚠️",
        heading: "Application Cannot Be Withdrawn",
        message: "This application is no longer pending.",
        description: "Its status may have changed. Please refresh your applications.",
        instruction: "Return to your applications to check the latest status.",
        actionUrl: "/my-applications",
        actionLabel: "My Applications"
    });
}

// Notify the recruiter
if (application.job && application.job.postedBy) {
    await Promise.allSettled([
        createNotification({
            recipient: application.job.postedBy,
            message: `A candidate has withdrawn their application for ${application.job.title}.`,
            type: "application_withdrawn",
            link: "/recruiter-applications"
        })
    ]);
}

        return res.status(200).render("auth/accountStatus", {
            pageTitle: "Application Withdrawn",
            icon: "✅",
            heading: "Application Withdrawn Successfully",
            message: "Your application has been withdrawn.",
            description: "The recruiter will no longer see it as a pending application.",
            instruction: "You can continue exploring other job opportunities.",
            actionUrl: "/my-applications",
            actionLabel: "My Applications"
        });

    } catch (error) {
        next(error);
    }
};


module.exports = {
    myApplications,
    recruiterApplications,
    updateApplicationStatus,
    downloadApplicationResume,
    withdrawApplication

}
