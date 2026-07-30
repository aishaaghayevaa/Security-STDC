// js/satem.js

let bulkRejectMode = false;

requireRole("SATEM");

const selected = new Set();

window.toggleSelect = function (id, checked) {
  if (checked) selected.add(id);
  else selected.delete(id);
};

document.getElementById("chkAll")?.addEventListener("change", (e) => {
  const checked = e.target.checked;

  document.querySelectorAll("input.rowChk").forEach(ch => {
    ch.checked = checked;
    const id = Number(ch.dataset.id);
    if (checked) selected.add(id);
    else selected.delete(id);
  });
});



let rejectId = null;
const rejectModal = new bootstrap.Modal(document.getElementById("rejectModal"));
const detailModal = new bootstrap.Modal(document.getElementById("detailModal"));

async function loadPending() {
  const tb = document.getElementById("tbl");
  if (!tb) {
    console.error("satem.html-də <tbody id='tbl'> tapılmadı");
    return;
  }

  try {
    const rows = await api("/visits/pending");
    render(rows);
  } catch (ex) {
    tb.innerHTML = `<tr><td colspan="5" class="subtle text-danger">Yükləmə xətası: ${ex.message}</td></tr>`;
  }
}

function render(rows) {
    const tb = document.getElementById("tbl");

    if (!rows || rows.length === 0) {
      tb.innerHTML = `<tr><td colspan="6" class="subtle">Gözləyən sorğu yoxdur.</td></tr>`;
      return;
    }

    tb.innerHTML = rows.map(v => `
      <tr>
        <!-- ✅ hər qonağa ayrıca checkbox -->
        <td>
          <input
            class="form-check-input rowChk"
            type="checkbox"
            data-id="${v.id}"
            onchange="toggleSelect(${v.id}, this.checked)"
          >
        </td>

        <td>
          <div class="fw-semibold">${v.first_name} ${v.last_name}</div>
          <div class="small subtle">${v.id_number}</div>
        </td>

        <td class="small">${fmtDT(v.start_at)}</td>
        <td class="small">${v.host_person}</td>
        <td>${statusBadge(v.status)}</td>

        <td class="text-end">
          <div class="btn-group">
            <button class="btn btn-sm btn-outline-secondary"
              onclick='openDetail(${JSON.stringify(v).replace(/'/g,"&#39;")})'>Bax</button>
            <button class="btn btn-sm btn-success" onclick="approve(${v.id})">Approve</button>
            <button class="btn btn-sm btn-outline-danger" onclick="openReject(${v.id})">Reject</button>
          </div>
        </td>
      </tr>
    `).join("");
  }


async function approve(id) {
  try {
    await api(`/visits/${id}/approve`, { method: "POST" });
    showToast("Təsdiqləndi", "success");
    loadPending();
  } catch (ex) {
    showToast(ex.message, "danger");
  }
}

function openReject(id) {
  bulkRejectMode = false;
  rejectId = id;
  document.getElementById("rejectReason").value = "";
  document.getElementById("rejectErr").textContent = "";
  rejectModal.show();
}

async function confirmReject() {
    const reason = document.getElementById("rejectReason").value.trim();
    if (!reason) {
      document.getElementById("rejectErr").textContent = "Reject səbəbi yazın.";
      return;
    }

    try {
      if (bulkRejectMode) {
        const ids = [...selected];

        const results = await Promise.allSettled(
          ids.map(id => api(`/visits/${id}/reject`, { method: "POST", body: { reason } }))
        );

        const ok = results.filter(r => r.status === "fulfilled").length;
        const bad = results.length - ok;

        showToast(`Reject: ${ok} uğurlu, ${bad} uğursuz`, bad ? "warning" : "success");

        selected.clear();
        const chkAll = document.getElementById("chkAll");
        if (chkAll) chkAll.checked = false;

      } else {
        // tək reject
        await api(`/visits/${rejectId}/reject`, { method: "POST", body: { reason } });
        showToast("Rədd edildi", "warning");
      }

      rejectModal.hide();
      loadPending();

    } catch (ex) {
      document.getElementById("rejectErr").textContent = ex.message;
    }
  }

