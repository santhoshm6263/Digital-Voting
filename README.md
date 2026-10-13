🗳️ Secure Digital Voting and Election Management System

A Web-Based Platform for College Class Representative Elections

<p align="center">
  <strong>8-Week Internship Project</strong><br>
  <strong>Kuppam Engineering College (KEC)</strong><br>
  Developed by <strong>Murgan Santhosh</strong> · 23F41A0568
</p><p align="center">
  <a href="https://digital-voting-deu5.onrender.com">Live Demo</a> ·
  <a href="#features">Features</a> ·
  <a href="#installation-and-local-development">Installation</a> ·
  <a href="#database-design">Database Design</a> ·
  <a href="#testing">Testing</a>
</p>---

📌 Project Overview

The Secure Digital Voting and Election Management System is a web-based application designed to support digital Class Representative (CR) elections in an educational institution.

The project aims to reduce the manual effort involved in traditional elections by providing a centralized platform for voter authentication, candidate selection, vote submission, election monitoring, and result management.

Students can access the voting interface, review available candidates, and submit their ballot. Administrators can manage the election, maintain the student roster, configure candidates, monitor turnout, and export election results.

The application is designed around the principle of one eligible student, one vote, supported by server-side validation and database-level duplicate-vote protection.

«Project status: Developed and deployed for demonstration. Production use for official institutional elections should follow institutional approval, security testing, privacy review, and operational validation.»

🎯 Project Objectives

- Digitize the Class Representative election process.
- Provide a web-based interface for eligible student voters.
- Authenticate students using registered details and election access codes.
- Prevent duplicate voting by the same registered student.
- Provide a candidate selection and vote confirmation workflow.
- Automate vote counting and candidate standings.
- Allow administrators to manage candidates and student records.
- Monitor election status and voter turnout.
- Maintain administrative audit records.
- Support CSV-based student roster import and result export.
- Provide a responsive interface accessible through modern web browsers.

✨ Features

👨‍🎓 Student Voting Portal

- Student login using a registered roll ID or college email and access code.
- Eligibility validation before voting.
- Candidate profiles and manifesto viewing.
- Candidate selection and confirmation workflow.
- Vote submission with server-side validation.
- Already-voted status handling.
- Support for a NOTA (None of the Above) option, as configured in the election.
- Clear voting status and feedback messages.

🔐 Authentication and Vote Integrity

- Registered-student validation.
- Access-code-based authentication.
- Server-side checks before accepting a vote.
- Duplicate-vote prevention through database constraints where configured.
- Transactional vote submission where implemented.
- Election-status validation to prevent voting outside the permitted period.
- Restricted administrative functions.

Security note: These controls reduce common voting errors and duplicate submissions. They do not, by themselves, establish that the system is independently certified, fully anonymous, or immune to attacks.

🛠️ Administration Dashboard

- Election configuration and status management.
- Candidate profile management.
- Student roster management.
- CSV import for student records.
- Voter status tracking.
- Access-code generation and distribution features, where configured.
- Live tally and turnout statistics.
- Administrative activity logs.
- CSV result export.
- Official results certificate generation, where configured.

📊 Election Monitoring

- Total eligible voter count.
- Number of votes recorded.
- Voter turnout percentage.
- Candidate vote totals and standings.
- Vote percentage calculations.
- Refreshable or automatically synchronized tally, depending on configuration.
- NOTA result tracking.

📧 Email and Notifications

The application includes voter access-code email functionality where SMTP is configured.

Email delivery depends on valid SMTP credentials, sender authorization, recipient addresses, and the receiving mail provider's policies. Delivery to the inbox cannot be guaranteed.

---

🖥️ Application Screens

The application includes the following main interfaces:

