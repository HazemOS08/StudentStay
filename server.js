const express = require('express');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { readData, writeData } = require('./utils/jsonOperations');
const { COOKIE_NAME, parseCookies, verifyToken, setSessionCookie, clearSessionCookie } = require('./utils/session');
const requireRole = require('./rbac/requireRole');
const { requireAuth } = requireRole;

const app = express();
const PORT = 3000;

app.use(express.json());


app.use(async (req, res, next) => {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const userId = verifyToken(cookies[COOKIE_NAME]);
    req.user = null;
    if (userId) {
      const users = await readData('users.json');
      const found = users.find((u) => u.id === userId);
      if (found) req.user = found;
    }
    next();
  } catch (err) {
    next(err);
  }
});

app.use(express.static(path.join(__dirname, 'public'))); // serve this front end

function publicUser(u) {
  return { id: u.id, name: u.name, email: u.email, university: u.university, role: u.role, points: u.points };
}



app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, university = 'NA', role = 'student' } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }
    if (String(password).length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }


    const allowedRoles = ['student', 'host'];
    const safeRole = allowedRoles.includes(role) ? role : 'student';
    const normalizedEmail = String(email).trim().toLowerCase();

    const users = await readData('users.json');
    if (users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      return res.status(409).json({ error: 'An account with that email already exists' });
    }

    const newUser = {
      id: crypto.randomUUID(),
      name: String(name).trim(),
      email: normalizedEmail,
      university,
      password: await bcrypt.hash(String(password), 10),
      role: safeRole,
      points: 0,
      createdAt: new Date().toISOString()
    };

    users.push(newUser);
    await writeData('users.json', users);

    setSessionCookie(res, newUser.id);
    return res.status(201).json({ message: 'Account created.', user: publicUser(newUser) });
  } catch (error) {
    console.error('Register error:', error);
    return res.status(500).json({ error: 'Server error while registering user' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const users = await readData('users.json');
    const user = users.find((u) => u.email.toLowerCase() === normalizedEmail);

    let ok = false;
    if (user) {
      if (String(user.password).startsWith('$2')) {
        ok = await bcrypt.compare(String(password), user.password);
      } else if (user.password === password) {

        ok = true;
        user.password = await bcrypt.hash(String(password), 10);
        await writeData('users.json', users);
      }
    }

    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    setSessionCookie(res, user.id);
    return res.json({ message: 'Successful login', user: publicUser(user) });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Server error while logging in' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ message: 'Logged out' });
});


app.get('/api/auth/me', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Not logged in' });
  res.json({ user: publicUser(req.user) });
});

// Example of a protected route (admin only) to prove RBAC works.
app.get('/api/admin/users', requireRole('admin'), async (req, res) => {
  const users = await readData('users.json');
  res.json(users.map(publicUser));
});



app.get('/api/listings', async (req, res) => {
  try {
    const listings = await readData('listings.json');
    const where = String(req.query.where || '').trim().toLowerCase();
    const length = String(req.query.length || '').trim().toLowerCase();
    const pay = String(req.query.pay || 'either').trim().toLowerCase();

    const filtered = listings.filter((item) => {
      const searchable = `${item.title} ${item.meta} ${item.city || ''}`.toLowerCase();
      const matchesWhere = !where || searchable.includes(where);

      let matchesLength = true;
      if (length.startsWith('short term')) {
        matchesLength = String(item.tag || '').toLowerCase().includes('short term');
      } else if (length.startsWith('long term')) {
        matchesLength = String(item.tag || '').toLowerCase().includes('long term');
      }

      let matchesPay = true;
      if (pay === 'money') {
        matchesPay = Number(item.priceCash) > 0;
      } else if (pay === 'points') {
        matchesPay = Number(item.pricePoints) > 0;
      }

      return matchesWhere && matchesLength && matchesPay;
    });


    const requested = parseInt(req.query.limit, 10);
    const limit = Number.isInteger(requested) && requested > 0 ? Math.min(requested, 50) : 6;
    const latest = filtered
      .slice()
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      .slice(0, limit);

    res.json(latest);
  } catch (err) {
    console.error('Failed to load listings:', err);
    res.status(500).json({ error: 'Could not load listings.' });
  }
});
const THUMBS = ['t1', 't2', 't3'];


