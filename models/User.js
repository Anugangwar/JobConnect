
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, "Name is required"],
            trim: true,
            minlength: 2,
            maxlength: 50
        },

        email: {
            type: String,
            required: [true, "Email is required"],
            unique: true,
            lowercase: true,
            trim: true,
            match: [
                /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                "Please enter a valid email address"
            ]
        },

        password: {
            type: String,
            required: [true, "Password is required"],
            minlength: [8, "Password must be at least 8 characters"],
            select: false
        },

        role: {
            type: String,
            enum: ["jobSeeker", "recruiter", "admin"],
            default: "jobSeeker"
        },

        isApproved: {
            type: Boolean,
            default: false
        },

        approvalStatus:  {
            type: String,
            enum: ["pending", "approved", "rejected"],
            default: "pending"
        },

        isSuspended: {
            type: Boolean,
            default: false
         },
        profile: {
           phone: {
            type: String,
            trim: true,
            default: ""
           },

           location: {
             type: String,
             trim: true,
             default: ""
           },

           skills: {
            type: [String],
            default: []
            },

           education: {
            type: String,
            trim: true,
            default: ""
           },

          experience: {
            type: String,
            trim: true,
            default: ""
          },

           about: {
            type: String,
            trim: true,
           maxlength: 1000,
          default: ""
          }
        },
       resume: {
          filename: {
            type: String,
            default: ""
          },
          originalName: {
            type: String,
            default: ""
           },
         uploadedAt: {
           type: Date,
           default: null
          }
       },

       savedJobs: [
        {
           type: mongoose.Schema.Types.ObjectId,
           ref: "Job"
        }
       ],

       company: {
    name: {
        type: String,
        trim: true,
        maxlength: 100,
        default: ""
    },

    website: {
        type: String,
        trim: true,
        default: ""
    },

    industry: {
        type: String,
        trim: true,
        maxlength: 100,
        default: ""
    },

    location: {
        type: String,
        trim: true,
        maxlength: 100,
        default: ""
    },

    description: {
        type: String,
        trim: true,
        maxlength: 2000,
        default: ""
    },

    logo: {
        filename: {
            type: String,
            default: ""
        },

        originalName: {
            type: String,
            default: ""
        }
    }
},
    },
    {
        timestamps: true
    }
);

const User = mongoose.model("User", userSchema);

module.exports = User;
