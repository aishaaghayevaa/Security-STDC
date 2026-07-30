requireRole("HR");

const detailModalEl = document.getElementById("detailModal");
const detailModal = detailModalEl ? new bootstrap.Modal(detailModalEl) : null;
const photoEditorModalEl = document.getElementById("photoEditorModal");
const photoEditorModal = photoEditorModalEl ? new bootstrap.Modal(photoEditorModalEl) : null;

const formEl = document.getElementById("visitForm");
const selectedDates = new Set();

const photoInput = document.getElementById("photo");
const photoTools = document.getElementById("photoTools");
const photoPreview = document.getElementById("photoPreview");
const photoModeLabel = document.getElementById("photoModeLabel");
const btnEditPhoto = document.getElementById("btnEditPhoto");
const btnViewPhoto = document.getElementById("btnViewPhoto");

const editorStage = document.getElementById("photoEditorStage");
const editorImage = document.getElementById("photoEditorImage");
const editorPreview = document.getElementById("photoEditorPreview");
const zoomRange = document.getElementById("photoZoomRange");
const btnApplyPhotoEdit = document.getElementById("btnApplyPhotoEdit");

const photoModeInputs = [...document.querySelectorAll('input[name="photoMode"]')];

const photoState = {
  originalFile: null,
  sourceUrl: "",
  processedFile: null,
  processedUrl: "",
  mode: "contain",
  naturalWidth: 0,
  naturalHeight: 0,
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  dragging: false,
  dragStartX: 0,
  dragStartY: 0,
};

editorImage?.addEventListener("load", () => {
  renderEditorImage();
  updateEditorPreview();
});

function revokeUrl(url) {
  if (url) URL.revokeObjectURL(url);
}

function resetPhotoState() {
  revokeUrl(photoState.sourceUrl);
  revokeUrl(photoState.processedUrl);

  photoState.originalFile = null;
  photoState.sourceUrl = "";
  photoState.processedFile = null;
  photoState.processedUrl = "";
  photoState.mode = "contain";
  photoState.naturalWidth = 0;
  photoState.naturalHeight = 0;
  photoState.zoom = 1;
  photoState.offsetX = 0;
  photoState.offsetY = 0;

  if (photoPreview) photoPreview.removeAttribute("src");
  if (editorPreview) editorPreview.removeAttribute("src");
  if (editorImage) editorImage.removeAttribute("src");
  syncPhotoTools();
}

function getPhotoUrl() {
  return photoState.processedUrl || photoState.sourceUrl || "";
}

function syncPhotoTools() {
  const hasPhoto = Boolean(photoState.originalFile && getPhotoUrl());

  photoTools?.classList.toggle("d-none", !hasPhoto);

  if (!photoPreview) return;

  if (!hasPhoto) {
    photoPreview.removeAttribute("src");
    return;
  }

  photoPreview.src = getPhotoUrl();
  photoPreview.style.objectFit = photoState.mode === "crop" ? "cover" : "contain";
  if (photoModeLabel) {
    photoModeLabel.textContent =
      photoState.mode === "crop" ? "Kəsilmiş görünüş" : "Tam görünüş, kəsilmədən";
  }
}

function readImageMeta(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () =>
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error("Şəkil oxunmadı."));
    img.src = url;
  });
}

async function loadSelectedPhoto(file) {
  resetPhotoState();

  photoState.originalFile = file;
  photoState.sourceUrl = URL.createObjectURL(file);

  const meta = await readImageMeta(photoState.sourceUrl);
  photoState.naturalWidth = meta.width;
  photoState.naturalHeight = meta.height;
  photoState.mode = "contain";
  photoState.zoom = 1;
  photoState.offsetX = 0;
  photoState.offsetY = 0;

  syncPhotoTools();
}

function renderDateChips() {
  const wrap = document.getElementById("dateChips");
  if (!wrap) return;

  wrap.innerHTML = [...selectedDates]
    .sort()
    .map(
      (dateValue) => `
        <span class="badge rounded-pill text-bg-primary me-1 mb-1" style="cursor:pointer" data-date="${dateValue}">
          ${dateValue} ✕
        </span>
      `
    )
    .join("");

  wrap.querySelectorAll("[data-date]").forEach((el) => {
    el.onclick = () => {
      selectedDates.delete(el.dataset.date);
      renderDateChips();
    };
  });
}

