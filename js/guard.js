requireRole("GUARD");
const selected = new Set();

function setAllCheckboxes(checked) {
  document.querySelectorAll('input.row-chk').forEach(ch => {
    ch.checked = checked;
    const id = Number(ch.dataset.id);
    if (checked) selected.add(id);
    else selected.delete(id);
  });
}

document.getElementById("chkAll")?.addEventListener("change", (e) => {
  setAllCheckboxes(e.target.checked);
});

window.toggleSelect = function (id, checked) {
  if (checked) selected.add(id);
  else selected.delete(id);
};


const detailModal = new bootstrap.Modal(document.getElementById("detailModal"));

function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth()+1).padStart(2,"0");
  const day = String(d.getDate()).padStart(2,"0");
  return `${y}-${m}-${day}`;
}

document.getElementById("date").value = todayISO();

async function load() {
  const q = document.getElementById("q").value.trim();
  const status = document.getElementById("status").value;
  const date = document.getElementById("date").value;

  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (status) params.set("status", status);
  if (date) params.set("date", date);

  try {
    const rows = await api(`/guard/visits?${params.toString()}`);
    render(rows);
  } catch (ex) {
    document.getElementById("tbl").innerHTML =
      `<tr><td colspan="5" class="subtle">Məlumat yüklənmədi: ${ex.message}</td></tr>`;
  }
}

// load-u global et ki HTML (əgər hardasa çağırılsa) tapa bilsin
window.load = load;

// düymələr
document.getElementById("btnSearch")?.addEventListener("click", (e) => {
  e.preventDefault();
  load();
});

document.getElementById("btnRefresh")?.addEventListener("click", (e) => {
  e.preventDefault();
  load();
});

// filter dəyişəndə avtomatik yenilə
document.getElementById("status")?.addEventListener("change", load);
document.getElementById("date")?.addEventListener("change", load);

//render rows

function render(rows) {
    const tb = document.getElementById("tbl");

    if (!rows || rows.length === 0) {
      tb.innerHTML = `<tr><td colspan="6" class="subtle">Nəticə yoxdur.</td></tr>`;
      return;
    }

    tb.innerHTML = rows.map(v => {
      const full = `${v.first_name} ${v.last_name}`;
      const when = fmtDT(v.start_at);
      const canIn = v.status === "APPROVED";
      const canOut = v.status === "INSIDE";

      const checked = selected.has(v.id) ? "checked" : "";

      return `
        <tr>
          <td>
            <input class="form-check-input row-chk" type="checkbox"
              data-id="${v.id}" ${checked}>
          </td>
          <td>
            <div class="fw-semibold">${full}</div>
            <div class="small subtle">${v.id_number}</div>
          </td>
          <td class="small">${when}</td>
          <td class="small">${v.host_person}</td>
          <td>${statusBadge(v.status)}</td>
          <td class="text-end">
            <div class="btn-group">
              <button class="btn btn-sm btn-outline-secondary" onclick='openDetail(${JSON.stringify(v).replace(/'/g,"&#39;")})'>Bax</button>
              <button class="btn btn-sm btn-success" ${canIn ? "" : "disabled"} onclick="checkin(${v.id})">Check-in</button>
              <button class="btn btn-sm btn-danger" ${canOut ? "" : "disabled"} onclick="checkout(${v.id})">Check-out</button>
            </div>
          </td>
        </tr>
      `;
    }).join("");

    // row checkbox event-ləri
    tb.querySelectorAll(".row-chk").forEach(chk => {
      chk.addEventListener("change", () => {
        const id = Number(chk.dataset.id);
        if (chk.checked) selected.add(id);
        else selected.delete(id);
        syncChkAll(rows);
      });
    });

    // select-all checkbox
    const chkAll = document.getElementById("chkAll");
    if (chkAll) {
      chkAll.onchange = () => {
        if (chkAll.checked) rows.forEach(x => selected.add(x.id));
        else rows.forEach(x => selected.delete(x.id));
        render(rows); // checkləri yenilə
      };
      syncChkAll(rows);
    }
  }

  function syncChkAll(rows) {
    const chkAll = document.getElementById("chkAll");
    if (!chkAll) return;

    const allIds = rows.map(x => x.id);
    const allSelected = allIds.length > 0 && allIds.every(id => selected.has(id));
    chkAll.checked = allSelected;
  }




