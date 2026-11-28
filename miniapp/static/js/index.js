function normalizePhotos(photos) {
  return photos.map((p) => (p.startsWith("http") ? p : p));
}
const tg = window.Telegram.WebApp;
if (tg) {
  tg.ready();
  const user = tg.initDataUnsafe?.user || { id: "guest" };
  tg.expand();
}

// Dark map pin: dusty light pink with a soft glow
const tagPin = L.divIcon({
  className: "tag-pin",
  html: '<span></span>',
  iconSize: [26, 34],
  iconAnchor: [13, 32],
  popupAnchor: [0, -30],
});
let favoritesSet = new Set();
let secretUnlocked = localStorage.getItem("secretLocationsUnlocked") === "true";

async function loadFavorites() {
  // Favorites are now collections: "saved" = place is in any of my collections
  try {
    await SOCIAL.loadSaved();
    const d = await SOCIAL.api("/api/collections/saved");
    favoritesSet = new Set(d.titles || []);
  } catch (e) {
    console.error("Cannot load collections", e);
  }
}

async function updateFavoritesList() {
  const container = document.getElementById("favoritesList");
  if (!container) return;
  const d = await SOCIAL.api("/api/collections");
  const cols = (d.mine || []).concat(d.joined || []);
  if (!cols.length) {
    container.innerHTML = '<p>Коллекций пока нет. Нажмите ☆ на любом месте, чтобы создать первую.</p><a class="sx-btn" href="/profile#collections" style="text-decoration:none;display:inline-block">Открыть коллекции</a>';
    return;
  }
  container.innerHTML = cols
    .map((c) => `<a class="favorite-item" href="/profile#c${c.id}" style="text-decoration:none;color:inherit"><span>${escHtml(c.title)} · ${c.count}</span><span>★</span></a>`)
    .join("") + '<a class="sx-btn" href="/profile#collections" style="text-decoration:none;display:inline-block;margin-top:8px">Все коллекции</a>';
}

function findPlaceByTitle(title) {
  for (const city in placesData) {
    if (!Array.isArray(placesData[city])) continue;
    const place = placesData[city].find((item) => item.title === title);
    if (place) {
      return place;
    }
  }
  return null;
}

const profileNavBtn = document.getElementById("profileNavBtn");
const chatsNavBtn = document.getElementById("chatsNavBtn");
const feedNavBtn = document.getElementById("feedNavBtn");
const mapNavBtn = document.getElementById("mapNavBtn");
const profileModal = document.getElementById("profileModal");
const profileAvatar = document.getElementById("profileAvatar");
const secretEyeBtn = document.getElementById("secretEyeBtn");
const favoritesBtn = document.getElementById("favoritesBtn");
const burgerMenu = document.getElementById("burgerMenu");
const gamesBtn = document.getElementById("gamesBtn");

if (secretUnlocked && secretEyeBtn) {
  secretEyeBtn.classList.add("unlocked");
}

if (secretEyeBtn) {
  secretEyeBtn.onclick = (event) => {
    event.stopPropagation();
    toggleSecretLocations();
  };
}

function showFavorites() {
  location.href = "/profile#collections";
}

favoritesBtn.onclick = showFavorites;
const profileNickname = document.getElementById("profileNickname");
const nicknameInput = document.getElementById("nicknameInput");
const avatarInput = document.getElementById("avatarInput");
const profileCloseBtn = document.getElementById("profileCloseBtn");
const saveProfile = document.getElementById("saveProfile");
const deleteAccountBtn = document.getElementById("deleteAccountBtn");

let currentAvatar =
  document.body.dataset.userAvatar ||
  "https://via.placeholder.com/120x120/fff5f5/ffd700?text=" + encodeURIComponent((document.body.dataset.userName || "?")[0].toUpperCase());
let currentNickname = document.body.dataset.userName || "";
let currentUserId = Number(document.body.dataset.userId) || null;

profileAvatar.src = currentAvatar;
profileNickname.textContent = currentNickname;
nicknameInput.value = currentNickname;

let mapViewInstance = null;

const feedContent = document.querySelector('.content');

