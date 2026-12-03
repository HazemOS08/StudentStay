// Booking page: shows the listing, the total for each payment method, and books it.

const summaryBox = document.getElementById('listing-summary');
const bookForm = document.getElementById('book-form');
const startInput = document.getElementById('b-start');
const methodSelect = document.getElementById('b-method');
const totalLine = document.getElementById('b-summary');
const bookStatus = document.getElementById('book-status');
const bookSubmit = document.getElementById('book-submit');

let listing = null;
let student = null;

function esc(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function setMsg(message, ok = false) {
    bookStatus.textContent = message;
    bookStatus.classList.toggle('ok', ok);
}

function monthsOf(item) {
    const found = String(item.tag || '').match(/\d+/);
    return found ? Number(found[0]) : 1;
}

function totalFor(method) {
    const unit = method === 'money' ? Number(listing.priceCash) : Number(listing.pricePoints);
    return unit * monthsOf(listing);
}

function format(method, amount) {
    return method === 'money' ? `$${amount.toLocaleString()}` : `${amount.toLocaleString()} pts`;
}

function updateTotal() {
    const method = methodSelect.value;
    const total = totalFor(method);
    const have = method === 'money' ? student.balance : student.points;
    const enough = have >= total;
    totalLine.textContent =
        `${monthsOf(listing)} month(s) · Total ${format(method, total)} · ` +
        `You have ${format(method, have)}` +
        (enough ? '' : ' (not enough, add funds on your dashboard)');
}

function showListing() {
    summaryBox.innerHTML = `
      <article class="card">
        <div class="thumb ${esc(listing.thumbClass || 't1')}">
          <span class="tag">${esc(listing.tag)}</span>
        </div>
        <div class="body">
          <h3>${esc(listing.title)}</h3>
          <div class="meta">${esc(listing.meta)} · ${esc(listing.city)}</div>
          <div class="meta">Spots left: ${esc(listing.spotsLeft)} of ${esc(listing.capacity)}</div>
        </div>
      </article>`;
}

function todayString() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

bookForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    setMsg('');

    if (!startInput.value) {
        setMsg('Choose a start date.');
        return;
    }

    bookSubmit.disabled = true;
    try {
        const response = await fetch('/api/bookings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                listingId: listing.id,
                paymentMethod: methodSelect.value,
                startDate: startInput.value,
            }),
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            setMsg(data.error || 'Could not complete the booking.');
            if (response.status === 409 || response.status === 402) {
                // Refresh numbers so the page shows the real situation.
                init();
            }
            bookSubmit.disabled = false;
            return;
        }

        setMsg('Booked! Redirecting to your bookings...', true);
        setTimeout(() => {
            window.location.href = 'student-dashboard.html';
        }, 900);
    } catch (err) {
        setMsg('Could not reach the server.');
        bookSubmit.disabled = false;
    }
});

methodSelect.addEventListener('change', updateTotal);

async function init() {
    const id = new URLSearchParams(window.location.search).get('id');
    if (!id) {
        summaryBox.innerHTML = '<p>No listing selected. <a href="index.html#listings">Back to listings</a></p>';
        return;
    }

    let me = null;
    try {
        const response = await fetch('/api/auth/me');
        if (response.ok) me = (await response.json()).user;
    } catch (err) {
        me = null;
    }
    if (!me) {
        window.location.href = 'join.html#login';
        return;
    }
    if (me.role !== 'student') {
        summaryBox.innerHTML = '<p>Only student accounts can book a place.</p>';
        return;
    }
    student = me;

    try {
        const response = await fetch(`/api/listings/${encodeURIComponent(id)}`);
        if (!response.ok) {
            summaryBox.innerHTML = '<p>This listing was not found.</p>';
            return;
        }
        listing = await response.json();
    } catch (err) {
        summaryBox.innerHTML = '<p>Could not reach the server.</p>';
        return;
    }

    showListing();

    if (listing.spotsLeft < 1) {
        bookForm.hidden = true;
        summaryBox.insertAdjacentHTML('beforeend', '<p>This place is full.</p>');
        return;
    }

    const keep = methodSelect.value;
    methodSelect.innerHTML = '';
    if (Number(listing.priceCash) > 0) methodSelect.add(new Option('Money ($)', 'money'));
    if (Number(listing.pricePoints) > 0) methodSelect.add(new Option('Points', 'points'));
    if (keep) methodSelect.value = keep;

    startInput.min = todayString();
    if (!startInput.value) startInput.value = todayString();
    bookForm.hidden = false;
    updateTotal();
}

init();
