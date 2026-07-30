// js/app.js
window.BASE_URL = (() => {
  const host = window.location.hostname;
  const isLocalHost = host === "127.0.0.1" || host === "localhost";
  return isLocalHost ? "http://127.0.0.1:3000" : "/api";
})();
window.APP_TIMEZONE = "Asia/Baku";

// ====== AUTH HELPERS ======
window.getToken = function () {
  return localStorage.getItem("token");
};

window.getUser = function () {
  const raw = localStorage.getItem("user");
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
};

window.logout = function () {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  window.location.href = "login.html";
};

window.requireRole = function (role) {
  const token = window.getToken();
  const user = window.getUser();

  if (!token || !user) return window.logout();
  if (user.role !== role) return window.logout();
};

// ====== API HELPER (Bearer + JSON) ======
window.api = async function (path, opts = {}) {
    const url = `${window.BASE_URL}${path}`;
    const token = window.getToken();

    const isForm = opts.body instanceof FormData;
    const isStringBody = typeof opts.body === "string";

    const headers = {
      ...(opts.headers || {}),
    };

    // JSON göndərəndə Content-Type ver
    if (!isForm && !isStringBody) {
      headers["Content-Type"] = "application/json";
    }

    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(url, {
      ...opts,
      headers,
      // FormData və ya hazır string olduğu kimi getsin, obyekt isə JSON olsun
      body: opts.body
        ? (isForm || isStringBody ? opts.body : JSON.stringify(opts.body))
        : undefined,
    });

    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { message: text }; }

    if (!res.ok) {
      const msg = data?.message || data?.error || data?.detail || `HTTP ${res.status}`;
      throw new Error(msg);
    }
    return data;
};


// ====== UI HELPERS ======
window.statusBadge = function (status) {
  const s = String(status || "");
  const map = {
    SATEM_PENDING: ["Gözləyir", "warning"],
    APPROVED: ["Təsdiqləndi", "success"],
    REJECTED: ["Rədd edildi", "danger"],
    LEFT: ["Çıxış edib", "secondary"],
    INSIDE: ["İçəridədir", "primary"],
    EXPIRED: ["Vaxtı bitib", "dark"],
  };
  const [label, color] = map[s] || [s || "-", "secondary"];
  return `<span class="badge text-bg-${color}">${label}</span>`;
};

window.getDateTimeParts = function (value) {
  if (!value) return null;

  const raw = String(value).trim();
  const hasExplicitZone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(raw);

  if (!hasExplicitZone) {
    const naive = raw.match(
      /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/
    );
    if (naive) {
      return {
        year: Number(naive[1]),
        month: Number(naive[2]),
        day: Number(naive[3]),
        hour: Number(naive[4] || 0),
        minute: Number(naive[5] || 0),
        second: Number(naive[6] || 0),
      };
    }
  }

  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;

  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: window.APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts = Object.fromEntries(
    fmt
      .formatToParts(d)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value])
  );

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
};

window.fmtDT = function (value) {
  const parts = window.getDateTimeParts(value);
  if (!parts) return value ? String(value) : "-";

  const dd = String(parts.day).padStart(2, "0");
  const mm = String(parts.month).padStart(2, "0");
  const yyyy = String(parts.year);
  const hh = String(parts.hour).padStart(2, "0");
  const min = String(parts.minute).padStart(2, "0");

  return `${dd}.${mm}.${yyyy} ${hh}:${min}`;
};

window.fmtDTShort = window.fmtDT;

window.toDateTimeLocalValue = function (value) {
  const parts = window.getDateTimeParts(value);
  if (!parts) return "";

  const yyyy = String(parts.year);
  const mm = String(parts.month).padStart(2, "0");
  const dd = String(parts.day).padStart(2, "0");
  const hh = String(parts.hour).padStart(2, "0");
  const min = String(parts.minute).padStart(2, "0");

  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
};

window.getTimeFromDateTimeInput = function (value) {
  const match = String(value || "").match(/T(\d{2}):(\d{2})/);
  return match ? `${match[1]}:${match[2]}` : "";
};

window.dateTimeInputToServer = function (value) {
  const match = String(value || "").trim().match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/
  );
  if (!match) return null;

  return `${match[1]}-${match[2]}-${match[3]} ${match[4]}:${match[5]}:00`;
};

window.combineDateAndTimeToServer = function (dateValue, timeValue) {
  const dateMatch = String(dateValue || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const timeMatch = String(timeValue || "").trim().match(/^(\d{2}):(\d{2})$/);
  if (!dateMatch || !timeMatch) return null;

  return `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]} ${timeMatch[1]}:${timeMatch[2]}:00`;
};

window.ensureImagePreviewModal = function () {
  if (document.getElementById("imagePreviewModal")) return;

  const wrapper = document.createElement("div");
  wrapper.innerHTML = `
    <div class="modal fade" id="imagePreviewModal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog modal-xl modal-dialog-centered">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title" id="imagePreviewTitle">Şəkil</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
          </div>
          <div class="modal-body">
            <div class="image-preview-stage">
              <img id="imagePreviewModalImg" alt="preview">
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(wrapper.firstElementChild);
};

window.openImagePreview = function (src, title = "Şəkil") {
  if (!src) return;

  window.ensureImagePreviewModal();

  const img = document.getElementById("imagePreviewModalImg");
  const modalEl = document.getElementById("imagePreviewModal");
  const titleEl = document.getElementById("imagePreviewTitle");

  if (!img || !modalEl || !titleEl) return;

  img.src = src;
  titleEl.textContent = title;

  const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
  modal.show();
};

window.showToast = function (title, variant = "success") {
  const area = document.getElementById("toastArea");
  if (!area) return;

  const el = document.createElement("div");
  el.className = `toast align-items-center text-bg-${variant} border-0`;
  el.role = "alert";
  el.innerHTML = `
    <div class="d-flex">
      <div class="toast-body">${title}</div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
    </div>
  `;
  area.appendChild(el);
  const t = new bootstrap.Toast(el, { delay: 2500 });
  t.show();
  el.addEventListener("hidden.bs.toast", () => el.remove());
};

window.ensureImagePreviewModal();