function closeMapView() {
  const mapView = document.getElementById("mapView");
  mapView.classList.remove("active");
  if (mapViewInstance) {
    mapViewInstance.remove();
    mapViewInstance = null;
  }
  if (feedContent) {
    feedContent.style.display = "block";
  }
}

function openMapView() {
  if (window.closeColFeed) closeColFeed();
  closeSearchView();
  closeGameView();
  burgerMenu.classList.remove("open");
  const mapView = document.getElementById("mapView");
  mapView.classList.add("active");
  if (feedContent) {
    feedContent.style.display = "none";
  }

  const cityNames = {
    novosibirsk: "Novosibirsk",
    moscow: "Moscow",
    spb: "Saint Petersburg",
    "china-beijing": "China-beijing",
    "china-zhangjiajie": "China-zhangjiajie",
    "phuket-tai": "Phuket",
    "bangkok-tai": "Bangkok",
    "berlin-germany": "Berlin",
    "newyork-usa": "New York",
    "tokyo-japan": "Tokyo",
  };
  // keep the map above the bottom navigation, whatever its height is
  const navEl = document.querySelector(".bottom-nav");
  mapView.style.bottom = (navEl ? navEl.offsetHeight : 76) + "px";

  profileModal.classList.add("hidden");
  document
    .querySelectorAll(".modal")
    .forEach((m) => m.classList.add("hidden"));

  setTimeout(() => {
    const container = document.getElementById("mapViewContainer");
    if (container) {
      if (mapViewInstance) {
        mapViewInstance.remove();
        mapViewInstance = null;
      }

      container.innerHTML = "";

      const cityCoordinates = {
        novosibirsk: [55.0415, 82.9346],
        moscow: [55.7558, 37.6173],
        spb: [59.9311, 30.3609],
        "china-beijing": [39.9042, 116.4074],
        "china-zhangjiajie": [29.1170, 110.4799],
        "phuket-tai": [7.8804, 98.3923],
        "bangkok-tai": [13.7563, 100.5018],
        "berlin-germany": [52.5200, 13.4050],
        "newyork-usa": [40.7128, -74.0060],
        "tokyo-japan": [35.6762, 139.6503],
      };

      const centerCoords = cityCoordinates[currentCity] || [55.0415, 82.9346];

      mapViewInstance = L.map(container, { minZoom: 2 }).setView(centerCoords, 12);

      // Add OpenStreetMap tiles
      L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          attribution: "© OpenStreetMap contributors",
          maxZoom: 19,
        },
      ).addTo(mapViewInstance);

      // Add markers for all locations in current city
      // Show locations of ALL cities; the map opens zoomed on the selected city
      const places = Object.keys(placesData).flatMap((cityKey) =>
        getVisiblePlaces(cityKey),
      );
      // Popup = only the place name; tapping it opens the place card
      const popupPlaces = [];
      const popupHtml = (place, label) => {
        popupPlaces.push(place);
        return `<a href="#" class="map-pop-link" data-idx="${popupPlaces.length - 1}">${escHtml(label)}</a>`;
      };
      places.forEach((place) => {
        if (Array.isArray(place.locations) && place.locations.length) {
          place.locations.forEach((loc) => {
            L.marker(loc.coords, { icon: tagPin })
              .addTo(mapViewInstance)
              .bindPopup(popupHtml(place, place.title), { closeButton: false });
          });
        } else if (place.coords) {
          L.marker(place.coords, { icon: tagPin })
            .addTo(mapViewInstance)
            .bindPopup(popupHtml(place, place.title), { closeButton: false });
        }
      });
      if (window.initMapLayers) window.initMapLayers(mapViewInstance);
      mapViewInstance.on("popupopen", (e) => {
        const el = e.popup.getElement();
        const link = el && el.querySelector(".map-pop-link:not(.map-lyr-link)");
        if (!link) return;
        link.onclick = (ev) => {
          ev.preventDefault();
          const place = popupPlaces[Number(link.dataset.idx)];
          if (place) openPlaceModal(place);
        };
      });
    }
  }, 100);
}

function closeSearchView() {
  const searchView = document.getElementById("searchView");
  searchView.classList.remove("active");
  if (feedContent) {
    feedContent.style.display = "block";
  }
}

