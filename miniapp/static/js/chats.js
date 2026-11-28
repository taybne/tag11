const S = SOCIAL, esc = S.esc;
const ME = Number(document.body.dataset.userId) || null;
let current = null;          // {id, nickname}
let lastId = 0;              // last message id rendered in the open chat
const seen = new Set();
let socket = null;

document.getElementById("feedNavBtn").onclick = () => (location.href = "/");
document.getElementById("mapNavBtn").onclick = () => (location.href = "/?view=map");
document.getElementById("profileNavBtn").onclick = () => (location.href = "/profile");

/* ---------- realtime: sockets are a speed-up, polling is the guarantee ---------- */
try {
  socket = io();
  const join = () => socket.emit("join", { user_id: ME });
  socket.on("connect", join);
  socket.on("new_private_message", (m) => onIncoming(m));
} catch (e) { socket = null; }

function onIncoming(m) {
  if (!m) return;
  const other = m.sender_id === ME ? m.receiver_id : m.sender_id;
  if (current && other === current.id) {
    if (!seen.has(m.id)) { renderMessage(m); lastId = Math.max(lastId, m.id); }
    if (m.sender_id !== ME) S.api("/api/messages/" + current.id + "?after=" + (m.id - 1)); // marks as read
  } else loadList();
}

setInterval(async () => {
  if (document.hidden) return;
  if (current) {
    const msgs = await S.api("/api/messages/" + current.id + "?after=" + lastId);
    if (Array.isArray(msgs)) msgs.forEach((m) => { if (!seen.has(m.id)) renderMessage(m); lastId = Math.max(lastId, m.id); });
  } else loadList();
}, 3000);

/* ---------- chat list / people ---------- */
let searchMode = false;
async function loadList() {
  if (current || searchMode) return;
  const [chats, fr] = await Promise.all([S.api("/api/chat_list"), S.api("/api/friends")]);
  drawRequests(fr);
  const box = document.getElementById("usersList");
  box.innerHTML = "";
  const list = Array.isArray(chats) ? chats : [];
  const have = new Set(list.map((c) => c.id));
  // friends without a conversation yet
  const extra = ((fr && fr.friends) || []).filter((f) => !have.has(f.id));
  if (list.length) box.insertAdjacentHTML("beforeend", '<div class="section-title">Чаты</div>');
  list.forEach((c) => box.appendChild(userRow(c, true)));
  if (extra.length) box.insertAdjacentHTML("beforeend", '<div class="section-title">Друзья</div>');
  extra.forEach((f) => box.appendChild(userRow(f, false)));
  if (!list.length && !extra.length) box.innerHTML = '<div class="empty">Пока никого нет 🙂<br>Нажмите 👥 или введите ник сверху, чтобы найти людей и добавить в друзья.</div>';
}

