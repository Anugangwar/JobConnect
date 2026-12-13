
const request = require("supertest");
const mongoose = require("mongoose");
const app = require("../app");
const User = require("../models/User");
const bcrypt = require("bcryptjs");
const Job = require("../models/Job");



  const getCsrfToken = async (agent) => {
    const response = await agent.get("/register");

    const tokenMatch = response.text.match(
        /name="_csrf"[^>]*value="([^"]+)"/
    );

    expect(tokenMatch).not.toBeNull();

    return tokenMatch[1];
 };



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

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
        // Remove test data and close the connection.
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    }
  });


  describe("Authentication Page Tests", () => {


    test("Registration with missing fields should return HTTP 400", async () => {
     const agent = request.agent(app);
     const csrfToken = await getCsrfToken(agent);

     const response = await agent
        .post("/register")
        .type("form")
        .send({
            _csrf: csrfToken,
            name: "",
            email: "",
            password: "",
            confirmPassword: "",
            role: "jobSeeker"
        });

      expect(response.statusCode).toBe(400);
      expect(response.text).toContain("Name is required.");
   });

   test("Registration with invalid email should return HTTP 400", async () => {
     const agent = request.agent(app);
     const csrfToken = await getCsrfToken(agent);

     const response = await agent
        .post("/register")
        .type("form")
        .send({
            _csrf: csrfToken,
            name: "Test User",
            email: "invalid-email",
            password: "Password123",
            confirmPassword: "Password123",
            role: "jobSeeker"
        });

      expect(response.statusCode).toBe(400);
      expect(response.text).toContain("Enter a valid email address.");
    });

    test("Registration with mismatched passwords should return HTTP 400", async () => {
     const agent = request.agent(app);
     const csrfToken = await getCsrfToken(agent);

     const response = await agent
        .post("/register")
        .type("form")
        .send({
            _csrf: csrfToken,
            name: "Test User",
            email: "testuser@example.com",
            password: "Password123",
            confirmPassword: "Different123",
            role: "jobSeeker"
        });

     expect(response.statusCode).toBe(400);
     expect(response.text).toContain("Passwords do not match.");
    });

    test("Registration with invalid role should return HTTP 400", async () => {
     const agent = request.agent(app);
     const csrfToken = await getCsrfToken(agent);

     const response = await agent
        .post("/register")
        .type("form")
        .send({
            _csrf: csrfToken,
            name: "Test User",
            email: "testuser@example.com",
            password: "Password123",
            confirmPassword: "Password123",
            role: "admin"
        });

     expect(response.statusCode).toBe(400);
     expect(response.text).toContain("Invalid account role.");
    });


    test("User should register successfully with valid details", async () => {
     const agent = request.agent(app);

     const csrfToken = await getCsrfToken(agent);

     const email = `test${Date.now()}@example.com`;
     const password = "Password123";

     const response = await agent
        .post("/register")
        .type("form")
        .send({
            _csrf: csrfToken,
            name: "Test User",
            email,
            password,
            confirmPassword: password,
            role: "jobSeeker"
        });

      // Check successful registration redirect
     expect(response.statusCode).toBe(302);
     expect(response.headers.location).toBe("/login");

      // Check whether user exists in test database
     const savedUser = await User.findOne({ email }).select("+password");

     expect(savedUser).not.toBeNull();
     expect(savedUser.name).toBe("Test User");
     expect(savedUser.role).toBe("jobSeeker");

     // Password should not be stored as plain text
     expect(savedUser.password).not.toBe(password);

      const isPasswordValid = await bcrypt.compare(
        password,
        savedUser.password
      );

     expect(isPasswordValid).toBe(true);
    });

    test("Registration with an existing email should return HTTP 409", async () => {
      const email = `duplicate${Date.now()}@example.com`;

      // Create an existing user
      await User.create({
        name: "Existing User",
        email,
        password: "HashedPassword123",
        role: "jobSeeker",
        isApproved: true,
        approvalStatus: "approved"
      });

     const agent = request.agent(app);
     const csrfToken = await getCsrfToken(agent);

     const response = await agent
        .post("/register")
        .type("form")
        .send({
            _csrf: csrfToken,
            name: "Another User",
            email,
            password: "Password123",
            confirmPassword: "Password123",
            role: "jobSeeker"
      });

     expect(response.statusCode).toBe(409);
     expect(response.text).toContain(
        "An account with this email already exists."
      );
   });


    test("Login page should return HTTP 200", async () => {
        const response = await request(app).get("/login");

        expect(response.statusCode).toBe(200);
    });

    test("Login with incorrect password should return HTTP 401", async () => {
    const email = `login${Date.now()}@example.com`;
    const password = "Password123";

    // Create a test user with a hashed password
    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Login Test User",
        email,
        password: hashedPassword,
        role: "jobSeeker",
        isApproved: true,
        approvalStatus: "approved"
    });

    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);

    const response = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password: "WrongPassword123"
        });

    expect(response.statusCode).toBe(401);
    expect(response.text).toContain("Invalid email or password.");
});

