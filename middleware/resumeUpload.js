
const multer = require("multer");
const path = require("path");

// Allow PDF files only
const fileFilter = (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();

    if (
        extension === ".pdf" &&
        file.mimetype === "application/pdf"
    ) {
        return cb(null, true);
    }

    cb(new Error("Only PDF resume files are allowed."));
};

// Multer configuration
const resumeUpload = multer({
    storage: multer.memoryStorage(),

    fileFilter,

    limits: {
        fileSize: 5 * 1024 * 1024
    }
});

module.exports = resumeUpload;
