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
    return { id: u.id, name: u.name, email: u.email, university: u.university, role: u.role, points: Number(u.points) || 0, balance: Number(u.balance) || 0 };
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
       if (users.some((u) => u.email.toLowerCase() === normalizedEmail && u.role === safeRole)) {
      return res.status(409).json({ error: `You already have a ${safeRole} account with that email` });
    }

    const sibling = users.find((u) => u.email.toLowerCase() === normalizedEmail);
    const newUser = {
      id: crypto.randomUUID(),
      name: String(name).trim(),
      email: normalizedEmail,
      university,
      password: await bcrypt.hash(String(password), 10),
      role: safeRole,
      points: sibling ? Number(sibling.points) || 0 : 0,
      balance: sibling ? Number(sibling.balance) || 0 : 0,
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
    const wantedRole = String(req.body.role || '');
    const users = await readData('users.json');

    let user = null;
    for (const candidate of users) {
      if (candidate.email.toLowerCase() !== normalizedEmail) continue;
      if (wantedRole && candidate.role !== wantedRole) continue;
      if (await bcrypt.compare(String(password), String(candidate.password))) {
        user = candidate;
        break;
      }
    }

    if (!user) {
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

    res.json(latest.map(publicListing));
  } catch (err) {
    console.error('Failed to load listings:', err);
    res.status(500).json({ error: 'Could not load listings.' });
  }
});

app.get('/api/listings/:id', async (req, res) => {
  try {
    const listings = await readData('listings.json');
    const found = listings.find((l) => l.id === req.params.id);
    if (!found) return res.status(404).json({ error: 'Listing not found' });
    res.json(publicListing(found));
  } catch (err) {
    console.error('Failed to load listing:', err);
    res.status(500).json({ error: 'Could not load the listing.' });
  }
});

const THUMBS = ['t1', 't2', 't3'];
function syncWallet(users, source) {
  for (const u of users) {
    if (u.email.toLowerCase() === source.email.toLowerCase()) {
      u.balance = Number(source.balance) || 0;
      u.points = Number(source.points) || 0;
    }
  }
}
let lockQueue = Promise.resolve();
function withLock(task) {
  const result = lockQueue.then(task);
  lockQueue = result.catch(() => {});
  return result;
}

// Listings created before capacity existed count as one spot.
function capacityOf(listing) {
  return Number.isInteger(listing.capacity) && listing.capacity > 0 ? listing.capacity : 1;
}
function spotsOf(listing) {
  return Number.isInteger(listing.spotsLeft) ? Math.max(0, listing.spotsLeft) : capacityOf(listing);
}
function monthsOf(listing) {
  const found = String(listing.tag || '').match(/\d+/);
  return found ? Number(found[0]) : 1;
}


function publicListing(listing) {
  const { ownerId, ...rest } = listing;
  return { ...rest, capacity: capacityOf(listing), spotsLeft: spotsOf(listing) };
}


function validateListing(body) {
  const errors = [];
  const b = body || {};

  const title = String(b.title || '').trim();
  const meta = String(b.meta || '').trim();
  const city = String(b.city || '').trim();
  const term = String(b.term || '').trim().toLowerCase();
  const months = Number(b.months);
  const capacity = Number(b.capacity);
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

  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 50) {
    errors.push('Number of students must be a whole number from 1 to 50');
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
  const tag = `${label} · ${months} ${months === 1 ? 'month' : 'months'}`;

  return { errors, value: { title, meta, city, tag, capacity, priceCash, pricePoints } };
}

// The logged-in host's own listings.
app.get('/api/my/listings', requireRole('host', 'admin'), async (req, res) => {
  try {
    const listings = await readData('listings.json');
    res.json(listings.filter((l) => l.ownerId === req.user.id).map(publicListing));
  } catch (err) {
    console.error('Failed to load own listings:', err);
    res.status(500).json({ error: 'Could not load your listings.' });
  }
});

app.post('/api/listings', requireRole('host', 'admin'), async (req, res) => {
  try {
    const { errors, value } = validateListing(req.body);
    if (errors.length) return res.status(400).json({ error: errors[0], errors });

    const listing = await withLock(async () => {
      const listings = await readData('listings.json');
      const created = {
        id: `lst-${crypto.randomUUID().slice(0, 8)}`,
        thumbClass: THUMBS[listings.length % THUMBS.length],
        ...value,
        spotsLeft: value.capacity,
        verified: false,
        ownerId: req.user.id,
        createdAt: new Date().toISOString()
      };
      listings.push(created);
      await writeData('listings.json', listings);
      return created;
    });

    res.status(201).json(publicListing(listing));
  } catch (err) {
    console.error('Failed to create listing:', err);
    res.status(500).json({ error: 'Could not create the listing.' });
  }
});