document.getElementById("btnAddDate")?.addEventListener("click", (e) => {
  e.preventDefault();
  const input = document.getElementById("schedDate");
  const value = input?.value;
  if (!value) return;

  selectedDates.add(value);
  input.value = "";
  renderDateChips();
});

document.getElementById("btnClearDates")?.addEventListener("click", (e) => {
  e.preventDefault();
  selectedDates.clear();
  renderDateChips();
});

photoInput?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) {
    resetPhotoState();
    return;
  }

  try {
    await loadSelectedPhoto(file);
  } catch (error) {
    resetPhotoState();
    showToast(error.message || "Şəkil yüklənmədi", "danger");
  }
});

btnEditPhoto?.addEventListener("click", () => openPhotoEditor());
btnViewPhoto?.addEventListener("click", () => {
  const src = getPhotoUrl();
  if (src) window.openImagePreview(src, "Yüklənmiş şəkil");
});

function updatePhotoModeControls() {
  photoModeInputs.forEach((input) => {
    input.checked = input.value === photoState.mode;
  });
  if (zoomRange) {
    zoomRange.disabled = photoState.mode !== "crop";
    zoomRange.value = String(photoState.zoom);
  }
}

function getStageSize() {
  const rect = editorStage?.getBoundingClientRect();
  return rect?.width || 1;
}

function getCropScale() {
  const stageSize = getStageSize();
  return Math.max(
    stageSize / photoState.naturalWidth,
    stageSize / photoState.naturalHeight
  );
}

function clampOffsets() {
  if (photoState.mode !== "crop") {
    photoState.offsetX = 0;
    photoState.offsetY = 0;
    return;
  }

  const scale = getCropScale() * photoState.zoom;
  const stageSize = getStageSize();
  const halfOverflowX = Math.max((photoState.naturalWidth * scale - stageSize) / 2, 0);
  const halfOverflowY = Math.max((photoState.naturalHeight * scale - stageSize) / 2, 0);

  photoState.offsetX = Math.min(Math.max(photoState.offsetX, -halfOverflowX), halfOverflowX);
  photoState.offsetY = Math.min(Math.max(photoState.offsetY, -halfOverflowY), halfOverflowY);
}

function renderEditorImage() {
  if (!editorImage || !photoState.sourceUrl) return;

  const scale =
    photoState.mode === "crop"
      ? getCropScale() * photoState.zoom
      : Math.min(
          getStageSize() / photoState.naturalWidth,
          getStageSize() / photoState.naturalHeight
        );

  clampOffsets();
  updatePhotoModeControls();

  if (editorImage.getAttribute("src") !== photoState.sourceUrl) {
    editorImage.src = photoState.sourceUrl;
  }
  editorImage.style.width = `${photoState.naturalWidth}px`;
  editorImage.style.height = `${photoState.naturalHeight}px`;
  editorImage.style.transform = `translate(calc(-50% + ${photoState.offsetX}px), calc(-50% + ${photoState.offsetY}px)) scale(${scale})`;
}

function buildPhotoCanvas() {
  const canvas = document.createElement("canvas");
  const size = 1080;
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);

  if (!editorImage || !editorImage.complete || !photoState.naturalWidth || !photoState.naturalHeight) {
    return canvas;
  }

  if (photoState.mode === "crop") {
    const scale = getCropScale() * photoState.zoom;
    const visibleWidth = getStageSize() / scale;
    const visibleHeight = getStageSize() / scale;
    const centerX = photoState.naturalWidth / 2 - photoState.offsetX / scale;
    const centerY = photoState.naturalHeight / 2 - photoState.offsetY / scale;

    const sx = Math.min(
      Math.max(centerX - visibleWidth / 2, 0),
      Math.max(photoState.naturalWidth - visibleWidth, 0)
    );
    const sy = Math.min(
      Math.max(centerY - visibleHeight / 2, 0),
      Math.max(photoState.naturalHeight - visibleHeight, 0)
    );

    ctx.drawImage(
      editorImage,
      sx,
      sy,
      visibleWidth,
      visibleHeight,
      0,
      0,
      size,
      size
    );
  } else {
    const scale = Math.min(size / photoState.naturalWidth, size / photoState.naturalHeight);
    const width = photoState.naturalWidth * scale;
    const height = photoState.naturalHeight * scale;
    const x = (size - width) / 2;
    const y = (size - height) / 2;
    ctx.drawImage(editorImage, x, y, width, height);
  }

  return canvas;
}

