// Student dashboard: wallet, demo top-up, and the student's bookings.

const accName = document.getElementById('acc-name');
const accMeta = document.getElementById('acc-meta');
const accMoney = document.getElementById('acc-money');
const accPoints = document.getElementById('acc-points');
const topupForm = document.getElementById('topup-form');
const topupStatus = document.getElementById('topup-status');
const bookingStatus = document.getElementById('booking-status');
const myBookings = document.getElementById('my-bookings');

function esc(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function showAccount(user) {
    accName.textContent = user.name;
    accMeta.textContent = `${user.email} · ${user.university}`;
    accMoney.textContent = Number(user.balance).toLocaleString();
    accPoints.textContent = `${Number(user.points).toLocaleString()} pts`;
}

function paidText(b) {
    return b.paymentMethod === 'money'
        ? `$${Number(b.amountPaid).toLocaleString()}`
        : `${Number(b.amountPaid).toLocaleString()} pts`;
}

function renderBookings(bookings) {
    if (!bookings.length) {
        myBookings.innerHTML = '<p>You have no bookings yet. Find a place and book it.</p>';
        return;
    }

    myBookings.innerHTML = bookings
        .map(
            (b) => `
      <article class="card">
        <div class="body">
          <h3>${esc(b.listingTitle)}</h3>
          <div class="meta">${esc(b.startDate)} to ${esc(b.endDate)}</div>
          <div class="meta">Status: ${esc(b.status)}</div>
          <div class="price">${esc(paidText(b))} <small>${b.status === 'cancelled' ? 'refunded' : 'paid'}</small></div>
          ${
              b.status === 'confirmed'
                  ? `<p><button class="btn ghost" type="button" data-cancel="${esc(b.id)}">Cancel booking</button></p>`
                  : ''
          }
        </div>
      </article>`
        )
        .join('');
}

async function loadBookings() {
    try {
        const response = await fetch('/api/my/bookings');
        if (!response.ok) {
            myBookings.innerHTML = '<p>Could not load your bookings.</p>';
            return;
        }
        renderBookings(await response.json());
    } catch (err) {
        myBookings.innerHTML = '<p>Could not reach the server.</p>';
    }
}

function setMsg(el, message, ok = false) {
    el.textContent = message;
    el.classList.toggle('ok', ok);
}

topupForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    setMsg(topupStatus, '');

    const type = document.getElementById('t-type').value;
    const amount = Number(document.getElementById('t-amount').value);
    if (!Number.isInteger(amount) || amount < 1) {
        setMsg(topupStatus, 'Amount must be a whole number, 1 or more.');
        return;
    }

    try {
        const response = await fetch('/api/wallet/topup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type, amount }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            setMsg(topupStatus, data.error || 'Could not add funds.');
            return;
        }
        showAccount(data.user);
        setMsg(topupStatus, 'Funds added.', true);
    } catch (err) {
        setMsg(topupStatus, 'Could not reach the server.');
    }
});

myBookings.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-cancel]');
    if (!button) return;
    if (!window.confirm('Cancel this booking? You will be refunded in full.')) return;

    try {
        const response = await fetch(`/api/bookings/${encodeURIComponent(button.dataset.cancel)}/cancel`, {
            method: 'POST',
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            setMsg(bookingStatus, data.error || 'Could not cancel the booking.');
            return;
        }
        showAccount(data.user);
        setMsg(bookingStatus, 'Booking cancelled and refunded.', true);
        loadBookings();
    } catch (err) {
        setMsg(bookingStatus, 'Could not reach the server.');
    }
});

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
    if (user.role !== 'student') {
        window.location.href = 'host-dashboard.html';
        return;
    }
    showAccount(user);
    loadBookings();
}

initDashboard();