test("Login with an unregistered email should return HTTP 401", async () => {
    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);

    const response = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email: `unknown${Date.now()}@example.com`,
            password: "Password123"
        });

    expect(response.statusCode).toBe(401);
    expect(response.text).toContain("Invalid email or password.");
});

test("Login with missing fields should return HTTP 400", async () => {
    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);

    const response = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email: "",
            password: ""
        });

    expect(response.statusCode).toBe(400);
    expect(response.text).toContain("Email is required.");
});

test("User should login successfully with valid credentials", async () => {
    const email = `success${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Successful Login User",
        email,
        password: hashedPassword,
        role: "jobSeeker",
        isApproved: true,
        approvalStatus: "approved"
    });

    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);

    const response = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe("/");
});


test("Logged-in user should access job seeker dashboard", async () => {
    const email = `dashboard${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Dashboard Test User",
        email,
        password: hashedPassword,
        role: "jobSeeker",
        isApproved: true,
        approvalStatus: "approved"
    });

    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);

    // Login
    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);
    expect(loginResponse.headers.location).toBe("/");

    // Access protected dashboard using the same session
    const dashboardResponse = await agent.get("/jobseeker/dashboard");

    expect(dashboardResponse.statusCode).toBe(200);
});

    test("Registration page should return HTTP 200", async () => {
        const response = await request(app).get("/register");

        expect(response.statusCode).toBe(200);
    });

    test("Unauthenticated user should be redirected from dashboard", async () => {
      const response = await request(app).get("/jobseeker/dashboard");

      expect(response.statusCode).toBe(302);
      expect(response.headers.location).toBe("/login");
    });

    test("Unauthenticated user should be redirected from recruiter dashboard", async () => {
      const response = await request(app).get("/recruiter/dashboard");

      expect(response.statusCode).toBe(302);
      expect(response.headers.location).toBe("/login");
    });

    test("Unauthenticated user should be redirected from admin dashboard", async () => {
      const response = await request(app).get("/admin/dashboard");

      expect(response.statusCode).toBe(302);
      expect(response.headers.location).toBe("/login");
    });

    test("Logout should redirect user to login page", async () => {
      const agent = request.agent(app);

      // First, get the login page to obtain a CSRF token
       const page = await agent.get("/login");

       const tokenMatch = page.text.match(
         /name="_csrf"[^>]*value="([^"]+)"/
        );

       expect(tokenMatch).not.toBeNull();

       const csrfToken = tokenMatch[1];

       // Now send logout request with the valid token
       const response = await agent
        .post("/logout")
        .type("form")
        .send({ _csrf: csrfToken });

       expect(response.statusCode).toBe(302);
       expect(response.headers.location).toBe("/login");
    });


    test("Session should be destroyed after logout", async () => {
      const agent = request.agent(app);

      // Get CSRF token
      const page = await agent.get("/login");

       const tokenMatch = page.text.match(
          /name="_csrf"[^>]*value="([^"]+)"/
       );

       expect(tokenMatch).not.toBeNull();

       const csrfToken = tokenMatch[1];

       // Logout
       await agent
        .post("/logout")
        .type("form")
        .send({ _csrf: csrfToken });

       // Try accessing protected dashboard
       const response = await agent.get("/jobseeker/dashboard");

       expect(response.statusCode).toBe(302);
       expect(response.headers.location).toBe("/login");
    });

    test("Job seeker should not access recruiter dashboard", async () => {
    const email = `role${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Role Test User",
        email,
        password: hashedPassword,
        role: "jobSeeker",
        isApproved: true,
        approvalStatus: "approved"
    });

    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
    .post("/login")
    .type("form")
    .send({
        _csrf: csrfToken,
        email,
        password
    });

expect(loginResponse.statusCode).toBe(302);
expect(loginResponse.headers.location).toBe("/");

    const response = await agent.get("/recruiter/dashboard");

    expect(response.statusCode).toBe(403);
    expect(response.text).toContain("Access Denied");
});


test("Recruiter should not access job seeker dashboard", async () => {
    const email = `recruiter${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Recruiter Test User",
        email,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved"
    });

    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);
    expect(loginResponse.headers.location).toBe("/");

    const response = await agent.get("/jobseeker/dashboard");

    expect(response.statusCode).toBe(403);
    expect(response.text).toContain("Access Denied");
});