function updateEditorPreview() {
  if (!editorPreview || !photoState.sourceUrl) return;
  editorPreview.src = buildPhotoCanvas().toDataURL("image/jpeg", 0.92);
}

function openPhotoEditor() {
  if (!photoState.originalFile || !photoEditorModal) return;

  photoEditorModal.show();

  requestAnimationFrame(() => {
    renderEditorImage();
    updateEditorPreview();
  });
}

photoModeInputs.forEach((input) => {
  input.addEventListener("change", () => {
    if (!input.checked) return;
    photoState.mode = input.value;
    if (photoState.mode !== "crop") {
      photoState.zoom = 1;
      photoState.offsetX = 0;
      photoState.offsetY = 0;
    }
    renderEditorImage();
    updateEditorPreview();
  });
});

zoomRange?.addEventListener("input", () => {
  photoState.zoom = Number(zoomRange.value || 1);
  renderEditorImage();
  updateEditorPreview();
});

editorStage?.addEventListener("pointerdown", (event) => {
  if (photoState.mode !== "crop" || !photoState.sourceUrl) return;

  photoState.dragging = true;
  photoState.dragStartX = event.clientX;
  photoState.dragStartY = event.clientY;
  editorStage.classList.add("dragging");
  editorStage.setPointerCapture?.(event.pointerId);
});

editorStage?.addEventListener("pointermove", (event) => {
  if (!photoState.dragging) return;

  const dx = event.clientX - photoState.dragStartX;
  const dy = event.clientY - photoState.dragStartY;
  photoState.dragStartX = event.clientX;
  photoState.dragStartY = event.clientY;
  photoState.offsetX += dx;
  photoState.offsetY += dy;

  renderEditorImage();
  updateEditorPreview();
});

function stopDragging(event) {
  if (!photoState.dragging) return;
  photoState.dragging = false;
  editorStage?.classList.remove("dragging");
  if (event) editorStage?.releasePointerCapture?.(event.pointerId);
}

editorStage?.addEventListener("pointerup", stopDragging);
editorStage?.addEventListener("pointercancel", stopDragging);
editorStage?.addEventListener("pointerleave", stopDragging);

btnApplyPhotoEdit?.addEventListener("click", async () => {
  if (!photoState.originalFile) return;

  const canvas = buildPhotoCanvas();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) {
    showToast("Şəkil yadda saxlanmadı", "danger");
    return;
  }

  revokeUrl(photoState.processedUrl);

  const cleanName = photoState.originalFile.name.replace(/\.[^.]+$/, "");
  photoState.processedFile = new File([blob], `${cleanName}-edited.jpg`, {
    type: "image/jpeg",
  });
  photoState.processedUrl = URL.createObjectURL(photoState.processedFile);

  syncPhotoTools();
  photoEditorModal?.hide();
});

window.addEventListener("resize", () => {
  if (photoEditorModalEl?.classList.contains("show")) {
    renderEditorImage();
    updateEditorPreview();
  }
});

renderDateChips();

window.__visitsById = {};
window.__currentVisit = null;

function setFooterHTML(html) {
  const footer = document.getElementById("detailFooter");
  if (!footer) return null;
  footer.innerHTML = html;
  return footer;
}

function buildPhotoCard(imgUrl, title = "Şəkil") {
  return `
    <div class="small subtle mb-2">${title}</div>
    <div class="photo-preview-frame ${imgUrl ? "photo-clickable" : ""}" ${
      imgUrl ? `data-preview-src="${imgUrl}"` : ""
    }>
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
  `;
}

