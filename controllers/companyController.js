const User = require("../models/User");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const uploadDirectory = path.join(
    __dirname,
    "../uploads/company-logos"
);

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

        // Basic image signature checks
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

        await fs.mkdir(uploadDirectory, { recursive: true });

        const extension = path.extname(req.file.originalname).toLowerCase();

        const filename =
            `${user._id}-${Date.now()}-${crypto.randomBytes(8).toString("hex")}${extension}`;

        newFilePath = path.join(uploadDirectory, filename);

        await fs.writeFile(newFilePath, buffer, {
            flag: "wx"
        });

        const oldFilename = user.company?.logo?.filename;

        user.company.logo = {
            filename,
            originalName: path.basename(req.file.originalname)
        };

        await user.save();

        if (oldFilename) {
            await fs.unlink(
                path.join(uploadDirectory, path.basename(oldFilename))
            ).catch(error => {
                if (error.code !== "ENOENT") {
                    console.error("Old company logo cleanup failed:", error);
                }
            });
        }

        res.redirect("/recruiter/company-profile");

    } catch (error) {
        if (newFilePath) {
            await fs.unlink(newFilePath).catch(() => {});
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

        user.company.logo = {
            filename: "",
            originalName: ""
        };

        await user.save();

        if (oldFilename) {
            await fs.unlink(
                path.join(uploadDirectory, path.basename(oldFilename))
            ).catch(error => {
                if (error.code !== "ENOENT") {
                    console.error("Company logo cleanup failed:", error);
                }
            });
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

        const filename = path.basename(user.company.logo.filename);
        const filePath = path.join(uploadDirectory, filename);

        const extension = path.extname(filename).toLowerCase();

        const contentTypes = {
            ".png": "image/png",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".webp": "image/webp"
        };

        const contentType = contentTypes[extension];

        if (!contentType) {
            return res.status(400).send("Invalid logo format.");
        }

        res.setHeader("Content-Type", contentType);
        res.setHeader("Content-Disposition", "inline");

        res.sendFile(filename, {
            root: uploadDirectory
        }, error => {
            if (error && !res.headersSent) {
                next(error);
            }
        });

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