function openDetail(v) {
    const body = document.getElementById("detailBody");

    const imgUrl = v.photo_path
  ? (v.photo_path.startsWith("http") ? v.photo_path : `${window.BASE_URL}${v.photo_path}`)
  : null;


    console.log("PHOTO_PATH:", v.photo_path);

    body.innerHTML = `
      <div class="row g-3">
        <div class="col-12 col-md-8">
          <div class="card card-elev">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-start gap-3">
                <div>
                  <div class="fw-bold fs-5">${v.first_name} ${v.last_name} ${v.father_name || ""}</div>
                  <div class="subtle">${v.nationality || "-"} • ${v.id_number || "-"}</div>
                </div>
                <div>${statusBadge(v.status)}</div>
              </div>

              <hr>

              <div class="row g-2">
                <div class="col-6">
                  <div class="small subtle">Gəliş</div>
                  <div class="fw-semibold">${fmtDT(v.start_at)}</div>
                </div>
                <div class="col-6">
                  <div class="small subtle">Bitmə</div>
                  <div class="fw-semibold">${fmtDT(v.end_at)}</div>
                </div>

                <div class="col-12">
                  <div class="small subtle">Host</div>
                  <div class="fw-semibold">${v.host_person || "-"}</div>
                </div>

<div class="col-12">
  <div class="small subtle">Avtomobil nömrəsi</div>
  <div class="fw-semibold">${v.car_plate || "-"}</div>
</div>

                <div class="col-12">
                  <div class="small subtle">Məqsəd</div>
                  <div class="fw-semibold">${v.purpose || "-"}</div>
                </div>
                <div class="col-6">
  <div class="small subtle">Göndərilmə vaxtı</div>
  <div class="fw-semibold">${fmtDTShort(v.created_at)}</div>
</div>

<div class="col-12">
  <div class="small subtle">Açıqlama</div>
  <div class="fw-semibold">${v.hr_note || "-"}</div>
</div>


                ${v.reject_reason ? `
                  <div class="col-12">
                    <div class="small subtle">Reject səbəbi</div>
                    <div class="fw-semibold text-danger">${v.reject_reason}</div>
                  </div>
                ` : ""}

                <div class="col-12">
                  <div class="small subtle">Yaradıb (HR ID)</div>
                  <div class="fw-semibold">${v.created_by ?? "-"}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="col-12 col-md-4">
          <div class="card card-elev">
            <div class="card-body">
              <div class="small subtle mb-2">Şəkil</div>
              <div class="photo-preview-frame photo-clickable" data-preview-src="${imgUrl || ""}">
                ${
                  imgUrl
                    ? `<img src="${imgUrl}" alt="photo" style="object-fit:contain;">`
                    : `<div class="d-flex align-items-center justify-content-center subtle w-100 h-100">Yoxdur</div>`
                }
              </div>
              ${
                imgUrl
                  ? `<button class="btn btn-sm btn-outline-primary mt-2 w-100" type="button" data-preview-src="${imgUrl}">Tam ekranda bax</button>`
                  : ""
              }
            </div>
          </div>
        </div>
      </div>
    `;

    body.querySelectorAll("[data-preview-src]").forEach((el) => {
      if (!el.dataset.previewSrc) return;
      el.addEventListener("click", () => {
        window.openImagePreview(el.dataset.previewSrc, "Qonaq şəkli");
      });
    });

    detailModal.show();
  }

  window.approveSelected = async function () {
    if (selected.size === 0) return showToast("Seçim yoxdur", "warning");

    const ids = [...selected];
    const results = await Promise.allSettled(
      ids.map(id => api(`/visits/${id}/approve`, { method: "POST" }))
    );

    const ok = results.filter(r => r.status === "fulfilled").length;
    const bad = results.length - ok;

    showToast(`Approve: ${ok} uğurlu, ${bad} uğursuz`, bad ? "warning" : "success");
    selected.clear();
    document.getElementById("chkAll").checked = false;
    loadPending();
  };

  window.rejectSelected = function () {
    if (selected.size === 0) return showToast("Seçim yoxdur", "warning");

    bulkRejectMode = true;
    rejectId = null; // tək reject deyil
    document.getElementById("rejectReason").value = "";
    document.getElementById("rejectErr").textContent = "";
    rejectModal.show();
  };



window.confirmReject = confirmReject;
loadPending();