function bindPreviewButtons(scope) {
  scope.querySelectorAll("[data-preview-src]").forEach((el) => {
    el.addEventListener("click", () => {
      window.openImagePreview(el.dataset.previewSrc, "Qonaq şəkli");
    });
  });
}

formEl?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const err = document.getElementById("formError");
  if (err) err.textContent = "";

  try {
    const fd = new FormData(e.target);
    const uploadFile = photoState.processedFile || photoState.originalFile || fd.get("photo");

    if (!uploadFile || (uploadFile instanceof File && uploadFile.size === 0)) {
      throw new Error("Şəkil mütləq yüklənməlidir.");
    }

    const carPlate = String(fd.get("car_plate") || "").trim();
    if (!carPlate) {
      throw new Error("Avtomobil nömrəsi mütləqdir.");
    }

    const startRaw = String(fd.get("start_at") || "");
    const endRaw = String(fd.get("end_at") || "");
    const startAt = window.dateTimeInputToServer(startRaw);
    const endAt = window.dateTimeInputToServer(endRaw);

    if (!startAt || !endAt) {
      throw new Error("Gəliş və bitmə tarix/saat düzgün seçilməyib.");
    }

    fd.set("photo", uploadFile, uploadFile.name);
    fd.set("car_plate", carPlate);

    const datesArr = [...selectedDates].sort();

    if (datesArr.length === 0) {
      fd.set("start_at", startAt);
      fd.set("end_at", endAt);

      await api("/visits", { method: "POST", body: fd });
      showToast("Sorğu göndərildi", "success");
    } else {
      const startTime = window.getTimeFromDateTimeInput(startRaw);
      const endTime = window.getTimeFromDateTimeInput(endRaw);

      for (const dateValue of datesArr) {
        const fd2 = new FormData(e.target);
        fd2.set("photo", uploadFile, uploadFile.name);
        fd2.set("car_plate", carPlate);

        const nextStart = window.combineDateAndTimeToServer(dateValue, startTime);
        const nextEnd = window.combineDateAndTimeToServer(dateValue, endTime);

        if (!nextStart || !nextEnd) {
          throw new Error("Tarix/saat kombinasiyası düzgün qurulmadı.");
        }

        fd2.set("start_at", nextStart);
        fd2.set("end_at", nextEnd);
        await api("/visits", { method: "POST", body: fd2 });
      }

      showToast(`Qrafik göndərildi (${datesArr.length} gün)`, "success");
    }

    selectedDates.clear();
    renderDateChips();
    e.target.reset();
    resetPhotoState();
    await loadMyVisits();
  } catch (error) {
    const message = error?.message || "Xəta baş verdi";
    if (err) err.textContent = message;
    showToast(message, "danger");
  }
});

async function loadMyVisits() {
  const q = String(document.getElementById("q")?.value || "").trim();

  try {
    const rows = await api(`/visits?q=${encodeURIComponent(q)}`);
    render(rows);
    updateKpi(rows);
  } catch (error) {
    const tb = document.getElementById("tbl");
    if (tb) {
      tb.innerHTML = `<tr><td colspan="4" class="subtle">Məlumat yüklənmədi: ${error.message}</td></tr>`;
    }
    updateKpi([]);
  }
}

window.loadMyVisits = loadMyVisits;

function updateKpi(rows) {
  document.getElementById("kpiTotal").textContent = rows.length;
  document.getElementById("kpiPending").textContent = rows.filter(
    (row) => row.status === "APPROVED"
  ).length;
}

