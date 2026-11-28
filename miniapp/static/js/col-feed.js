/* Feed of public collections made by other people, with "save" */
(function () {
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const me = () => Number(document.body.dataset.userId) || null;

  window.closeColFeed = function () {
    const v = document.getElementById("colFeedView");
    if (!v || !v.classList.contains("active")) return;
    v.classList.remove("active");
    const b = document.getElementById("colFeedBtn");
    if (b) b.classList.remove("on");
    const feed = document.querySelector(".content");
    if (feed) feed.style.display = "block";
  };

  async function load() {
    const box = document.getElementById("colFeedList");
    box.innerHTML = '<div class="sx-muted">Загрузка…</div>';
    const d = await SOCIAL.api("/api/collections/public");
    const list = Array.isArray(d) ? d : [];
    if (!list.length) { box.innerHTML = '<div class="sx-muted" style="padding:20px 0">Пока никто не опубликовал коллекции. Сделайте свою публичной на странице «Коллекции» — и она появится здесь.</div>'; return; }
    box.innerHTML = "";
    list.forEach((c) => {
      const el = document.createElement("div");
      el.className = "cf-card";
      el.innerHTML = (c.cover ? '<img class="cf-cover" loading="lazy" src="' + esc(c.cover) + '">' : '<div class="cf-cover ph">🗂</div>') +
        '<div class="cf-body"><h3>' + esc(c.title) + '</h3><div class="cf-by">@' + esc(c.owner.nickname) + " · " + c.count + " мест" + (c.is_owner ? " · ваша" : "") + "</div>" +
        (c.description ? '<div class="cf-desc">' + esc(c.description) + "</div>" : "") +
        ((c.preview || []).length ? '<div class="cf-prev">' + c.preview.map(esc).join(" · ") + (c.count > c.preview.length ? " …" : "") + "</div>" : "") +
        '<div class="cf-row">' + (c.is_owner ? "" : '<button type="button" class="' + (c.saved ? "on" : "") + '">' + (c.saved ? "★ Сохранено" : "☆ Сохранить") + "</button>") + "</div></div>";
      el.style.cursor = "pointer";
      el.onclick = () => SOCIAL.openCollection(c.id);
      const btn = el.querySelector("button");
      if (btn) btn.onclick = async (ev) => {
        ev.stopPropagation();
        if (!me()) { location.href = "/login"; return; }
        const r = await SOCIAL.post("/api/collections/" + c.id + "/save", {}, c.saved ? "DELETE" : "POST");
        if (r.error) return SOCIAL.toast(r.error);
        c.saved = !c.saved;
        btn.className = c.saved ? "on" : "";
        btn.textContent = c.saved ? "★ Сохранено" : "☆ Сохранить";
        SOCIAL.toast(c.saved ? "Сохранено в «Сохранённые чужие»" : "Убрано из сохранённых");
      };
      box.appendChild(el);
    });
  }

  window.openColFeed = function () {
    const v = document.getElementById("colFeedView");
    if (v.classList.contains("active")) return closeColFeed();
    ["closeMapView", "closeSearchView", "closeGameView"].forEach((f) => { try { window[f] && window[f](); } catch (e) {} });
    const bm = document.getElementById("burgerMenu");
    if (bm) bm.classList.remove("open");
    document.querySelectorAll(".modal").forEach((m) => m.classList.add("hidden"));
    const feed = document.querySelector(".content");
    if (feed) feed.style.display = "none";
    const nav = document.querySelector(".bottom-nav");
    v.style.bottom = (nav ? nav.offsetHeight : 76) + "px";
    v.classList.add("active");
    document.getElementById("colFeedBtn").classList.add("on");
    load();
  };

  document.addEventListener("DOMContentLoaded", () => {
    const b = document.getElementById("colFeedBtn");
    if (b) b.onclick = (e) => { e.stopPropagation(); openColFeed(); };
  });
})();
