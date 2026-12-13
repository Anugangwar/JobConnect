
const User = require("../models/User");
const path = require("path");
const crypto = require("crypto");

const {
    getSupabase,
    getBucketName
} = require("../config/supabase");

const LOGO_FOLDER = "company-logos";
const SIGNED_URL_EXPIRY = 60;

const allowedContentTypes = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp"
};

// Check whether a stored path belongs to this user's logo folder
const isUserCompanyLogoPath = (filename, userId) => {
    return (
        typeof filename === "string" &&
        filename.startsWith(`${LOGO_FOLDER}/${userId}/`) &&
        Object.keys(allowedContentTypes).some(extension =>
            filename.endsWith(extension)
        )
    );
};


// Display company profile
const showCompanyProfile = async (req, res, next) => {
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

        res.render("recruiter/companyProfile", {
            company: user.company || {},
            errors: [],
            success: null
        });

    } catch (error) {
        next(error);
    }
};


// Update company profile
const updateCompanyProfile = async (req, res, next) => {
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

        user.company = {
            ...user.company?.toObject?.(),
            name: req.body.name.trim(),
            website: req.body.website.trim(),
            industry: req.body.industry.trim(),
            location: req.body.location.trim(),
            description: req.body.description.trim(),
            logo: user.company?.logo || {}
        };

        await user.save();

        res.render("recruiter/companyProfile", {
            company: user.company,
            errors: [],
            success: "Company profile updated successfully."
        });

    } catch (error) {
        next(error);
    }
};


// Upload or replace company logo
const uploadCompanyLogo = async (req, res, next) => {
    let newFilePath;

    try {
        if (!req.file) {
            return res.status(400).render("auth/accountStatus", {
                pageTitle: "Logo Upload Failed",
                icon: "🖼️",
                heading: "No Logo Selected",
                message: "Please select a company logo.",
                description: "Your logo was not uploaded.",
                instruction: "Choose a PNG, JPG, JPEG or WebP image.",
                actionUrl: "/recruiter/company-profile",
                actionLabel: "Back to Company Profile"
            });
        }

        const user = await User.findById(req.session.userId);

        if (!user) {
            return res.redirect("/login");
        }

        // Validate actual image signature
        const buffer = req.file.buffer;

        const isPng = buffer.subarray(0, 8).equals(
            Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
        );

        const isJpeg =
            buffer[0] === 0xFF &&
            buffer[1] === 0xD8 &&
            buffer[2] === 0xFF;

        const isWebp =
            buffer.toString("ascii", 0, 4) === "RIFF" &&
            buffer.toString("ascii", 8, 12) === "WEBP";

        if (!isPng && !isJpeg && !isWebp) {
            return res.status(400).render("auth/accountStatus", {
                pageTitle: "Invalid Logo",
                icon: "🖼️",
                heading: "Invalid Image File",
                message: "The selected file is not a supported image.",
                description: "Your company logo was not uploaded.",
                instruction: "Choose a valid PNG, JPG, JPEG or WebP image.",
                actionUrl: "/recruiter/company-profile",
                actionLabel: "Back to Company Profile"
            });
        }

        const extension = path.extname(req.file.originalname).toLowerCase();
        const contentType = allowedContentTypes[extension];

        // Ensure extension and actual file type agree
        if (
            !contentType ||
            (extension === ".png" && !isPng) ||
            ((extension === ".jpg" || extension === ".jpeg") && !isJpeg) ||
            (extension === ".webp" && !isWebp)
        ) {
            return res.status(400).render("auth/accountStatus", {
                pageTitle: "Invalid Logo",
                icon: "🖼️",
                heading: "Invalid Image File",
                message: "The file extension does not match the image format.",
                description: "Your company logo was not uploaded.",
                instruction: "Choose a valid PNG, JPG, JPEG or WebP image.",
                actionUrl: "/recruiter/company-profile",
                actionLabel: "Back to Company Profile"
            });
        }

        const supabase = getSupabase();
        const bucketName = getBucketName();

        // Generate a unique storage path
        const filename =
            `${LOGO_FOLDER}/${user._id}/${crypto.randomUUID()}${extension}`;

        newFilePath = filename;

        // Upload logo to private Supabase bucket
        const { error: uploadError } = await supabase
            .storage
            .from(bucketName)
            .upload(filename, buffer, {
                contentType,
                upsert: false
            });

        if (uploadError) {
            throw uploadError;
        }

        const oldFilename = user.company?.logo?.filename;

        // Update MongoDB after successful upload
        user.company.logo = {
            filename,
            originalName: path.basename(req.file.originalname)
        };

        await user.save();

        // Delete old Supabase logo only after successful database update
        if (isUserCompanyLogoPath(oldFilename, user._id.toString())) {
            const { error: deleteError } = await supabase
                .storage
                .from(bucketName)
                .remove([oldFilename]);

            if (deleteError) {
                console.error("Old company logo cleanup failed:", deleteError);
            }
        }

        res.redirect("/recruiter/company-profile");

    } catch (error) {
        // Clean up newly uploaded object if the operation fails
        if (newFilePath) {
            try {
                const supabase = getSupabase();

                await supabase
                    .storage
                    .from(getBucketName())
                    .remove([newFilePath]);

            } catch (cleanupError) {
                console.error(
                    "New company logo cleanup failed:",
                    cleanupError
                );
            }
        }

        next(error);
    }
};


// Delete company logo
const deleteCompanyLogo = async (req, res, next) => {
    try {
        const user = await User.findById(req.session.userId);

        if (!user) {
            return res.redirect("/login");
        }

        const oldFilename = user.company?.logo?.filename;

        // Clear MongoDB first
        user.company.logo = {
            filename: "",
            originalName: ""
        };

        await user.save();

        // Delete only a path belonging to this user's Supabase folder
        if (isUserCompanyLogoPath(oldFilename, user._id.toString())) {
            const supabase = getSupabase();

            const { error: deleteError } = await supabase
                .storage
                .from(getBucketName())
                .remove([oldFilename]);

            if (deleteError) {
                console.error("Company logo cleanup failed:", deleteError);
            }
        }

        res.redirect("/recruiter/company-profile");

    } catch (error) {
        next(error);
    }
};


// View company logo
const viewCompanyLogo = async (req, res, next) => {
    try {
        const user = await User.findById(req.session.userId);

        if (!user || !user.company?.logo?.filename) {
            return res.status(404).send("Company logo not found.");
        }

        const filename = user.company.logo.filename;

        // Verify ownership and file extension
        if (!isUserCompanyLogoPath(filename, user._id.toString())) {
            return res.status(400).send("Invalid logo format.");
        }

        const extension = path.extname(filename).toLowerCase();
        const contentType = allowedContentTypes[extension];

        if (!contentType) {
            return res.status(400).send("Invalid logo format.");
        }

        const supabase = getSupabase();

        // Generate a short-lived URL for the private image
        const { data, error } = await supabase
            .storage
            .from(getBucketName())
            .createSignedUrl(filename, SIGNED_URL_EXPIRY);

        if (error || !data?.signedUrl) {
            throw error || new Error("Could not generate company logo URL.");
        }

        res.setHeader("Content-Type", contentType);
        res.setHeader("Content-Disposition", "inline");

        return res.redirect(data.signedUrl);

    } catch (error) {
        next(error);
    }
};


module.exports = {
    showCompanyProfile,
    updateCompanyProfile,
    uploadCompanyLogo,
    deleteCompanyLogo,
    viewCompanyLogo
};