async function checkin(id) {
  try {
    await api(`/visits/${id}/checkin`, { method: "POST" });
    showToast("Check-in edildi", "success");
    load();
  } catch (ex) {
    showToast(ex.message, "danger");
  }
}

async function checkout(id) {
  try {
    await api(`/visits/${id}/checkout`, { method: "POST" });
    showToast("Check-out edildi", "success");
    load();
  } catch (ex) {
    showToast(ex.message, "danger");
  }
}
function openDetail(v) {
    const body = document.getElementById("detailBody");
    const imgUrl = v.photo_path
    ? (v.photo_path.startsWith("http") ? v.photo_path : `${window.BASE_URL}${v.photo_path}`)
    : null;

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
                <div class="col-12">
  <div class="small subtle">Check-in edən</div>
  <div class="fw-semibold">${v.checkin_by_name || "-"}</div>
</div>

<div class="col-12">
  <div class="small subtle">Check-out edən</div>
  <div class="fw-semibold">${v.checkout_by_name || "-"}</div>
</div>
<!-- <div class="col-6">
  <div class="small subtle">Sorğu yaradılma vaxtı (HR)</div>
  <div class="fw-semibold">${fmtDT(v.created_at)}</div>
</div> -->

<!-- <div class="col-6">
  <div class="small subtle">SƏTƏM qərar vaxtı</div>
  <div class="fw-semibold">${v.satem_approved_at ? fmtDT(v.satem_approved_at) : "-"}</div>
</div> -->

<div class="col-12">
  <div class="small subtle">Açıqlama</div>
  <div class="fw-semibold">${v.hr_note ? v.hr_note : "-"}</div>
</div>


                ${v.reject_reason ? `
                  <div class="col-12">
                    <div class="small subtle">Reject səbəbi</div>
                    <div class="fw-semibold text-danger">${v.reject_reason}</div>
                  </div>
                ` : ""}

                <div class="col-6">
                  <div class="small subtle">Check-in vaxtı</div>
                  <div class="fw-semibold">${fmtDT(v.checkin_at)}</div>
                </div>
                <div class="col-6">
                  <div class="small subtle">Check-out vaxtı</div>
                  <div class="fw-semibold">${fmtDT(v.checkout_at)}</div>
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

  window.checkinSelected = async function () {
    if (selected.size === 0) return showToast("Seçim yoxdur", "warning");

    const ids = [...selected];
    const results = await Promise.allSettled(
      ids.map(id => api(`/visits/${id}/checkin`, { method: "POST" }))
    );

    const ok = results.filter(r => r.status === "fulfilled").length;
    const bad = results.length - ok;

    showToast(`Check-in: ${ok} uğurlu, ${bad} uğursuz`, bad ? "warning" : "success");
    selected.clear();
    document.getElementById("chkAll").checked = false;
    load();
  };

  window.checkoutSelected = async function () {
    if (selected.size === 0) return showToast("Seçim yoxdur", "warning");

    const ids = [...selected];
    const results = await Promise.allSettled(
      ids.map(id => api(`/visits/${id}/checkout`, { method: "POST" }))
    );

    const ok = results.filter(r => r.status === "fulfilled").length;
    const bad = results.length - ok;

    showToast(`Check-out: ${ok} uğurlu, ${bad} uğursuz`, bad ? "warning" : "success");
    selected.clear();
    document.getElementById("chkAll").checked = false;
    load();
  };

  document.getElementById("btnSearch")?.addEventListener("click", (e) => {
    e.preventDefault();
    load();
  });

  document.getElementById("btnRefresh")?.addEventListener("click", (e) => {
    e.preventDefault();
    // istəsən hamısını sıfırla:
    // document.getElementById("q").value = "";
    // document.getElementById("status").value = "";
    // document.getElementById("date").value = "";
    load();
  });

  // bonus: dropdown/date dəyişən kimi avtomatik axtarsın
  document.getElementById("status")?.addEventListener("change", load);
  document.getElementById("date")?.addEventListener("change", load);



load();
