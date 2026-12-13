
const Notification = require("../models/Notification");
const request = require("supertest");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const mockStorageObjects = new Map();

jest.mock("../config/supabase", () => ({
    getBucketName: jest.fn(() => "jobconnect-uploads"),

    getSupabase: jest.fn(() => ({
        storage: {
            from: jest.fn(() => ({
                download: jest.fn(async (filePath) => {
                    const file = mockStorageObjects.get(filePath);

                    if (!file) {
                        return {
                            data: null,
                            error: new Error("File not found")
                        };
                    }

                    return {
                        data: new Blob([file]),
                        error: null
                    };
                })
            }))
        }
    }))
}));

const app = require("../app");
const User = require("../models/User");
const Job = require("../models/Job");
const Application = require("../models/Application");

const resumeContent = Buffer.from(
    "%PDF-1.4\nTest resume content\n%%EOF"
);


// Get CSRF token
const getCsrfToken = async (agent) => {
    const response = await agent.get("/register");

    const tokenMatch = response.text.match(
        /name="_csrf"[^>]*value="([^"]+)"/
    );

    expect(tokenMatch).not.toBeNull();

    return tokenMatch[1];
};


// Connect to test database
beforeAll(async () => {
    if (!process.env.MONGO_TEST_URI) {
        throw new Error("MONGO_TEST_URI is not configured.");
    }

    const databaseName = new URL(process.env.MONGO_TEST_URI)
        .pathname
        .replace(/^\/+/, "");

    if (databaseName !== "jobconnect_test") {
        throw new Error("Tests must use the jobconnect_test database.");
    }

    await mongoose.connect(process.env.MONGO_TEST_URI);
}, 30000);


// Clean up after tests
afterAll(async () => {
    mockStorageObjects.clear();

    if (mongoose.connection.readyState === 1) {
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    }
});


// Create approved job seeker
const createJobSeeker = async (withResume = true) => {
    const password = "Password123";

    const user = await User.create({
        name: "Application Test Seeker",
        email: `seeker${Date.now()}${Math.random()}@example.com`,
        password: await bcrypt.hash(password, 12),
        role: "jobSeeker",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false,
        resume: {
            filename: "",
            originalName: ""
        }
    });

    if (withResume) {
        const resumePath = `resumes/${user._id}/test-resume.pdf`;

        mockStorageObjects.set(resumePath, resumeContent);

        user.resume = {
            filename: resumePath,
            originalName: "My Resume.pdf",
            uploadedAt: new Date()
        };

        await user.save();
    }

    return { user, password };
};


// Create approved recruiter
const createRecruiter = async () => {
    return User.create({
        name: "Application Test Recruiter",
        email: `recruiter${Date.now()}${Math.random()}@example.com`,
        password: await bcrypt.hash("Password123", 12),
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });
};


// Create a job
const createTestJob = async (recruiterId, overrides = {}) => {
    return Job.create({
        title: "Application Test Developer",
        company: "JobConnect Test Company",
        description: "We are looking for a developer for automated testing.",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 20000,
        salaryMax: 35000,
        skills: ["Node.js", "Express"],
        postedBy: recruiterId,
        status: "open",
        ...overrides
    });
};


// Log in a user
const loginUser = async (agent, email, password) => {
    const csrfToken = await getCsrfToken(agent);

    return agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });
};


// Create an application directly in the database
const createTestApplication = async (applicantId, jobId) => {
    return Application.create({
        applicant: applicantId,
        job: jobId,
        resume: {
            filename: `${applicantId}-test-resume.pdf`,
            originalName: "My Resume.pdf",
            contentType: "application/pdf",
            data: resumeContent
        },
        status: "pending"
    });
};