function render(rows) {
  const tb = document.getElementById("tbl");
  if (!tb) return;

  window.__visitsById = {};
  (rows || []).forEach((row) => {
    window.__visitsById[row.id] = row;
  });

  if (!rows || rows.length === 0) {
    tb.innerHTML = `<tr><td colspan="4" class="subtle">Sorğu tapılmadı.</td></tr>`;
    return;
  }

  tb.innerHTML = rows
    .map((row) => {
      const fullName = `${row.first_name || ""} ${row.last_name || ""}`.trim();
      return `
        <tr>
          <td>
            <div class="fw-semibold">${fullName || "-"}</div>
            <div class="small subtle">${row.id_number || "-"}</div>
          </td>
          <td class="small">${fmtDTShort(row.start_at)}</td>
          <td>${statusBadge(row.status)}</td>
          <td class="text-end">
            <button class="btn btn-sm btn-outline-secondary btn-detail" data-id="${row.id}">Bax</button>
          </td>
        </tr>
      `;
    })
    .join("");

  tb.querySelectorAll(".btn-detail").forEach((btn) => {
    btn.onclick = () => {
      const visit = window.__visitsById[Number(btn.dataset.id)];
      if (visit) openDetail(visit);
    };
  });
}

function openDetail(visit) {
  window.__currentVisit = visit;

  const body = document.getElementById("detailBody");
  if (!body) return;

  const canEdit = visit.status !== "INSIDE" && visit.status !== "LEFT";
  const imgUrl = visit.photo_path
    ? visit.photo_path.startsWith("http")
      ? visit.photo_path
      : `${window.BASE_URL}${visit.photo_path}`
    : null;

  body.innerHTML = `
    <div class="row g-3">
      <div class="col-12 col-md-8">
        <div class="card card-elev">
          <div class="card-body">
            <div class="d-flex justify-content-between">
              <div>
                <div class="fw-bold fs-5">${visit.first_name || ""} ${visit.last_name || ""} ${visit.father_name || ""}</div>
                <div class="subtle">${visit.nationality || "-"} • ${visit.id_number || "-"}</div>
              </div>
              <div>${statusBadge(visit.status)}</div>
            </div>

            <hr>
            <div class="row g-2">
              <div class="col-6">
                <div class="small subtle">Gəliş</div>
                <div class="fw-semibold">${fmtDT(visit.start_at)}</div>
              </div>
              <div class="col-6">
                <div class="small subtle">Bitmə</div>
                <div class="fw-semibold">${fmtDT(visit.end_at)}</div>
              </div>
              <div class="col-12">
                <div class="small subtle">Host</div>
                <div class="fw-semibold">${visit.host_person || "-"}</div>
              </div>
              <div class="col-12">
                <div class="small subtle">Avtomobil nömrəsi</div>
                <div class="fw-semibold">${visit.car_plate || "-"}</div>
              </div>
              <div class="col-12">
                <div class="small subtle">Məqsəd</div>
                <div class="fw-semibold">${visit.purpose || "-"}</div>
              </div>
              <div class="col-6">
                <div class="small subtle">Göndərilmə vaxtı</div>
                <div class="fw-semibold">${fmtDTShort(visit.created_at)}</div>
              </div>
              <div class="col-12">
                <div class="small subtle">Açıqlama</div>
                <div class="fw-semibold">${visit.hr_note || "-"}</div>
              </div>
              ${
                visit.reject_reason
                  ? `<div class="col-12"><div class="small subtle">Reject səbəbi</div><div class="fw-semibold text-danger">${visit.reject_reason}</div></div>`
                  : ""
              }
            </div>
          </div>
        </div>
      </div>

      <div class="col-12 col-md-4">
        <div class="card card-elev">
          <div class="card-body">
            ${buildPhotoCard(imgUrl)}
          </div>
        </div>
      </div>
    </div>
  `;

  bindPreviewButtons(body);

  const footer = setFooterHTML(`
    <button class="btn btn-outline-secondary" data-bs-dismiss="modal">Bağla</button>
    ${canEdit ? `<button class="btn btn-primary" type="button" id="btnEditVisit">Düzəliş et</button>` : ""}
  `);

  if (footer) {
    document.getElementById("btnEditVisit")?.addEventListener("click", () => enableEdit());
  }

  detailModal?.show();
}

window.openDetail = openDetail;

