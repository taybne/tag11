/* Map layers: friends' rated places, a chosen collection, shared (joint) maps. */
(function () {
  const S = () => window.SOCIAL;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function placeByKey(key) {
    const i = String(key).indexOf("::");
    if (i < 0) return null;
    const city = key.slice(0, i), title = key.slice(i + 2);
    try {
      const list = placesData[city];
      if (Array.isArray(list)) return list.find((p) => p.title === title) || null;
    } catch (e) {}
    return null;
  }
  function coordsOf(place) {
    if (!place) return null;
    return place.coords || (place.locations && place.locations[0] && place.locations[0].coords) || null;
  }
  const pin = (cls) => L.divIcon({ className: "tag-pin " + cls, html: "<span></span>", iconSize: [26, 34], iconAnchor: [13, 32], popupAnchor: [0, -30] });

  window.initMapLayers = function (map) {
    const btn = document.getElementById("layersBtn");
    const panel = document.getElementById("layersPanel");
    if (!btn || !panel) return;
    const groups = { friends: L.layerGroup(), collection: L.layerGroup(), shared: L.layerGroup() };
    const popupPlaces = [];
    let cache = null;

    map.on("popupopen", (e) => {
      const el = e.popup.getElement();
      const link = el && el.querySelector(".map-lyr-link");
      if (!link) return;
      link.onclick = (ev) => {
        ev.preventDefault();
        const p = popupPlaces[Number(link.dataset.idx)];
        if (p) openPlaceModal(p);
      };
    });

    function popup(title, place, sub) {
      let inner;
      if (place) { popupPlaces.push(place); inner = '<a href="#" class="map-pop-link map-lyr-link" data-idx="' + (popupPlaces.length - 1) + '">' + esc(title) + "</a>"; }
      else inner = '<span style="color:#fff;font-weight:600">' + esc(title) + "</span>";
      return inner + (sub ? '<div class="map-pop-sub">' + sub + "</div>" : "");
    }

    function reflectBtn() {
      btn.classList.toggle("on", Object.values(groups).some((g) => map.hasLayer(g)));
    }

    /* ---- data loaders ---- */
    async function showFriends() {
      groups.friends.clearLayers();
      const list = await S().api("/api/layers/friends");
      if (!Array.isArray(list)) return;
      let n = 0;
      list.forEach((it) => {
        const place = placeByKey(it.place_key);
        const c = coordsOf(place);
        if (!c) return;
        n++;
        const avg = (it.friends.reduce((s, f) => s + f.rating, 0) / it.friends.length).toFixed(1);
        const sub = "★ " + avg + " · " + it.friends.map((f) => esc(f.nickname) + " " + f.rating).join(", ");
        L.marker(c, { icon: pin("friends") }).bindPopup(popup(place.title, place, sub), { closeButton: false }).addTo(groups.friends);
      });
      return n;
    }
    async function showCollection(group, cid) {
      group.clearLayers();
      if (!cid) return 0;
      const col = await S().api("/api/collections/" + cid);
      if (!col || col.error) return 0;
      const bounds = [];
      (col.items || []).forEach((i) => {
        const place = placeByKey(i.place_key);
        const c = i.lat != null && i.lon != null ? [i.lat, i.lon] : coordsOf(place);
        if (!c) return;
        bounds.push(c);
        L.marker(c, { icon: pin(group === groups.shared ? "shared" : "collection") })
          .bindPopup(popup(i.title, place), { closeButton: false }).addTo(group);
      });
      if (bounds.length) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
      return bounds.length;
    }

    /* ---- panel ---- */
    async function loadCollections() {
      const d = await S().api("/api/collections");
      if (!d || d.error) return { all: [], shared: [], failed: true };
      const all = (d.mine || []).concat(d.joined || [], d.saved || []);
      const shared = all.filter((c) => c.collaborative && (!c.is_owner || c.partners > 0));
      return { all, shared };
    }

    async function build() {
      panel.innerHTML = '<div class="lyr-note" style="padding:12px 0">Загрузка…</div>';
      cache = await loadCollections();
      if (cache.failed) {
        panel.innerHTML = '<div class="lyr-note" style="padding:12px 0"><a href="/login" style="color:#f0b4cf">Войдите</a>, чтобы пользоваться слоями.</div>';
        return;
      }
      const opts = (arr) => arr.map((c) => '<option value="' + c.id + '">' + esc(c.title) + (c.is_owner ? "" : " · " + esc(c.owner.nickname)) + "</option>").join("");
      panel.innerHTML =
        '<div class="lyr" data-l="friends"><div class="lyr-top"><span class="dot" style="background:#f6a5c9"></span><div class="nm"><b>Друзья</b><small>места, которые оценили друзья</small></div><label class="sw"><input type="checkbox"><i></i></label></div><div class="lyr-note hidden"></div></div>' +
        '<div class="lyr" data-l="collection"><div class="lyr-top"><span class="dot" style="background:#c3b0f0"></span><div class="nm"><b>Коллекции</b><small>своя или сохранённая чужая</small></div><label class="sw"><input type="checkbox"><i></i></label></div>' +
        '<div class="lyr-body hidden">' + (cache.all.length ? '<select>' + opts(cache.all) + "</select>" : '<span class="lyr-note">Коллекций пока нет</span>') + "</div></div>" +
        '<div class="lyr" data-l="shared"><div class="lyr-top"><span class="dot" style="background:#f5c6a5"></span><div class="nm"><b>Совместная карта</b><small>ваши места на двоих</small></div><label class="sw"><input type="checkbox"><i></i></label></div>' +
        '<div class="lyr-body hidden">' + (cache.shared.length ? '<select>' + opts(cache.shared) + "</select>" : '<span class="lyr-note" style="flex:1;align-self:center">Пока нет — пригласите друга</span>') + '<button class="lyr-add" type="button">＋ Add</button></div></div>';

      const row = (k) => panel.querySelector('[data-l="' + k + '"]');
      const toggle = (k, group, onOn) => {
        const r = row(k), cb = r.querySelector("input"), body = r.querySelector(".lyr-body");
        const sel = r.querySelector("select");
        cb.onchange = async () => {
          if (body) body.classList.toggle("hidden", !cb.checked);
          if (cb.checked) { group.addTo(map); await onOn(r, sel); } else { map.removeLayer(group); }
          reflectBtn();
        };
        if (sel) sel.onchange = () => cb.checked && onOn(r, sel);
      };
      toggle("friends", groups.friends, async (r) => {
        const n = await showFriends();
        const note = r.querySelector(".lyr-note");
        note.classList.remove("hidden");
        note.textContent = n ? "Показано мест: " + n : "Пока никто из друзей ничего не оценил";
      });
      toggle("collection", groups.collection, async (r, sel) => { if (sel) await showCollection(groups.collection, sel.value); });
      toggle("shared", groups.shared, async (r, sel) => { if (sel) await showCollection(groups.shared, sel.value); });

      row("shared").querySelector(".lyr-add").onclick = async () => {
        const fr = await S().api("/api/friends");
        const friends = (fr && fr.friends) || [];
        const ids = await S().pickPeople("Совместная карта", "Выберите друга — после принятия приглашения у вас появится общая карта", "Пригласить");
        if (!ids) return;
        for (const id of ids.slice(0, 1)) {
          const f = friends.find((x) => x.id === id);
          const c = await S().post("/api/collections", { title: "Мы с " + (f ? f.nickname : "другом"), privacy: "private", collaborative: true });
          if (c.error) return S().toast(c.error);
          const r = await S().post("/api/collections/" + c.collection.id + "/invite", { user_id: id });
          S().toast(r.error || "Приглашение отправлено ✓. Когда его примут, карта появится здесь");
        }
        build();
      };
    }

    btn.onclick = (e) => {
      e.stopPropagation();
      const hidden = panel.classList.toggle("hidden");
      if (!hidden) build();
    };
    panel.onclick = (e) => e.stopPropagation();
    document.getElementById("mapViewContainer").addEventListener("click", () => panel.classList.add("hidden"));
    panel.classList.add("hidden");
  };
})();
