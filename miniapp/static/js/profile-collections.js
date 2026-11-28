/* Collections inside the profile: one feed, filters All / My / Oth */
(function () {
  const S = SOCIAL, esc = S.esc;
  const PR = { public: "🌍 Публичная", friends: "👥 Друзья", private: "🔒 Приватная" };
  const list = document.getElementById("favoritesList");
  let filter = "all";
  let data = [];            // flat list with .kind: mine | joined | saved
  let openId = Number((location.hash.match(/c(\d+)/) || [])[1]) || null;

  async function load() {
    const d = await S.api("/api/collections");
    if (!d || d.error) { list.innerHTML = '<p class="favorites-hint">Не удалось загрузить коллекции.</p>'; return; }
    data = []
      .concat((d.mine || []).map((c) => Object.assign(c, { kind: "mine" })))
      .concat((d.joined || []).map((c) => Object.assign(c, { kind: "joined" })))
      .concat((d.saved || []).map((c) => Object.assign(c, { kind: "saved" })));
    drawInvites(d.invited || []);
    draw();
  }

  function drawInvites(inv) {
    let box = document.getElementById("colInvites");
    if (!box) { box = document.createElement("div"); box.id = "colInvites"; list.parentNode.insertBefore(box, list); }
    box.innerHTML = "";
    inv.forEach((c) => {
      const el = document.createElement("div");
      el.className = "col-card"; el.style.marginBottom = "10px";
      el.innerHTML = "<b>🤝 Вас зовут в «" + esc(c.title) + "»</b><div class='sx-muted'>" + esc(c.owner.nickname) + '</div><div class="col-row"><button class="sx-btn primary" data-r="1">Присоединиться</button><button class="sx-btn ghost" data-r="0">Нет</button></div>';
      el.querySelectorAll("button").forEach((b) => (b.onclick = async () => { await S.post("/api/collections/" + c.id + "/respond", { accept: b.dataset.r === "1" }); load(); }));
      box.appendChild(el);
    });
  }

  function badge(c) {
    if (c.is_default) return "основная";
    if (c.kind === "mine") return PR[c.privacy] + (c.collaborative ? " · 🤝 совместная" : "");
    if (c.kind === "joined") return "🤝 совместная · " + esc(c.owner.nickname);
    return "сохранена · " + esc(c.owner.nickname);
  }

  function draw() {
    const shown = data.filter((c) => filter === "all" || (filter === "my" ? c.kind === "mine" : c.kind !== "mine"));
    list.innerHTML = shown.length ? "" : '<p class="favorites-hint">' + (filter === "oth" ? "Пока нет сохранённых чужих коллекций. Загляните в ленту коллекций (☆ на главной) и сохраните понравившиеся." : "Коллекций пока нет.") + "</p>";
    shown.forEach((c) => {
      const el = document.createElement("div");
      el.className = "col-card"; el.id = "c" + c.id;
      el.innerHTML = '<div class="top"><div class="col-cover">' + (c.cover ? '<img class="col-cover" src="' + esc(c.cover) + '">' : "🗂") + '</div><div class="t"><b>' + esc(c.title) + "</b><span>" + badge(c) + " · " + c.count + " мест</span></div>" + (c.is_default ? '<span class="col-star">★</span>' : "") + "</div>";
      el.querySelector(".top").onclick = () => {
        const d = el.querySelector(".col-detail");
        if (d) { d.remove(); openId = null; } else { openId = c.id; detail(el, c); }
      };
      list.appendChild(el);
      if (openId === c.id) detail(el, c);
    });
  }

  async function detail(el, c) {
    const f = await S.api("/api/collections/" + c.id);
    if (!f || f.error || el.querySelector(".col-detail")) return;
    const d = document.createElement("div");
    d.className = "col-detail";
    const isOwner = f.is_owner;
    let h = f.description ? '<div class="sx-muted" style="margin-bottom:6px">' + esc(f.description) + "</div>" : "";
    h += (f.items || []).map((i) => '<div class="col-it">' + (i.photo ? '<img src="' + esc(i.photo) + '">' : "") + "<div><b>" + esc(i.title) + '</b><div class="sx-muted">' + esc(i.city) + "</div></div>" + (f.can_edit ? '<button class="x" data-k="' + esc(i.place_key) + '" title="Убрать">✕</button>' : "") + "</div>").join("") || '<div class="sx-muted">Мест пока нет. Нажмите ☆ на карточке места.</div>';
    if (f.can_edit) h += '<div class="col-row" style="margin-bottom:4px"><button class="sx-btn primary" data-a="locs">＋ Add locs / изменить список</button></div>';
    h += '<div class="col-row"><a class="sx-btn ghost" style="text-decoration:none;color:inherit" target="_blank" href="/c/' + f.token + '">👁 Страница</a><button class="sx-btn ghost" data-a="copy">🔗 Ссылка</button><button class="sx-btn" data-a="send">📤 Отправить</button>' +
      (c.kind === "saved" ? '<button class="sx-btn ghost" data-a="unsave">Убрать из сохранённых</button>' : "") + "</div>";
    if (isOwner) {
      h += '<div class="sx-section"><input class="sx-input" id="eT" value="' + esc(f.title) + '" maxlength="120"' + (c.is_default ? " disabled" : "") + '><input class="sx-input" id="eD" value="' + esc(f.description) + '" maxlength="500" placeholder="Описание"><select class="sx-input" id="eP">' +
        Object.keys(PR).map((k) => '<option value="' + k + '"' + (k === f.privacy ? " selected" : "") + ">" + PR[k] + "</option>").join("") +
        '</select><div class="sx-muted" style="margin-bottom:8px">🌍 публичная — сразу попадает в ленту коллекций · 👥 друзья — по ссылке откроют только друзья · 🔒 приватная — только в вашем профиле</div><div class="col-row"><button class="sx-btn" data-a="save">Сохранить</button><button class="sx-btn ghost" data-a="invite">🤝 Позвать друга</button><button class="sx-btn ghost" data-a="reset">♻ Новая ссылка</button>' +
        (c.is_default ? "" : '<button class="sx-btn ghost" data-a="del">🗑 Удалить</button>') + "</div></div>";
    }
    d.innerHTML = h;
    el.appendChild(d);
    d.querySelectorAll(".x").forEach((b) => (b.onclick = async () => { await S.post("/api/collections/" + c.id + "/items", { place_key: b.dataset.k }, "DELETE"); load(); }));
    d.querySelectorAll("[data-a]").forEach((b) => (b.onclick = async () => {
      const a = b.dataset.a;
      if (a === "locs") {
        const cur = (f.items || []).map((i) => i.place_key);
        const r = await S.pickPlaces("Локации коллекции", cur);
        if (!r) return;
        const keys = new Set(r.map((p) => p.key));
        for (const p of r) if (!cur.includes(p.key)) await S.post("/api/collections/" + c.id + "/items", { place: p });
        for (const k of cur) if (!keys.has(k)) await S.post("/api/collections/" + c.id + "/items", { place_key: k }, "DELETE");
        S.toast("Список локаций обновлён ✓");
        load();
      }
      else if (a === "copy") { const u = location.origin + "/c/" + f.token; try { await navigator.clipboard.writeText(u); S.toast("Ссылка скопирована"); } catch (e) { prompt("Скопируйте ссылку", u); } }
      else if (a === "send") S.shareCollection(f);
      else if (a === "unsave") { await S.post("/api/collections/" + c.id + "/save", {}, "DELETE"); load(); }
      else if (a === "save") { const r = await S.post("/api/collections/" + c.id, { title: c.is_default ? undefined : d.querySelector("#eT").value, description: d.querySelector("#eD").value, privacy: d.querySelector("#eP").value }, "PATCH"); S.toast(r.error || (d.querySelector("#eP").value === "public" ? "Сохранено — коллекция опубликована в ленте" : "Сохранено ✓")); load(); }
      else if (a === "reset") { if (confirm("Старая ссылка перестанет работать. Продолжить?")) { await S.post("/api/collections/" + c.id, { reset_link: true }, "PATCH"); S.toast("Ссылка обновлена"); load(); } }
      else if (a === "del") { if (confirm("Удалить коллекцию?")) { const r = await S.api("/api/collections/" + c.id, { method: "DELETE" }); if (r.error) S.toast(r.error); openId = null; load(); } }
      else if (a === "invite") { const ids = await S.pickPeople("Позвать в совместную подборку", "Друзья смогут добавлять места", "Позвать"); if (ids) { for (const i of ids) { const r = await S.post("/api/collections/" + c.id + "/invite", { user_id: i }); if (r.error) S.toast(r.error); } S.toast("Приглашения отправлены"); load(); } }
    }));
  }

  document.getElementById("colFilters").addEventListener("click", (e) => {
    const b = e.target.closest(".col-chip");
    if (!b) return;
    filter = b.dataset.f;
    document.querySelectorAll(".col-chip").forEach((x) => x.classList.toggle("active", x === b));
    draw();
  });
  document.getElementById("colNewBtn").onclick = () => document.getElementById("colCreate").classList.toggle("hidden");
  let newPlaces = [];
  document.getElementById("nAddLocs").onclick = async () => {
    const r = await S.pickPlaces("Какие локации добавить?", newPlaces.map((p) => p.key));
    if (!r) return;
    newPlaces = r;
    document.getElementById("nLocsInfo").textContent = r.length ? "Выбрано локаций: " + r.length + " — " + r.slice(0, 3).map((p) => p.title).join(", ") + (r.length > 3 ? "…" : "") : "";
  };
  document.getElementById("nCreate").onclick = async () => {
    const title = document.getElementById("nTitle").value.trim();
    if (!title) return S.toast("Введите название");
    const r = await S.post("/api/collections", { title, description: document.getElementById("nDesc").value, privacy: document.getElementById("nPriv").value });
    if (r.error) return S.toast(r.error);
    for (const pl of newPlaces) await S.post("/api/collections/" + r.collection.id + "/items", { place: pl });
    newPlaces = []; document.getElementById("nLocsInfo").textContent = "";
    document.getElementById("nTitle").value = ""; document.getElementById("nDesc").value = "";
    document.getElementById("colCreate").classList.add("hidden");
    S.toast(r.collection.privacy === "public" ? "Создано и опубликовано в ленте коллекций" : "Коллекция создана");
    openId = r.collection.id; filter = "all";
    document.querySelectorAll(".col-chip").forEach((x) => x.classList.toggle("active", x.dataset.f === "all"));
    load();
  };
  load();
})();
