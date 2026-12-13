# JobConnect – Job Portal

A full-stack job portal built with **Node.js, Express.js, MongoDB, Mongoose and EJS**. JobConnect connects job seekers with recruiters through a platform for job postings, applications, profile management and recruitment administration.

## Project Overview

JobConnect provides separate functionality for job seekers, recruiters and administrators, with role-based access control and secure authentication.

## Features

### Authentication and Authorization
- User registration and login
- Password hashing
- Session-based authentication
- Role-based access control
- Recruiter approval workflow
- Account suspension and reactivation

### Job Seeker
- Browse and search job listings
- Filter jobs by location and employment type
- View job details
- Apply for jobs using a PDF resume
- Track application status
- Withdraw applications
- Save and manage favorite jobs
- Manage profile and resume
- Receive notifications

### Recruiter
- Create, edit and delete job listings
- Manage posted jobs
- View applications from candidates
- Review applicant resumes
- Accept or reject applications
- Manage company profile and logo
- Receive application notifications

### Admin
- Admin dashboard
- View and manage users
- Approve or reject recruiter accounts
- Suspend and reactivate users
- Manage job listings
- Review and manage reports

### Security
- Helmet security headers
- CSRF protection
- Input validation and sanitization
- Password hashing
- Session security
- Login rate limiting
- File upload validation
- PDF file signature validation
- XSS protection
- Production error handling

## Technologies Used

| Category | Technologies |
|---|---|
| Backend | Node.js, Express.js |
| Frontend | EJS, HTML, CSS, JavaScript |
| Database | MongoDB, Mongoose |
| Authentication | Express Session, bcryptjs |
| Security | Helmet, csrf-sync, express-validator, express-rate-limit |
| File Uploads | Multer |
| Testing | Jest, Supertest |
| Version Control | Git, GitHub |

## Project Structure

```text
JobConnect/
├── config/
├── controllers/
├── middleware/
├── models/
├── public/
│   ├── css/
│   └── js/
├── routes/
├── tests/
├── uploads/
├── utils/
├── views/
├── app.js
├── server.js
├── package.json
└── .gitignore
```

## Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/Anugangwar/JobConnect.git
```

### 2. Navigate to the project directory

```bash
cd JobConnect
```

### 3. Install dependencies

```bash
npm install
```

### 4. Configure environment variables

Create a `.env` file in the project root:

```env
PORT=8080
NODE_ENV=development
MONGO_URI=your_mongodb_connection_string
MONGO_TEST_URI=mongodb://127.0.0.1:27017/jobconnect_test
SESSION_SECRET=your_strong_random_secret
```

Replace the MongoDB connection string and session secret with your own values.

**Never commit your `.env` file or expose database credentials.**

### 5. Start the application

```bash
npm run dev
```

Open your browser:

```text
http://localhost:8080
```

## Running Tests

Run the automated test suite:

```bash
npm test
```

The project has successfully completed **130 automated tests across 5 test suites**.

The tests cover application functionality, authentication, job applications, administration, profiles, saved jobs and company features.

The test database is configured separately from the development database.

## Security and Production Readiness

JobConnect includes security controls for authentication, authorization, sessions, CSRF, validation, file uploads and error handling.

Production dependencies were checked using:

```bash
npm audit --omit=dev
```

The production dependency audit reported zero vulnerabilities at the time of the check.

## Author

**Anu Gangwar**

GitHub: [Anugangwar](https://github.com/Anugangwar)

## Repository

[https://github.com/Anugangwar/JobConnect](https://github.com/Anugangwar/JobConnect)