function avatarHtml(u) {
  return u.avatar ? '<img class="user-avatar" style="object-fit:cover" src="' + esc(u.avatar) + '">' : '<div class="user-avatar">' + esc((u.nickname || "?")[0].toUpperCase()) + "</div>";
}
function userRow(u, withLast) {
  const d = document.createElement("div");
  d.className = "user-item";
  d.onclick = () => openChat(u.id, u.nickname);
  let t = "";
  if (withLast && u.last_message_time) t = '<div class="message-time">' + new Date(u.last_message_time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + "</div>";
  d.innerHTML = avatarHtml(u) + '<div class="user-info"><div class="user-name">' + esc(u.nickname) + (u.unread ? '<span class="badge">' + u.unread + "</span>" : "") + "</div>" +
    (withLast ? '<div class="last-message">' + esc(u.last_message || "") + "</div>" : '<div class="last-message">Написать…</div>') + t + "</div>";
  return d;
}
function drawRequests(fr) {
  const box = document.getElementById("requestsBox");
  const inc = (fr && fr.incoming) || [];
  if (!inc.length) { box.innerHTML = ""; return; }
  box.innerHTML = '<div class="section-title">Заявки в друзья</div>';
  inc.forEach((r) => {
    const d = document.createElement("div");
    d.className = "user-item";
    d.style.cursor = "default";
    d.innerHTML = avatarHtml(r) + '<div class="user-info"><div class="user-name">' + esc(r.nickname) + '</div></div><button class="mini-btn" data-a="1">Принять</button><button class="mini-btn ghost" data-a="0">Нет</button>';
    d.querySelectorAll("button").forEach((b) => (b.onclick = async () => {
      await S.post("/api/friend_request/respond", { request_id: r.request_id, accept: b.dataset.a === "1" });
      loadList();
    }));
    box.appendChild(d);
  });
}

let searchTimer = null;
document.getElementById("searchInput").addEventListener("input", function () {
  const q = this.value.trim();
  clearTimeout(searchTimer);
  if (!q) { searchMode = false; document.getElementById("hdrTitle").textContent = "Chats"; return loadList(); }
  searchMode = true;
  searchTimer = setTimeout(async () => {
    const users = await S.api("/api/search_users?q=" + encodeURIComponent(q));
    const box = document.getElementById("usersList");
    box.innerHTML = '<div class="section-title">Результаты поиска</div>';
    if (!Array.isArray(users) || !users.length) { box.insertAdjacentHTML("beforeend", '<div class="empty">Никого не нашли</div>'); return; }
    users.forEach((u) => {
      const d = document.createElement("div");
      d.className = "user-item";
      d.innerHTML = avatarHtml(u) + '<div class="user-info"><div class="user-name">' + esc(u.nickname) + "</div></div>";
      const msg = document.createElement("button");
      msg.className = "mini-btn ghost"; msg.textContent = "Написать";
      msg.onclick = () => { searchMode = false; document.getElementById("searchInput").value = ""; openChat(u.id, u.nickname); };
      d.appendChild(msg);
      const add = document.createElement("button");
      add.className = "mini-btn";
      add.textContent = u.is_friend ? "В друзьях ✓" : u.requested ? "Отправлено" : "+ В друзья";
      add.disabled = u.is_friend || u.requested;
      add.onclick = async () => {
        const r = await S.post("/api/friend_request", { friend_id: u.id });
        add.textContent = r.status === "accepted" ? "В друзьях ✓" : "Отправлено"; add.disabled = true;
      };
      d.appendChild(add);
      box.appendChild(d);
    });
  }, 250);
});
document.getElementById("findBtn").onclick = () => { closeChat(); document.getElementById("searchInput").focus(); };

/* ---------- open / close chat ---------- */
async function openChat(id, nickname) {
  current = { id, nickname };
  lastId = 0; seen.clear();
  document.getElementById("chatUserName").textContent = nickname;
  document.getElementById("chatMessages").innerHTML = "";
  document.getElementById("searchView").style.display = "none";
  document.getElementById("chatView").style.display = "flex";
  document.getElementById("backBtn").onclick = closeChat;
  document.getElementById("backBtn").style.visibility = "visible";
  const msgs = await S.api("/api/messages/" + id);
  if (Array.isArray(msgs)) msgs.forEach((m) => { renderMessage(m); lastId = Math.max(lastId, m.id); });
  scrollDown();
}
function closeChat() {
  current = null;
  document.getElementById("chatView").style.display = "none";
  document.getElementById("searchView").style.display = "flex";
  document.getElementById("backBtn").style.visibility = "hidden";
  loadList();
}
function scrollDown() { const b = document.getElementById("chatMessages"); b.scrollTop = b.scrollHeight; }

/* ---------- render ---------- */
function placeLink(p) { return "/?favorite=" + encodeURIComponent(p.title); }
function placeCard(p, tag) {
  return '<div class="rich">' + (p.photo ? '<img class="cover" src="' + esc(p.photo) + '" loading="lazy">' : "") +
    '<div class="body">' + (tag ? '<div class="tag">' + tag + "</div>" : "") + '<div class="ttl">📍 ' + esc(p.title) + "</div>" +
    '<div class="sub">' + esc(p.desc || "") + '</div><div class="row"><a class="mini-btn" href="' + placeLink(p) + '">Открыть место</a></div></div></div>';
}

function renderMessage(m) {
  if (seen.has(m.id)) return;
  seen.add(m.id);
  const mine = m.sender_id === ME;
  const div = document.createElement("div");
  div.className = "message " + (mine ? "sent" : "received");
  const p = m.payload || {};
  const kind = m.kind || "text";
  let html = "";
  if (kind === "place" && p.place) {
    html = placeCard(p.place);
  } else if (kind === "drop" && p.place) {
    html = '<div class="rich drop-hidden" data-drop="1"><div class="big">💧</div><div class="ttl">DROP</div><div class="sub">' + esc(p.teaser || "Секретное место. Нажмите, чтобы открыть") + "</div></div>";
  } else if (kind === "collection") {
    html = '<div class="rich">' + (p.cover ? '<img class="cover" src="' + esc(p.cover) + '">' : "") + '<div class="body"><div class="tag">Коллекция</div><div class="ttl">🗂 ' + esc(p.title) + '</div><div class="sub">' + esc(p.description || "") + " · " + (p.count || 0) + ' мест · от ' + esc(p.owner) + '</div><div class="row"><button class="mini-btn" data-open-col="' + p.id + '">Открыть</button></div></div></div>';
  } else if (kind === "plan" && p.place) {
    html = placeCard(p.place, "Let's Go 🚀") + '<div class="rich"><div class="body"><div class="sub">' + (p.when ? "🕒 " + esc(p.when) + "<br>" : "") + (p.note ? esc(p.note) : "") + '</div>' +
      (mine ? "" : '<div class="row" data-plan="' + p.plan_id + '"><button class="glyph-btn" data-s="going" title="Иду">✓</button><button class="glyph-btn" data-s="maybe" title="Может быть">?</button><button class="glyph-btn" data-s="declined" title="Не получится">✕</button></div>') + "</div></div>";
  } else if (kind === "collab_invite") {
    html = '<div class="rich"><div class="body"><div class="tag">Совместная подборка</div><div class="ttl">🤝 ' + esc(p.title) + '</div><div class="sub">' + esc(p.owner) + " приглашает вас добавлять места вместе</div>" +
      (mine ? "" : '<div class="row" data-collab="' + p.collection_id + '"><button class="mini-btn" data-a="1">Присоединиться</button><button class="mini-btn ghost" data-a="0">Отклонить</button></div>') + "</div></div>";
  } else {
    if (m.message) html += "<div>" + esc(m.message) + "</div>";
    if (m.location && m.location.title) html += placeCard({ title: m.location.title, desc: m.location.desc || m.location.description || "", photo: (m.location.photos || [])[0] || "" });
    if (m.file_url) {
      if (m.file_type === "image") html += '<img class="message-image" src="' + esc(m.file_url) + '">';
      else if (/\.(mp4|webm|mov)$/i.test(m.file_url)) html += '<video class="message-image" src="' + esc(m.file_url) + '" controls></video>';
      else html += '<a class="message-file" target="_blank" href="' + esc(m.file_url) + '">📎 ' + esc(m.file_name || "Файл") + "</a>";
    }
  }
  if (kind !== "text" && kind !== "place" && m.message && kind !== "plan" && kind !== "drop" && kind !== "collection" && kind !== "collab_invite") html = "<div>" + esc(m.message) + "</div>" + html;
  if (kind === "plan_reply") html = "<div>" + esc(m.message) + "</div>";
  const t = m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
  div.innerHTML = html + '<div class="message-time">' + t + "</div>";

  const drop = div.querySelector("[data-drop]");
  if (drop) drop.onclick = () => { drop.outerHTML = placeCard(p.place, "DROP 💧"); };
  div.querySelectorAll("[data-plan] button").forEach((b) => (b.onclick = async () => {
    const r = await S.post("/api/plans/" + p.plan_id + "/respond", { status: b.dataset.s });
    if (r.error) return S.toast(r.error);
    b.parentElement.innerHTML = '<span class="sub">Вы ответили: ' + b.textContent + "</span>";
  }));
  div.querySelectorAll("[data-collab] button").forEach((b) => (b.onclick = async () => {
    const r = await S.post("/api/collections/" + p.collection_id + "/respond", { accept: b.dataset.a === "1" });
    if (r.error) return S.toast(r.error);
    b.parentElement.innerHTML = b.dataset.a === "1" ? '<a class="mini-btn" href="/profile#collections">Открыть подборку</a>' : '<span class="sub">Отклонено</span>';
  }));
  const box = document.getElementById("chatMessages");
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
  box.appendChild(div);
  if (atBottom || mine) scrollDown();
}

/* ---------- sending ---------- */
async function send(body) {
  if (!current) return null;
  const r = await S.post("/api/send_message", Object.assign({ receiver_id: current.id }, body));
  if (r.error) { S.toast(r.error); return null; }
  renderMessage(r); lastId = Math.max(lastId, r.id);
  return r;
}
const input = document.getElementById("messageInput");
async function sendText() {
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  const r = await send({ message: text });
  if (!r) input.value = text;
}
document.getElementById("sendBtn").onclick = sendText;
input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); sendText(); } });

