
const request = require("supertest");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const app = require("../app");
const User = require("../models/User");
const Job = require("../models/Job");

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
    if (mongoose.connection.readyState === 1) {
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    }
});

// Create admin
const createAdmin = async () => {
    return User.create({
        name: "Admin Test User",
        email: `admin${Date.now()}${Math.random()}@example.com`,
        password: await bcrypt.hash("Password123", 12),
        role: "admin",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });
};

// Create approved job seeker
const createJobSeeker = async () => {
    return User.create({
        name: "Admin Test Seeker",
        email: `seeker${Date.now()}${Math.random()}@example.com`,
        password: await bcrypt.hash("Password123", 12),
        role: "jobSeeker",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });
};

// Create pending recruiter
const createPendingRecruiter = async () => {
    return User.create({
        name: "Pending Test Recruiter",
        email: `pending${Date.now()}${Math.random()}@example.com`,
        password: await bcrypt.hash("Password123", 12),
        role: "recruiter",
        isApproved: false,
        approvalStatus: "pending",
        isSuspended: false
    });
};

// Create test job
const createTestJob = async (recruiterId) => {
    return Job.create({
        title: "Admin Test Developer",
        company: "Admin Test Company",
        description: "We are looking for a developer for admin testing.",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 20000,
        salaryMax: 35000,
        skills: ["Node.js", "Express"],
        postedBy: recruiterId,
        status: "open"
    });
};

// Log in a user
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


