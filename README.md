# StudentStay

**A housing marketplace built for student timelines.**

StudentStay connects university students with short-term and long-term housing from other students, and lets them pay with cash or with platform points. It is designed around single-semester and co-op schedules, with Montréal campuses (Concordia, McGill, UdeM, UQAM) as the starting point.

## The problem
Students who need housing for one semester or a co-op term face rigid 12-month leases and scattered social media groups. StudentStay offers a student-to-student alternative with lease lengths that match the academic calendar.

## Features
- Public listing search by location, lease length and payment type
- Listings priced in cash, in points, or both
- Account registration and login with bcrypt-hashed passwords
- Signed, HttpOnly cookie sessions with logout
- Role-based access control (student, host, admin) enforced on the server
- Client-side and server-side form validation
- XSS-safe rendering of listing content
- Responsive interface for desktop and mobile

## Tech stack
| Layer | Technology |
|---|---|
| Front end | HTML5, CSS3 (Grid, Flexbox, `clamp()`), vanilla JavaScript |
| Back end | Node.js, Express 5 |
| Security | bcryptjs, HMAC-signed session cookies, RBAC middleware |
| Storage | JSON files (`data/`) |

## Getting started
```bash
npm install
npm start
```
Then open http://localhost:3000

For sessions that survive a server restart, set a long random `SESSION_SECRET`:
- PowerShell: `$env:SESSION_SECRET="a-long-random-string"; npm start`
- macOS / Linux: `SESSION_SECRET="a-long-random-string" npm start`

Admin accounts cannot be created through the site. To create one, set the `role` of an existing account to `admin` in `data/users.json`.

## Project structure
```
server.js          Express app and API routes
rbac/              Role-based access control middleware
utils/             Session handling and JSON file helpers
data/              JSON data files (users, listings, bookings)
public/            Front end (HTML, CSS, JavaScript)
```

## Roadmap
- Host dashboard to create, edit and delete listings
- Booking flow with cash and points payments
- Student email verification
- Photo upload and direct inquiries

## Author
Built by Hazem Abdelaziz Oulad Saad.