document.getElementById("attachBtn").onclick = () => document.getElementById("fileInput").click();
document.getElementById("fileInput").onchange = async function () {
  const f = this.files[0]; this.value = "";
  if (!f) return;
  const fd = new FormData(); fd.append("file", f);
  const up = await S.api("/api/upload_file", { method: "POST", body: fd });
  if (up.error) return S.toast(up.error);
  await send({ file_url: up.file_url, file_type: up.file_type, file_name: up.file_name });
};

/* ---------- "+" menu: places, collections, plan, DROP, joint collection ---------- */
function allPlaces() {
  // places are not bundled in the chat page; use the user's collections + a search over the feed data
  return S.api("/api/collections/saved");
}
async function choosePlace(title) {
  // Pick from the user's own collections (every saved place), fallback is the Feed's ↗ button
  const d = await S.api("/api/collections");
  const cols = (d.mine || []).concat(d.joined || []);
  const items = [];
  for (const c of cols) {
    const full = await S.api("/api/collections/" + c.id);
    (full.items || []).forEach((i) => { if (!items.some((x) => x.place_key === i.place_key)) items.push(i); });
  }
  return new Promise((resolve) => {
    const ov = S.sheet("<h3>" + esc(title) + '</h3><div class="sx-muted" style="margin-bottom:8px">Места из ваших коллекций. Новые места добавляйте звёздочкой ☆ в ленте, либо отправляйте стрелкой ↗ прямо с карточки.</div><div id="pp"></div>');
    const box = ov.querySelector("#pp");
    if (!items.length) box.innerHTML = '<p class="sx-muted">В коллекциях пока нет мест.</p>';
    items.forEach((i) => {
      const r = document.createElement("div");
      r.className = "place-pick";
      r.innerHTML = (i.photo ? '<img src="' + esc(i.photo) + '">' : '<div style="width:46px;height:46px;border-radius:10px;background:#333"></div>') + "<div><b>" + esc(i.title) + '</b><div class="sx-muted">' + esc(i.city) + "</div></div>";
      r.onclick = () => { ov.remove(); resolve({ key: i.place_key, title: i.title, city: i.city, desc: i.desc, photo: i.photo, lat: i.lat, lon: i.lon }); };
      box.appendChild(r);
    });
    ov.addEventListener("click", (e) => { if (e.target === ov) resolve(null); });
  });
}
async function chooseCollection(title, onlyOwn) {
  const d = await S.api("/api/collections");
  const cols = (d.mine || []).concat(onlyOwn ? [] : d.joined || []);
  return new Promise((resolve) => {
    const ov = S.sheet("<h3>" + esc(title) + '</h3><div id="cc"></div>');
    const box = ov.querySelector("#cc");
    if (!cols.length) box.innerHTML = '<p class="sx-muted">Коллекций пока нет. <a href="/profile#collections" style="color:var(--neon)">Создать</a></p>';
    cols.forEach((c) => {
      const r = document.createElement("div");
      r.className = "sx-col-row";
      r.innerHTML = '<span style="font-size:22px">🗂</span><div class="t"><b>' + esc(c.title) + '</b><span class="sx-muted">' + c.count + " мест</span></div>";
      r.onclick = () => { ov.remove(); resolve(c); };
      box.appendChild(r);
    });
    ov.addEventListener("click", (e) => { if (e.target === ov) resolve(null); });
  });
}