describe("Admin Functionality Tests", () => {

    test("Admin should be able to access the admin dashboard", async () => {
        const admin = await createAdmin();
        const agent = request.agent(app);

        const loginResponse = await loginUser(agent, admin.email);

        expect(loginResponse.statusCode).toBe(302);

        const response = await agent.get("/admin/dashboard");

        expect(response.statusCode).toBe(200);
        expect(response.text).toContain("Admin Dashboard");
    });


    test("Non-admin user should not access the admin dashboard", async () => {
        const seeker = await createJobSeeker();
        const agent = request.agent(app);

        const loginResponse = await loginUser(agent, seeker.email);

        expect(loginResponse.statusCode).toBe(302);

        const response = await agent.get("/admin/dashboard");

        expect(response.statusCode).toBe(403);
    });


    test("Admin should be able to view all users", async () => {
        const admin = await createAdmin();
        const seeker = await createJobSeeker();

        const agent = request.agent(app);

        const loginResponse = await loginUser(agent, admin.email);

        expect(loginResponse.statusCode).toBe(302);

        const response = await agent.get("/admin/users");

        expect(response.statusCode).toBe(200);
        expect(response.text).toContain(seeker.email);
    });


    test("Admin should be able to approve a pending recruiter", async () => {
        const admin = await createAdmin();
        const recruiter = await createPendingRecruiter();

        const agent = request.agent(app);

        const loginResponse = await loginUser(agent, admin.email);

        expect(loginResponse.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/admin/recruiters/${recruiter._id}/approve`)
            .type("form")
            .send({ _csrf: csrfToken });

        expect(response.statusCode).toBe(302);
        expect(response.headers.location).toBe("/admin/pending-recruiters");

        const updatedRecruiter = await User.findById(recruiter._id);

        expect(updatedRecruiter.isApproved).toBe(true);
        expect(updatedRecruiter.approvalStatus).toBe("approved");
    });


    test("Admin should be able to reject a pending recruiter", async () => {
        const admin = await createAdmin();
        const recruiter = await createPendingRecruiter();

        const agent = request.agent(app);

        const loginResponse = await loginUser(agent, admin.email);

        expect(loginResponse.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/admin/recruiters/${recruiter._id}/reject`)
            .type("form")
            .send({ _csrf: csrfToken });

        expect(response.statusCode).toBe(302);
        expect(response.headers.location).toBe("/admin/pending-recruiters");

        const updatedRecruiter = await User.findById(recruiter._id);

        expect(updatedRecruiter.isApproved).toBe(false);
        expect(updatedRecruiter.approvalStatus).toBe("rejected");
    });


    test("Admin should be able to suspend and reactivate a user", async () => {
        const admin = await createAdmin();
        const seeker = await createJobSeeker();

        const agent = request.agent(app);

        const loginResponse = await loginUser(agent, admin.email);

        expect(loginResponse.statusCode).toBe(302);

        let csrfToken = await getCsrfToken(agent);

        const suspendResponse = await agent
            .post(`/admin/users/${seeker._id}/suspend`)
            .type("form")
            .send({ _csrf: csrfToken });

        expect(suspendResponse.statusCode).toBe(302);
        expect(suspendResponse.headers.location).toBe("/admin/users");

        let updatedSeeker = await User.findById(seeker._id);

        expect(updatedSeeker.isSuspended).toBe(true);

        csrfToken = await getCsrfToken(agent);

        const reactivateResponse = await agent
            .post(`/admin/users/${seeker._id}/reactivate`)
            .type("form")
            .send({ _csrf: csrfToken });

        expect(reactivateResponse.statusCode).toBe(302);
        expect(reactivateResponse.headers.location).toBe("/admin/users");

        updatedSeeker = await User.findById(seeker._id);

        expect(updatedSeeker.isSuspended).toBe(false);
    }, 15000);


    test("Admin should be able to close an open job", async () => {
        const admin = await createAdmin();
        const recruiter = await createPendingRecruiter();

        const job = await createTestJob(recruiter._id);

        const agent = request.agent(app);

        const loginResponse = await loginUser(agent, admin.email);

        expect(loginResponse.statusCode).toBe(302);

        const csrfToken = await getCsrfToken(agent);

        const response = await agent
            .post(`/admin/jobs/${job._id}/close`)
            .type("form")
            .send({ _csrf: csrfToken });

        expect(response.statusCode).toBe(302);
        expect(response.headers.location).toBe("/admin/jobs");

        const updatedJob = await Job.findById(job._id);

        expect(updatedJob.status).toBe("closed");
    });

    test("Unauthenticated user should not access admin routes", async () => {
    const routes = [
        "/admin/dashboard",
        "/admin/users",
        "/admin/pending-recruiters"
    ];

    for (const route of routes) {
        const response = await request(app).get(route);

        expect(response.statusCode).toBe(302);
        expect(response.headers.location).toBe("/login");
    }
  });


  test("Non-admin user should not approve or reject recruiters", async () => {
    const recruiter = await createPendingRecruiter();
    const seeker = await createJobSeeker();

    const agent = request.agent(app);

    await loginUser(agent, seeker.email);

    let csrfToken = await getCsrfToken(agent);

    const approveResponse = await agent
        .post(`/admin/recruiters/${recruiter._id}/approve`)
        .type("form")
        .send({ _csrf: csrfToken });

    expect(approveResponse.statusCode).toBe(403);

    csrfToken = await getCsrfToken(agent);

    const rejectResponse = await agent
        .post(`/admin/recruiters/${recruiter._id}/reject`)
        .type("form")
        .send({ _csrf: csrfToken });

    expect(rejectResponse.statusCode).toBe(403);

    const updatedRecruiter = await User.findById(recruiter._id);

    expect(updatedRecruiter.approvalStatus).toBe("pending");
    expect(updatedRecruiter.isApproved).toBe(false);
  });



  test("Admin should not be able to suspend their own account", async () => {
    const admin = await createAdmin();

    const agent = request.agent(app);

    await loginUser(agent, admin.email);

    const csrfToken = await getCsrfToken(agent);

    const response = await agent
        .post(`/admin/users/${admin._id}/suspend`)
        .type("form")
        .send({ _csrf: csrfToken });

    expect(response.statusCode).toBe(404);

    const updatedAdmin = await User.findById(admin._id);

    expect(updatedAdmin.isSuspended).toBe(false);
});


 test("Admin routes should reject invalid MongoDB IDs", async () => {
    const admin = await createAdmin();

    const agent = request.agent(app);

    await loginUser(agent, admin.email);

    const csrfToken = await getCsrfToken(agent);

    const response = await agent
        .post("/admin/recruiters/invalid-id/approve")
        .type("form")
        .send({ _csrf: csrfToken });

    expect(response.statusCode).toBe(400);
    expect(response.text).toContain("Invalid resource ID.");
  });

  test("Admin should not close an already closed job", async () => {
    const admin = await createAdmin();
    const recruiter = await createPendingRecruiter();

    const job = await createTestJob(recruiter._id);

    job.status = "closed";
    await job.save();

    const agent = request.agent(app);

    await loginUser(agent, admin.email);

    const csrfToken = await getCsrfToken(agent);

    const response = await agent
        .post(`/admin/jobs/${job._id}/close`)
        .type("form")
        .send({ _csrf: csrfToken });

    expect(response.statusCode).toBe(404);
    expect(response.text).toContain("Open job not found.");

    const updatedJob = await Job.findById(job._id);

    expect(updatedJob.status).toBe("closed");
 });

 test("Admin should not reactivate a user who is not suspended", async () => {
    const admin = await createAdmin();
    const seeker = await createJobSeeker();

    const agent = request.agent(app);

    await loginUser(agent, admin.email);

    const csrfToken = await getCsrfToken(agent);

    const response = await agent
        .post(`/admin/users/${seeker._id}/reactivate`)
        .type("form")
        .send({ _csrf: csrfToken });

    expect(response.statusCode).toBe(404);
    expect(response.text).toContain("Suspended user not found.");

    const updatedSeeker = await User.findById(seeker._id);

    expect(updatedSeeker.isSuspended).toBe(false);
  });

  test("Admin should not approve an already rejected recruiter", async () => {
    const admin = await createAdmin();
    const recruiter = await createPendingRecruiter();

    recruiter.approvalStatus = "rejected";
    recruiter.isApproved = false;

    await recruiter.save();

    const agent = request.agent(app);

    await loginUser(agent, admin.email);

    const csrfToken = await getCsrfToken(agent);

    const response = await agent
        .post(`/admin/recruiters/${recruiter._id}/approve`)
        .type("form")
        .send({ _csrf: csrfToken });

    expect(response.statusCode).toBe(404);
    expect(response.text).toContain("Pending recruiter not found.");

    const updatedRecruiter = await User.findById(recruiter._id);

    expect(updatedRecruiter.approvalStatus).toBe("rejected");
    expect(updatedRecruiter.isApproved).toBe(false);
  });

  test("Admin users page should reject invalid search and filters", async () => {
    const admin = await createAdmin();
    const agent = request.agent(app);

    await loginUser(agent, admin.email);

    const invalidSearch = await agent
        .get("/admin/users")
        .query({ search: "a".repeat(101) });

    expect(invalidSearch.statusCode).toBe(400);

    const invalidRole = await agent
        .get("/admin/users")
        .query({ role: "superuser" });

    expect(invalidRole.statusCode).toBe(400);

    const invalidPage = await agent
        .get("/admin/users")
        .query({ page: 0 });

    expect(invalidPage.statusCode).toBe(400);
});

test("Admin jobs page should reject invalid filters", async () => {
    const admin = await createAdmin();
    const agent = request.agent(app);

    await loginUser(agent, admin.email);

    const invalidStatus = await agent
        .get("/admin/jobs")
        .query({ status: "pending" });

    expect(invalidStatus.statusCode).toBe(400);

    const invalidPage = await agent
        .get("/admin/jobs")
        .query({ page: 0 });

    expect(invalidPage.statusCode).toBe(400);
});

test("Admin reports page should reject invalid filters", async () => {
    const admin = await createAdmin();
    const agent = request.agent(app);

    await loginUser(agent, admin.email);

    const invalidStatus = await agent
        .get("/admin/reports")
        .query({ status: "pending-review" });

    expect(invalidStatus.statusCode).toBe(400);

    const invalidPage = await agent
        .get("/admin/reports")
        .query({ page: 0 });

    expect(invalidPage.statusCode).toBe(400);
});

test("Unauthenticated user should not access admin reports", async () => {
    const response = await request(app)
        .get("/admin/reports");

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe("/login");
});

test("Admin should not update report with invalid status", async () => {
    const admin = await createAdmin();
    const agent = request.agent(app);

    await loginUser(agent, admin.email);

    const csrfToken = await getCsrfToken(agent);

    const reportId = new mongoose.Types.ObjectId();

    const response = await agent
        .post(`/admin/reports/${reportId}/status`)
        .type("form")
        .send({
            _csrf: csrfToken,
            status: "pending-review"
        });

    expect(response.statusCode).toBe(400);
});

test("Non-admin user should not update report status", async () => {
    const seeker = await createJobSeeker();
    const agent = request.agent(app);

    await loginUser(agent, seeker.email);

    const csrfToken = await getCsrfToken(agent);

    const reportId = new mongoose.Types.ObjectId();

    const response = await agent
        .post(`/admin/reports/${reportId}/status`)
        .type("form")
        .send({
            _csrf: csrfToken,
            status: "resolved"
        });

    expect(response.statusCode).toBe(403);
});


});
