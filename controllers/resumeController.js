
const User = require("../models/User");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const uploadDirectory = path.join(
    __dirname,
    "../uploads/resumes"
);

// Upload or replace resume
const uploadResume = async (req, res, next) => {
    let newFilePath;

    try {
        if (!req.file) {
            return res.status(400).render("auth/accountStatus", {
                pageTitle: "Resume Upload Failed",
                icon: "📄",
                heading: "No Resume Selected",
                message: "Please select a PDF resume to upload.",
                description: "Your resume was not uploaded.",
                instruction: "Choose a PDF file and try again.",
                actionUrl: "/jobseeker/profile",
                actionLabel: "Back to Profile"
            });
        }

        // Basic PDF signature validation
        if (!req.file.buffer.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
            return res.status(400).render("auth/accountStatus", {
                pageTitle: "Invalid Resume",
                icon: "📄",
                heading: "Invalid PDF File",
                message: "The selected file is not a valid PDF.",
                description: "Your resume was not uploaded.",
                instruction: "Please select a genuine PDF document.",
                actionUrl: "/jobseeker/profile",
                actionLabel: "Back to Profile"
            });
        }

        const user = await User.findById(req.session.userId);

        if (!user) {
            return res.status(404).render("auth/accountStatus", {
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

        await fs.mkdir(uploadDirectory, { recursive: true });

        const filename =
            `${user._id}-${Date.now()}-${crypto.randomBytes(8).toString("hex")}.pdf`;

        newFilePath = path.join(uploadDirectory, filename);

        // Save the new file first
        await fs.writeFile(newFilePath, req.file.buffer, {
            flag: "wx"
        });

        const oldFilename = user.resume?.filename;

        // Update MongoDB
        user.resume = {
            filename,
            originalName: path.basename(req.file.originalname),
            uploadedAt: new Date()
        };

        await user.save();

        // Remove old file only after successful database update
        if (oldFilename) {
            await fs.unlink(
                path.join(uploadDirectory, path.basename(oldFilename))
            ).catch(error => {
                if (error.code !== "ENOENT") {
                    console.error("Old resume cleanup failed:", error);
                }
            });
        }

        res.redirect("/jobseeker/profile");

    } catch (error) {
        // Remove newly saved file if the operation fails
        if (newFilePath) {
            await fs.unlink(newFilePath).catch(() => {});
        }

        next(error);
    }
};


// Delete resume
const deleteResume = async (req, res, next) => {
    try {
        const user = await User.findById(req.session.userId);

        if (!user) {
            return res.status(404).render("auth/accountStatus", {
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

        const oldFilename = user.resume?.filename;

        user.resume = {
            filename: "",
            originalName: "",
            uploadedAt: null
        };

        await user.save();

        if (oldFilename) {
            await fs.unlink(
                path.join(uploadDirectory, path.basename(oldFilename))
            ).catch(error => {
                if (error.code !== "ENOENT") {
                    console.error("Resume deletion cleanup failed:", error);
                }
            });
        }

        res.redirect("/jobseeker/profile");

    } catch (error) {
        next(error);
    }
};


// View the logged-in job seeker's resume
const viewResume = async (req, res, next) => {
    try {
        const user = await User.findById(req.session.userId);

        if (!user || !user.resume?.filename) {
            return res.status(404).render("auth/accountStatus", {
                pageTitle: "Resume Not Found",
                icon: "📄",
                heading: "Resume Not Found",
                message: "You haven't uploaded a resume yet.",
                description: "Upload your resume to view it here.",
                instruction: "Visit your profile to upload a PDF resume.",
                actionUrl: "/jobseeker/profile",
                actionLabel: "Go to Profile"
            });
        }

        const filename = path.basename(user.resume.filename);

        if (!filename.endsWith(".pdf")) {
            return res.status(400).render("auth/accountStatus", {
                pageTitle: "Invalid Resume",
                icon: "📄",
                heading: "Invalid Resume",
                message: "The stored resume file is invalid.",
                description: "Please upload your resume again.",
                instruction: "Select a valid PDF file.",
                actionUrl: "/jobseeker/profile",
                actionLabel: "Go to Profile"
            });
        }

        await fs.access(path.join(uploadDirectory, filename));

        res.sendFile(filename, {
            root: uploadDirectory,
            headers: {
                "Content-Type": "application/pdf",
                "Content-Disposition": 'inline; filename="resume.pdf"'
            }
        }, (error) => {
            if (error) {
                next(error);
            }
        });

    } catch (error) {
        if (error.code === "ENOENT") {
            return res.status(404).render("auth/accountStatus", {
                pageTitle: "Resume Not Found",
                icon: "📄",
                heading: "Resume File Not Found",
                message: "Your resume file could not be found.",
                description: "Please upload your resume again.",
                instruction: "Visit your profile to upload a new PDF.",
                actionUrl: "/jobseeker/profile",
                actionLabel: "Go to Profile"
            });
        }

        next(error);
    }
};


module.exports = {
    uploadResume,
    deleteResume,
    viewResume
};