document.getElementById("plusBtn").onclick = () => {
  if (!current) return;
  const ov = S.sheet("<h3>Отправить в чат</h3>" +
    '<div class="menu-item" data-a="place"><span class="ic">📍</span><div>Место<small>из ваших коллекций</small></div></div>' +
    '<div class="menu-item" data-a="collection"><span class="ic">🗂</span><div>Коллекцию<small>красивая страница по ссылке</small></div></div>' +
    '<div class="menu-item" data-a="plan"><span class="ic">🚀</span><div>Let\'s Go / план визита<small>предложить сходить вместе</small></div></div>' +
    '<div class="menu-item" data-a="drop"><span class="ic">💧</span><div>DROP<small>секретное место — откроется по нажатию</small></div></div>' +
    '<div class="menu-item" data-a="joint"><span class="ic">🤝</span><div>Совместная подборка<small>собирать места вместе</small></div></div>');
  ov.querySelectorAll(".menu-item").forEach((el) => (el.onclick = async () => {
    ov.remove();
    const a = el.dataset.a;
    if (a === "place") { const p = await choosePlace("Какое место отправить?"); if (p) await send({ kind: "place", place: p }); }
    else if (a === "collection") { const c = await chooseCollection("Какую коллекцию отправить?"); if (c) { const r = await S.post("/api/collections/" + c.id + "/send", { receiver_ids: [current.id] }); S.toast(r.error || "Отправлено ✓"); const msgs = await S.api("/api/messages/" + current.id + "?after=" + lastId); (msgs || []).forEach((m) => { renderMessage(m); lastId = Math.max(lastId, m.id); }); } }
    else if (a === "plan") {
      const p = await choosePlace("Куда предложить сходить?"); if (!p) return;
      const when = prompt("Когда? (например, в субботу в 15:00)") || "";
      const r = await S.post("/api/letsgo", { place: p, friend_ids: [current.id], when });
      if (r.error) return S.toast(r.error);
      const msgs = await S.api("/api/messages/" + current.id + "?after=" + lastId); (msgs || []).forEach((m) => { renderMessage(m); lastId = Math.max(lastId, m.id); });
    } else if (a === "drop") {
      const p = await choosePlace("Какое место «дропнуть»?"); if (!p) return;
      const teaser = prompt("Подсказка для получателя (необязательно)") || "";
      await send({ kind: "drop", place: p, teaser });
    } else if (a === "joint") {
      const c = await chooseCollection("Какую подборку сделать совместной?", true); if (!c) return;
      const r = await S.post("/api/collections/" + c.id + "/invite", { user_id: current.id });
      if (r.error) return S.toast(r.error);
      const msgs = await S.api("/api/messages/" + current.id + "?after=" + lastId); (msgs || []).forEach((m) => { renderMessage(m); lastId = Math.max(lastId, m.id); });
      S.toast("Приглашение отправлено ✓");
    }
  }));
};

loadList();
    
