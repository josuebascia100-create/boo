// Boo! licence dashboard — talks only to /api/license.
(function () {
  "use strict";

  const API = "/api/license";
  const STORAGE_KEY = "boo.dashboard.key";

  const $ = (id) => document.getElementById(id);
  const loginView = $("login-view");
  const dashView = $("dash-view");
  const loginForm = $("login-form");
  const keyInput = $("key-input");
  const loginBtn = $("login-btn");
  const loginError = $("login-error");

  let state = {
    key: "",
    info: null,
    release: null,
  };

  // -----------------------------------------------------------------------
  // Helpers
  // -----------------------------------------------------------------------
  async function call(action, payload) {
    const res = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.assign({ action }, payload || {})),
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!data) throw new Error("The licence server returned an empty response.");
    if (!res.ok || data.ok === false) {
      const err = new Error(data.error || "Request failed.");
      err.code = data.code;
      throw err;
    }
    return data;
  }

  function fmtDate(unix) {
    if (!unix) return "—";
    const d = new Date(unix * 1000);
    return d.toLocaleString(undefined, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function maskKey(key) {
    const parts = String(key || "").split("-");
    if (parts.length < 3) return key || "—";
    return parts.slice(0, 2).concat(["***"]).concat(parts.slice(-1)).join("-");
  }

  function showError(message) {
    loginError.textContent = message;
    loginError.hidden = !message;
  }

  function toast(message) {
    const alert = $("dash-alert");
    alert.textContent = message;
    alert.hidden = !message;
  }

  function setBusy(busy) {
    loginBtn.disabled = busy;
    loginBtn.textContent = busy ? "Checking…" : "Open dashboard";
  }

  // -----------------------------------------------------------------------
  // Login
  // -----------------------------------------------------------------------
  function normaliseKey(value) {
    return String(value || "").replace(/\s+/g, "").toUpperCase();
  }

  async function loadLicense(key, quiet) {
    if (!quiet) setBusy(true);
    showError("");
    try {
      const info = await call("lookup", { key });
      state.key = key;
      state.info = info;
      localStorage.setItem(STORAGE_KEY, key);
      render();
    } catch (err) {
      if (!quiet) showError(err.message);
      else {
        localStorage.removeItem(STORAGE_KEY);
        enterLogin();
      }
      throw err;
    } finally {
      setBusy(false);
    }
  }

  loginForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const key = normaliseKey(keyInput.value);
    if (!key) {
      showError("Enter your license key.");
      return;
    }
    if (!/^BOO-[A-Z0-9-]{6,}$/.test(key)) {
      showError("That does not look like a Boo! key (BOO-…).");
      return;
    }
    loadLicense(key).catch(() => {});
  });

  // -----------------------------------------------------------------------
  // Render
  // -----------------------------------------------------------------------
  function enterLogin() {
    loginView.hidden = false;
    dashView.hidden = true;
    state.info = null;
    state.release = null;
    keyInput.focus();
  }

  function enterDashboard() {
    loginView.hidden = true;
    dashView.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function render() {
    const info = state.info;
    if (!info) return;
    enterDashboard();

    $("dash-key").textContent = maskKey(info.key);
    $("copy-key").textContent = info.key;
    $("copy-hwid").textContent = info.hwid || "Not bound yet";

    const lifetime = Boolean(info.lifetime);
    const expired = !lifetime && info.expires_unix && Date.now() >= info.expires_unix * 1000;
    const blocked = info.status === "blocked";
    const activated = Boolean(info.activated);

    $("stat-plan").textContent = info.plan_label || info.plan || "—";
    $("stat-plan-note").textContent = lifetime ? "Never expires" : "Time starts on activation";

    const statusEl = $("stat-status");
    const statusNote = $("stat-status-note");
    if (blocked) {
      statusEl.textContent = "Blocked";
      statusEl.style.color = "var(--bad)";
      statusNote.textContent = "Contact support in the Discord";
    } else if (expired) {
      statusEl.textContent = "Expired";
      statusEl.style.color = "var(--warn)";
      statusNote.textContent = "Renew it to keep access";
    } else if (!activated) {
      statusEl.textContent = "Ready";
      statusEl.style.color = "var(--violet)";
      statusNote.textContent = "Open the launcher to bind this PC";
    } else {
      statusEl.textContent = "Active";
      statusEl.style.color = "var(--good)";
      statusNote.textContent = "Verified by the licence server";
    }

    $("stat-expires").textContent = lifetime ? "Lifetime" : fmtDate(info.expires_unix);
    $("stat-expires-note").textContent = lifetime
      ? "Permanent access"
      : (activated ? "Local time" : "Starts on first launch");

    $("stat-hwid").textContent = info.hwid || "Not bound";
    $("stat-hwid").title = info.hwid || "";

    if (blocked) {
      toast("This key is blocked. Open a ticket in the Discord if you believe this is a mistake.");
    } else if (expired) {
      toast("This key has expired. Renew it from the plans above, then open the launcher again.");
    } else {
      toast("");
    }

    loadRelease();
  }

  // -----------------------------------------------------------------------
  // Launcher release
  // -----------------------------------------------------------------------
  async function loadRelease() {
    const button = $("download-btn");
    const versionEl = $("release-version");
    const notesEl = $("release-notes");

    button.disabled = true;
    button.textContent = "Download launcher";
    versionEl.textContent = "v—";
    notesEl.textContent = "Checking the latest release…";

    try {
      const data = await call("launcher", {});
      if (!data.version || !data.file_url) throw new Error("No release published yet.");
      state.release = data;
      versionEl.textContent = "v" + data.version;
      notesEl.textContent = data.notes || "Latest published launcher build.";
      button.disabled = false;
      button.textContent = "Download launcher";
    } catch (err) {
      state.release = null;
      versionEl.textContent = "v—";
      notesEl.textContent =
        (err && err.message) || "The launcher download will appear here once a release is published.";
    }
  }

  $("download-btn").addEventListener("click", () => {
    if (!state.release || !state.release.file_url) return;
    const a = document.createElement("a");
    a.href = state.release.file_url;
    a.rel = "noopener";
    a.download = "Boo.exe";
    document.body.appendChild(a);
    a.click();
    a.remove();
  });

  $("refresh-btn").addEventListener("click", () => {
    if (!state.key) return;
    loadLicense(state.key).catch(() => {});
  });

  $("signout-btn").addEventListener("click", () => {
    localStorage.removeItem(STORAGE_KEY);
    state.key = "";
    state.info = null;
    state.release = null;
    keyInput.value = "";
    enterLogin();
  });

  // -----------------------------------------------------------------------
  // Copy buttons
  // -----------------------------------------------------------------------
  function copy(text, button) {
    if (!text || text === "—") return;
    navigator.clipboard.writeText(text).then(
      () => {
        const label = button.textContent;
        button.textContent = "Copied";
        setTimeout(() => (button.textContent = label), 1400);
      },
      () => {}
    );
  }

  $("copy-key-btn").addEventListener("click", () => copy(state.info && state.info.key, $("copy-key-btn")));
  $("copy-hwid-btn").addEventListener("click", () => copy(state.info && state.info.hwid, $("copy-hwid-btn")));

  // -----------------------------------------------------------------------
  // Boot
  // -----------------------------------------------------------------------
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    keyInput.value = saved;
    loadLicense(saved, true).catch(() => {});
  } else {
    enterLogin();
  }
})();
