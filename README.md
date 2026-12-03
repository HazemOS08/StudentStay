# StudentStay

## Run
```
npm install
npm start        # http://localhost:3000
```
Optional: set `SESSION_SECRET` (any long random string) so logins survive a server restart.

## Structure
- `server.js` – Express app + API routes (`/api/auth/*`, `/api/listings`)
- `rbac/requireRole.js` – role-based access control (uses the logged-in user only)
- `utils/session.js` – signed-cookie sessions (HttpOnly, SameSite=Lax)
- `utils/jsonOperations.js` – read/write the JSON "database"
- `data/` – `users.json`, `listings.json`, `bookings.json`, `format.txt`
- `public/` – front end (HTML, CSS, JS)

## Notes
- Folder names are lowercase on purpose (case-sensitive systems).
- Passwords are hashed with bcrypt. Public sign-up creates `student` or `host` only; admins are set manually in `data/users.json`.
