
const menuToggle = document.querySelector('.menu-toggle');
const menu = document.getElementById('menu');

if (menuToggle && menu) {
    menuToggle.addEventListener('click', () => {
        const isOpen = menu.classList.toggle('open');
        menuToggle.setAttribute('aria-expanded', String(isOpen));
    });
}


function setStatus(element, message, isOk = false) {
    if (!element) return;
    element.textContent = message;
    element.classList.toggle('ok', isOk);
}

function dashboardFor(user) {
    return user && user.role === 'student' ? 'student-dashboard.html' : 'host-dashboard.html';
}
const joinForm = document.getElementById('join-form');

if (joinForm) {
    const fnameInput = document.getElementById('fname');
    const emailInput = document.getElementById('email');
    const passwordInput = document.getElementById('password');
    const uniSelect = document.getElementById('uni');
    const roleSelect = document.getElementById('role');

    const fnameError = document.getElementById('fname-error');
    const emailError = document.getElementById('email-error');
    const passwordError = document.getElementById('password-error');
    const formStatus = document.getElementById('form-status');

    joinForm.addEventListener('submit', async (event) => {
        event.preventDefault();


        [fnameError, emailError, passwordError].forEach((el) => {
            if (el) el.textContent = '';
        });
        [fnameInput, emailInput, passwordInput].forEach((el) => {
            if (el) el.removeAttribute('aria-invalid');
        });
        setStatus(formStatus, '');

        const name = fnameInput ? fnameInput.value.trim() : '';
        const email = emailInput ? emailInput.value.trim() : '';
        const password = passwordInput ? passwordInput.value : '';
        const university = uniSelect ? uniSelect.value : 'Other';
        const role = roleSelect ? roleSelect.value : 'student';

        let valid = true;

        if (!name) {
            if (fnameError) fnameError.textContent = 'Please enter your full name';
            if (fnameInput) fnameInput.setAttribute('aria-invalid', 'true');
            valid = false;
        }

        if (!email || !email.includes('@')) {
            if (emailError) emailError.textContent = 'Please enter a valid student email';
            if (emailInput) emailInput.setAttribute('aria-invalid', 'true');
            valid = false;
        }

        if (password.length < 8) {
            if (passwordError) passwordError.textContent = 'Password must be at least 8 characters.';
            if (passwordInput) passwordInput.setAttribute('aria-invalid', 'true');
            valid = false;
        }

        if (!valid) return;

        try {
            const response = await fetch('/api/auth/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, email, password, university, role }),
            });

            const data = await response.json();

            if (!response.ok) {
                setStatus(formStatus, data.error || 'Registration failed.');
                return;
            }

            setStatus(formStatus, 'Account created! Redirecting...', true);
            joinForm.reset();
            setTimeout(() => {
                window.location.href = dashboardFor(data.user);;
            }, 900);
        } catch (err) {
            setStatus(formStatus, 'Could not connect to the server.');
        }
    });

    joinForm.addEventListener('reset', () => {
        [fnameError, emailError, passwordError].forEach((el) => {
            if (el) el.textContent = '';
        });
        [fnameInput, emailInput, passwordInput].forEach((el) => {
            if (el) el.removeAttribute('aria-invalid');
        });
        setStatus(formStatus, '');
    });
}

const loginRole = document.getElementById('login-role');
const loginForm = document.getElementById('login-form');

if (loginForm) {
    const loginEmail = document.getElementById('login-email');
    const loginPassword = document.getElementById('login-password');
    const loginStatus = document.getElementById('login-status');

    loginForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        setStatus(loginStatus, '');

        const email = loginEmail ? loginEmail.value.trim() : '';
        const password = loginPassword ? loginPassword.value : '';

        if (!email || !password) {
            setStatus(loginStatus, 'Email and password are required.');
            return;
        }

        try {
            const response = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password, role: loginRole ? loginRole.value : '' }),
            });

            const data = await response.json();

            if (!response.ok) {
                setStatus(loginStatus, data.error || 'Invalid email or password.');
                return;
            }

            setStatus(loginStatus, `Welcome back, ${data.user?.name || 'student'}! Redirecting...`, true);
            loginForm.reset();
            setTimeout(() => {
                window.location.href = dashboardFor(data.user);
            }, 900);
        } catch (err) {
            setStatus(loginStatus, 'Could not connect to the server.');
        }
    });
}


const listingsGrid = document.querySelector('#listings .grid');
const searchForm = document.querySelector('.search');

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatPrice(item) {
    const cash = Number(item.priceCash) || 0;
    const pts = Number(item.pricePoints) || 0;
    const parts = [];
    if (cash > 0) parts.push(`$${cash.toLocaleString()}`);
    if (pts > 0) parts.push(`<span class="pts">${pts.toLocaleString()} pts</span>`);
    return parts.length ? parts.join(' <span class="or">/</span> ') : 'Contact host';
}

