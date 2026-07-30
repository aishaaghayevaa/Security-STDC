// js/login.js
function setError(msg) {
  const err = document.getElementById("err");
  if (err) err.textContent = msg || "";
}

async function doLogin() {
  setError("");

  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value;

  if (!username || !password) {
    setError("İstifadəçi adı və şifrəni daxil edin.");
    return;
  }

  try {
    const res = await fetch(`${window.BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });

    const data = await res.json();

    if (!res.ok) {
      setError(data?.message || "Login alınmadı.");
      return;
    }

    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));

    const backendRole = data?.user?.role;

    // ✅ rol seçimi YOX, backend rola görə yönləndirir
    if (backendRole === "GUARD") {
      window.location.href = "guard.html";
      return;
    }

    if (backendRole === "HR") {
      window.location.href = "hr.html";
      return;
    }

    setError("Bu istifadəçi üçün panel təyin olunmayıb.");
  } catch (e) {
    setError("Backend-ə qoşulmaq olmadı. Backend işləyir? (/api)");
  }
}

window.doLogin = doLogin;
