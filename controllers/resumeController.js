
const User = require("../models/User");
const crypto = require("crypto");
const path = require("path");

const {
    getSupabase,
    getBucketName
} = require("../config/supabase");

const RESUME_FOLDER = "resumes";
const SIGNED_URL_EXPIRY = 60;

// Check whether a stored path belongs to this user's resume folder
const isUserResumePath = (filename, userId) => {
    return (
        typeof filename === "string" &&
        filename.startsWith(`${RESUME_FOLDER}/${userId}/`) &&
        filename.endsWith(".pdf")
    );
};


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
        if (
            !req.file.buffer ||
            !req.file.buffer.subarray(0, 5).equals(Buffer.from("%PDF-"))
        ) {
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

        const supabase = getSupabase();
        const bucketName = getBucketName();

        // Generate a unique and unpredictable storage path
        const filename =
            `${RESUME_FOLDER}/${user._id}/${crypto.randomUUID()}.pdf`;

        newFilePath = filename;

        // Upload the new resume to Supabase
        const { error: uploadError } = await supabase
            .storage
            .from(bucketName)
            .upload(filename, req.file.buffer, {
                contentType: "application/pdf",
                upsert: false
            });

        if (uploadError) {
            throw uploadError;
        }

        const oldFilename = user.resume?.filename;

        // Update MongoDB only after successful upload
        user.resume = {
            filename,
            originalName: path.basename(req.file.originalname),
            uploadedAt: new Date()
        };

        await user.save();

        // Delete old Supabase file after successful database update
        if (isUserResumePath(oldFilename, user._id.toString())) {
            const { error: deleteError } = await supabase
                .storage
                .from(bucketName)
                .remove([oldFilename]);

            if (deleteError) {
                console.error("Old resume cleanup failed:", deleteError);
            }
        }

        res.redirect("/jobseeker/profile");

    } catch (error) {
        // Remove newly uploaded file if database update or another step fails
        if (newFilePath) {
            try {
                const supabase = getSupabase();

                await supabase
                    .storage
                    .from(getBucketName())
                    .remove([newFilePath]);

            } catch (cleanupError) {
                console.error(
                    "New resume cleanup failed:",
                    cleanupError
                );
            }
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

        // Clear MongoDB first
        user.resume = {
            filename: "",
            originalName: "",
            uploadedAt: null
        };

        await user.save();

        // Delete only paths belonging to this user's Supabase folder
        if (isUserResumePath(oldFilename, user._id.toString())) {
            const supabase = getSupabase();

            const { error: deleteError } = await supabase
                .storage
                .from(getBucketName())
                .remove([oldFilename]);

            if (deleteError) {
                console.error("Resume deletion cleanup failed:", deleteError);
            }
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

        const filename = user.resume.filename;

        // Ensure the stored path belongs to the logged-in user
        if (!isUserResumePath(filename, user._id.toString())) {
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

        const supabase = getSupabase();

        // Generate a short-lived signed URL for the private file
        const { data, error } = await supabase
            .storage
            .from(getBucketName())
            .createSignedUrl(filename, SIGNED_URL_EXPIRY);

        if (error || !data?.signedUrl) {
            throw error || new Error("Could not generate resume access URL.");
        }

        res.redirect(data.signedUrl);

    } catch (error) {
        next(error);
    }
};


module.exports = {
    uploadResume,
    deleteResume,
    viewResume
};
