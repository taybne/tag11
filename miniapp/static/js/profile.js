const profileAvatar = document.getElementById("profileAvatar");
const profileNickname = document.getElementById("profileNickname");
const nicknameInput = document.getElementById("nicknameInput");
const avatarInput = document.getElementById("avatarInput");
const favoritesList = document.getElementById("favoritesList");
const saveProfile = document.getElementById("saveProfile");
const deleteAccountBtn = document.getElementById("deleteAccountBtn");
const statusText = document.getElementById("statusText");
const secretEyeBtn = document.getElementById("secretEyeBtn");
const secretFlash = document.getElementById("secretFlash");

let currentAvatar = profileAvatar.src;
let favoritesSet = new Set();
let secretUnlocked = localStorage.getItem("secretLocationsUnlocked") === "true";

if (secretUnlocked) {
  secretEyeBtn.classList.add("unlocked");
}

secretEyeBtn.addEventListener("click", () => {
  secretUnlocked = !secretUnlocked;
  localStorage.setItem("secretLocationsUnlocked", String(secretUnlocked));
  secretEyeBtn.classList.toggle("unlocked", secretUnlocked);
  secretFlash.classList.remove("active");
  void secretFlash.offsetWidth;
  secretFlash.classList.add("active");
  window.setTimeout(() => secretFlash.classList.remove("active"), 1000);
});

function setStatus(message, type = "") {
  statusText.textContent = message;
  statusText.className = `status-text${type ? ` ${type}` : ""}`;
}

async function loadFavorites() {
  try {
    const response = await fetch("/api/collections");
    if (!response.ok) throw new Error("collections");
    const d = await response.json();
    const cols = (d.mine || []).concat(d.joined || []);
    const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    favoritesList.innerHTML = cols.length
      ? cols.map((c) => `<div class="favorite-item"><span onclick="location.href='/collections#c${c.id}'">${esc(c.title)} · ${c.count}</span><button type="button" onclick="location.href='/collections#c${c.id}'">★</button></div>`).join("")
      : '<p class="favorites-hint">Коллекций пока нет.</p>';
    favoritesList.insertAdjacentHTML("beforeend", '<p style="margin-top:8px"><a href="/collections" style="color:#ff9ec7">Управлять коллекциями →</a></p>');
  } catch (error) {
    favoritesList.innerHTML = '<p class="favorites-hint">Не удалось загрузить коллекции.</p>';
  }
}

function renderFavorites() {}

avatarInput.addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (!file) {
    return;
  }

  const reader = new FileReader();
  reader.onload = (loadEvent) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 120;
      canvas.height = 120;
      const ctx = canvas.getContext("2d");

      ctx.clearRect(0, 0, 120, 120);
      ctx.beginPath();
      ctx.arc(60, 60, 60, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(image, 0, 0, 120, 120);

      currentAvatar = canvas.toDataURL("image/jpeg", 0.9);
      profileAvatar.src = currentAvatar;
    };
    image.src = loadEvent.target.result;
  };
  reader.readAsDataURL(file);
});

saveProfile.addEventListener("click", async () => {
  const newNickname = nicknameInput.value.trim();
  if (!newNickname) {
    setStatus("Nickname cannot be empty.", "error");
    return;
  }

  setStatus("Saving...");

  try {
    const response = await fetch("/update-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nickname: newNickname,
        avatar: currentAvatar,
      }),
    });
    const data = await response.json();

    if (!response.ok || !data.success) {
      setStatus(data.error || "Could not save profile.", "error");
      return;
    }

    profileNickname.textContent = data.nickname || newNickname;
    nicknameInput.value = data.nickname || newNickname;
    if (data.avatar) {
      currentAvatar = data.avatar;
      profileAvatar.src = data.avatar;
    }
    setStatus("Profile saved.", "success");
  } catch (error) {
    setStatus("Network error while saving profile.", "error");
  }
});

deleteAccountBtn.addEventListener("click", () => {
  if (
    confirm(
      "Are you sure you want to delete your account? This action cannot be undone.",
    )
  ) {
    fetch("/delete-account", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    }).then(() => {
      window.location.href = "/register";
    });
  }
});

document.getElementById("chatsNavBtn").onclick = () => {
  window.location.href = "/chats";
};
document.getElementById("feedNavBtn").onclick = () => {
  window.location.href = "/";
};
document.getElementById("mapNavBtn").onclick = () => {
  window.location.href = "/?view=map";
};
document.getElementById("profileNavBtn").onclick = () => {};

loadFavorites();
    
