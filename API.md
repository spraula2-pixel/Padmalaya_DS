# REST API

Prefix every route with /api. Use application/json and send `X-Padmalaya: 1` on mutations. Browser origins must match WEB_ORIGIN. Responses have a data property on success or an error string on failure. Common failures include 400 validation, 401 expired session, 403 access denied, 404 missing record, 409 conflict, 429 rate limit and 503 unavailable SMS. Keep the HTTP-only cookie returned at login. Student and admin roles are mutually exclusive. Sessions expire after 30 minutes of inactivity. Set X-Background to 1 for automatic polling.

Use YYYY-MM-DD for dates and slot IDs such as 05:00 and 14:30 for IST starts. The personal fields are fullName, phoneNumber, address and optional alternatePhone, email and dateOfBirth. Mobile numbers normalize to ten digits.

## Public

| Method and route | Input or result |
|---|---|
| GET /health | Database readiness |
| GET /settings | Published school details |
| GET /slots | All 20 slots |
| GET /slots/availability?date=2027-04-01 | Status across 15 days. Only admins may supply end and exclude (enrollment ID) |
| POST /bookings | Personal fields plus date and slot. Returns requestCode and status |
| POST /students/verify | fullName and phoneNumber. A matching pair creates a student session. Incorrect pairs return 404. |
| POST /admin/login | password |

## Student session

| Method and route | Input or result |
|---|---|
| GET /student/profile | Current booking, personalDetails, matching records and approved course with days and bill (null until 15 entries) |
| PATCH /student/profile | Partial personal fields excluding phoneNumber |
| POST /student/select | id from the matching records |
| GET /student/booking-status | status and rejectionReason |
| GET /student/schedule or /student/attendance | Ordered reservations with slot and entry |
| POST /student/attendance/check-in | Empty object. Server chooses the current session and ignores supplied times |
| POST /student/logout | Revoke session |

## Admin session

| Method and route | Input or result |
|---|---|
| GET /admin/dashboard | summary, students, requests and today's blocks |
| GET /admin/bookings | Requests including personalDetails and slot |
| PATCH /admin/bookings/:id/propose or /approve | Optional date and slot overrides. Use the internal booking id |
| PATCH /admin/bookings/:id/reject | reason |
| GET /admin/students | Courses with student, slot and days |
| GET or PATCH /admin/students/:id | Use studentId. PATCH accepts personal fields excluding registered phone |
| PATCH /admin/enrollments/:id/change-slot | Effective date and slot. Use the enrollment id |
| PATCH /admin/enrollments/:id/cancel or /archive | Empty object |
| PATCH /admin/attendance/:id/present | Empty object. Marks an active course attendance row present and records the admin action. |
| GET /admin/attendance | Attendance with student and reservation details. Filtering and CSV run in the browser |
| GET /admin/schedule?date=2027-04-01 | Reserved days and blocks |
| POST /admin/slots/block | date, slot and reason |
| DELETE /admin/slots/block/:id | Block id |
| PATCH /admin/settings | address, contact, fees, logo as strings |
| GET /admin/audit-logs | Actions, before and after values and timestamps |
| POST /admin/logout | Revoke session |