function closeGameView() {
  const gameView = document.getElementById("gameView");
  gameView.classList.remove("active");
  if (feedContent) {
    feedContent.style.display = "block";
  }
  if (window.GameManager) {
    window.GameManager.pause();
  }
}

function openGameView() {
  const gameView = document.getElementById("gameView");
  if (window.closeColFeed) closeColFeed();
  closeMapView();
  closeSearchView();
  burgerMenu.classList.remove("open");
  gameView.classList.add("active");
  if (feedContent) {
    feedContent.style.display = "none";
  }
  profileModal.classList.add("hidden");
  document.querySelectorAll(".modal").forEach((m) => m.classList.add("hidden"));
  if (window.GameManager) {
    window.GameManager.init();
    window.GameManager.resizeCanvas();
  }
}

async function renderSearchResults(query = "") {
  if (!query.trim()) {
    searchResults.innerHTML =
      '<p style="color:#888; padding: 10px 0;">Type to search users...</p>';
    return;
  }

  try {
    const response = await fetch(
      `/api/search_users?q=${encodeURIComponent(query.trim())}`,
    );
    const results = await response.json();
    if (!Array.isArray(results) || !results.length) {
      searchResults.innerHTML =
        '<p style="color:#888; padding: 10px 0;">No users found</p>';
      return;
    }

    searchResults.innerHTML = results
      .map(
        (user) => `
          <div class="user-card">
            <div class="user-card-info">
              <div class="user-card-name">${user.name}</div>
              <div class="user-card-nickname">@${user.nickname}</div>
            </div>
            <button
              class="add-friend-btn ${requestedFriends.has(user.id) ? 'requested' : ''}"
              data-user-id="${user.id}"
            >
              ${requestedFriends.has(user.id) ? 'Requested' : 'Add friend'}
            </button>
          </div>
        `,
      )
      .join("");

    document.querySelectorAll(".add-friend-btn").forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.userId);
        if (requestedFriends.has(id)) return;
        try {
          const response = await fetch("/api/friend_request", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ friend_id: id }),
          });
          if (response.ok) {
            requestedFriends.add(id);
            btn.classList.add("requested");
            btn.textContent = "Requested";
          }
        } catch (err) {
          console.error(err);
        }
      };
    });
  } catch (err) {
    console.error(err);
    searchResults.innerHTML =
      '<p style="color:#888; padding: 10px 0;">Search failed</p>';
  }
}

function openSearchView() {
  const searchView = document.getElementById("searchView");
  if (window.closeColFeed) closeColFeed();
  closeMapView();
  closeGameView();
  burgerMenu.classList.remove("open");
  searchView.classList.add("active");
  if (feedContent) {
    feedContent.style.display = "none";
  }
  profileModal.classList.add("hidden");
  document.querySelectorAll(".modal").forEach((m) => m.classList.add("hidden"));
  userSearchInput.value = "";
  renderSearchResults("");
}

function applyInitialRouteState() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get("view");
  const favorite = params.get("favorite");

  if (view === "map") {
    openMapView();
  } else if (view === "games") {
    openGameView();
  } else if (view === "favorites") {
    showFavorites();
  }

  if (favorite) {
    const place = findPlaceByTitle(favorite);
    if (place) {
      openPlaceModal(place);
    }
  }

  if (view || favorite) {
    window.history.replaceState({}, "", "/");
  }
}

mapNavBtn.onclick = openMapView;
const searchBtn = document.getElementById("searchBtn");
const searchView = document.getElementById("searchView");
const userSearchInput = document.getElementById("userSearchInput");
const searchResults = document.getElementById("searchResults");
const requestedFriends = new Set();

searchBtn.onclick = openSearchView;
gamesBtn.onclick = openGameView;
userSearchInput.oninput = (e) => {
  renderSearchResults(e.target.value);
};

profileNavBtn.onclick = () => {
  window.location.href = "/profile";
};
chatsNavBtn.onclick = () => (window.location.href = "/chats");
feedNavBtn.onclick = () => {
  profileModal.classList.add("hidden");
  document
    .querySelectorAll(".modal")
    .forEach((m) => m.classList.add("hidden"));
  closeMapView();
  closeSearchView();
  closeGameView();
  if (window.closeColFeed) closeColFeed();
};

