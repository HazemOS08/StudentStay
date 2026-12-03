// Host dashboard: post, list, edit and delete the logged-in host's own listings.

const listingForm = document.getElementById('listing-form');
const formTitle = document.getElementById('form-title');
const statusBox = document.getElementById('listing-status');
const submitBtn = document.getElementById('listing-submit');
const myListings = document.getElementById('my-listings');

const f = {
    title: document.getElementById('l-title'),
    meta: document.getElementById('l-meta'),
    city: document.getElementById('l-city'),
    term: document.getElementById('l-term'),
    months: document.getElementById('l-months'),
    priceCash: document.getElementById('l-cash'),
    pricePoints: document.getElementById('l-points'),
};

let editingId = null;   // id of the listing being edited, or null when posting a new one
let currentListings = [];

function showStatus(message, ok = false) {
    statusBox.textContent = message;
    statusBox.classList.toggle('ok', ok);
}

// Escape text before putting it in innerHTML (prevents XSS from listing text).
function esc(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function priceText(item) {
    const cash = Number(item.priceCash) || 0;
    const pts = Number(item.pricePoints) || 0;
    const parts = [];
    if (cash > 0) parts.push(`$${cash.toLocaleString()}`);
    if (pts > 0) parts.push(`<span class="pts">${pts.toLocaleString()} pts</span>`);
    return parts.join(' <span class="or">/</span> ');
}

// Back to "post a new listing" mode. Runs on "Clear form" and after a successful save.
listingForm.addEventListener('reset', () => {
    editingId = null;
    formTitle.textContent = 'Post a listing';
    submitBtn.textContent = 'Post listing';
    Object.values(f).forEach((el) => el.removeAttribute('aria-invalid'));
    showStatus('');
});

// Same rules as the server, for instant feedback. The server checks again.
function validateForm() {
    const title = f.title.value.trim();
    const meta = f.meta.value.trim();
    const city = f.city.value.trim();
    const term = f.term.value;
    const months = Number(f.months.value);
    const cash = Number(f.priceCash.value || 0);
    const points = Number(f.pricePoints.value || 0);

    const problems = [];
    const check = (el, bad, message) => {
        if (bad) {
            el.setAttribute('aria-invalid', 'true');
            problems.push(message);
        } else {
            el.removeAttribute('aria-invalid');
        }
    };

    check(f.title, title.length < 5 || title.length > 100, 'Title must be 5 to 100 characters.');
    check(f.meta, meta.length < 5 || meta.length > 500, 'Description must be 5 to 500 characters.');
    check(f.city, city.length < 2 || city.length > 60, 'City must be 2 to 60 characters.');

    const monthsBad =
        !Number.isInteger(months) ||
        (term === 'short' && (months < 1 || months > 4)) ||
        (term === 'long' && (months < 8 || months > 12));
    check(f.months, monthsBad, term === 'short' ? 'Short term must be 1 to 4 months.' : 'Long term must be 8 to 12 months.');

    const cashBad = !Number.isInteger(cash) || cash < 0;
    const pointsBad = !Number.isInteger(points) || points < 0;
    check(f.priceCash, cashBad, 'Cash price must be a whole number, 0 or more.');
    check(f.pricePoints, pointsBad, 'Points price must be a whole number, 0 or more.');
    if (!cashBad && !pointsBad && cash === 0 && points === 0) {
        problems.push('Set a cash price, a points price, or both.');
    }

    return problems;
}

function renderListings(listings) {
    currentListings = listings;

    if (!listings.length) {
        myListings.innerHTML = '<p>You have no listings yet. Post your first one above.</p>';
        return;
    }

    myListings.innerHTML = listings
        .map(
            (item) => `
      <article class="card">
        <div class="thumb ${esc(item.thumbClass || 't1')}">
          <span class="tag">${esc(item.tag)}</span>
        </div>
        <div class="body">
          <h3>${esc(item.title)}</h3>
          <div class="meta">${esc(item.meta)} · ${esc(item.city)}</div>
          <div class="price">${priceText(item)} <small>per month</small></div>
          <p>
            <button class="btn ghost" type="button" data-action="edit" data-id="${esc(item.id)}">Edit</button>
            <button class="btn ghost" type="button" data-action="delete" data-id="${esc(item.id)}">Delete</button>
          </p>
        </div>
      </article>`
        )
        .join('');
}

async function loadListings() {
    try {
        const response = await fetch('/api/my/listings');
        if (!response.ok) {
            myListings.innerHTML = '<p>Could not load your listings.</p>';
            return;
        }
        renderListings(await response.json());
    } catch (err) {
        myListings.innerHTML = '<p>Could not reach the server.</p>';
    }
}

function startEdit(id) {
    const item = currentListings.find((l) => l.id === id);
    if (!item) return;

    editingId = id;
    const tag = String(item.tag || '');
    f.title.value = item.title;
    f.meta.value = item.meta;
    f.city.value = item.city || '';
    f.term.value = tag.toLowerCase().startsWith('long') ? 'long' : 'short';
    f.months.value = (tag.match(/\d+/) || [''])[0];
    f.priceCash.value = item.priceCash;
    f.pricePoints.value = item.pricePoints;

    formTitle.textContent = 'Edit listing';
    submitBtn.textContent = 'Save changes';
    showStatus('Editing this listing. Use "Clear form" to cancel.', true);
    document.getElementById('host-form-section').scrollIntoView({ behavior: 'smooth' });
}

async function deleteListing(id) {
    const item = currentListings.find((l) => l.id === id);
    if (!item || !window.confirm(`Delete "${item.title}"?`)) return;

    try {
        const response = await fetch(`/api/listings/${encodeURIComponent(id)}`, { method: 'DELETE' });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            showStatus(data.error || 'Could not delete the listing.');
            return;
        }
        if (editingId === id) listingForm.reset();
        showStatus('Listing deleted.', true);
        loadListings();
    } catch (err) {
        showStatus('Could not reach the server.');
    }
}

myListings.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    if (button.dataset.action === 'edit') startEdit(button.dataset.id);
    if (button.dataset.action === 'delete') deleteListing(button.dataset.id);
});

listingForm.addEventListener('submit', async (event) => {
    event.preventDefault();   // stop the browser from submitting the form itself
    showStatus('');

    const problems = validateForm();
    if (problems.length) {
        showStatus(problems[0]);
        return;
    }

    const payload = {
        title: f.title.value.trim(),
        meta: f.meta.value.trim(),
        city: f.city.value.trim(),
        term: f.term.value,
        months: Number(f.months.value),
        priceCash: Number(f.priceCash.value || 0),
        pricePoints: Number(f.pricePoints.value || 0),
    };

    const wasEditing = Boolean(editingId);
    const url = wasEditing ? `/api/listings/${encodeURIComponent(editingId)}` : '/api/listings';

    try {
        const response = await fetch(url, {
            method: wasEditing ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            showStatus(data.error || 'Could not save the listing.');
            return;
        }

        listingForm.reset();
        showStatus(wasEditing ? 'Listing updated.' : 'Listing posted.', true);
        loadListings();
    } catch (err) {
        showStatus('Could not reach the server.');
    }
});

// Only hosts (and admins) belong on this page.
async function initDashboard() {
    let user = null;
    try {
        const response = await fetch('/api/auth/me');
        if (response.ok) user = (await response.json()).user;
    } catch (err) {
        user = null;
    }

    if (!user) {
        window.location.href = 'join.html#login';
        return;
    }
    if (user.role === 'student') {
        window.location.href = 'student-dashboard.html';
        return;
    }
    loadListings();
}

initDashboard();