Interface| Purpose
Student Login| Authenticate registered voters
Candidate Selection| Display candidates and collect a selection
Vote Confirmation| Allow the voter to review their selection
Voting Success| Confirm successful vote submission
Live Tally| Display election totals and candidate standings
Admin Dashboard| Manage election settings and monitor progress
Candidate Management| Maintain candidate profiles
Student Roster| Import and manage registered voters
System Logs| Review recorded administrative activities

Visit the "Live Demo" (https://digital-voting-deu5.onrender.com) to explore the deployed application when the service is available.

🏗️ System Architecture

The application follows a client-server architecture.

                  STUDENT / ADMIN
                         |
                         v
                  React Web Interface
                    TypeScript + CSS
                         |
                         v
                    REST API
                         |
                         v
                  Node.js + Express
                         |
             +-----------+-----------+
             |           |           |
             v           v           v
        Authentication  Election   Admin
        & Eligibility   Logic      Operations
             |           |           |
             +-----------+-----------+
                         |
                         v
                      Database
                         |
              +----------+----------+
              |                     |
              v                     v
         Vote Records          Audit Records
              |
              v
       Aggregate Results

Architecture Components

Frontend

Provides the user interface for student authentication, candidate selection, voting, and administrative operations.

Backend

Validates requests, checks voter eligibility, enforces election rules, processes votes, and exposes API endpoints to the frontend.

Database

Stores the application's registered students, candidates, election configuration, vote records, and administrative data according to the implemented schema.

Email Service

Can distribute voter access codes when an SMTP service has been configured.

Deployment

The project has a Render deployment for demonstration. Local development can be run separately on a developer's computer.

---

🧰 Technology Stack

Component| Technology
Frontend framework| React
Programming language| TypeScript
Build tool| Vite
UI technologies| HTML5, CSS3
Backend runtime| Node.js
Backend framework| Express.js
API architecture| REST
Database| Use the database configured in the current project
Version control| Git and GitHub
Deployment| Render
Email delivery| SMTP, when configured

«Database note: Confirm the database actually configured in the current source code and deployed environment before listing PostgreSQL or MySQL as the project's database. XAMPP/phpMyAdmin is only relevant if the local version has been configured to use its MySQL/MariaDB service.»

---

🔄 Student Voting Workflow

1. The student opens the voting portal.
2. The student enters their registered roll ID or college email.
3. The student enters the assigned election access code.
4. The server validates the credentials and voter eligibility.
5. The application checks whether the election is open.
6. The student reviews the available candidates.
7. The student selects a candidate and confirms the choice.
8. The backend validates the submission.
9. The application records the vote and updates the voter's voting status according to the implemented transaction logic.
10. Subsequent attempts to vote are rejected if the student has already voted.

🛡️ One-Student-One-Vote Design

Duplicate-vote prevention should not depend only on hiding or disabling a button in the frontend.

The backend should independently verify the voter's eligibility and voting status. The database should enforce a uniqueness rule on the relevant voter identifier in the vote records, and the vote submission should use a transaction to maintain consistency.

Conceptually:

Authenticate voter
       |
       v
Verify eligibility
       |
       v
Check election status
       |
       v
Check previous voting status
       |
       v
Validate candidate
       |
       v
Record vote transactionally
       |
       v
Update voting status
       |
       v
Return confirmation

A uniqueness constraint and transaction help protect against concurrent duplicate submissions. The exact guarantee depends on the actual schema, transaction isolation, error handling, and implementation.

🗃️ Database Design

The following are the logical entities used or intended for the application. Confirm the names and columns against the current database schema before using this section as an exact schema specification.

1. Students

Stores registered voter information and voting eligibility.

Possible fields:

- "id" — Internal record identifier.
- "student_id" — College roll ID or student identifier.
- "student_name" — Student name.
- "college_email" — Registered college email.
- "access_code_hash" — Hash of the access code, if hashing is implemented.
- "has_voted" — Voting status, if maintained by the application.
- "created_at" — Record creation timestamp.

2. Candidates

Stores candidate information.

Possible fields:

- "id" — Candidate identifier.
- "name" — Candidate name.
- "student_id" — Associated student identifier, where applicable.
- "photo_url" — Candidate image URL, if supported.
- "manifesto" — Candidate's statement or campaign manifesto.

3. Votes

Stores submitted ballot records.

Possible fields:

- "id" — Vote record identifier.
- "student_id" — Voter identifier, if the implementation uses this design.
- "candidate_id" — Selected candidate identifier.
- "created_at" — Vote timestamp.

Privacy consideration: Storing a voter identifier in the same vote record as a candidate choice creates a direct link between voter and ballot. If ballot secrecy is a requirement, the data model and access controls must be designed to prevent unauthorized linkage. Do not describe this schema as fully anonymous without verifying the implementation.

4. Election

Stores election settings and lifecycle status.

Possible fields:

- "id" — Election identifier.
- "title" — Election title.
- "status" — Draft, open, or closed, depending on implementation.
- "start_time" — Scheduled opening time, if supported.
- "end_time" — Scheduled closing time, if supported.

5. Admins

Stores administrator account information.

Possible fields:

- "id" — Administrator identifier.
- "username" — Administrator username.
- "password_hash" — Password hash, if password-based authentication is used.
- "created_at" — Record creation timestamp.

6. Audit Logs

Records selected administrative actions.

Possible fields:

- "id" — Audit record identifier.
- "admin_id" — Administrator associated with the action, if recorded.
- "action" — Description of the action.
- "created_at" — Action timestamp.

---

⚙️ Installation and Local Development

Prerequisites

Install the following tools:

- "Node.js" (https://nodejs.org/) — Use a version compatible with the project's dependencies.
- npm — Included with Node.js.
- Git — Optional for cloning the repository.
- The database server configured by the project.
- A code editor such as Visual Studio Code or Antigravity.

1. Clone the repository

git clone https://github.com/santhoshm6263/Digital-Voting.git
cd Digital-Voting

If the repository is private, authenticate with GitHub before cloning.

2. Install dependencies

npm install

3. Configure environment variables

Inspect ".env.example" and create a local ".env" file containing the variables required by the actual backend and database implementation.

Example structure:

NODE_ENV=development
PORT=5000

# Configure these according to the actual database driver
DB_HOST=localhost
DB_PORT=3306
DB_NAME=kec_cr_voting
DB_USER=root
DB_PASSWORD=

# Configure only if SMTP email delivery is implemented
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASS=

Important: This is an illustrative template, not a guarantee that these exact variable names match the current source code. Check the backend configuration before using it.

Do not commit ".env" files, database passwords, SMTP credentials, access codes, or real student records to GitHub.

4. Configure the database

1. Start the database server required by the application.
2. Create the required database.
3. Apply the schema or migrations provided by the project.
4. Load demo data only if a safe demo seeder is available.
5. Verify that the backend connects successfully.

If the local project is configured for XAMPP MySQL/MariaDB, start MySQL in XAMPP and open:

"http://localhost/phpmyadmin"

If the project is configured for PostgreSQL, use the appropriate PostgreSQL tools instead. Do not import a schema written for one database engine into another without converting it.

5. Start the application

First, inspect the scripts defined in "package.json":

npm run

Use the available scripts. For example, if the project defines these commands, open separate terminals.

Terminal 1 — Backend

npm run dev:server

Terminal 2 — Frontend

npm run dev:frontend

If the project defines a combined development command, use that instead.

6. Open the application

Common development URLs, if configured:

- Frontend: "http://localhost:5173"
- Backend: "http://localhost:5000"
- phpMyAdmin for XAMPP: "http://localhost/phpmyadmin"

Keep the terminals running while testing the application.

---

🌐 Live Deployment

Live Demo: https://digital-voting-deu5.onrender.com

The deployed version can be used to demonstrate the interface and configured features when the service and database are available.

For deployment:

1. Keep source code in GitHub.
2. Configure the hosting service to build and start the application using the project's scripts.
3. Configure production environment variables through the hosting provider's secure settings.
4. Connect the correct production database.
5. Configure CORS and API URLs appropriately.
6. Configure SMTP only if email functionality is required.
7. Verify login, voting, result calculation, and admin access after deployment.
8. Keep secrets and private voter information out of source control and deployment logs.

Never expose real access codes or database credentials in public screenshots or documentation.

🧪 Testing

The following test cases should be executed against the current implementation before claiming successful results.

Test case| Expected behavior
Valid registered student login| Authentication succeeds
Invalid access code| Authentication is rejected
Unregistered student| Access is denied
First valid vote| Vote is recorded
Duplicate vote attempt| Second vote is rejected
Concurrent vote requests| At most one vote is recorded for a voter
Election closed| New vote is rejected
Invalid candidate ID| Submission is rejected
Unauthorized admin request| Administrative action is denied
CSV with missing columns| Import validation reports an error
Database unavailable| Application handles the failure safely
Results export| Export contains the intended permitted result data

Only mark a test as PASS after running it and checking the actual result.

For concurrency testing, use the test scripts provided by the repository if available. Review the resulting database records to verify that duplicate votes were not created.

🔒 Security and Privacy Considerations

The project should follow these principles:

- Validate voter eligibility on the backend.
- Use database constraints for duplicate-vote prevention.
- Use transactions for related vote and status updates.
- Store passwords and access codes using appropriate one-way hashing when applicable.
- Protect administrative endpoints with proper authorization.
- Validate and sanitize imported CSV data.
- Keep secrets in environment variables.
- Use HTTPS for deployed access.
- Avoid exposing individual voter choices in public result endpoints.
- Limit access to student records and audit logs.
- Use synthetic demo data for presentations and testing.
- Maintain backups and an incident-response process for institutional use.

Important: A web-based voting application should not be treated as suitable for official elections solely because it has login and duplicate-vote controls. Real-world use also requires an institutional review of authentication, ballot secrecy, auditability, result integrity, accessibility, infrastructure, and applicable privacy requirements.

🚀 Future Enhancements

Potential improvements include:

- Institutional single sign-on, subject to college approval.
- Improved accessibility and keyboard navigation.
- Progressive Web App (PWA) support.
- Multi-class and multi-department election management.
- More comprehensive security testing.
- Independent security review.
- Improved privacy-preserving ballot architecture.
- Enhanced election reports and analytics.
- Better monitoring and error reporting.
- Automated backup and recovery procedures.
- More robust email delivery monitoring.
- Formal documentation for administrators and voters.

🎓 Internship Project Information

Project: Secure Digital Voting and Election Management System
Project Category: Web Application Development
Project Duration: 8 Weeks
Student: Murgan Santhosh
Student ID: 23F41A0568
Department: Computer Science and Engineering
Institution: Kuppam Engineering College

Learning Outcomes

This project provides practical experience in:

- Frontend development with React and TypeScript.
- Backend API development with Node.js and Express.
- Database design and integration.
- Authentication and authorization concepts.
- Transactional data operations.
- CSV processing and validation.
- Election workflow design.
- Application deployment.
- Version control with Git and GitHub.
- Software testing and technical documentation.

👨‍💻 Author

Murgan Santhosh
Department of Computer Science and Engineering
Kuppam Engineering College
Student ID: "23F41A0568"

Project Links

- Live Demo: https://digital-voting-deu5.onrender.com
- GitHub Repository: https://github.com/santhoshm6263/Digital-Voting

---

📄 License

No license has been specified in this repository documentation. Unless a license is added to the repository, do not assume that others have permission to redistribute or reuse the source code.

---

<p align="center">
  <strong>Secure Digital Voting and Election Management System</strong><br>
  Built as an 8-week internship project at Kuppam Engineering College.
</p>