profileCloseBtn.onclick = () => {
  profileModal.classList.add("hidden");
  if (feedContent) {
    feedContent.style.display = "block";
  }
};

profileModal.onclick = (e) => {
  if (e.target === profileModal) {
    profileModal.classList.add("hidden");
  }
};

avatarInput.onchange = (e) => {
  const file = e.target.files[0];
  if (file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 120;
        canvas.height = 120;
        const ctx = canvas.getContext("2d");

        ctx.clearRect(0, 0, 120, 120);
        ctx.beginPath();
        ctx.arc(60, 60, 60, 0, Math.PI * 2);
        ctx.clip();

        ctx.drawImage(img, 0, 0, 120, 120);

        const newAvatar = canvas.toDataURL("image/jpeg", 0.9);
        profileAvatar.src = newAvatar;
        headerAvatar.src = newAvatar;
        currentAvatar = newAvatar;
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }
};

saveProfile.onclick = async () => {
  const newNickname = nicknameInput.value.trim();
  if (!newNickname) {
    alert("❌ Никнейм не может быть пустым!");
    return;
  }

  try {
    const response = await fetch("/update-profile", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        nickname: newNickname,
        avatar: currentAvatar,
      }),
    });

    if (response.ok) {
      profileNickname.textContent = newNickname;
      currentNickname = newNickname;
      alert("✅ Профиль сохранен!");
      profileModal.classList.add("hidden");
    } else {
      alert("❌ Ошибка сохранения профиля!");
    }
  } catch (error) {
    alert("❌ Ошибка сети!");
  }
};

deleteAccountBtn.onclick = () => {
  if (
    confirm(
      "Вы уверены, что хотите удалить аккаунт? Это действие нельзя отменить.",
    )
  ) {
    fetch("/delete-account", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
    }).then(() => {
      window.location.href = "/register";
    });
  }
};

// placesData now lives in /static/js/places-data.js

let currentPlacePhotos = [];
let currentPhotoIndex = 0;
let currentCity = "novosibirsk";
let currentTheme = "all";
let leafletMap = null; 

function isSecretPlace(place) {
  return place.secret === true ||
    place.title === "Neighborhood Bar" ||
    place.title === "Презервативная";
     place.title === "brewsell";
}

function getVisiblePlaces(city) {
  const places = placesData[city] || [];
  return secretUnlocked ? places : places.filter((place) => !isSecretPlace(place));
}

function toggleSecretLocations() {
  secretUnlocked = !secretUnlocked;
  localStorage.setItem("secretLocationsUnlocked", String(secretUnlocked));
  const secretEyeBtn = document.getElementById("secretEyeBtn");
  const secretFlash = document.getElementById("secretFlash");

  if (secretEyeBtn) {
    secretEyeBtn.classList.toggle("unlocked", secretUnlocked);
  }

  if (secretFlash) {
    secretFlash.classList.remove("active");
    void secretFlash.offsetWidth;
    secretFlash.classList.add("active");
    window.setTimeout(() => secretFlash.classList.remove("active"), 1000);
  }

  showPlaces(currentCity, currentTheme);
  const mapView = document.getElementById("mapView");
  if (mapView && mapView.classList.contains("active")) {
    openMapView();
  }
}