function validateListing(body) {
  const errors = [];
  const b = body || {};

  const title = String(b.title || '').trim();
  const meta = String(b.meta || '').trim();
  const city = String(b.city || '').trim();
  const term = String(b.term || '').trim().toLowerCase();
  const months = Number(b.months);
  const priceCash = Number(b.priceCash || 0);
  const pricePoints = Number(b.pricePoints || 0);

  if (title.length < 5 || title.length > 100) errors.push('Title must be 5 to 100 characters');
  if (meta.length < 5 || meta.length > 500) errors.push('Description must be 5 to 500 characters');
  if (city.length < 2 || city.length > 60) errors.push('City must be 2 to 60 characters');

  if (term !== 'short' && term !== 'long') {
    errors.push('Lease type must be short or long');
  } else if (!Number.isInteger(months)) {
    errors.push('Months must be a whole number');
  } else if (term === 'short' && (months < 1 || months > 4)) {
    errors.push('Short term must be 1 to 4 months');
  } else if (term === 'long' && (months < 8 || months > 12)) {
    errors.push('Long term must be 8 to 12 months');
  }

  if (!Number.isInteger(priceCash) || priceCash < 0 || priceCash > 100000) {
    errors.push('Cash price must be a whole number from 0 to 100000');
  }
  if (!Number.isInteger(pricePoints) || pricePoints < 0 || pricePoints > 1000000) {
    errors.push('Points price must be a whole number from 0 to 1000000');
  }
  if (priceCash === 0 && pricePoints === 0) {
    errors.push('Set a cash price, a points price, or both');
  }

  const label = term === 'short' ? 'Short term' : 'Long term';
  const tag = `${label} \u00b7 ${months} ${months === 1 ? 'month' : 'months'}`;

  return { errors, value: { title, meta, city, tag, priceCash, pricePoints } };
}


app.get('/api/my/listings', requireRole('host', 'admin'), async (req, res) => {
  try {
    const listings = await readData('listings.json');
    res.json(listings.filter((l) => l.ownerId === req.user.id));
  } catch (err) {
    console.error('Failed to load own listings:', err);
    res.status(500).json({ error: 'Could not load your listings.' });
  }
});

app.post('/api/listings', requireRole('host', 'admin'), async (req, res) => {
  try {
    const { errors, value } = validateListing(req.body);
    if (errors.length) return res.status(400).json({ error: errors[0], errors });

    const listings = await readData('listings.json');
    const listing = {
      id: `lst-${crypto.randomUUID().slice(0, 8)}`,
      thumbClass: THUMBS[listings.length % THUMBS.length],
      ...value,
      verified: false,
      ownerId: req.user.id,
      createdAt: new Date().toISOString()
    };

    listings.push(listing);
    await writeData('listings.json', listings);
    res.status(201).json(listing);
  } catch (err) {
    console.error('Failed to create listing:', err);
    res.status(500).json({ error: 'Could not create the listing.' });
  }
});

app.put('/api/listings/:id', requireRole('host', 'admin'), async (req, res) => {
  try {
    const listings = await readData('listings.json');
    const index = listings.findIndex((l) => l.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Listing not found' });


    if (req.user.role !== 'admin' && listings[index].ownerId !== req.user.id) {
      return res.status(403).json({ error: 'You can only edit your own listings' });
    }

    const { errors, value } = validateListing(req.body);
    if (errors.length) return res.status(400).json({ error: errors[0], errors });

    listings[index] = { ...listings[index], ...value };
    await writeData('listings.json', listings);
    res.json(listings[index]);
  } catch (err) {
    console.error('Failed to update listing:', err);
    res.status(500).json({ error: 'Could not update the listing.' });
  }
});

app.delete('/api/listings/:id', requireRole('host', 'admin'), async (req, res) => {
  try {
    const listings = await readData('listings.json');
    const index = listings.findIndex((l) => l.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Listing not found' });

    if (req.user.role !== 'admin' && listings[index].ownerId !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own listings' });
    }

    const [removed] = listings.splice(index, 1);
    await writeData('listings.json', listings);
    res.json({ message: 'Listing deleted', id: removed.id });
  } catch (err) {
    console.error('Failed to delete listing:', err);
    res.status(500).json({ error: 'Could not delete the listing.' });
  }
});
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