test("Job seeker should not access admin dashboard", async () => {
    const email = `admincheck${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Admin Access Test",
        email,
        password: hashedPassword,
        role: "jobSeeker",
        isApproved: true,
        approvalStatus: "approved"
    });

    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    const response = await agent.get("/admin/dashboard");

    expect(response.statusCode).toBe(403);
    expect(response.text).toContain("Access Denied");
});



test("Recruiter should not access admin dashboard", async () => {
    const email = `recruiteradmin${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Recruiter Admin Test",
        email,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved"
    });

    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    const response = await agent.get("/admin/dashboard");

    expect(response.statusCode).toBe(403);
    expect(response.text).toContain("Access Denied");
});



test("Approved admin should access admin dashboard", async () => {
    const email = `admin${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Admin Test User",
        email,
        password: hashedPassword,
        role: "admin",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);
    expect(loginResponse.headers.location).toBe("/");

    const response = await agent.get("/admin/dashboard");

    expect(response.statusCode).toBe(200);
});



test("Suspended job seeker should not access dashboard", async () => {
    const email = `suspended${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Suspended Test User",
        email,
        password: hashedPassword,
        role: "jobSeeker",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: true
    });

    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    const response = await agent.get("/jobseeker/dashboard");

    expect(response.statusCode).toBe(403);
    expect(response.text).toContain("Account Suspended");
}, 15000);



test("Suspended recruiter should not access recruiter dashboard", async () => {
    const email = `suspendedrecruiter${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Suspended Recruiter",
        email,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: true
    });

    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    const response = await agent.get("/recruiter/dashboard");

    expect(response.statusCode).toBe(403);
    expect(response.text).toContain("Account Suspended");
});

test("Suspended admin should not access admin dashboard", async () => {
    const email = `suspendedadmin${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Suspended Admin",
        email,
        password: hashedPassword,
        role: "admin",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: true
    });

    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    const response = await agent.get("/admin/dashboard");

    expect(response.statusCode).toBe(403);
    expect(response.text).toContain("Account Suspended");
});