function showPlaces(city, theme = null) {
  const placesList = document.getElementById("placesList");
  const places = getVisiblePlaces(city);
  let filteredPlaces = places;
  if (theme && theme !== "all")
    filteredPlaces = places.filter(
      (p) =>
        p.theme === theme ||
        (Array.isArray(p.themes) && p.themes.includes(theme)),
    );

  placesList.innerHTML = filteredPlaces.length
    ? filteredPlaces
        .map(
          (p, index) => `
            <div class="place-card clickable-card" data-index="${index}" data-theme="${p.theme || (p.themes ? p.themes.join(",") : "")}" style="position: relative;">
              <button class="save-location-btn" data-location="${p.title}" onclick="event.stopPropagation();">☆</button>
              <img src="${normalizePhotos(p.photos)[0] || p.img || ""}" alt="${p.title}" style="${normalizePhotos(p.photos)[0] || p.img ? "" : "display: none;"}" loading="lazy">
              <div class="place-card-content">
                <div class="place-card-title">${p.title}${isSecretPlace(p) ? '<span class="secret-place-mark">¿</span>' : ''}</div>
                <div class="place-card-desc">${p.desc}</div>
              </div>
            </div>`,
        )
        .join("")
    : "<p>Локации в теме скоро появятся</p>";

  document.querySelectorAll(".clickable-card").forEach((card, index) => {
    card.style.cursor = "pointer";
    card.onclick = (e) => {
      e.stopPropagation();
      const place = filteredPlaces[index];
      openPlaceModal(place);
    };
  });

  document.querySelectorAll(".save-location-btn").forEach((btn) => {
    const title = btn.dataset.location;
    if (favoritesSet.has(title)) {
      btn.classList.add("saved");
      btn.textContent = "★";
    } else {
      btn.classList.remove("saved");
      btn.textContent = "☆";
    }

    btn.onclick = (e) => {
      e.stopPropagation();
      const pl = filteredPlaces.find((x) => x.title === title);
      if (!pl) return;
      SOCIAL.pickCollection(Object.assign(pl, pl._city ? {} : { _city: currentCity }), async () => {
        await loadFavorites();
        showPlaces(currentCity, currentTheme);
      });
    };
  });
}

let currentPlace = null;

function openPlaceModal(place) {
  currentPlace = place;
  document.getElementById("placeTitleModal").textContent = place.title;
  const placeDescEl = document.getElementById("placeDescModal");
  if (place.descHtml) {
    placeDescEl.innerHTML = place.descHtml;
  } else {
    placeDescEl.textContent = place.desc;
  }

  currentPlacePhotos = Array.isArray(place.photos) && place.photos.length
    ? normalizePhotos(place.photos)
    : place.img ? [place.img] : [];
  currentPhotoIndex = 0;
  const placeGallery = document.querySelector(".place-gallery");
  placeGallery.style.display = currentPlacePhotos.length ? "" : "none";
  if (currentPlacePhotos.length) {
    document.getElementById("placePhotoMain").src =
      currentPlacePhotos[currentPhotoIndex];
    document.getElementById("photoCounter").textContent =
      `${currentPhotoIndex + 1}/${currentPlacePhotos.length}`;
  }

  document.getElementById("placeModal").classList.remove("hidden");

  const revBox = document.getElementById("placeReviews");
  revBox._place = place;
  SOCIAL.renderReviews(revBox, place);
  document.getElementById("letsGoBtn").onclick = () => SOCIAL.letsGo(place);
  const collBtn = document.getElementById("placeCollBtn");
  const paintColl = () => { const on = SOCIAL.isSaved(place); collBtn.textContent = on ? "★" : "☆"; collBtn.classList.toggle("on", on); };
  paintColl();
  collBtn.onclick = () => SOCIAL.pickCollection(place, async () => { paintColl(); await loadFavorites(); showPlaces(currentCity, currentTheme); });

  // Инициализация карты
  setTimeout(() => {
    const mapElement = document.getElementById("placeMap");
    if (mapElement) {
      if (leafletMap) {
        leafletMap.remove();
        leafletMap = null;
      }

      mapElement.innerHTML = "";
      leafletMap = L.map(mapElement);

      //  слой карты OpenStreetMap
      L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          attribution: "© OpenStreetMap contributors",
          maxZoom: 19,
        },
      ).addTo(leafletMap);

      if (Array.isArray(place.locations) && place.locations.length) {
        const bounds = L.latLngBounds(
          place.locations.map((loc) => loc.coords),
        );

        place.locations.forEach((loc) => {
          L.marker(loc.coords, { icon: tagPin })
            .addTo(leafletMap)
            .bindPopup(loc.label || place.title);
        });

        leafletMap.fitBounds(bounds, { padding: [30, 30] });
      } else if (place.coords) {
        leafletMap.setView(place.coords, 13);
        L.marker(place.coords, { icon: tagPin })
          .addTo(leafletMap)
          .bindPopup(place.title)
          .openPopup();
      } else {
        mapElement.innerHTML = "🗺️ Карта скоро появится";
      }
    }
  }, 100);
}