function renderListings(listings) {
    if (!listingsGrid) return;

    if (!listings.length) {
        listingsGrid.innerHTML = '<p>No listings match your search.</p>';
        return;
    }

    listingsGrid.innerHTML = listings
        .map(
            (item) => `
      <article class="card">
        <div class="thumb ${escapeHtml(item.thumbClass || 't1')}">
          <span class="tag">${escapeHtml(item.tag)}</span>
        </div>
        <div class="body">
          <h3>${escapeHtml(item.title)}</h3>
          <div class="meta">${escapeHtml(item.meta)}</div>
          ${item.verified ? '<div class="verified">Host ID verified</div>' : ''}
          <div class="price">${formatPrice(item)} <small>per month</small></div>
          <div class="meta">Spots left: ${escapeHtml(item.spotsLeft)} of ${escapeHtml(item.capacity)}</div>
          ${Number(item.spotsLeft) > 0
                    ? `<p><a class="btn" href="book.html?id=${encodeURIComponent(item.id)}">Book</a></p>`
                    : '<p><span class="meta">Full</span></p>'
                }
        </div>
      </article>
    `
        )
        .join('');
}

async function fetchListings(params = {}) {
    if (!listingsGrid) return;

    try {
        const query = new URLSearchParams({ limit: 8, ...params });
        const url = `/api/listings?${query}`;
        const response = await fetch(url);

        if (!response.ok) return;

        const listings = await response.json();
        renderListings(listings);
    } catch (err) {
        console.error('Could not fetch listings:', err);
    }
}

if (listingsGrid) {

    fetchListings();

    if (searchForm) {
        searchForm.addEventListener('submit', (event) => {
            event.preventDefault();

            const where = document.getElementById('where')?.value.trim() || '';
            const length = document.getElementById('len')?.value || '';
            const pay = searchForm.querySelector('input[name="pay"]:checked')?.value || 'either';

            fetchListings({ where, length, pay });
            document.getElementById('listings')?.scrollIntoView({ behavior: 'smooth' });
        });
    }
}


async function logout() {
    try {
        await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
        window.location.href = 'index.html';
    }
}

async function initAuthNav() {
    if (!menu) return;

    let user = null;
    try {
        const response = await fetch('/api/auth/me');
        if (response.ok) user = (await response.json()).user;
    } catch (err) {
        return;
    }

    if (!user) return;

    menu.querySelectorAll('[data-auth="guest"]').forEach((el) => el.remove());

    const who = document.createElement('li');
    who.className = 'nav-user';
    who.textContent = `${user.name} (${user.role}) · $${Number(user.balance).toLocaleString()} · ${Number(user.points).toLocaleString()} pts`;

    const out = document.createElement('li');
    const btn = document.createElement('a');
    btn.href = '#';
    btn.className = 'btn ghost';
    btn.textContent = 'Logout';
    btn.addEventListener('click', (event) => {
        event.preventDefault();
        logout();
    });
    out.appendChild(btn);
    const dash = document.createElement('li');
    const dashLink = document.createElement('a');
    dashLink.href = user.role === 'student' ? 'student-dashboard.html' : 'host-dashboard.html';
    dashLink.textContent = user.role === 'student' ? 'My bookings' : 'My listings';
    dash.appendChild(dashLink);
    menu.appendChild(dash);
    menu.appendChild(who);
    menu.appendChild(out);
}

initAuthNav();



(function setupLiveSearch() {
    const form = document.querySelector('.search');
    if (!form || !listingsGrid) return;

    let timer = null;
    let controller = null;

    async function runSearch() {
        const params = new URLSearchParams({
            where: document.getElementById('where')?.value.trim() || '',
            length: document.getElementById('len')?.value || '',
            pay: form.querySelector('input[name="pay"]:checked')?.value || 'either',
            limit: 8,
        });

        if (controller) controller.abort();
        controller = new AbortController();

        try {
            const response = await fetch(`/api/listings?${params}`, { signal: controller.signal });
            if (!response.ok) return;
            renderListings(await response.json());
        } catch (err) {
            if (err.name !== 'AbortError') console.error('Live search failed:', err);
        }
    }


    function scheduleSearch() {
        clearTimeout(timer);
        timer = setTimeout(runSearch, 500);
    }

    document.getElementById('where')?.addEventListener('input', scheduleSearch);
    document.getElementById('len')?.addEventListener('change', runSearch);
    form.querySelectorAll('input[name="pay"]').forEach((radio) => radio.addEventListener('change', runSearch));
})();