test("Unapproved recruiter should not access recruiter dashboard", async () => {
    const email = `pendingrecruiter${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Pending Recruiter",
        email,
        password: hashedPassword,
        role: "recruiter",
        isApproved: false,
        approvalStatus: "pending",
        isSuspended: false
    });

    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    const response = await agent.get("/recruiter/dashboard");

    expect(response.statusCode).toBe(403);
    expect(response.text).toContain("Approval Pending");
});

test("Approved recruiter should access recruiter dashboard", async () => {
    const email = `approvedrecruiter${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Approved Recruiter",
        email,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    const response = await agent.get("/recruiter/dashboard");

    expect(response.statusCode).toBe(200);
});

test("Approved recruiter should be able to create a job", async () => {
    const email = `jobcreator${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    const recruiter = await User.create({
        name: "Job Creator",
        email,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);

    // Login
    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

// Get a fresh CSRF token after login
const freshCsrfToken = await getCsrfToken(agent);

// Create job
const jobResponse = await agent
    .post("/recruiter/jobs")
    .type("form")
    .send({
        _csrf: freshCsrfToken,
        title: "Junior Node.js Developer",
        company: "Appvista Digital Solutions",
        description: "We are looking for a junior Node.js developer to join our development team.",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: "20000",
        salaryMax: "35000",
        skills: "Node.js, Express, MongoDB"
    });

    expect(jobResponse.statusCode).toBe(302);
    expect(jobResponse.headers.location).toBe("/recruiter/jobs");

    // Verify job was saved in MongoDB
    const createdJob = await Job.findOne({
        title: "Junior Node.js Developer",
        postedBy: recruiter._id
    });

    expect(createdJob).not.toBeNull();
    expect(createdJob.company).toBe("Appvista Digital Solutions");
    expect(createdJob.location).toBe("Noida");
    expect(createdJob.employmentType).toBe("full-time");
    expect(createdJob.status).toBe("open");
    expect(createdJob.salaryMin).toBe(20000);
    expect(createdJob.salaryMax).toBe(35000);
    expect(createdJob.skills).toEqual([
        "Node.js",
        "Express",
        "MongoDB"
    ]);
});



test("Recruiter should not be able to create a job with a short title", async () => {
    const email = `invalidjob${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Invalid Job Recruiter",
        email,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    const agent = request.agent(app);

    let csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    csrfToken = await getCsrfToken(agent);

    const jobResponse = await agent
        .post("/recruiter/jobs")
        .type("form")
        .send({
            _csrf: csrfToken,
            title: "JS",
            company: "Appvista Digital Solutions",
            description: "We are looking for a junior Node.js developer.",
            location: "Noida",
            employmentType: "full-time",
            experienceLevel: "fresher",
            salaryMin: "20000",
            salaryMax: "35000",
            skills: "Node.js, Express"
        });

    expect(jobResponse.statusCode).toBe(400);

    expect(jobResponse.text).toContain("title");
});



test("Recruiter should not be able to create a job with negative salary", async () => {
    const email = `negativesalary${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Salary Test Recruiter",
        email,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    const agent = request.agent(app);

    let csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    csrfToken = await getCsrfToken(agent);

    const jobResponse = await agent
        .post("/recruiter/jobs")
        .type("form")
        .send({
            _csrf: csrfToken,
            title: "Junior Developer",
            company: "Appvista Digital Solutions",
            description: "We are looking for a junior Node.js developer.",
            location: "Noida",
            employmentType: "full-time",
            experienceLevel: "fresher",
            salaryMin: "-5000",
            salaryMax: "35000",
            skills: "Node.js, Express"
        });

    expect(jobResponse.statusCode).toBe(400);

    expect(jobResponse.text).toContain("salary");
});


test("Recruiter should not be able to create a job when minimum salary exceeds maximum salary", async () => {
    const email = `salaryrange${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Salary Range Recruiter",
        email,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    const agent = request.agent(app);

    let csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    csrfToken = await getCsrfToken(agent);

    const jobResponse = await agent
        .post("/recruiter/jobs")
        .type("form")
        .send({
            _csrf: csrfToken,
            title: "Junior Developer",
            company: "Appvista Digital Solutions",
            description: "We are looking for a junior Node.js developer.",
            location: "Noida",
            employmentType: "full-time",
            experienceLevel: "fresher",
            salaryMin: "50000",
            salaryMax: "30000",
            skills: "Node.js, Express"
        });

    expect(jobResponse.statusCode).toBe(400);
    expect(jobResponse.text.toLowerCase()).toContain("salary");
});



test("Recruiter should not be able to create a job with an invalid employment type", async () => {
    const email = `invalidtype${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Employment Type Recruiter",
        email,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    const agent = request.agent(app);

    let csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    csrfToken = await getCsrfToken(agent);

    const jobResponse = await agent
        .post("/recruiter/jobs")
        .type("form")
        .send({
            _csrf: csrfToken,
            title: "Junior Developer",
            company: "Appvista Digital Solutions",
            description: "We are looking for a junior Node.js developer.",
            location: "Noida",
            employmentType: "permanent",
            experienceLevel: "fresher",
            salaryMin: "20000",
            salaryMax: "35000",
            skills: "Node.js, Express"
        });

    expect(jobResponse.statusCode).toBe(400);
});



test("Recruiter should not be able to edit another recruiter's job", async () => {
    const password = "Password123";
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create first recruiter (job owner)
    const owner = await User.create({
        name: "Job Owner",
        email: `owner${Date.now()}@example.com`,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    // Create second recruiter (unauthorized user)
    const otherRecruiter = await User.create({
        name: "Other Recruiter",
        email: `other${Date.now()}@example.com`,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    // Create a job owned by the first recruiter
    const job = await Job.create({
        title: "Junior Node.js Developer",
        company: "Appvista Digital Solutions",
        description: "We are looking for a junior Node.js developer.",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 20000,
        salaryMax: 35000,
        skills: ["Node.js", "Express"],
        postedBy: owner._id
    });

    // Login as the second recruiter
    const agent = request.agent(app);

    let csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email: otherRecruiter.email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    // Get fresh CSRF token
    csrfToken = await getCsrfToken(agent);

    // Attempt to edit the first recruiter's job
    const editResponse = await agent
        .put(`/recruiter/jobs/${job._id}`)
        .type("form")
        .send({
            _csrf: csrfToken,
            title: "Hacked Job Title",
            company: "Appvista Digital Solutions",
            description: "Trying to change another recruiter's job.",
            location: "Noida",
            employmentType: "full-time",
            experienceLevel: "fresher",
            salaryMin: "20000",
            salaryMax: "35000"
        });

    expect(editResponse.statusCode).toBe(404);

    // Verify original job remains unchanged
    const unchangedJob = await Job.findById(job._id);

    expect(unchangedJob.title).toBe("Junior Node.js Developer");
    expect(unchangedJob.postedBy.toString()).toBe(owner._id.toString());
});


test("Recruiter should not be able to delete another recruiter's job", async () => {
    const password = "Password123";
    const hashedPassword = await bcrypt.hash(password, 12);

    const owner = await User.create({
        name: "Delete Job Owner",
        email: `deleteowner${Date.now()}@example.com`,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    const otherRecruiter = await User.create({
        name: "Unauthorized Recruiter",
        email: `deleteother${Date.now()}@example.com`,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    const job = await Job.create({
        title: "Junior React Developer",
        company: "Appvista Digital Solutions",
        description: "We are looking for a junior React developer.",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 20000,
        salaryMax: 35000,
        skills: ["React", "JavaScript"],
        postedBy: owner._id
    });

    const agent = request.agent(app);

    let csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email: otherRecruiter.email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    csrfToken = await getCsrfToken(agent);

    const deleteResponse = await agent
        .delete(`/recruiter/jobs/${job._id}`)
        .type("form")
        .send({
            _csrf: csrfToken
        });

    expect(deleteResponse.statusCode).toBe(404);

    const existingJob = await Job.findById(job._id);

    expect(existingJob).not.toBeNull();
    expect(existingJob.postedBy.toString()).toBe(owner._id.toString());
});


test("Unauthenticated user should not be able to create a job", async () => {
    const agent = request.agent(app);

    // First obtain a valid CSRF token
    const csrfToken = await getCsrfToken(agent);

    const response = await agent
        .post("/recruiter/jobs")
        .type("form")
        .send({
            _csrf: csrfToken,
            title: "Junior Developer",
            company: "Appvista Digital Solutions",
            description: "We are looking for a junior developer.",
            location: "Noida",
            employmentType: "full-time",
            experienceLevel: "fresher"
        });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe("/login");
});


test("Recruiter should be able to delete their own job", async () => {
    const email = `deleteownjob${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    // Create an approved recruiter
    const recruiter = await User.create({
        name: "Delete Own Job Recruiter",
        email,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    // Create a job owned by this recruiter
    const job = await Job.create({
        title: "Junior React Developer",
        company: "Appvista Digital Solutions",
        description: "We are looking for a junior React developer.",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 20000,
        salaryMax: 35000,
        skills: ["React", "JavaScript"],
        postedBy: recruiter._id
    });

    const agent = request.agent(app);

    // Get CSRF token
    let csrfToken = await getCsrfToken(agent);

    // Login as job owner
    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    // Get fresh CSRF token after login
    csrfToken = await getCsrfToken(agent);

    // Delete the recruiter's own job
    const deleteResponse = await agent
        .delete(`/recruiter/jobs/${job._id}`)
        .type("form")
        .send({
            _csrf: csrfToken
        });

    expect(deleteResponse.statusCode).toBe(302);
    expect(deleteResponse.headers.location).toBe("/recruiter/jobs");

    // Verify job was deleted from MongoDB
    const deletedJob = await Job.findById(job._id);

    expect(deletedJob).toBeNull();
});


test("Job seeker should not be able to create a job", async () => {
    const email = `jobseeker${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
        name: "Test Job Seeker",
        email,
        password: hashedPassword,
        role: "jobSeeker",
        isSuspended: false
    });

    const agent = request.agent(app);

    let csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    csrfToken = await getCsrfToken(agent);

    const jobResponse = await agent
        .post("/recruiter/jobs")
        .type("form")
        .send({
            _csrf: csrfToken,
            title: "Junior Developer",
            company: "Appvista Digital Solutions",
            description: "We are looking for a junior developer.",
            location: "Noida",
            employmentType: "full-time",
            experienceLevel: "fresher"
        });

    expect(jobResponse.statusCode).toBe(403);
});


test("Recruiter should be able to update their own job", async () => {
    const email = `updatejob${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    const recruiter = await User.create({
        name: "Update Job Recruiter",
        email,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    const job = await Job.create({
        title: "Junior Developer",
        company: "Appvista Digital Solutions",
        description: "We are looking for a junior developer.",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 20000,
        salaryMax: 35000,
        skills: ["Node.js"],
        postedBy: recruiter._id
    });

    const agent = request.agent(app);

    let csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    csrfToken = await getCsrfToken(agent);

    const updateResponse = await agent
        .put(`/recruiter/jobs/${job._id}`)
        .type("form")
        .send({
            _csrf: csrfToken,
            title: "Senior Node.js Developer",
            company: "Appvista Digital Solutions",
            description: "We are looking for an experienced Node.js developer.",
            location: "Noida",
            employmentType: "full-time",
            experienceLevel: "3-5 years",
            salaryMin: "40000",
            salaryMax: "60000",
            skills: "Node.js, Express, MongoDB"
        });

    expect(updateResponse.statusCode).toBe(302);
    expect(updateResponse.headers.location).toBe("/recruiter/jobs");

    const updatedJob = await Job.findById(job._id);

    expect(updatedJob.title).toBe("Senior Node.js Developer");
    expect(updatedJob.salaryMin).toBe(40000);
    expect(updatedJob.salaryMax).toBe(60000);
    expect(updatedJob.skills).toEqual([
        "Node.js",
        "Express",
        "MongoDB"
    ]);
});


test("Recruiter should be able to view their own jobs", async () => {
    const email = `viewjobs${Date.now()}@example.com`;
    const password = "Password123";

    const hashedPassword = await bcrypt.hash(password, 12);

    // Create an approved recruiter
    const recruiter = await User.create({
        name: "View Jobs Recruiter",
        email,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    // Create a job belonging to this recruiter
    await Job.create({
        title: "Junior React Developer",
        company: "Appvista Digital Solutions",
        description: "We are looking for a junior React developer.",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 20000,
        salaryMax: 35000,
        skills: ["React", "JavaScript"],
        postedBy: recruiter._id
    });

    const agent = request.agent(app);

    let csrfToken = await getCsrfToken(agent);

    // Login as recruiter
    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    // Access My Jobs page
    const jobsResponse = await agent.get("/recruiter/jobs");

    expect(jobsResponse.statusCode).toBe(200);
    expect(jobsResponse.text).toContain("Junior React Developer");
    expect(jobsResponse.text).toContain("Appvista Digital Solutions");
});


test("Unauthenticated user should not access recruiter jobs", async () => {
    const response = await request(app).get("/recruiter/jobs");

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe("/login");
});


test("Job seeker should not access recruiter jobs", async () => {
    const email = `blocked${Date.now()}@example.com`;
    const password = "Password123";
    const hashedPassword = await bcrypt.hash(password, 12);

await User.create({
    name: "Blocked Job Seeker",
    email,
    password: hashedPassword,
    role: "jobSeeker",
    isApproved: true,
    approvalStatus: "approved",
    isSuspended: false
});

    const agent = request.agent(app);

    let csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    const response = await agent.get("/recruiter/jobs");

    expect(response.statusCode).toBe(403);
    expect(response.text).toContain("Access Denied");
});


test("Recruiter should only see their own jobs", async () => {
    const password = "Password123";
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create first recruiter
    const recruiter1Email = `recruiter1${Date.now()}@example.com`;

    const recruiter1 = await User.create({
        name: "Recruiter One",
        email: recruiter1Email,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    // Create second recruiter
    const recruiter2 = await User.create({
        name: "Recruiter Two",
        email: `recruiter2${Date.now()}@example.com`,
        password: hashedPassword,
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    // Create job for recruiter one
    await Job.create({
        title: "Recruiter One React Developer",
        company: "Company One",
        description: "React developer required for company one.",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 20000,
        salaryMax: 35000,
        skills: ["React"],
        postedBy: recruiter1._id
    });

    // Create job for recruiter two
    await Job.create({
        title: "Recruiter Two Node Developer",
        company: "Company Two",
        description: "Node developer required for company two.",
        location: "Delhi",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 25000,
        salaryMax: 40000,
        skills: ["Node.js"],
        postedBy: recruiter2._id
    });

    // Login as recruiter one
    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);

    const loginResponse = await agent
        .post("/login")
        .type("form")
        .send({
            _csrf: csrfToken,
            email: recruiter1Email,
            password
        });

    expect(loginResponse.statusCode).toBe(302);

    // Open My Jobs page
    const response = await agent.get("/recruiter/jobs");

    expect(response.statusCode).toBe(200);

    // Own job should appear
    expect(response.text).toContain("Recruiter One React Developer");

    // Other recruiter's job should not appear
    expect(response.text).not.toContain("Recruiter Two Node Developer");
});



test("Public user should be able to view an open job's details", async () => {
    const recruiter = await User.create({
        name: "Details Test Recruiter",
        email: `details${Date.now()}@example.com`,
        password: await bcrypt.hash("Password123", 12),
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    const job = await Job.create({
        title: "MERN Stack Developer",
        company: "Appvista Digital Solutions",
        description: "We are looking for a skilled MERN Stack Developer.",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 25000,
        salaryMax: 40000,
        skills: ["MongoDB", "Express", "React", "Node.js"],
        postedBy: recruiter._id,
        status: "open"
    });

    const response = await request(app).get(`/jobs/${job._id}`);

    expect(response.statusCode).toBe(200);
    expect(response.text).toContain("MERN Stack Developer");
    expect(response.text).toContain("Appvista Digital Solutions");
    expect(response.text).toContain("Noida");
});


test("Public user should not be able to view a closed job", async () => {
    const recruiter = await User.create({
        name: "Closed Job Recruiter",
        email: `closed${Date.now()}@example.com`,
        password: await bcrypt.hash("Password123", 12),
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    const job = await Job.create({
        title: "Closed MERN Developer",
        company: "Appvista Digital Solutions",
        description: "This job is no longer accepting applications.",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 25000,
        salaryMax: 40000,
        skills: ["MongoDB", "React", "Node.js"],
        postedBy: recruiter._id,
        status: "closed"
    });

    const response = await request(app).get(`/jobs/${job._id}`);

    expect(response.statusCode).toBe(404);
    expect(response.text).toContain("Job Not Found");
});

test("Invalid job ID should return 404", async () => {
    const response = await request(app).get("/jobs/invalidJobId123");

    expect(response.statusCode).toBe(404);
    expect(response.text).toContain("Job Not Found");
});

test("Public user should be able to view the jobs listing page", async () => {
    const response = await request(app).get("/jobs");

    expect(response.statusCode).toBe(200);
    expect(response.text).toContain("Jobs");
});

test("Jobs listing should display available open jobs", async () => {
    const recruiter = await User.create({
        name: "Listing Test Recruiter",
        email: `listing${Date.now()}@example.com`,
        password: await bcrypt.hash("Password123", 12),
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    await Job.create({
        title: "Frontend Developer Test",
        company: "Appvista Digital Solutions",
        description: "Looking for a frontend developer.",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 20000,
        salaryMax: 35000,
        skills: ["HTML", "CSS", "JavaScript"],
        postedBy: recruiter._id,
        status: "open"
    });

    const response = await request(app).get("/jobs");

    expect(response.statusCode).toBe(200);
    expect(response.text).toContain("Frontend Developer Test");
    expect(response.text).toContain("Appvista Digital Solutions");
});

test("Jobs listing should not display closed jobs", async () => {
    const recruiter = await User.create({
        name: "Closed Listing Recruiter",
        email: `closedlisting${Date.now()}@example.com`,
        password: await bcrypt.hash("Password123", 12),
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    await Job.create({
        title: "Closed Backend Developer Test",
        company: "Appvista Digital Solutions",
        description: "This position is closed.",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 20000,
        salaryMax: 35000,
        skills: ["Node.js", "MongoDB"],
        postedBy: recruiter._id,
        status: "closed"
    });

    const response = await request(app).get("/jobs");

    expect(response.statusCode).toBe(200);
    expect(response.text).not.toContain("Closed Backend Developer Test");
});


test("User should be able to search jobs by title", async () => {
    const recruiter = await User.create({
        name: "Search Test Recruiter",
        email: `search${Date.now()}@example.com`,
        password: await bcrypt.hash("Password123", 12),
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    await Job.create({
        title: "React Developer Search Test",
        company: "Appvista Digital Solutions",
        description: "Looking for a React developer.",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 25000,
        salaryMax: 40000,
        skills: ["React", "JavaScript"],
        postedBy: recruiter._id,
        status: "open"
    });

    const response = await request(app)
        .get("/jobs")
        .query({ search: "React Developer Search Test" });

    expect(response.statusCode).toBe(200);
    expect(response.text).toContain("React Developer Search Test");
});

test("User should be able to search jobs by location", async () => {
    const recruiter = await User.create({
        name: "Location Search Recruiter",
        email: `location${Date.now()}@example.com`,
        password: await bcrypt.hash("Password123", 12),
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    await Job.create({
        title: "Location Search Developer",
        company: "Appvista Digital Solutions",
        description: "Looking for a developer in Noida.",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 25000,
        salaryMax: 40000,
        skills: ["JavaScript", "Node.js"],
        postedBy: recruiter._id,
        status: "open"
    });

    const response = await request(app)
    .get("/jobs")
    .query({ location: "Noida" });

    expect(response.statusCode).toBe(200);
    expect(response.text).toContain("Location Search Developer");
    expect(response.text).toContain("Noida");
});

test("User should be able to filter jobs by employment type", async () => {
    const recruiter = await User.create({
        name: "Employment Filter Recruiter",
        email: `employment${Date.now()}@example.com`,
        password: await bcrypt.hash("Password123", 12),
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    await Job.create({
        title: "Full Time Filter Developer",
        company: "Appvista Digital Solutions",
        description: "Looking for a full-time developer.",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 25000,
        salaryMax: 40000,
        skills: ["JavaScript", "React"],
        postedBy: recruiter._id,
        status: "open"
    });

    const response = await request(app)
        .get("/jobs")
        .query({ employmentType: "full-time" });

    expect(response.statusCode).toBe(200);
    expect(response.text).toContain("Full Time Filter Developer");
});

test("Employment type filter should exclude other job types", async () => {
    const recruiter = await User.create({
        name: "Employment Filter Test",
        email: `filtertype${Date.now()}@example.com`,
        password: await bcrypt.hash("Password123", 12),
        role: "recruiter",
        isApproved: true,
        approvalStatus: "approved",
        isSuspended: false
    });

    await Job.create([
        {
            title: "Full Time React Developer",
            company: "Appvista Digital Solutions",
            description: "Full time React developer position.",
            location: "Noida",
            employmentType: "full-time",
            experienceLevel: "fresher",
            salaryMin: 25000,
            salaryMax: 40000,
            skills: ["React"],
            postedBy: recruiter._id,
            status: "open"
        },
        {
            title: "Part Time React Developer",
            company: "Appvista Digital Solutions",
            description: "Part time React developer position.",
            location: "Noida",
            employmentType: "part-time",
            experienceLevel: "fresher",
            salaryMin: 15000,
            salaryMax: 25000,
            skills: ["React"],
            postedBy: recruiter._id,
            status: "open"
        }
    ]);

    const response = await request(app)
        .get("/jobs")
        .query({ employmentType: "full-time" });

    expect(response.statusCode).toBe(200);
    expect(response.text).toContain("Full Time React Developer");
    expect(response.text).not.toContain("Part Time React Developer");
});


});



describe("Job Search and Pagination Tests", () => {

    const createTestRecruiter = async () => {
        return await User.create({
            name: "Batch Search Recruiter",
            email: `batchsearch${Date.now()}${Math.random()}@example.com`,
            password: await bcrypt.hash("Password123", 12),
            role: "recruiter",
            isApproved: true,
            approvalStatus: "approved",
            isSuspended: false
        });
    };

    const createTestJob = (recruiterId, overrides = {}) => ({
        title: "Batch Search Developer",
        company: "JobConnect Test Company",
        description: "This is a test job description for automated testing.",
        location: "Noida",
        employmentType: "full-time",
        experienceLevel: "fresher",
        salaryMin: 25000,
        salaryMax: 40000,
        skills: ["JavaScript", "React"],
        postedBy: recruiterId,
        status: "open",
        ...overrides
    });

    test("Combined title, location and employment type filters should work together", async () => {
        const recruiter = await createTestRecruiter();

        await Job.create([
            createTestJob(recruiter._id, {
                title: "Combined Batch React Developer",
                location: "Noida",
                employmentType: "full-time"
            }),
            createTestJob(recruiter._id, {
                title: "Combined Batch React Developer",
                location: "Delhi",
                employmentType: "full-time"
            }),
            createTestJob(recruiter._id, {
                title: "Combined Batch React Developer",
                location: "Noida",
                employmentType: "part-time"
            })
        ]);

        const response = await request(app)
            .get("/jobs")
            .query({
                search: "Combined Batch",
                location: "Noida",
                employmentType: "full-time"
            });

        expect(response.statusCode).toBe(200);
        expect(response.text).toContain("Combined Batch React Developer");
        expect(response.text).toContain("Noida");
        expect(response.text).not.toContain("Delhi");
        expect(response.text).not.toContain("Part-Time Batch Developer");
    });

    test("Invalid employment type should return HTTP 400", async () => {
        const response = await request(app)
            .get("/jobs")
            .query({ employmentType: "invalid-type" });

        expect(response.statusCode).toBe(400);
        expect(response.text).toContain("Invalid employment type.");
    });

    test("Search input longer than 100 characters should return HTTP 400", async () => {
        const longSearch = "a".repeat(101);

        const response = await request(app)
            .get("/jobs")
            .query({ search: longSearch });

        expect(response.statusCode).toBe(400);
        expect(response.text).toContain(
            "Job search must not exceed 100 characters."
        );
    });

    test("Pagination should display three jobs on the first page and the remaining job on the next page", async () => {
        const recruiter = await createTestRecruiter();
        const baseTime = Date.now();

        const jobs = [];

        for (let i = 1; i <= 4; i++) {
            jobs.push(
                createTestJob(recruiter._id, {
                    title: `Pagination Batch Job ${i}`,
                    createdAt: new Date(baseTime + i * 1000),
                    updatedAt: new Date(baseTime + i * 1000)
                })
            );
        }

        await Job.create(jobs);

        // First page
        const firstPage = await request(app)
            .get("/jobs")
            .query({
                search: "Pagination Batch Job",
                page: 1
            });

        expect(firstPage.statusCode).toBe(200);
        expect(firstPage.text).toContain("Pagination Batch Job 4");
        expect(firstPage.text).toContain("Pagination Batch Job 3");
        expect(firstPage.text).toContain("Pagination Batch Job 2");
        expect(firstPage.text).not.toContain("Pagination Batch Job 1");
        expect(firstPage.text).toContain("Page 1 of 2");

        // Second page
        const secondPage = await request(app)
            .get("/jobs")
            .query({
                search: "Pagination Batch Job",
                page: 2
            });

        expect(secondPage.statusCode).toBe(200);
        expect(secondPage.text).toContain("Pagination Batch Job 1");
        expect(secondPage.text).not.toContain("Pagination Batch Job 4");
        expect(secondPage.text).toContain("Page 2 of 2");
    });

    test("Invalid page number should return HTTP 400", async () => {
        const response = await request(app)
            .get("/jobs")
            .query({ page: 0 });

        expect(response.statusCode).toBe(400);
        expect(response.text).toContain("Invalid page number.");
    });

});