function closePlaceModal() {
  document.getElementById("placeModal").classList.add("hidden");
  const _rb = document.getElementById("placeReviews");
  if (_rb) _rb._place = null;
  if (leafletMap) {
    leafletMap.remove();
    leafletMap = null;
  }
}

function changePhoto(direction) {
  if (!currentPlacePhotos.length) return;
  currentPhotoIndex += direction;
  if (currentPhotoIndex < 0)
    currentPhotoIndex = currentPlacePhotos.length - 1;
  if (currentPhotoIndex >= currentPlacePhotos.length)
    currentPhotoIndex = 0;
  document.getElementById("placePhotoMain").src =
    currentPlacePhotos[currentPhotoIndex];
  document.getElementById("photoCounter").textContent =
    `${currentPhotoIndex + 1}/${currentPlacePhotos.length}`;
}

const themesBtn = document.getElementById("themesBtn");
const themesDropdown = document.getElementById("themesDropdown");
const themeChips = document.querySelectorAll(".theme-chip");
const citiesBtn = document.getElementById("citiesBtn");
const citiesDropdown = document.getElementById("citiesDropdown");
const cityChips = document.querySelectorAll(".city-chip");
const suggestBtn = document.getElementById("suggestBtn");
const modal = document.getElementById("suggestModal");
const locationModal = document.getElementById("locationModal");
const cancelBtn = document.getElementById("cancelBtn");
const locationCancel = document.getElementById("locationCancel");
const submitBtn = document.getElementById("submitBtn");
const locationSubmit = document.getElementById("locationSubmit");
const themesMenu = document.querySelector(".themes-menu");
const citiesMenu = document.querySelector(".cities-menu");
const burgerMenuBtn = document.getElementById("burgerMenuBtn");

themesBtn.onclick = () => {
  themesDropdown.classList.toggle("hidden");
  citiesDropdown.classList.add("hidden");
};

themeChips.forEach((chip) => {
  chip.onclick = (e) => {
    e.stopPropagation();
    themeChips.forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    currentTheme = chip.dataset.theme;
    showPlaces(currentCity, currentTheme);
    themesDropdown.classList.add("hidden");
  };
});

citiesBtn.onclick = () => {
  citiesDropdown.classList.toggle("hidden");
  themesDropdown.classList.add("hidden");
  burgerMenu.classList.remove("open");
};

burgerMenuBtn.onclick = (e) => {
  e.stopPropagation();
  burgerMenu.classList.toggle("open");
  themesDropdown.classList.add("hidden");
  citiesDropdown.classList.add("hidden");
};

burgerMenu.onclick = (e) => {
  if (e.target === burgerMenu) {
    burgerMenu.classList.remove("open");
  }
};

document.querySelector(".burger-menu-content").onclick = (e) => {
  e.stopPropagation();
};

cityChips.forEach((chip) => {
  chip.onclick = (e) => {
    e.stopPropagation();
    cityChips.forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    citiesBtn.textContent = chip.textContent.replace("➕ ", "") + " ▼";
    if (chip.dataset.city === "add") {
      modal.classList.remove("hidden");
    } else {
      currentCity = chip.dataset.city;
      showPlaces(currentCity, currentTheme);
      // Update map if it's open
      const mapView = document.getElementById("mapView");
      if (mapView && mapView.classList.contains("active")) {
        openMapView();
      }
      citiesDropdown.classList.add("hidden");
    }
  };
});

document.onclick = (e) => {
  if (
    !themesMenu.contains(e.target) &&
    !citiesMenu.contains(e.target) &&
    !burgerMenu.contains(e.target) &&
    !burgerMenuBtn.contains(e.target)
  ) {
    themesDropdown.classList.add("hidden");
    citiesDropdown.classList.add("hidden");
    burgerMenu.classList.remove("open");
  }
};

suggestBtn.onclick = (e) => {
  e.stopPropagation();
  locationModal.classList.remove("hidden");
  themesDropdown.classList.add("hidden");
  citiesDropdown.classList.add("hidden");
  burgerMenu.classList.remove("open");
};

const userId = Number(document.body.dataset.userId) || null;
const userName = document.body.dataset.userName || "Гость";