describe("Job Application Tests", () => {

    test("Job seeker should successfully apply for an open job with a valid PDF resume", async () => {
        const recruiter = await createRecruiter();

        const { user, password } = await createJobSeeker(true);

        const job = await createTestJob(recruiter._id);

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            user.email,
            password
        );

        expect(loginResponse.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/jobs/${job._id}/apply`)
            .type("form")
            .send({
                _csrf: csrfToken
            });

        expect(response.statusCode).toBe(200);

        // Verify application was saved
        const savedApplication = await Application.findOne({
            applicant: user._id,
            job: job._id
        });

        expect(savedApplication).not.toBeNull();
        expect(savedApplication.status).toBe("pending");

        expect(savedApplication.resume.filename).toMatch(
            new RegExp(`^${user._id}-\\d+\\.pdf$`)
        );

        expect(savedApplication.resume.originalName).toBe("My Resume.pdf");

        expect(savedApplication.resume.data.subarray(0, 5).toString())
            .toBe("%PDF-");
    }, 30000);


    test("Unauthenticated user should not be able to apply for a job", async () => {
        const recruiter = await createRecruiter();

        const job = await createTestJob(recruiter._id);

        const agent = request.agent(app);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/jobs/${job._id}/apply`)
            .type("form")
            .send({
                _csrf: csrfToken
            });

        expect(response.statusCode).toBe(302);
        expect(response.headers.location).toBe("/login");

        const application = await Application.findOne({
            job: job._id
        });

        expect(application).toBeNull();
    });


    test("Job seeker without a resume should not be able to apply", async () => {
        const recruiter = await createRecruiter();

        const { user, password } = await createJobSeeker(false);

        const job = await createTestJob(recruiter._id);

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            user.email,
            password
        );

        expect(loginResponse.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/jobs/${job._id}/apply`)
            .type("form")
            .send({
                _csrf: csrfToken
            });

        expect(response.statusCode).toBe(400);

        const application = await Application.findOne({
            applicant: user._id,
            job: job._id
        });

        expect(application).toBeNull();
    });


    test("Job seeker should not be able to apply twice for the same job", async () => {
        const recruiter = await createRecruiter();

        const { user, password } = await createJobSeeker(true);

        const job = await createTestJob(recruiter._id);

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            user.email,
            password
        );

        expect(loginResponse.statusCode).toBe(302);

        // First application
        let csrfToken = await getCsrfToken(agent);

        const firstResponse = await agent
            .post(`/jobs/${job._id}/apply`)
            .type("form")
            .send({
                _csrf: csrfToken
            });

        expect(firstResponse.statusCode).toBe(200);

        // Second application for the same job
        csrfToken = await getCsrfToken(agent);

        const secondResponse = await agent
            .post(`/jobs/${job._id}/apply`)
            .type("form")
            .send({
                _csrf: csrfToken
            });

        expect(secondResponse.statusCode).toBe(409);

        const applications = await Application.find({
            applicant: user._id,
            job: job._id
        });

        expect(applications).toHaveLength(1);
    }, 30000);


    test("Job seeker should not be able to apply for a closed job", async () => {
        const recruiter = await createRecruiter();

        const { user, password } = await createJobSeeker(true);

        const job = await createTestJob(recruiter._id, {
            status: "closed"
        });

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            user.email,
            password
        );

        expect(loginResponse.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/jobs/${job._id}/apply`)
            .type("form")
            .send({
                _csrf: csrfToken
            });

        expect(response.statusCode).toBe(404);

        const application = await Application.findOne({
            applicant: user._id,
            job: job._id
        });

        expect(application).toBeNull();
    });


    test("Recruiter should be able to view applications for their own jobs", async () => {
        const recruiter = await createRecruiter();

        const { user } = await createJobSeeker(true);

        const job = await createTestJob(recruiter._id, {
            title: "Recruiter Own Job Test"
        });

        await createTestApplication(user._id, job._id);

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            recruiter.email,
            "Password123"
        );

        expect(loginResponse.statusCode).toBe(302);

        const response = await agent.get("/recruiter-applications");

        expect(response.statusCode).toBe(200);
        expect(response.text).toContain("Recruiter Own Job Test");
    });


    test("Recruiter should not see applications for another recruiter's jobs", async () => {
        const recruiterA = await createRecruiter();

        const recruiterB = await createRecruiter();

        const { user } = await createJobSeeker(true);

        const job = await createTestJob(recruiterB._id, {
            title: "Another Recruiter Private Job"
        });

        await createTestApplication(user._id, job._id);

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            recruiterA.email,
            "Password123"
        );

        expect(loginResponse.statusCode).toBe(302);

        const response = await agent.get("/recruiter-applications");

        expect(response.statusCode).toBe(200);
        expect(response.text).not.toContain("Another Recruiter Private Job");
    }, 30000);


    test("Recruiter should be able to accept an application", async () => {
        const recruiter = await createRecruiter();

        const { user } = await createJobSeeker(true);

        const job = await createTestJob(recruiter._id);

        const application = await createTestApplication(
            user._id,
            job._id
        );

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            recruiter.email,
            "Password123"
        );

        expect(loginResponse.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/applications/${application._id}/status`)
            .type("form")
            .send({
                _csrf: csrfToken,
                status: "accepted"
            });

        expect(response.statusCode).toBe(200);

        const updatedApplication = await Application.findById(
            application._id
        );

        expect(updatedApplication.status).toBe("accepted");
    });


    test("Recruiter should be able to reject an application", async () => {
        const recruiter = await createRecruiter();

        const { user } = await createJobSeeker(true);

        const job = await createTestJob(recruiter._id);

        const application = await createTestApplication(
            user._id,
            job._id
        );

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            recruiter.email,
            "Password123"
        );

        expect(loginResponse.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/applications/${application._id}/status`)
            .type("form")
            .send({
                _csrf: csrfToken,
                status: "rejected"
            });

        expect(response.statusCode).toBe(200);

        const updatedApplication = await Application.findById(
            application._id
        );

        expect(updatedApplication.status).toBe("rejected");
    });


    test("Recruiter should not update another recruiter's application", async () => {
        const recruiterA = await createRecruiter();

        const recruiterB = await createRecruiter();

        const { user } = await createJobSeeker(true);

        const job = await createTestJob(recruiterB._id);

        const application = await createTestApplication(
            user._id,
            job._id
        );

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            recruiterA.email,
            "Password123"
        );

        expect(loginResponse.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/applications/${application._id}/status`)
            .type("form")
            .send({
                _csrf: csrfToken,
                status: "accepted"
            });

        expect(response.statusCode).toBe(403);

        const unchangedApplication = await Application.findById(
            application._id
        );

        expect(unchangedApplication.status).toBe("pending");
    });


    test("Job seeker should be able to withdraw their pending application", async () => {
        const recruiter = await createRecruiter();

        const { user, password } = await createJobSeeker(true);

        const job = await createTestJob(recruiter._id);

        const application = await createTestApplication(
            user._id,
            job._id
        );

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            user.email,
            password
        );

        expect(loginResponse.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/applications/${application._id}/withdraw`)
            .type("form")
            .send({
                _csrf: csrfToken
            });

        expect(response.statusCode).toBe(200);

        const updatedApplication = await Application.findById(
            application._id
        );

        expect(updatedApplication.status).toBe("withdrawn");
    });


    test("Job seeker should not withdraw another user's application", async () => {
        const recruiter = await createRecruiter();

        const { user: applicant } = await createJobSeeker(true);

        const { user: anotherSeeker, password } = await createJobSeeker(true);

        const job = await createTestJob(recruiter._id);

        const application = await createTestApplication(
            applicant._id,
            job._id
        );

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            anotherSeeker.email,
            password
        );

        expect(loginResponse.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/applications/${application._id}/withdraw`)
            .type("form")
            .send({
                _csrf: csrfToken
            });

        expect(response.statusCode).toBe(404);

        const unchangedApplication = await Application.findById(
            application._id
        );

        expect(unchangedApplication.status).toBe("pending");
    });


    test("Job seeker should not withdraw an accepted application", async () => {
        const recruiter = await createRecruiter();

        const { user, password } = await createJobSeeker(true);

        const job = await createTestJob(recruiter._id);

        const application = await createTestApplication(
            user._id,
            job._id
        );

        application.status = "accepted";

        await application.save();

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            user.email,
            password
        );

        expect(loginResponse.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/applications/${application._id}/withdraw`)
            .type("form")
            .send({
                _csrf: csrfToken
            });

        expect(response.statusCode).toBe(400);

        const unchangedApplication = await Application.findById(
            application._id
        );

        expect(unchangedApplication.status).toBe("accepted");
    });


    test("Recruiter should be able to download an applicant's PDF resume", async () => {
        const recruiter = await createRecruiter();

        const { user } = await createJobSeeker(true);

        const job = await createTestJob(recruiter._id);

        const application = await createTestApplication(
            user._id,
            job._id
        );

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            recruiter.email,
            "Password123"
        );

        expect(loginResponse.statusCode).toBe(302);

        const response = await agent.get(
            `/recruiter-applications/${application._id}/resume`
        );

        expect(response.statusCode).toBe(200);

        expect(response.headers["content-type"])
            .toContain("application/pdf");

        expect(response.headers["content-disposition"])
            .toContain("My_Resume.pdf");

        expect(response.body.subarray(0, 5).toString()).toBe("%PDF-");
    });


    test("Recruiter should not download another recruiter's applicant resume", async () => {
        const recruiterA = await createRecruiter();

        const recruiterB = await createRecruiter();

        const { user } = await createJobSeeker(true);

        const job = await createTestJob(recruiterB._id);

        const application = await createTestApplication(
            user._id,
            job._id
        );

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            recruiterA.email,
            "Password123"
        );

        expect(loginResponse.statusCode).toBe(302);

        const response = await agent.get(
            `/recruiter-applications/${application._id}/resume`
        );

        expect(response.statusCode).toBe(403);
    });


    test("Invalid application IDs should be rejected", async () => {
        const recruiter = await createRecruiter();

        const { user, password } = await createJobSeeker(true);

        const seekerAgent = request.agent(app);

        const seekerLogin = await loginUser(
            seekerAgent,
            user.email,
            password
        );

        expect(seekerLogin.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(seekerAgent);

        const withdrawResponse = await seekerAgent
            .post("/applications/invalid-id/withdraw")
            .type("form")
            .send({
                _csrf: csrfToken
            });

        expect(withdrawResponse.statusCode).toBe(400);

        const recruiterAgent = request.agent(app);

        const recruiterLogin = await loginUser(
            recruiterAgent,
            recruiter.email,
            "Password123"
        );

        expect(recruiterLogin.statusCode).toBe(302);

        const resumeResponse = await recruiterAgent.get(
            "/recruiter-applications/invalid-id/resume"
        );

        expect(resumeResponse.statusCode).toBe(400);
    });


    test("Applicant should receive a notification when application is accepted", async () => {
        const recruiter = await createRecruiter();

        const { user } = await createJobSeeker(true);

        const job = await createTestJob(recruiter._id);

        const application = await createTestApplication(
            user._id,
            job._id
        );

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            recruiter.email,
            "Password123"
        );

        expect(loginResponse.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/applications/${application._id}/status`)
            .type("form")
            .send({
                _csrf: csrfToken,
                status: "accepted"
            });

        expect(response.statusCode).toBe(200);

        const notification = await Notification.findOne({
            recipient: user._id,
            type: "application_accepted"
        });

        expect(notification).not.toBeNull();
        expect(notification.message).toContain(job.title);
        expect(notification.link).toBe("/my-applications");
    });


    test("Applicant should receive a notification when application is rejected", async () => {
        const recruiter = await createRecruiter();

        const { user } = await createJobSeeker(true);

        const job = await createTestJob(recruiter._id);

        const application = await createTestApplication(
            user._id,
            job._id
        );

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            recruiter.email,
            "Password123"
        );

        expect(loginResponse.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/applications/${application._id}/status`)
            .type("form")
            .send({
                _csrf: csrfToken,
                status: "rejected"
            });

        expect(response.statusCode).toBe(200);

        const notification = await Notification.findOne({
            recipient: user._id,
            type: "application_rejected"
        });

        expect(notification).not.toBeNull();
        expect(notification.message).toContain(job.title);
        expect(notification.link).toBe("/my-applications");
    });


    test("Recruiter should receive a notification when applicant withdraws an application", async () => {
        const recruiter = await createRecruiter();

        const { user, password } = await createJobSeeker(true);

        const job = await createTestJob(recruiter._id);

        const application = await createTestApplication(
            user._id,
            job._id
        );

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            user.email,
            password
        );

        expect(loginResponse.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/applications/${application._id}/withdraw`)
            .type("form")
            .send({
                _csrf: csrfToken
            });

        expect(response.statusCode).toBe(200);

        const notification = await Notification.findOne({
            recipient: recruiter._id,
            type: "application_withdrawn"
        });

        expect(notification).not.toBeNull();
        expect(notification.message).toContain(job.title);
        expect(notification.link).toBe("/recruiter-applications");
    });


    test("Updating an application to the same status should not create duplicate notifications", async () => {
        const recruiter = await createRecruiter();

        const { user } = await createJobSeeker(true);

        const job = await createTestJob(recruiter._id);

        const application = await createTestApplication(
            user._id,
            job._id
        );

        const agent = request.agent(app);

        const loginResponse = await loginUser(
            agent,
            recruiter.email,
            "Password123"
        );

        expect(loginResponse.statusCode).toBe(302);

        // First update: pending -> accepted
        let csrfToken = await getCsrfToken(agent);

        const firstResponse = await agent
            .post(`/applications/${application._id}/status`)
            .type("form")
            .send({
                _csrf: csrfToken,
                status: "accepted"
            });

        expect(firstResponse.statusCode).toBe(200);

        // Second update: accepted -> accepted
        csrfToken = await getCsrfToken(agent);

        const secondResponse = await agent
            .post(`/applications/${application._id}/status`)
            .type("form")
            .send({
                _csrf: csrfToken,
                status: "accepted"
            });

        expect(secondResponse.statusCode).toBe(200);

        const notifications = await Notification.find({
            recipient: user._id,
            type: "application_accepted"
        });

        expect(notifications).toHaveLength(1);
    }, 30000);


    test("Job seeker can view their notifications", async () => {
        const { user, password } = await createJobSeeker(true);

        const agent = request.agent(app);

        await Notification.create({
            recipient: user._id,
            message: "Your application was accepted.",
            type: "application_accepted",
            link: "/my-applications"
        });

        const loginResponse = await loginUser(
            agent,
            user.email,
            password
        );

        expect(loginResponse.statusCode).toBe(302);

        const response = await agent.get("/notifications");

        expect(response.status).toBe(200);
        expect(response.text).toContain("Your application was accepted.");
    });


    test("User cannot view another user's notifications", async () => {
        const { user, password } = await createJobSeeker(true);

        const { user: anotherUser } = await createJobSeeker(true);

        const agent = request.agent(app);

        await Notification.create({
            recipient: anotherUser._id,
            message: "Private notification message",
            type: "application_accepted"
        });

        const loginResponse = await loginUser(
            agent,
            user.email,
            password
        );

        expect(loginResponse.statusCode).toBe(302);

        const response = await agent.get("/notifications");

        expect(response.status).toBe(200);
        expect(response.text).not.toContain("Private notification message");
    });


    test("User can mark their notification as read", async () => {
        const { user, password } = await createJobSeeker(true);

        const agent = request.agent(app);

        const notification = await Notification.create({
            recipient: user._id,
            message: "Your application was accepted.",
            type: "application_accepted",
            link: "/my-applications"
        });

        const loginResponse = await loginUser(
            agent,
            user.email,
            password
        );

        expect(loginResponse.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/notifications/${notification._id}/read`)
            .type("form")
            .send({
                _csrf: csrfToken
            });

        expect(response.status).toBe(302);
        expect(response.headers.location).toBe("/my-applications");

        const updatedNotification = await Notification.findById(
            notification._id
        );

        expect(updatedNotification.isRead).toBe(true);
    });


    test("User cannot mark another user's notification as read", async () => {
        const { user, password } = await createJobSeeker(true);

        const { user: anotherUser } = await createJobSeeker(true);

        const agent = request.agent(app);

        const notification = await Notification.create({
            recipient: anotherUser._id,
            message: "Private notification",
            type: "application_accepted",
            link: "/my-applications"
        });

        const loginResponse = await loginUser(
            agent,
            user.email,
            password
        );

        expect(loginResponse.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/notifications/${notification._id}/read`)
            .type("form")
            .send({
                _csrf: csrfToken
            });

        expect(response.status).toBe(404);

        const unchangedNotification = await Notification.findById(
            notification._id
        );

        expect(unchangedNotification.isRead).toBe(false);
    }, 30000);


    test("User can view unread notification count correctly", async () => {
        const { user, password } = await createJobSeeker(true);

        const agent = request.agent(app);

        await Notification.create([
            {
                recipient: user._id,
                message: "Unread notification one",
                type: "application_accepted",
                isRead: false
            },
            {
                recipient: user._id,
                message: "Unread notification two",
                type: "application_rejected",
                isRead: false
            },
            {
                recipient: user._id,
                message: "Already read notification",
                type: "application_accepted",
                isRead: true
            }
        ]);

        const loginResponse = await loginUser(
            agent,
            user.email,
            password
        );

        expect(loginResponse.statusCode).toBe(302);

        const response = await agent.get("/notifications");

        expect(response.status).toBe(200);
        expect(response.text).toContain("Unread notification one");
        expect(response.text).toContain("Unread notification two");
        expect(response.text).toContain("Already read notification");

        const unreadCount = await Notification.countDocuments({
            recipient: user._id,
            isRead: false
        });

        expect(unreadCount).toBe(2);
    });

});
