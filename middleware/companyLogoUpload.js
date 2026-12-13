const multer = require("multer");
const path = require("path");

const fileFilter = (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();

    const allowedTypes = {
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".webp": "image/webp"
    };

    if (allowedTypes[extension] === file.mimetype) {
        return cb(null, true);
    }

    cb(new Error("Only PNG, JPG, JPEG and WebP images are allowed."));
};

const companyLogoUpload = multer({
    storage: multer.memoryStorage(),
    fileFilter,
    limits: {
        fileSize: 2 * 1024 * 1024
    }
});

module.exports = companyLogoUpload;