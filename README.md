# StudentStay

**A housing marketplace built for student timelines.**

StudentStay connects university students with short-term and long-term housing from other students, and lets them pay with cash or with platform points. It is designed around single-semester and co-op schedules, with Montréal campuses (Concordia, McGill, UdeM, UQAM) as the starting point.

## The problem
Students who need housing for one semester or a co-op term face rigid 12-month leases and scattered social media groups. StudentStay offers a student-to-student alternative with lease lengths that match the academic calendar.

## Features

**For everyone**
- Public listing search by location, lease length and payment type, with live results as you type
- Listings priced in cash, in points, or both, with the number of spots left

**For students**
- Book a place for a start date and pay with money or points
- Insufficient balances are refused with a clear message; nothing is deducted
- Wallet with demo top-up, list of bookings, and cancellation with a full refund

**For hosts**
- Create, edit and delete your own listings; other hosts cannot touch them
- Set how many students a listing can host; each booking takes one spot and a cancellation gives it back
- See who booked each listing and what you earned

**Accounts and security**
- One email can hold a student account and a host account, sharing one wallet, so points earned as a host can be spent as a student
- bcrypt-hashed passwords and signed, HttpOnly cookie sessions
- Role-based access control (student, host, admin) and per-user data isolation enforced on the server
- Client-side and server-side validation, XSS-safe rendering, and a write queue so two students cannot take the last spot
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

## Demo accounts
The `data/` folder ships with sample listings, bookings and accounts. Every password is `Password123`. Choose the role on the login form.

| Email | Roles | Notes |
|---|---|---|
| `marie@test.com` | host, student | Owns several listings |
| `karim@test.com` | host, student | Has earned money and points from bookings |
| `alex@test.com` | host, student | One email, two roles, one shared wallet |
| `sara@test.com` | student | Has bookings and a small balance |
| `hazem@test.com` | student | Empty wallet, useful to see the insufficient-funds message |

## Project structure
```
server.js          Express app and API routes
rbac/              Role-based access control middleware
utils/             Session handling and JSON file helpers
data/              JSON data files (users, listings, bookings)
public/            Front end (HTML, CSS, one script per page)
```

## Roadmap
- Real payment provider, transaction history and a cancellation policy
- Student email verification
- Photo upload and direct inquiries
- Database with transactions in place of JSON files

## Author
Built by Hazem Abdelaziz Oulad Saad.