function enableEdit() {
  const visit = window.__currentVisit;
  if (!visit) return;

  const body = document.getElementById("detailBody");
  if (!body) return;

  body.innerHTML = `
    <div class="row g-3">
      <div class="col-6">
        <label class="form-label">Ad</label>
        <input id="e_first_name" class="form-control" value="${visit.first_name || ""}">
      </div>
      <div class="col-6">
        <label class="form-label">Soyad</label>
        <input id="e_last_name" class="form-control" value="${visit.last_name || ""}">
      </div>
      <div class="col-6">
        <label class="form-label">Ata adı</label>
        <input id="e_father_name" class="form-control" value="${visit.father_name || ""}">
      </div>
      <div class="col-6">
        <label class="form-label">ID / Passport No</label>
        <input id="e_id_number" class="form-control" value="${visit.id_number || ""}">
      </div>
      <div class="col-6">
        <label class="form-label">Vətəndaşlıq</label>
        <input id="e_nationality" class="form-control" value="${visit.nationality || ""}">
      </div>
      <div class="col-6">
        <label class="form-label">Avtomobil nömrəsi</label>
        <input id="e_car_plate" class="form-control" value="${visit.car_plate || ""}">
      </div>
      <div class="col-12">
        <label class="form-label">Host</label>
        <input id="e_host_person" class="form-control" value="${visit.host_person || ""}">
      </div>
      <div class="col-12">
        <label class="form-label">Məqsəd</label>
        <input id="e_purpose" class="form-control" value="${visit.purpose || ""}">
      </div>
      <div class="col-6">
        <label class="form-label">Gəliş tarixi/saat</label>
        <input id="e_start_at" type="datetime-local" step="60" class="form-control" value="${window.toDateTimeLocalValue(visit.start_at)}">
      </div>
      <div class="col-6">
        <label class="form-label">Bitmə tarixi/saat</label>
        <input id="e_end_at" type="datetime-local" step="60" class="form-control" value="${window.toDateTimeLocalValue(visit.end_at)}">
      </div>
      <div class="col-12">
        <label class="form-label">Açıqlama</label>
        <textarea id="e_hr_note" class="form-control" rows="3">${visit.hr_note || ""}</textarea>
      </div>
    </div>
  `;

  const footer = setFooterHTML(`
    <button class="btn btn-outline-secondary" type="button" id="btnBackVisit">Geri</button>
    <button class="btn btn-success" type="button" id="btnSaveVisit">Yadda saxla</button>
  `);

  if (footer) {
    document.getElementById("btnBackVisit")?.addEventListener("click", () => openDetail(window.__currentVisit));
    document.getElementById("btnSaveVisit")?.addEventListener("click", () => saveEdit());
  }
}

window.enableEdit = enableEdit;

async function saveEdit() {
  const visit = window.__currentVisit;
  if (!visit) return;

  const startAt = window.dateTimeInputToServer(
    document.getElementById("e_start_at")?.value.trim() || ""
  );
  const endAt = window.dateTimeInputToServer(
    document.getElementById("e_end_at")?.value.trim() || ""
  );

  if (!startAt || !endAt) {
    showToast("Tarix/saat düzgün daxil edilməyib", "danger");
    return;
  }

  const payload = {
    first_name: document.getElementById("e_first_name")?.value.trim() || "",
    last_name: document.getElementById("e_last_name")?.value.trim() || "",
    father_name: document.getElementById("e_father_name")?.value.trim() || "",
    id_number: document.getElementById("e_id_number")?.value.trim() || "",
    nationality: document.getElementById("e_nationality")?.value.trim() || "",
    host_person: document.getElementById("e_host_person")?.value.trim() || "",
    purpose: document.getElementById("e_purpose")?.value.trim() || "",
    start_at: startAt,
    end_at: endAt,
    car_plate: document.getElementById("e_car_plate")?.value.trim() || "",
    hr_note: document.getElementById("e_hr_note")?.value.trim() || "",
  };

  try {
    const updated = await api(`/visits/${visit.id}`, {
      method: "PUT",
      body: payload,
    });

    showToast("Düzəliş yadda saxlandı", "success");
    window.__currentVisit = updated;
    await loadMyVisits();
    openDetail(updated);
  } catch (error) {
    showToast(error?.message || "Edit alınmadı", "danger");
  }
}

window.saveEdit = saveEdit;
loadMyVisits();