app.put('/api/listings/:id', requireRole('host', 'admin'), async (req, res) => {
  try {
    const { errors, value } = validateListing(req.body);
    if (errors.length) return res.status(400).json({ error: errors[0], errors });

    const result = await withLock(async () => {
      const listings = await readData('listings.json');
      const index = listings.findIndex((l) => l.id === req.params.id);
      if (index === -1) return { status: 404, body: { error: 'Listing not found' } };

      // Per-user isolation: a host can only change their own listings.
      if (req.user.role !== 'admin' && listings[index].ownerId !== req.user.id) {
        return { status: 403, body: { error: 'You can only edit your own listings' } };
      }

      // Students already booked keep their spot: capacity cannot drop below that number.
      const booked = capacityOf(listings[index]) - spotsOf(listings[index]);
      if (value.capacity < booked) {
        return {
          status: 400,
          body: { error: `${booked} student(s) already booked, so the number of students cannot be below ${booked}` }
        };
      }

      listings[index] = { ...listings[index], ...value, spotsLeft: value.capacity - booked };
      await writeData('listings.json', listings);
      return { status: 200, body: publicListing(listings[index]) };
    });

    res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Failed to update listing:', err);
    res.status(500).json({ error: 'Could not update the listing.' });
  }
});

app.delete('/api/listings/:id', requireRole('host', 'admin'), async (req, res) => {
  try {
    const result = await withLock(async () => {
      const listings = await readData('listings.json');
      const index = listings.findIndex((l) => l.id === req.params.id);
      if (index === -1) return { status: 404, body: { error: 'Listing not found' } };

      if (req.user.role !== 'admin' && listings[index].ownerId !== req.user.id) {
        return { status: 403, body: { error: 'You can only delete your own listings' } };
      }

      const bookings = await readData('bookings.json');
      const active = bookings.filter((b) => b.listingId === listings[index].id && b.status === 'confirmed').length;
      if (active > 0) {
        return { status: 409, body: { error: `${active} student(s) have booked this listing. It cannot be deleted until they cancel.` } };
      }

      const [removed] = listings.splice(index, 1);
      await writeData('listings.json', listings);
      return { status: 200, body: { message: 'Listing deleted', id: removed.id } };
    });

    res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Failed to delete listing:', err);
    res.status(500).json({ error: 'Could not delete the listing.' });
  }
});



//  this just adds demo money or points to the student's own account.
app.post('/api/wallet/topup', requireRole('student'), async (req, res) => {
  try {
    const { type, amount } = req.body || {};
    const value = Number(amount);
    const max = type === 'money' ? 10000 : 100000;

    if (type !== 'money' && type !== 'points') {
      return res.status(400).json({ error: 'Choose money or points' });
    }
    if (!Number.isInteger(value) || value < 1 || value > max) {
      return res.status(400).json({ error: `Amount must be a whole number from 1 to ${max}` });
    }

    const result = await withLock(async () => {
      const users = await readData('users.json');
      const user = users.find((u) => u.id === req.user.id);
      if (!user) return { status: 401, body: { error: 'You must be logged in' } };

      if (type === 'money') user.balance = (Number(user.balance) || 0) + value;
      else user.points = (Number(user.points) || 0) + value;
      syncWallet(users, user);
      await writeData('users.json', users);
      return { status: 200, body: { user: publicUser(user) } };
    });

    res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Top-up error:', err);
    res.status(500).json({ error: 'Could not add funds.' });
  }
});



const DAY_MS = 24 * 60 * 60 * 1000;

function isValidStartDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return false;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  // Allow today (one day of slack for time zones) up to one year ahead.
  const todayStart = Math.floor(Date.now() / DAY_MS) * DAY_MS;
  return date.getTime() >= todayStart - DAY_MS && date.getTime() <= todayStart + 366 * DAY_MS;
}

function addMonths(value, months) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 10);
}

