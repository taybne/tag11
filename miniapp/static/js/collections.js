const S = SOCIAL, esc = S.esc;
const PR = {public:"🌍 Публичная", friends:"👥 Друзья", private:"🔒 Приватная"};
let openId = Number((location.hash.match(/c(\d+)/)||[])[1]) || null;

function head(c, own){
  return '<div class="top"><div class="cover">'+(c.cover?'<img class="cover" src="'+esc(c.cover)+'">':'🗂')+'</div><div class="t"><b>'+esc(c.title)+'</b><span class="sx-muted">'+PR[c.privacy]+' · '+c.count+' мест'+(c.collaborative?' · 🤝 совместная':'')+(own?'':' · от '+esc(c.owner.nickname))+'</span></div></div>';
}
async function load(){
  const d = await S.api("/api/collections");
  if (d.error) return;
  const inv = document.getElementById("invited");
  inv.innerHTML = (d.invited||[]).map(c=>'<div class="card"><b>🤝 Вас зовут в «'+esc(c.title)+'»</b><div class="sx-muted">'+esc(c.owner.nickname)+'</div><div class="row"><button class="sx-btn primary" data-r="1" data-id="'+c.id+'">Присоединиться</button><button class="sx-btn ghost" data-r="0" data-id="'+c.id+'">Нет</button></div></div>').join("");
  inv.querySelectorAll("button").forEach(b=>b.onclick=async()=>{await S.post("/api/collections/"+b.dataset.id+"/respond",{accept:b.dataset.r==="1"});load();});
  draw("mine", d.mine, true); draw("joined", d.joined, false); draw("saved", d.saved || [], false);
  const p = await S.api("/api/collections/public");
  draw("pub", Array.isArray(p)?p:[], false, true);
}
function draw(id, list, own, readonly){
  const box = document.getElementById(id);
  box.innerHTML = list.length ? "" : '<div class="sx-muted">Пока пусто</div>';
  list.forEach(c=>{
    const el = document.createElement("div"); el.className = "card"; el.id = (readonly?"p":"c")+c.id;
    el.innerHTML = head(c, own);
    const toggle = async()=>{
      if (el.querySelector(".detail")) { el.querySelector(".detail").remove(); openId=null; return; }
      openId = c.id; await detail(el, c, own, readonly);
    };
    el.querySelector(".top").onclick = toggle;
    box.appendChild(el);
    if (openId === c.id && !readonly) detail(el, c, own, readonly);
  });
}
async function detail(el, c, own, readonly){
  const f = await S.api("/api/collections/"+c.id);
  if (f.error) return;
  const d = document.createElement("div"); d.className = "detail";
  let h = f.description ? '<div class="sx-muted" style="margin-bottom:6px">'+esc(f.description)+'</div>' : "";
  h += (f.items||[]).map(i=>'<div class="it">'+(i.photo?'<img src="'+esc(i.photo)+'">':'')+'<div><b>'+esc(i.title)+'</b><div class="sx-muted">'+esc(i.city)+'</div></div>'+(f.can_edit&&!readonly?'<button class="x" data-k="'+esc(i.place_key)+'" title="Убрать">✕</button>':'')+'</div>').join("") || '<div class="sx-muted">Мест пока нет. Нажмите ☆ на карточке места в ленте.</div>';
  h += '<div class="row"><a class="sx-btn ghost" style="text-decoration:none;color:inherit" target="_blank" href="/c/'+f.token+'">👁 Веб-страница</a><button class="sx-btn ghost" data-a="copy">🔗 Ссылка</button><button class="sx-btn" data-a="send">📤 Отправить</button>'+(!f.is_owner&&!f.can_edit?'<button class="sx-btn ghost" data-a="save">☆ Сохранить</button>':'')+'</div>';
  if (f.is_owner && !readonly) {
    h += '<div class="sx-section"><input class="sx-input" id="eT" value="'+esc(f.title)+'" maxlength="120"><input class="sx-input" id="eD" value="'+esc(f.description)+'" maxlength="500" placeholder="Описание"><select class="sx-input" id="eP">'+Object.keys(PR).map(k=>'<option value="'+k+'"'+(k===f.privacy?' selected':'')+'>'+PR[k]+'</option>').join("")+'</select><div class="row"><button class="sx-btn" data-a="save">Сохранить</button><button class="sx-btn ghost" data-a="invite">🤝 Позвать друга</button><button class="sx-btn ghost" data-a="reset">♻ Новая ссылка</button><button class="sx-btn ghost" data-a="del">🗑 Удалить</button></div>'+((f.members||[]).length?'<div class="sx-muted">Участники: '+f.members.map(m=>esc(m.user.nickname)+(m.status==="invited"?" (ждём)":"")).join(", ")+'</div>':'')+'</div>';
  }
  d.innerHTML = h; el.appendChild(d);
  d.querySelectorAll(".x").forEach(b=>b.onclick=async()=>{await S.post("/api/collections/"+c.id+"/items",{place_key:b.dataset.k},"DELETE");load();});
  d.querySelectorAll("[data-a]").forEach(b=>b.onclick=async()=>{
    const a=b.dataset.a;
    if(a==="copy"){const u=location.origin+"/c/"+f.token;try{await navigator.clipboard.writeText(u);S.toast("Ссылка скопирована");}catch(e){prompt("Скопируйте ссылку",u);} if(f.privacy==="private")S.toast("Коллекция приватная: по ссылке её увидят только вы и те, кому вы её отправили");}
    else if(a==="send") S.shareCollection(f);
    else if(a==="save"){const r=await S.post("/api/collections/"+c.id+"/save",{});S.toast(r.error||"Сохранено — теперь её можно показать на карте");load();}
    else if(a==="save"){const r=await S.post("/api/collections/"+c.id,{title:d.querySelector("#eT").value,description:d.querySelector("#eD").value,privacy:d.querySelector("#eP").value},"PATCH");S.toast(r.error||"Сохранено ✓");load();}
    else if(a==="reset"){if(confirm("Старая ссылка перестанет работать. Продолжить?")){await S.post("/api/collections/"+c.id,{reset_link:true},"PATCH");S.toast("Ссылка обновлена");load();}}
    else if(a==="del"){if(confirm("Удалить коллекцию?")){await S.api("/api/collections/"+c.id,{method:"DELETE"});openId=null;load();}}
    else if(a==="invite"){const ids=await S.pickPeople("Позвать в совместную подборку","Друзья смогут добавлять места","Позвать");if(ids)for(const i of ids){const r=await S.post("/api/collections/"+c.id+"/invite",{user_id:i});if(r.error)S.toast(r.error);}S.toast("Приглашения отправлены");load();}
  });
}
document.getElementById("nCreate").onclick = async()=>{
  const title=document.getElementById("nTitle").value.trim();
  if(!title) return S.toast("Введите название");
  const r=await S.post("/api/collections",{title,description:document.getElementById("nDesc").value,privacy:document.getElementById("nPriv").value});
  if(r.error) return S.toast(r.error);
  document.getElementById("nTitle").value="";document.getElementById("nDesc").value="";
  openId=r.collection.id;load();
};
load();