cancelBtn.onclick = () => modal.classList.add("hidden");
submitBtn.onclick = async () => {
  const newCity = document.getElementById("newCityName").value.trim();
  if (newCity) {
    try {
      const res = await fetch("/api/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "city",
          city: newCity,
          user_id: userId || "guest",
          nickname: currentNickname || userName,
        }),
      });
      if (res.ok) {
        alert("✅ Город отправлен на модерацию!");
        document.getElementById("newCityName").value = "";
        modal.classList.add("hidden");
      }
    } catch (e) {
      alert("❌ Проверь интернет");
    }
  }
};

document.getElementById("locationCity").addEventListener("change", (e) => {
  const inp = document.getElementById("locationNewCity");
  inp.classList.toggle("hidden", e.target.value !== "__new__");
  if (e.target.value === "__new__") inp.focus();
});
locationCancel.onclick = () => locationModal.classList.add("hidden");
locationSubmit.onclick = async () => {
  const citySelect = document.getElementById("locationCity");
  const newCityInput = document.getElementById("locationNewCity");
  const isNewCity = citySelect.value === "__new__";
  const cityValue = isNewCity ? newCityInput.value.trim() : citySelect.value;
  if (isNewCity && !cityValue) { alert("Введите название города"); return; }
  const title = document.getElementById("locationTitle").value.trim();
  const desc = document.getElementById("locationDesc").value.trim();
  const photoInput = document.getElementById("locationPhotos");
  const photoFiles = Array.from(photoInput?.files || []);
  if (cityValue && title && desc) {
    const selected = Array.from(
      document.querySelectorAll(".theme-select:checked"),
    ).map((el) => el.value);

    const customTheme = document
      .getElementById("customTheme")
      .value.trim();
    if (customTheme) {
      selected.push(customTheme.toLowerCase());
    }

    try {
      const res = await fetch("/api/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "place",
          city: cityValue,
          title: title,
          description: desc,
          themes: selected,
          user_id: userId || "guest",
          nickname: currentNickname || userName,
        }),
      });
      if (res.ok) {
        if (photoFiles.length) {
          const photoForm = new FormData();
          photoFiles.forEach((file) => photoForm.append("photos", file));
          photoForm.append("location", title);
          photoForm.append("city", cityValue);
          photoForm.append("user_id", String(userId || "guest"));
          await fetch("/api/suggest/photos", {
            method: "POST",
            body: photoForm,
          });
        }
        alert("✅ Локация отправлена на модерацию!");
        citySelect.value = "";
        newCityInput.value = "";
        newCityInput.classList.add("hidden");
        document.getElementById("locationTitle").value = "";
        document.getElementById("locationDesc").value = "";
        document.getElementById("customTheme").value = "";
        if (photoInput) {
          photoInput.value = "";
        }
        document
          .querySelectorAll(".theme-select")
          .forEach((c) => (c.checked = false));
        locationModal.classList.add("hidden");
      }
    } catch (e) {
      alert("❌ Проверь интернет");
    }
  }
};

async function initApp() {
  await loadFavorites();
  updateFavoritesList();
  SOCIAL.migrateFavorites();
  showPlaces("novosibirsk", "all");
  applyInitialRouteState();
}
initApp();

document.querySelectorAll(".modal").forEach((modalEl) => {
  modalEl.addEventListener("click", (e) => {
    if (e.target === modalEl) {
      modalEl.classList.add("hidden");
    }
  });
});

// Chain locations: extra points loaded from /api/branches
function escHtml(v) {
  return String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
async function loadBranches() {
  try {
    const res = await fetch("/api/branches");
    if (!res.ok) return;
    const groups = await res.json();
    groups.forEach((g) => {
      const list = placesData[g.city];
      if (!Array.isArray(list)) return;
      const place = list.find((p) => p.title === g.title);
      if (!place) return;
      const locs = (g.branches || [])
        .filter((b) => typeof b.lat === "number" && typeof b.lon === "number")
        .map((b) => ({
          coords: [b.lat, b.lon],
          label: `<b>${escHtml(g.name)}</b><br>${escHtml(b.address)}${b.note ? "<br>" + escHtml(b.note) : ""}`,
        }));
      if (locs.length) place.locations = locs;
    });
  } catch (e) {}
}
loadBranches();
    