app.post('/api/bookings', requireRole('student'), async (req, res) => {
  try {
    const { listingId, paymentMethod, startDate } = req.body || {};

    if (paymentMethod !== 'money' && paymentMethod !== 'points') {
      return res.status(400).json({ error: 'Choose how to pay: money or points' });
    }
    if (!isValidStartDate(startDate)) {
      return res.status(400).json({ error: 'Choose a valid start date (today or later, within a year)' });
    }

    const result = await withLock(async () => {
      const listings = await readData('listings.json');
      const users = await readData('users.json');
      const bookings = await readData('bookings.json');

      const listing = listings.find((l) => l.id === String(listingId));
      if (!listing) return { status: 404, body: { error: 'Listing not found' } };

      const student = users.find((u) => u.id === req.user.id);
      if (!student) return { status: 401, body: { error: 'You must be logged in' } };

      if (bookings.some((b) => b.listingId === listing.id && b.userId === student.id && b.status === 'confirmed')) {
        return { status: 409, body: { error: 'You already booked this listing' } };
      }
      const listingHost = users.find((u) => u.id === listing.ownerId);
      if (listingHost && listingHost.email.toLowerCase() === student.email.toLowerCase()) {
        return { status: 400, body: { error: 'You cannot book your own listing' } };
      }
      const spots = spotsOf(listing);
      if (spots < 1) return { status: 409, body: { error: 'No spots left for this listing' } };

      const unitPrice = paymentMethod === 'money' ? Number(listing.priceCash) : Number(listing.pricePoints);
      if (!(unitPrice > 0)) {
        return { status: 400, body: { error: `This listing does not accept ${paymentMethod}` } };
      }

      const months = monthsOf(listing);
      const total = unitPrice * months;
      const have = paymentMethod === 'money' ? Number(student.balance) || 0 : Number(student.points) || 0;

      if (have < total) {
        const error = paymentMethod === 'money'
          ? `Insufficient funds: you have $${have} and this booking costs $${total}.`
          : `Insufficient points: you have ${have} and this booking costs ${total}.`;
        return { status: 402, body: { error, have, need: total } };
      }


      if (paymentMethod === 'money') student.balance = have - total;
      else student.points = have - total;

      const host = users.find((u) => u.id === listing.ownerId);
      if (host) {
        if (paymentMethod === 'money') host.balance = (Number(host.balance) || 0) + total;
        else host.points = (Number(host.points) || 0) + total;
        syncWallet(users, host);
      }
      syncWallet(users, student);

      const booking = {
        id: `bkg-${crypto.randomUUID().slice(0, 8)}`,
        listingId: listing.id,
        userId: student.id,
        hostId: listing.ownerId || null,
        paymentMethod,
        amountPaid: total,
        startDate,
        endDate: addMonths(startDate, months),
        status: 'confirmed',
        createdAt: new Date().toISOString()
      };

      listing.capacity = capacityOf(listing);
      listing.spotsLeft = spots - 1;
      bookings.push(booking);

      await writeData('bookings.json', bookings);
      await writeData('users.json', users);
      await writeData('listings.json', listings);

      return { status: 201, body: { booking, user: publicUser(student), listing: publicListing(listing) } };
    });

    res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Booking error:', err);
    res.status(500).json({ error: 'Could not complete the booking.' });
  }
});


app.get('/api/my/bookings', requireAuth, async (req, res) => {
  try {
    const bookings = await readData('bookings.json');
    const listings = await readData('listings.json');
    const users = await readData('users.json');

    let mine;
    if (req.user.role === 'student') mine = bookings.filter((b) => b.userId === req.user.id);
    else if (req.user.role === 'host') mine = bookings.filter((b) => b.hostId === req.user.id);
    else mine = bookings;

    const out = mine
      .slice()
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((b) => {
        const listing = listings.find((l) => l.id === b.listingId);
        const student = users.find((u) => u.id === b.userId);
        return {
          ...b,
          listingTitle: listing ? listing.title : '(listing removed)',
          studentName: req.user.role === 'student' ? undefined : (student ? student.name : 'Unknown')
        };
      });

    res.json(out);
  } catch (err) {
    console.error('Failed to load bookings:', err);
    res.status(500).json({ error: 'Could not load bookings.' });
  }
});


app.post('/api/bookings/:id/cancel', requireRole('student'), async (req, res) => {
  try {
    const result = await withLock(async () => {
      const bookings = await readData('bookings.json');
      const booking = bookings.find((b) => b.id === req.params.id && b.userId === req.user.id);
      if (!booking) return { status: 404, body: { error: 'Booking not found' } };
      if (booking.status !== 'confirmed') return { status: 409, body: { error: 'This booking is already cancelled' } };

      const users = await readData('users.json');
      const listings = await readData('listings.json');
      const student = users.find((u) => u.id === booking.userId);
      const host = users.find((u) => u.id === booking.hostId);
      const listing = listings.find((l) => l.id === booking.listingId);

      if (booking.paymentMethod === 'money') {
        student.balance = (Number(student.balance) || 0) + booking.amountPaid;
        if (host) host.balance = Math.max(0, (Number(host.balance) || 0) - booking.amountPaid);
      } else {
        student.points = (Number(student.points) || 0) + booking.amountPaid;
        if (host) host.points = Math.max(0, (Number(host.points) || 0) - booking.amountPaid);
      }
       if (host) syncWallet(users, host);
      syncWallet(users, student);
      if (listing) listing.spotsLeft = Math.min(capacityOf(listing), spotsOf(listing) + 1);
      booking.status = 'cancelled';
      booking.cancelledAt = new Date().toISOString();

      await writeData('bookings.json', bookings);
      await writeData('users.json', users);
      await writeData('listings.json', listings);

      return { status: 200, body: { booking, user: publicUser(student) } };
    });

    res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Cancel error:', err);
    res.status(500).json({ error: 'Could not cancel the booking.' });
  }
});
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
