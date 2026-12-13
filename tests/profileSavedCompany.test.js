
const request = require("supertest");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const Job = require("../models/Job");
const User = require("../models/User");

// Fake Supabase storage for Jest tests.
// No real Supabase uploads or deletions will happen.
const mockStorageObjects = new Map();

jest.mock("../config/supabase", () => ({
    getBucketName: jest.fn(() => "jobconnect-uploads"),

    getSupabase: jest.fn(() => ({
        storage: {
            from: jest.fn(() => ({
                upload: jest.fn(async (filePath, fileBuffer) => {
                    mockStorageObjects.set(
                        filePath,
                        Buffer.from(fileBuffer)
                    );

                    return {
                        data: { path: filePath },
                        error: null
                    };
                }),

                remove: jest.fn(async (filePaths) => {
                    filePaths.forEach(filePath => {
                        mockStorageObjects.delete(filePath);
                    });

                    return {
                        data: [],
                        error: null
                    };
                }),

                download: jest.fn(async (filePath) => {
                    if (!mockStorageObjects.has(filePath)) {
                        return {
                            data: null,
                            error: { message: "File not found" }
                        };
                    }

                    return {
                        data: new Blob([
                            mockStorageObjects.get(filePath)
                        ]),
                        error: null
                    };
                }),

                createSignedUrl: jest.fn(async (filePath) => {
                    if (!mockStorageObjects.has(filePath)) {
                        return {
                            data: null,
                            error: { message: "File not found" }
                        };
                    }

                    return {
                        data: {
                            signedUrl:
                                `https://example.supabase.co/storage/v1/object/sign/jobconnect-uploads/${filePath}?token=test-token`
                        },
                        error: null
                    };
                })
            }))
        }
    }))
}));

const app = require("../app");

beforeAll(async () => {
    if (!process.env.MONGO_TEST_URI) {
        throw new Error("MONGO_TEST_URI is not configured.");
    }

    const databaseName = new URL(process.env.MONGO_TEST_URI)
        .pathname.replace(/^\/+/, "");

    if (databaseName !== "jobconnect_test") {
        throw new Error("Tests must use the jobconnect_test database.");
    }

    await mongoose.connect(process.env.MONGO_TEST_URI);
}, 30000);

afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    }

    mockStorageObjects.clear();
});

const getCsrfToken = async (agent) => {
    const response = await agent.get("/register");

    const tokenMatch = response.text.match(
        /name="_csrf"[^>]*value="([^"]+)"/
    );

    expect(tokenMatch).not.toBeNull();

    return tokenMatch[1];
};

const createJobSeeker = async () => {
    return User.create({
        name: "Profile Test Seeker",
        email: `seeker${Date.now()}${Math.random()}@example.com`,
        password: await bcrypt.hash("Password123", 12),
        role: "jobSeeker",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });
};

const createApprovedRecruiter = async () => {
    return User.create({
        name: "Company Test Recruiter",
        email: `recruiter${Date.now()}${Math.random()}@example.com`,
        password: await bcrypt.hash("Password123", 12),
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });
};

const createTestJob = async (recruiter, status = "open") => {
    return Job.create({
        title: "Software Developer",
        description: "A test job description for developers.",
        company: "Test Company",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 300000,
        salaryMax: 500000,
        skills: ["Node.js", "Express"],
        postedBy: recruiter._id,
        status
    });
};

const loginUser = async (agent, email) => {
    const csrfToken = await getCsrfToken(agent);

    return agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password: "Password123"
        });
};

