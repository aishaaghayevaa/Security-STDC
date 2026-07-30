// js/utils.js

(function () {
  function fmtDT(value) {
    if (!value) return "-";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) {
      return String(value).replace("T", " ").replace(".000Z", "");
    }
    return d.toLocaleString("az-AZ", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  function fmtDTShort(value) {
    if (!value) return "-";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) {
      return String(value).replace("T", " ").replace(".000Z", "");
    }
    return d.toLocaleString("az-AZ", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  // inline onclick + digər fayllar üçün global et
  window.fmtDT = window.fmtDT || fmtDT;
  window.fmtDTShort = window.fmtDTShort || fmtDTShort;
})();