describe("Profile, Resume, Saved Jobs and Company Tests", () => {

    // ==========================================
    // PROFILE TESTS
    // ==========================================

    test("Unauthenticated user should not access job seeker profile", async () => {
        const response = await request(app)
            .get("/jobseeker/profile");

        expect(response.statusCode).toBe(302);
        expect(response.headers.location).toBe("/login");
    });

    test("Recruiter should not access job seeker profile", async () => {
        const recruiter = await createApprovedRecruiter();
        const agent = request.agent(app);

        await loginUser(agent, recruiter.email);

        const response = await agent.get("/jobseeker/profile");

        expect(response.statusCode).toBe(403);
    });

    test("Job seeker profile should reject an invalid phone number", async () => {
        const seeker = await createJobSeeker();
        const agent = request.agent(app);

        await loginUser(agent, seeker.email);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post("/jobseeker/profile")
            .type("form")
            .send({
                _csrf: csrfToken,
                phone: "invalid-phone",
                location: "Noida",
                skills: "Node.js",
                education: "B.Tech",
                experience: "Fresher",
                about: "Test profile"
            });

        expect(response.statusCode).toBe(400);
        expect(response.text).toContain(
            "Please enter a valid phone number."
        );
    });

    // ==========================================
    // RESUME TESTS
    // ==========================================

    test("Unauthenticated user should not view a resume", async () => {
        const response = await request(app)
            .get("/jobseeker/resume/view");

        expect(response.statusCode).toBe(302);
        expect(response.headers.location).toBe("/login");
    });

    test("Job seeker should successfully upload a valid PDF resume", async () => {
        const seeker = await createJobSeeker();
        const agent = request.agent(app);

        await loginUser(agent, seeker.email);

        const csrfToken = await getCsrfToken(agent);

        const pdfBuffer = Buffer.from(
            "%PDF-1.4\nTest resume content"
        );

        const response = await agent
            .post("/jobseeker/resume/upload")
            .field("_csrf", csrfToken)
            .attach("resume", pdfBuffer, {
                filename: "resume.pdf",
                contentType: "application/pdf"
            });

        expect(response.statusCode).toBe(302);
        expect(response.headers.location).toBe("/jobseeker/profile");

        const updatedUser = await User.findById(seeker._id);

        expect(updatedUser.resume.filename).toContain(
            `resumes/${seeker._id}/`
        );
        expect(updatedUser.resume.filename).toContain(".pdf");
        expect(updatedUser.resume.originalName).toBe("resume.pdf");
        expect(updatedUser.resume.uploadedAt).toBeInstanceOf(Date);

        expect(
            mockStorageObjects.has(updatedUser.resume.filename)
        ).toBe(true);
    });

    test("Resume upload should reject an invalid PDF signature", async () => {
        const seeker = await createJobSeeker();
        const agent = request.agent(app);

        await loginUser(agent, seeker.email);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post("/jobseeker/resume/upload")
            .field("_csrf", csrfToken)
            .attach("resume", Buffer.from("This is not a PDF"), {
                filename: "fake.pdf",
                contentType: "application/pdf"
            });

        expect(response.statusCode).toBe(400);
        expect(response.text).toContain("Invalid PDF File");

        const updatedUser = await User.findById(seeker._id);

        expect(updatedUser.resume.filename).toBe("");
    });

    test("Resume upload should replace the old resume and remove its file", async () => {
        const seeker = await createJobSeeker();
        const agent = request.agent(app);

        await loginUser(agent, seeker.email);

        let csrfToken = await getCsrfToken(agent);

        const firstResponse = await agent
            .post("/jobseeker/resume/upload")
            .field("_csrf", csrfToken)
            .attach("resume", Buffer.from("%PDF-1.4\nFirst resume"), {
                filename: "first.pdf",
                contentType: "application/pdf"
            });

        expect(firstResponse.statusCode).toBe(302);

        let updatedUser = await User.findById(seeker._id);
        const oldFilename = updatedUser.resume.filename;

        expect(mockStorageObjects.has(oldFilename)).toBe(true);

        csrfToken = await getCsrfToken(agent);

        const secondResponse = await agent
            .post("/jobseeker/resume/upload")
            .field("_csrf", csrfToken)
            .attach("resume", Buffer.from("%PDF-1.4\nSecond resume"), {
                filename: "second.pdf",
                contentType: "application/pdf"
            });

        expect(secondResponse.statusCode).toBe(302);

        updatedUser = await User.findById(seeker._id);

        expect(updatedUser.resume.filename).not.toBe(oldFilename);
        expect(updatedUser.resume.originalName).toBe("second.pdf");

        expect(mockStorageObjects.has(oldFilename)).toBe(false);

        expect(
            mockStorageObjects.has(updatedUser.resume.filename)
        ).toBe(true);
    });

    test("Job seeker should delete their uploaded resume", async () => {
        const seeker = await createJobSeeker();
        const agent = request.agent(app);

        await loginUser(agent, seeker.email);

        let csrfToken = await getCsrfToken(agent);

        const uploadResponse = await agent
            .post("/jobseeker/resume/upload")
            .field("_csrf", csrfToken)
            .attach("resume", Buffer.from("%PDF-1.4\nResume content"), {
                filename: "resume.pdf",
                contentType: "application/pdf"
            });

        expect(uploadResponse.statusCode).toBe(302);

        let updatedUser = await User.findById(seeker._id);
        const filename = updatedUser.resume.filename;

        expect(mockStorageObjects.has(filename)).toBe(true);

        csrfToken = await getCsrfToken(agent);

        const deleteResponse = await agent
            .post("/jobseeker/resume/delete")
            .type("form")
            .send({ _csrf: csrfToken });

        expect(deleteResponse.statusCode).toBe(302);

        updatedUser = await User.findById(seeker._id);

        expect(updatedUser.resume.filename).toBe("");
        expect(updatedUser.resume.originalName).toBe("");
        expect(updatedUser.resume.uploadedAt).toBeNull();

        expect(mockStorageObjects.has(filename)).toBe(false);
    }, 15000);

    test("Job seeker should view their uploaded resume", async () => {
        const seeker = await createJobSeeker();
        const agent = request.agent(app);

        await loginUser(agent, seeker.email);

        const csrfToken = await getCsrfToken(agent);

        await agent
            .post("/jobseeker/resume/upload")
            .field("_csrf", csrfToken)
            .attach("resume", Buffer.from("%PDF-1.4\nResume content"), {
                filename: "resume.pdf",
                contentType: "application/pdf"
            });

        const updatedUser = await User.findById(seeker._id);

        const response = await agent.get("/jobseeker/resume/view");

        expect(response.statusCode).toBe(302);
        expect(response.headers.location).toContain(
            "example.supabase.co/storage/v1/object/sign/"
        );
        expect(response.headers.location).toContain("test-token");

        expect(
            mockStorageObjects.has(updatedUser.resume.filename)
        ).toBe(true);
    });

    // ==========================================
    // SAVED JOB TESTS
    // ==========================================

    test("Unauthenticated user should not access saved jobs", async () => {
        const response = await request(app)
            .get("/saved-jobs");

        expect(response.statusCode).toBe(302);
        expect(response.headers.location).toBe("/login");
    });

    test("Saved job routes should reject invalid job IDs", async () => {
        const seeker = await createJobSeeker();
        const agent = request.agent(app);

        await loginUser(agent, seeker.email);

        let csrfToken = await getCsrfToken(agent);

        const saveResponse = await agent
            .post("/jobs/invalid-id/save")
            .type("form")
            .send({ _csrf: csrfToken });

        expect(saveResponse.statusCode).toBe(400);

        csrfToken = await getCsrfToken(agent);

        const deleteResponse = await agent
            .post("/saved-jobs/invalid-id/delete")
            .type("form")
            .send({ _csrf: csrfToken });

        expect(deleteResponse.statusCode).toBe(400);
    });

    test("Recruiter should not access saved jobs", async () => {
        const recruiter = await createApprovedRecruiter();
        const agent = request.agent(app);

        await loginUser(agent, recruiter.email);

        const response = await agent.get("/saved-jobs");

        expect(response.statusCode).toBe(403);
    });

    test("Job seeker should successfully save an open job", async () => {
        const seeker = await createJobSeeker();
        const recruiter = await createApprovedRecruiter();
        const job = await createTestJob(recruiter);

        const agent = request.agent(app);

        await loginUser(agent, seeker.email);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/jobs/${job._id}/save`)
            .type("form")
            .send({ _csrf: csrfToken });

        expect(response.statusCode).toBe(302);
        expect(response.headers.location).toBe("/saved-jobs");

        const updatedUser = await User.findById(seeker._id);

        expect(
            updatedUser.savedJobs.map(id => id.toString())
        ).toContain(job._id.toString());
    }, 15000);

    test("Saving the same job twice should not create duplicates", async () => {
        const seeker = await createJobSeeker();
        const recruiter = await createApprovedRecruiter();
        const job = await createTestJob(recruiter);

        const agent = request.agent(app);

        await loginUser(agent, seeker.email);

        let csrfToken = await getCsrfToken(agent);

        await agent
            .post(`/jobs/${job._id}/save`)
            .type("form")
            .send({ _csrf: csrfToken });

        csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/jobs/${job._id}/save`)
            .type("form")
            .send({ _csrf: csrfToken });

        expect(response.statusCode).toBe(302);

        const updatedUser = await User.findById(seeker._id);

        const savedCount = updatedUser.savedJobs.filter(
            id => id.toString() === job._id.toString()
        ).length;

        expect(savedCount).toBe(1);
    }, 15000);

    test("Job seeker should not save a closed job", async () => {
        const seeker = await createJobSeeker();
        const recruiter = await createApprovedRecruiter();
        const job = await createTestJob(recruiter, "closed");

        const agent = request.agent(app);

        await loginUser(agent, seeker.email);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/jobs/${job._id}/save`)
            .type("form")
            .send({ _csrf: csrfToken });

        expect(response.statusCode).toBe(404);
        expect(response.text).toContain("Job Not Available");

        const updatedUser = await User.findById(seeker._id);

        expect(
            updatedUser.savedJobs.map(id => id.toString())
        ).not.toContain(job._id.toString());
    });

    test("Job seeker should remove a saved job", async () => {
        const seeker = await createJobSeeker();
        const recruiter = await createApprovedRecruiter();
        const job = await createTestJob(recruiter);

        seeker.savedJobs.push(job._id);
        await seeker.save();

        const agent = request.agent(app);

        await loginUser(agent, seeker.email);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/saved-jobs/${job._id}/delete`)
            .type("form")
            .send({ _csrf: csrfToken });

        expect(response.statusCode).toBe(302);
        expect(response.headers.location).toBe("/saved-jobs");

        const updatedUser = await User.findById(seeker._id);

        expect(
            updatedUser.savedJobs.map(id => id.toString())
        ).not.toContain(job._id.toString());
    });

    // ==========================================
    // COMPANY PROFILE TESTS
    // ==========================================

    test("Unauthenticated user should not access company profile", async () => {
        const response = await request(app)
            .get("/recruiter/company-profile");

        expect(response.statusCode).toBe(302);
        expect(response.headers.location).toBe("/login");
    });

    test("Job seeker should not access recruiter company profile", async () => {
        const seeker = await createJobSeeker();
        const agent = request.agent(app);

        await loginUser(agent, seeker.email);

        const response = await agent.get("/recruiter/company-profile");

        expect(response.statusCode).toBe(403);
    });

    test("Company profile should reject an invalid company name", async () => {
        const recruiter = await createApprovedRecruiter();
        const agent = request.agent(app);

        await loginUser(agent, recruiter.email);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post("/recruiter/company-profile")
            .type("form")
            .send({
                _csrf: csrfToken,
                name: "A",
                website: "https://example.com",
                industry: "Technology",
                location: "Noida",
                description: "Test company description"
            });

        expect(response.statusCode).toBe(400);
        expect(response.text).toContain(
            "Company name must be between 2 and 100 characters."
        );
    });

    test("Recruiter should successfully update company profile", async () => {
        const recruiter = await createApprovedRecruiter();
        const agent = request.agent(app);

        await loginUser(agent, recruiter.email);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post("/recruiter/company-profile")
            .type("form")
            .send({
                _csrf: csrfToken,
                name: "Test Technologies",
                website: "https://example.com",
                industry: "Information Technology",
                location: "Noida",
                description: "A technology company for testing."
            });

        expect(response.statusCode).toBe(200);
        expect(response.text).toContain(
            "Company profile updated successfully."
        );

        const updatedUser = await User.findById(recruiter._id);

        expect(updatedUser.company.name).toBe("Test Technologies");
        expect(updatedUser.company.website).toBe("https://example.com");
        expect(updatedUser.company.industry).toBe(
            "Information Technology"
        );
        expect(updatedUser.company.location).toBe("Noida");
    });

    test("Company profile should reject an invalid website URL", async () => {
        const recruiter = await createApprovedRecruiter();
        const agent = request.agent(app);

        await loginUser(agent, recruiter.email);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post("/recruiter/company-profile")
            .type("form")
            .send({
                _csrf: csrfToken,
                name: "Test Technologies",
                website: "not-a-valid-url",
                industry: "Technology",
                location: "Noida",
                description: "Company description."
            });

        expect(response.statusCode).toBe(400);

        expect(response.text).toContain(
            "Please enter a valid website URL including https://."
        );

        const updatedUser = await User.findById(recruiter._id);

        expect(updatedUser.company.name).toBe("");
    });

    // ==========================================
    // COMPANY LOGO TESTS
    // ==========================================

    test("Recruiter should successfully upload a company logo", async () => {
        const recruiter = await createApprovedRecruiter();
        const agent = request.agent(app);

        await loginUser(agent, recruiter.email);

        const csrfToken = await getCsrfToken(agent);

        const pngBuffer = Buffer.from([
            137, 80, 78, 71, 13, 10, 26, 10
        ]);

        const response = await agent
            .post("/recruiter/company-profile/logo/upload")
            .field("_csrf", csrfToken)
            .attach("logo", pngBuffer, {
                filename: "logo.png",
                contentType: "image/png"
            });

        expect(response.statusCode).toBe(302);
        expect(response.headers.location).toBe(
            "/recruiter/company-profile"
        );

        const updatedUser = await User.findById(recruiter._id);

        expect(updatedUser.company.logo.filename).toContain(
            `company-logos/${recruiter._id}/`
        );
        expect(updatedUser.company.logo.filename).toContain(".png");
        expect(updatedUser.company.logo.originalName).toBe("logo.png");

        expect(
            mockStorageObjects.has(updatedUser.company.logo.filename)
        ).toBe(true);
    });

    test("Company logo upload should reject an invalid image signature", async () => {
        const recruiter = await createApprovedRecruiter();
        const agent = request.agent(app);

        await loginUser(agent, recruiter.email);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post("/recruiter/company-profile/logo/upload")
            .field("_csrf", csrfToken)
            .attach("logo", Buffer.from("not an image"), {
                filename: "fake.png",
                contentType: "image/png"
            });

        expect(response.statusCode).toBe(400);
        expect(response.text).toContain("Invalid Image File");

        const updatedUser = await User.findById(recruiter._id);

        expect(updatedUser.company.logo.filename).toBe("");
    });

    test("Uploading a new company logo should remove the old logo", async () => {
        const recruiter = await createApprovedRecruiter();
        const agent = request.agent(app);

        await loginUser(agent, recruiter.email);

        let csrfToken = await getCsrfToken(agent);

        const pngBuffer = Buffer.from([
            137, 80, 78, 71, 13, 10, 26, 10
        ]);

        await agent
            .post("/recruiter/company-profile/logo/upload")
            .field("_csrf", csrfToken)
            .attach("logo", pngBuffer, {
                filename: "first.png",
                contentType: "image/png"
            });

        let updatedUser = await User.findById(recruiter._id);
        const oldFilename = updatedUser.company.logo.filename;

        expect(mockStorageObjects.has(oldFilename)).toBe(true);

        csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post("/recruiter/company-profile/logo/upload")
            .field("_csrf", csrfToken)
            .attach("logo", pngBuffer, {
                filename: "second.png",
                contentType: "image/png"
            });

        expect(response.statusCode).toBe(302);

        updatedUser = await User.findById(recruiter._id);

        expect(updatedUser.company.logo.filename).not.toBe(oldFilename);
        expect(updatedUser.company.logo.originalName).toBe("second.png");

        expect(mockStorageObjects.has(oldFilename)).toBe(false);

        expect(
            mockStorageObjects.has(updatedUser.company.logo.filename)
        ).toBe(true);
    });

    test("Recruiter should delete their company logo", async () => {
        const recruiter = await createApprovedRecruiter();
        const agent = request.agent(app);

        await loginUser(agent, recruiter.email);

        let csrfToken = await getCsrfToken(agent);

        const pngBuffer = Buffer.from([
            137, 80, 78, 71, 13, 10, 26, 10
        ]);

        await agent
            .post("/recruiter/company-profile/logo/upload")
            .field("_csrf", csrfToken)
            .attach("logo", pngBuffer, {
                filename: "logo.png",
                contentType: "image/png"
            });

        let updatedUser = await User.findById(recruiter._id);
        const filename = updatedUser.company.logo.filename;

        expect(mockStorageObjects.has(filename)).toBe(true);

        csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post("/recruiter/company-profile/logo/delete")
            .type("form")
            .send({ _csrf: csrfToken });

        expect(response.statusCode).toBe(302);

        updatedUser = await User.findById(recruiter._id);

        expect(updatedUser.company.logo.filename).toBe("");
        expect(updatedUser.company.logo.originalName).toBe("");

        expect(mockStorageObjects.has(filename)).toBe(false);
    });

    test("Recruiter should view their uploaded company logo", async () => {
        const recruiter = await createApprovedRecruiter();
        const agent = request.agent(app);

        await loginUser(agent, recruiter.email);

        const csrfToken = await getCsrfToken(agent);

        const pngBuffer = Buffer.from([
            137, 80, 78, 71, 13, 10, 26, 10
        ]);

        await agent
            .post("/recruiter/company-profile/logo/upload")
            .field("_csrf", csrfToken)
            .attach("logo", pngBuffer, {
                filename: "logo.png",
                contentType: "image/png"
            });

        const updatedUser = await User.findById(recruiter._id);

        const response = await agent.get(
            "/recruiter/company-profile/logo/view"
        );

        expect(response.statusCode).toBe(302);
        expect(response.headers.location).toContain(
            "example.supabase.co/storage/v1/object/sign/"
        );
        expect(response.headers.location).toContain("test-token");

        expect(
            mockStorageObjects.has(updatedUser.company.logo.filename)
        ).toBe(true);
    });

});
