{
const PLATS=["Atari 2600","Atari 7800","Atari Jaguar","Atari Lynx","Colecovision","Intellivision","Vectrex","Magnavox Odyssey","Amstrad CPC","Commodore 64","Amiga","MSX","ZX Spectrum",
"NES","Super Nintendo","Nintendo 64","GameCube","Wii","Wii U","Game Boy","Game Boy Color","Game Boy Advance","Nintendo DS","Nintendo 3DS","Virtual Boy","Game & Watch",
"Master System","Mega Drive","Mega-CD","32X","Saturn","Dreamcast","Game Gear","Sega SG-1000",
"PlayStation","PlayStation 2","PlayStation 3","PlayStation 4","PSP","PS Vita",
"Xbox","Xbox 360","Xbox One","PC Engine","PC Engine CD","Neo Geo AES","Neo Geo CD","Neo Geo Pocket","3DO","Philips CD-i","WonderSwan"];
const STATES=["Neuf sous blister","Excellent","Très bon","Bon","Moyen","Mauvais","Pour pièces"];
const KIND={jeu:"Jeu",console:"Console",accessoire:"Accessoire"};
const LS="retrocollection.items.v1";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const eur=n=>(n||0).toLocaleString("fr-FR",{style:"currency",currency:"EUR"});
const today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const fmtDate=s=>{if(!s)return"";const[y,m,d]=s.split("-");return d+"/"+m+"/"+y};

let items=[];let editing=null;let lastDeleted=null;let toastT=0;

$("platList").innerHTML=PLATS.map(p=>`<option value="${esc(p)}">`).join("");
$("state").innerHTML=STATES.map(s=>`<option>${s}</option>`).join("");
$("fState").innerHTML+=STATES.map(s=>`<option>${s}</option>`).join("");

function clean(o){
 return {kind:KIND[o.kind]?o.kind:"jeu",title:String(o.title||"").slice(0,200),platform:String(o.platform||"").slice(0,80),
 state:STATES.includes(o.state)?o.state:"Bon",region:String(o.region||"").slice(0,20),box:!!o.box,manual:!!o.manual,
 date:/^\d{4}-\d{2}-\d{2}$/.test(o.date||"")?o.date:"",price:Number.isFinite(+o.price)&&o.price!==""&&o.price!=null?Math.max(0,+o.price):null,
 notes:String(o.notes||"").slice(0,2000),cover:okCover(o.cover)?String(o.cover):"",year:/^\d{4}$/.test(String(o.year||""))?+o.year:null,
 publisher:String(o.publisher||"").slice(0,80),genre:String(o.genre||"").slice(0,60),value:Number.isFinite(+o.value)&&o.value!==""&&o.value!=null?Math.max(0,+o.value):null,serial:String(o.serial||"").slice(0,80),version:String(o.version||"").slice(0,80),added:+o.added||Date.now(),upd:+o.upd||+o.added||Date.now()};
}
function okCover(c){c=String(c||"");return /^https:\/\/upload\.wikimedia\.org\/[^"'<>\s]+$/.test(c)||(/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(c)&&c.length<400000)}
const IDB=new Promise(res=>{try{const q=indexedDB.open("retrocollection",1);q.onupgradeneeded=()=>q.result.createObjectStore("kv");q.onsuccess=()=>res(q.result);q.onerror=()=>res(null)}catch(e){res(null)}});
async function idbGet(){const d=await IDB;if(!d)return null;return new Promise(res=>{const t=d.transaction("kv").objectStore("kv").get("items");t.onsuccess=()=>res(t.result||null);t.onerror=()=>res(null)})}
let saving=Promise.resolve();
function saveAll(){const snap=JSON.parse(JSON.stringify(items));saving=saving.then(async()=>{const d=await IDB;if(d){await new Promise((res,rej)=>{const t=d.transaction("kv","readwrite");t.objectStore("kv").put(snap,"items");t.oncomplete=res;t.onerror=()=>rej(t.error)})}else{localStorage.setItem(LS,JSON.stringify(snap))}}).catch(()=>toast("Impossible d'enregistrer : espace du navigateur plein ?"));return saving}
function loadLocal(){try{const a=JSON.parse(localStorage.getItem(LS)||"[]");return Array.isArray(a)?a:[]}catch(e){return[]}}
function saveLocal(){try{localStorage.setItem(LS,JSON.stringify(items))}catch(e){}}
function setStatus(t,warn){$("status").textContent=t;$("status").className="status"+(warn?" warn":"")}

let tombs={};
async function kvGet(k){const d=await IDB;if(!d)return null;return new Promise(res=>{const t=d.transaction("kv").objectStore("kv").get(k);t.onsuccess=()=>res(t.result??null);t.onerror=()=>res(null)})}
async function kvSet(k,v){const d=await IDB;if(!d)return;return new Promise(res=>{const t=d.transaction("kv","readwrite");t.objectStore("kv").put(v,k);t.oncomplete=res;t.onerror=res})}
async function put(it,quiet){it.upd=Date.now();const i=items.findIndex(x=>x.id===it.id);if(i>=0)items[i]=it;else items.push(it);if(!quiet){render();await saveAll();schedSync()}}
async function del(id){items=items.filter(x=>x.id!==id);tombs[id]=Date.now();render();await saveAll();await kvSet("tombs",tombs);schedSync()}
const newId=()=>"i"+Date.now().toString(36)+Math.random().toString(36).slice(2,8);

const val=it=>it.value!=null?it.value:it.price;
function comp(it){return it.box&&it.manual?"cib":(!it.box&&!it.manual?"loose":"part")}
function filtered(){
 const q=$("q").value.trim().toLowerCase(),k=$("fKind").value,p=$("fPlat").value,s=$("fState").value,c=$("fComp").value,so=$("sort").value;
 let a=items.filter(it=>(!k||it.kind===k)&&(!p||it.platform===p)&&(!s||it.state===s)&&(!c||comp(it)===c)&&
  (!q||(it.title+" "+it.platform+" "+it.notes+" "+it.region+" "+it.publisher+" "+it.genre+" "+it.serial+" "+it.version+" "+(it.year||"")).toLowerCase().includes(q)));
 const cmp={added:(x,y)=>y.added-x.added,title:(x,y)=>x.title.localeCompare(y.title,"fr"),plat:(x,y)=>x.platform.localeCompare(y.platform,"fr")||x.title.localeCompare(y.title,"fr"),
  date:(x,y)=>(y.date||"").localeCompare(x.date||""),price:(x,y)=>(y.price??-1)-(x.price??-1),value:(x,y)=>(val(y)??-1)-(val(x)??-1)}[so];
 return a.sort(cmp);
}
function card(it){
 const c=comp(it);
 return `<button type="button" class="it" data-id="${esc(it.id)}">
  ${it.cover?`<img class="cov" alt="" loading="lazy" src="${esc(it.cover)}" referrerpolicy="no-referrer">`:""}
  <span class="plat">${esc(it.platform)} · ${KIND[it.kind]}${it.year?" · "+it.year:""}</span>
  <h3>${esc(it.title)}</h3>
  <span class="meta"><span class="tag">${esc(it.state)}</span>${c==="cib"?'<span class="tag k">Complet</span>':`<span class="tag ${it.box?"y":""}">${it.box?"Boîte ✓":"Sans boîte"}</span><span class="tag ${it.manual?"y":""}">${it.manual?"Notice ✓":"Sans notice"}</span>`}${it.region?`<span class="tag">${esc(it.region)}</span>`:""}${it.version?`<span class="tag">Rév. ${esc(it.version)}</span>`:""}</span>
  ${it.serial?`<span class="meta">N° ${esc(it.serial)}</span>`:""}
  ${it.publisher||it.genre?`<span class="meta">${esc([it.publisher,it.genre].filter(Boolean).join(" · "))}</span>`:""}
  <span class="meta">${it.date?"Acheté le "+fmtDate(it.date):"Date inconnue"}</span>
  <span class="price">${it.value!=null?eur(it.value)+" <small>valeur estimée</small>":it.price!=null?eur(it.price)+" <small>prix d'achat</small>":"Pas de valeur"}</span>
 </button>`;
}
function bars(rows,cls,fmt){
 const max=Math.max(...rows.map(r=>r[1]),1);
 return `<div class="bars">${rows.map(([l,v])=>`<div class="bar ${cls||""}"><span title="${esc(l)}">${esc(l)}</span><i style="width:${Math.max(2,v/max*100)}%"></i><em>${fmt?fmt(v):v}</em></div>`).join("")}</div>`;
}
function group(arr,key,val){const m=new Map();for(const it of arr){const k=key(it);m.set(k,(m.get(k)||0)+(val?val(it):1))}return[...m]}
function render(){
 const games=items.filter(i=>i.kind==="jeu"),cons=items.filter(i=>i.kind==="console"),acc=items.filter(i=>i.kind==="accessoire");
 const estim=items.reduce((s,i)=>s+(val(i)||0),0),spent=items.reduce((s,i)=>s+(i.price||0),0),noVal=items.filter(i=>i.value==null).length;
 const cib=games.length?Math.round(games.filter(g=>g.box&&g.manual).length/games.length*100):0;
 $("kpis").innerHTML=[[games.length,"jeux"],[cons.length,"consoles"],[acc.length,"accessoires"],[eur(estim),"valeur estimée"]].map(([v,l])=>`<div class="kpi"><b>${v}</b><span>${l}</span></div>`).join("");
 const plats=[...new Set(items.map(i=>i.platform))].sort((a,b)=>a.localeCompare(b,"fr"));
 const cur=$("fPlat").value;
 $("fPlat").innerHTML='<option value="">Toutes les plateformes</option>'+plats.map(p=>`<option ${p===cur?"selected":""}>${esc(p)}</option>`).join("");
 const f=filtered();
 $("count").textContent=items.length?(f.length===items.length?`${items.length} objet${items.length>1?"s":""}`:`${f.length} sur ${items.length} objets`):"";
 if(!items.length){
  $("list").innerHTML=`<div class="empty"><h2>Votre étagère est vide</h2><p>Ajoutez votre première console ou votre premier jeu : plateforme, état, boîte, notice, date et prix d'achat.</p><button type="button" class="pri" data-add>+ Ajouter un objet</button></div>`;
  $("statsSec").hidden=true;return;
 }
 $("statsSec").hidden=false;
 $("list").innerHTML=f.length?`<div class="grid">${f.map(card).join("")}</div>`:`<div class="empty"><p>Aucun résultat pour ces filtres.</p><button type="button" data-reset>Effacer les filtres</button></div>`;
 const byPlat=group(items,i=>i.platform).sort((a,b)=>b[1]-a[1]).slice(0,12);
 const valPlat=group(items.filter(i=>val(i)),i=>i.platform,val).sort((a,b)=>b[1]-a[1]).slice(0,8);
 const byState=STATES.map(s=>[s,items.filter(i=>i.state===s).length]).filter(r=>r[1]);
 const byYear=group(items.filter(i=>i.date&&i.price),i=>i.date.slice(0,4),i=>i.price).sort((a,b)=>a[0].localeCompare(b[0]));
 const priced=items.filter(i=>val(i)!=null);
 const top=[...priced].sort((a,b)=>val(b)-val(a))[0];
 $("stats").innerHTML=`
  <div><h3>Objets par plateforme</h3><p class="note">Les ${byPlat.length} plateformes les plus fournies</p>${bars(byPlat)}</div>
  <div><h3>Valeur estimée par plateforme</h3><p class="note">${noVal?`${noVal} objet${noVal>1?"s":""} sans cote : leur prix d'achat est utilisé.`:"Toutes les cotes sont renseignées."}</p>${valPlat.length?bars(valPlat,"r",eur):'<p class="note">Aucune valeur renseignée.</p>'}
   ${spent?`<p class="note">Total payé : <b>${eur(spent)}</b>. ${estim>=spent?"Plus-value":"Moins-value"} estimée : <b>${eur(Math.abs(estim-spent))}</b>.</p>`:""}</div>
  <div><h3>Jeux complets</h3><p class="big">${cib} %</p><p class="note">des jeux ont boîte et notice (${games.filter(g=>g.box&&g.manual).length} sur ${games.length}).</p>
   ${priced.length?`<p class="note">Valeur moyenne : <b>${eur(priced.reduce((s,i)=>s+val(i),0)/priced.length)}</b>. Objet le plus précieux : <b>${esc(top.title)}</b> (${eur(val(top))}).</p>`:""}</div>
  <div><h3>État</h3>${bars(byState)}</div>
  ${byYear.length?`<div><h3>Dépenses par année</h3>${bars(byYear,"r",eur)}</div>`:""}`;
}

function openDlg(it){
 editing=it||null;
 $("dlgTitle").textContent=it?"Modifier":"Ajouter";
 $("delBtn").style.visibility=it?"visible":"hidden";
 const d=it||{kind:$("fKind").value||"jeu",platform:$("fPlat").value,title:"",state:"Bon",region:"",box:false,manual:false,date:today(),price:null,notes:"",cover:"",year:null,publisher:"",genre:""};
 $("kind").value=d.kind;$("plat").value=d.platform;$("title").value=d.title;$("state").value=d.state;$("region").value=d.region;
 $("box").checked=d.box;$("manual").checked=d.manual;$("date").value=d.date;$("price").value=d.price??"";$("notes").value=d.notes;$("serial").value=d.serial||"";$("version").value=d.version||"";$("value").value=d.value??"";links();$("year").value=d.year??"";$("publisher").value=d.publisher||"";$("genre").value=d.genre||"";
 clearSug();cover=d.cover||"";showCov();$("covMsg").textContent="";
 $("dlg").showModal();$("title").focus();
}
function toast(msg,canUndo){
 $("toastMsg").textContent=msg;$("undo").hidden=!canUndo;$("toast").classList.add("on");
 clearTimeout(toastT);toastT=setTimeout(()=>$("toast").classList.remove("on"),6000);
}
async function guard(p){try{await p}catch(e){toast(e&&e.code==="quota_exceeded"?"Stockage plein : supprimez des objets.":"Échec de l'enregistrement, réessayez.")}}

$("frm").addEventListener("submit",e=>{
 e.preventDefault();
 const o=clean({kind:$("kind").value,platform:$("plat").value.trim(),title:$("title").value.trim(),state:$("state").value,region:$("region").value,
  box:$("box").checked,manual:$("manual").checked,date:$("date").value,price:$("price").value,serial:$("serial").value.trim(),version:$("version").value.trim(),value:$("value").value,notes:$("notes").value.trim(),cover,year:$("year").value,publisher:$("publisher").value.trim(),genre:$("genre").value.trim(),added:editing?editing.added:Date.now()});
 if(!o.title||!o.platform)return;
 o.id=editing?editing.id:newId();
 $("dlg").close();guard(put(o));toast(editing?"Modifié.":"Ajouté : "+o.title,false);
});
$("cancel").onclick=()=>$("dlg").close();
$("delBtn").onclick=()=>{if(!editing)return;lastDeleted=editing;$("dlg").close();guard(del(editing.id));toast("Supprimé : "+lastDeleted.title,true)};
$("undo").onclick=()=>{if(lastDeleted){guard(put(lastDeleted));lastDeleted=null;$("toast").classList.remove("on")}};
$("addBtn").onclick=()=>openDlg();
document.addEventListener("click",e=>{
 const c=e.target.closest(".it");if(c){const it=items.find(x=>x.id===c.dataset.id);if(it)openDlg(it)}
 if(e.target.closest("[data-add]"))openDlg();
 if(e.target.closest("[data-reset]")){$("q").value="";["fKind","fPlat","fState","fComp"].forEach(i=>$(i).value="");render()}
});
["q","fKind","fPlat","fState","fComp","sort"].forEach(i=>$(i).addEventListener("input",render));

function exportable(){return items.map(({id,...r})=>r)}
async function copy(text,msg){try{await navigator.clipboard.writeText(text);$("ioMsg").textContent=msg}catch(e){$("ioMsg").textContent="Copie refusée par le navigateur."}}
$("copyJson").onclick=()=>{const b=new Blob([JSON.stringify(exportable(),null,1)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(b);a.download="collection-retro-"+today()+".json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);$("ioMsg").textContent=`Sauvegarde de ${items.length} objets téléchargée.`};
$("copyCsv").onclick=()=>{
 const h=["Type","Titre","Plateforme","État","Région","Boîte","Notice","Date d'achat","Prix","Valeur estimée","Numéro de série","Révision","Année","Éditeur","Genre","Notes"];
 const q=v=>{v=String(v??"");return /[";\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
 const rows=items.map(i=>[KIND[i.kind],i.title,i.platform,i.state,i.region,i.box?"oui":"non",i.manual?"oui":"non",i.date,i.price!=null?String(i.price).replace(".",","):"",i.value!=null?String(i.value).replace(".",","):"",i.serial,i.version,i.year||"",i.publisher,i.genre,i.notes].map(q).join(";"));
 copy([h.join(";"),...rows].join("\n"),"Tableau copié : collez-le dans un tableur.");
};
$("imp").onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{const a=JSON.parse(await f.text());if(!Array.isArray(a))throw 0;
  let n=0;for(const r of a){const o=clean(r);if(!o.title||!o.platform)continue;o.id=newId();await put(o,true);n++}render();await saveAll();schedSync();
  $("ioMsg").textContent=`${n} objets importés.`;
 }catch(err){$("ioMsg").textContent="Fichier non reconnu : il faut un export JSON de cette page."}
 e.target.value="";
};

// ---- Recherche Wikipédia / Wikidata ----
const ALIAS={"supernintendoentertainmentsystem":"Super Nintendo","supernintendo":"Super Nintendo","superfamicom":"Super Nintendo","snes":"Super Nintendo",
"nintendoentertainmentsystem":"NES","famicom":"NES","nes":"NES","nintendo64":"Nintendo 64","nintendogamecube":"GameCube","gamecube":"GameCube","wii":"Wii","wiiu":"Wii U",
"gameboy":"Game Boy","gameboycolor":"Game Boy Color","gameboyadvance":"Game Boy Advance","nintendods":"Nintendo DS","nintendodsi":"Nintendo DS","nintendo3ds":"Nintendo 3DS","new nintendo3ds":"Nintendo 3DS","virtualboy":"Virtual Boy","gamewatch":"Game & Watch","gameandwatch":"Game & Watch",
"mastersystem":"Master System","segamastersystem":"Master System","segagenesis":"Mega Drive","genesis":"Mega Drive","megadrive":"Mega Drive","segamegadrive":"Mega Drive","segacd":"Mega-CD","megacd":"Mega-CD","32x":"32X","sega32x":"32X",
"segasaturn":"Saturn","saturn":"Saturn","dreamcast":"Dreamcast","segadreamcast":"Dreamcast","gamegear":"Game Gear","segagamegear":"Game Gear","sg1000":"Sega SG-1000",
"playstation":"PlayStation","playstation1":"PlayStation","playstation2":"PlayStation 2","playstation3":"PlayStation 3","playstation4":"PlayStation 4","playstationportable":"PSP","psp":"PSP","playstationvita":"PS Vita",
"xbox":"Xbox","xbox360":"Xbox 360","xboxone":"Xbox One","turbografx16":"PC Engine","pcengine":"PC Engine","turbografxcd":"PC Engine CD","pcenginecd":"PC Engine CD","cdromsystem":"PC Engine CD",
"neogeo":"Neo Geo AES","neogeoaes":"Neo Geo AES","neogeocd":"Neo Geo CD","neogeopocket":"Neo Geo Pocket","neogeopocketcolor":"Neo Geo Pocket","3dointeractivemultiplayer":"3DO","3do":"3DO","cdi":"Philips CD-i","philipscdi":"Philips CD-i",
"wonderswan":"WonderSwan","wonderswancolor":"WonderSwan","atari2600":"Atari 2600","atari7800":"Atari 7800","atarijaguar":"Atari Jaguar","atarilynx":"Atari Lynx","colecovision":"Colecovision","intellivision":"Intellivision","vectrex":"Vectrex",
"amstradcpc":"Amstrad CPC","commodore64":"Commodore 64","amiga":"Amiga","amiga500":"Amiga","amigacd32":"Amiga","msx":"MSX","msx2":"MSX","zxspectrum":"ZX Spectrum","magnavoxodyssey":"Magnavox Odyssey"};
const norm=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g,"");
const platName=l=>ALIAS[norm(l)]||null;
let ctl=null,deb=0,sugs=[],cover="";
async function getJSON(url,signal){const r=await fetch(url,{signal});if(!r.ok)throw new Error("http "+r.status);return r.json()}
const qs=o=>Object.entries(o).map(([k,v])=>k+"="+encodeURIComponent(v)).join("&");
const firstId=(cl,p)=>{const c=cl&&cl[p];if(!c)return[];return c.map(x=>x.mainsnak&&x.mainsnak.datavalue&&x.mainsnak.datavalue.value&&x.mainsnak.datavalue.value.id).filter(Boolean)};
const firstYear=(cl,p)=>{const c=(cl&&cl[p])||[];const ys=c.map(x=>{const t=x.mainsnak&&x.mainsnak.datavalue&&x.mainsnak.datavalue.value&&x.mainsnak.datavalue.value.time;return t?+t.slice(1,5):null}).filter(Boolean);return ys.length?Math.min(...ys):null};
const kindOf=d=>/console|handheld|game system/i.test(d||"")&&!/video game$/i.test(d||"")?"console":/accessory|peripheral|controller|light gun|add-on/i.test(d||"")?"accessoire":"jeu";
async function wikiSearch(q,kind,signal){
 const one=t=>getJSON("https://en.wikipedia.org/w/api.php?"+qs({action:"query",format:"json",origin:"*",generator:"search",gsrsearch:t,gsrlimit:8,prop:"pageimages|description|pageprops",piprop:"thumbnail",pithumbsize:500,pilicense:"any",ppprop:"wikibase_item"}),signal).then(w=>Object.values((w.query&&w.query.pages)||{}).sort((a,b)=>a.index-b.index));
 const ok=p=>/video game|console|handheld|game system|controller|peripheral|accessory|light gun|add-on|game$/i.test(p.description||"");
 const [g,c]=await Promise.all([one(q+" video game"),one(q+" video game console")]);
 const gs=g.filter(ok),cs=c.filter(ok).filter(p=>kindOf(p.description)!=="jeu");
 const order=kind==="jeu"?[gs,cs]:[cs,gs];const seen=new Set();let pages=[];
 for(let i=0;i<8;i++)for(const l of order)if(l[i]&&!seen.has(l[i].title)){seen.add(l[i].title);pages.push(l[i])}
 pages=pages.slice(0,7);
 const qids=pages.map(p=>p.pageprops&&p.pageprops.wikibase_item).filter(Boolean);
 if(!qids.length)return[];
 const e=await getJSON("https://www.wikidata.org/w/api.php?"+qs({action:"wbgetentities",format:"json",origin:"*",ids:qids.join("|"),props:"claims|labels",languages:"fr|en"}),signal);
 const ents=e.entities||{};const need=new Set();
 for(const id of qids){const cl=(ents[id]||{}).claims||{};["P400","P123","P178","P176","P136"].forEach(p=>firstId(cl,p).slice(0,8).forEach(x=>need.add(x)))}
 const labels={};const ids=[...need];
 for(let i=0;i<ids.length;i+=50){const l=await getJSON("https://www.wikidata.org/w/api.php?"+qs({action:"wbgetentities",format:"json",origin:"*",ids:ids.slice(i,i+50).join("|"),props:"labels",languages:"fr|en"}),signal);
  for(const [k,v] of Object.entries(l.entities||{}))labels[k]={fr:v.labels&&v.labels.fr&&v.labels.fr.value,en:v.labels&&v.labels.en&&v.labels.en.value}}
 const lab=id=>labels[id]?(labels[id].fr||labels[id].en):"";
 const out=[];
 for(const p of pages){
  const id=p.pageprops&&p.pageprops.wikibase_item;const ent=ents[id]||{};const cl=ent.claims||{};
  const title=(ent.labels&&(ent.labels.fr||ent.labels.en)&&(ent.labels.fr||ent.labels.en).value)||p.title.replace(/\s*\(.*\)$/,"");
  const year=firstYear(cl,"P577")||firstYear(cl,"P571");
  const pub=lab(firstId(cl,"P123")[0])||lab(firstId(cl,"P176")[0])||lab(firstId(cl,"P178")[0]);
  const genre=lab(firstId(cl,"P136")[0]);
  const coverUrl=p.thumbnail&&p.thumbnail.source||"";
  let plats=firstId(cl,"P400").map(x=>platName(labels[x]&&labels[x].en)||platName(labels[x]&&labels[x].fr)).filter(Boolean);
  plats=[...new Set(plats)];
  const k=kindOf(p.description);
  const base={title,year,publisher:pub,genre:k==="jeu"?genre:"",cover:okCover(coverUrl)?coverUrl:"",kind:k,desc:p.description||""};
  if(k==="jeu"&&plats.length)plats.slice(0,4).forEach(pl=>out.push({...base,platform:pl}));
  else if(k==="console"){const pn=platName(title)||platName(p.title)||title;out.push({...base,title:pn,platform:pn})}
  else out.push({...base,platform:plats[0]||""});
 }
 return out.slice(0,10);
}
function showCov(){$("covPrev").innerHTML=cover?`<img class="cov" alt="Jaquette" src="${esc(cover)}" referrerpolicy="no-referrer">`:'<div class="cov ph">Pas de jaquette</div>';$("covDel").hidden=!cover}
function clearSug(){clearTimeout(deb);ctl&&ctl.abort();ctl=null;$("sug").innerHTML="";$("sugMsg").textContent=editing?"":"Tapez un nom : la fiche et la jaquette se remplissent depuis Wikipédia.";}
async function lookup(){
 const q=$("title").value.trim();if(q.length<3)return;
 ctl&&ctl.abort();ctl=new AbortController();const mine=ctl;
 $("sugMsg").textContent="Recherche sur Wikipédia…";$("sug").innerHTML="";
 try{
  const a=await wikiSearch(q,$("kind").value,mine.signal);if(mine!==ctl)return;
  const pl=$("plat").value.trim();
  sugs=pl?[...a.filter(x=>x.platform===pl),...a.filter(x=>x.platform!==pl)]:a;
  $("sugMsg").textContent=sugs.length?"Choisissez la bonne fiche (infos Wikipédia, à vérifier) :":"Rien trouvé sur Wikipédia. Essayez le titre anglais, ou remplissez la fiche à la main.";
  $("sug").innerHTML=sugs.map((x,i)=>`<button type="button" class="sg" data-sg="${i}">${x.cover?`<img alt="" src="${esc(x.cover)}" referrerpolicy="no-referrer">`:'<span class="nop"></span>'}<b>${esc(x.title)}</b><span>${esc([KIND[x.kind],x.platform!==x.title?x.platform:"",x.year,x.publisher,x.genre].filter(Boolean).join(" · "))}</span></button>`).join("");
 }catch(e){if(e&&e.name==="AbortError")return;$("sugMsg").textContent="La recherche a échoué (connexion ?). Réessayez avec le bouton Rechercher.";}
}
function links(){const q=[$("title").value.trim(),$("plat").value.trim()].filter(Boolean).join(" ");
 $("lnkPc").href="https://www.pricecharting.com/search-products?type=prices&q="+encodeURIComponent(q);
 $("lnkEb").href="https://www.ebay.fr/sch/i.html?LH_Sold=1&LH_Complete=1&_nkw="+encodeURIComponent(q);}
["title","plat"].forEach(i=>$(i).addEventListener("input",links));
$("title").addEventListener("input",()=>{clearTimeout(deb);if(!editing)deb=setTimeout(lookup,700)});
$("title").addEventListener("keydown",e=>{if(e.key==="Enter"&&!$("sug").children.length){e.preventDefault();clearTimeout(deb);lookup()}});
$("findBtn").onclick=()=>{clearTimeout(deb);lookup()};
$("sug").addEventListener("click",e=>{
 const b=e.target.closest("[data-sg]");if(!b)return;const x=sugs[+b.dataset.sg];
 $("title").value=String(x.title).slice(0,200);if(KIND[x.kind])$("kind").value=x.kind;if(x.platform)$("plat").value=String(x.platform).slice(0,80);
 if(x.year)$("year").value=x.year;$("publisher").value=String(x.publisher||"").slice(0,80);$("genre").value=String(x.genre||"").slice(0,60);
 if(x.cover){cover=x.cover;showCov()}
 links();$("sug").innerHTML="";$("sugMsg").textContent="Fiche remplie. Complétez l'état, la boîte, la notice et le prix.";$("state").focus();
});
function shrink(file){return new Promise((res,rej)=>{const u=URL.createObjectURL(file),im=new Image();im.onload=()=>{const k=Math.min(1,500/Math.max(im.width,im.height));const c=document.createElement("canvas");c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext("2d").drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);res(c.toDataURL("image/jpeg",.8))};im.onerror=()=>{URL.revokeObjectURL(u);rej()};im.src=u})}
$("covFile").onchange=async e=>{const f=e.target.files[0];e.target.value="";if(!f)return;try{cover=await shrink(f);showCov();$("covMsg").textContent="Photo ajoutée."}catch(err){$("covMsg").textContent="Image illisible."}};
$("covDel").onclick=()=>{cover="";showCov();$("covMsg").textContent="Jaquette retirée de la fiche."};
document.addEventListener("error",e=>{const t=e.target;if(t&&t.tagName==="IMG"&&t.classList.contains("cov"))t.style.display="none"},true);

// ---- Scan de code-barres ----
let scanner=null,libP=null;
function loadLib(){return libP||(libP=new Promise((res,rej)=>{const sc=document.createElement("script");sc.src="vendor/html5-qrcode.min.js";sc.onload=res;sc.onerror=()=>{libP=null;rej()};document.head.append(sc)}))}
async function stopScan(){if(scanner){try{await scanner.stop()}catch(e){}try{scanner.clear()}catch(e){}scanner=null}}
function showCode(code){
 code=String(code).replace(/\D/g,"");if(code.length<6){$("scanMsg").textContent="Code trop court.";return}
 $("scanCode").textContent=code;$("scanRes").hidden=false;$("scanAgain").hidden=false;$("scanMsg").textContent="";
 $("scanPc").href="https://www.pricecharting.com/search-products?type=prices&q="+code;
 $("scanEb").href="https://www.ebay.fr/sch/i.html?LH_Sold=1&LH_Complete=1&_nkw="+code;
}
async function startScan(){
 $("scanRes").hidden=true;$("scanAgain").hidden=true;$("scanMsg").textContent="Ouverture de la caméra…";
 try{
  await loadLib();const F=Html5QrcodeSupportedFormats;
  scanner=new Html5Qrcode("reader",{formatsToSupport:[F.EAN_13,F.EAN_8,F.UPC_A,F.UPC_E],experimentalFeatures:{useBarCodeDetectorIfSupported:true},verbose:false});
  const w=Math.min(300,$("reader").clientWidth-40);
  await scanner.start({facingMode:"environment"},{fps:10,qrbox:{width:w,height:Math.round(w*.45)}},async txt=>{if(navigator.vibrate)navigator.vibrate(80);await stopScan();showCode(txt)},()=>{});
  $("scanMsg").textContent="Visez le code-barres.";
 }catch(e){await stopScan();$("scanMsg").textContent="Caméra indisponible (autorisation refusée ou pas de caméra). Tapez le code ci-dessous.";}
}
function fCount(){const n=["fKind","fPlat","fState","fComp"].filter(i=>$(i).value).length;$("fToggle").textContent=n?`Filtres (${n})`:"Filtres"}
$("fToggle").onclick=()=>{const f=$("filters");f.hidden=!f.hidden;$("fToggle").setAttribute("aria-expanded",String(!f.hidden));$("fToggle").classList.toggle("on",!f.hidden)};
["fKind","fPlat","fState","fComp"].forEach(i=>$(i).addEventListener("input",fCount));
document.addEventListener("click",e=>{if(e.target.closest("[data-reset]"))fCount()});
$("scanBtn").onclick=()=>{$("ean").value="";$("scanDlg").showModal();startScan()};
$("scanAgain").onclick=startScan;
$("scanClose").onclick=async()=>{await stopScan();$("scanDlg").close()};
$("scanDlg").addEventListener("close",stopScan);
$("eanForm").addEventListener("submit",async e=>{e.preventDefault();await stopScan();showCode($("ean").value)});

// ---- Synchronisation GitHub ----
const SK="retrocollection.sync";let sync=null,syncT=0,syncing=null,syncAgain=false;
try{sync=JSON.parse(localStorage.getItem(SK)||"null")}catch(e){}
const b64e=s=>{const u=new TextEncoder().encode(s);let b="";for(let i=0;i<u.length;i+=0x8000)b+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(b)};
const b64d=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,"")),c=>c.charCodeAt(0)));
function sStat(t,warn){$("syncStatus").textContent=t;$("syncStatus").className="status"+(warn?" warn":"")}
async function gh(path,opt={},accept){const r=await fetch("https://api.github.com/repos/"+sync.repo+"/contents/"+path,{...opt,cache:"no-store",headers:{Authorization:"Bearer "+sync.token,Accept:accept||"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28",...(opt.body?{"Content-Type":"application/json"}:{})}});return r}
async function pull(){
 const r=await gh("collection.json");
 if(r.status===404)return{sha:null,data:{items:[],deleted:{}}};
 if(r.status===401||r.status===403)throw new Error("auth");
 if(!r.ok)throw new Error("http "+r.status);
 const j=await r.json();let txt=j.content?b64d(j.content):"";
 if(!txt){const r2=await gh("collection.json",{},"application/vnd.github.raw+json");if(!r2.ok)throw new Error("http "+r2.status);txt=await r2.text()}
 let data;try{data=JSON.parse(txt)}catch(e){data={items:[],deleted:{}}}
 return{sha:j.sha,data:{items:Array.isArray(data.items)?data.items:[],deleted:data.deleted&&typeof data.deleted==="object"?data.deleted:{}}};
}
function merge(remote){
 const del={...remote.deleted};for(const[k,v]of Object.entries(tombs))if(!(del[k]>=v))del[k]=v;
 const m=new Map();
 for(const x of [...remote.items,...items]){if(!x||!x.id)continue;const o={...clean(x),id:String(x.id).slice(0,40)};const c=m.get(o.id);if(!c||o.upd>c.upd)m.set(o.id,o)}
 const out=[...m.values()].filter(o=>!(del[o.id]>=o.upd));
 const cutoff=Date.now()-180*864e5;for(const k of Object.keys(del))if(del[k]<cutoff)delete del[k];
 return{items:out,deleted:del};
}
const sig=d=>JSON.stringify([d.items.map(i=>i.id+":"+i.upd).sort(),Object.keys(d.deleted).sort()]);
async function doSync(){
 if(!sync)return;
 if(syncing){syncAgain=true;return syncing}
 syncing=(async()=>{
  sStat("Synchronisation…");
  try{
   for(let tries=0;tries<3;tries++){
    const r=await pull();const m=merge(r.data);
    const changedLocal=sig(m)!==sig({items,deleted:tombs});
    items=m.items;tombs=m.deleted;if(changedLocal){render();await saveAll();await kvSet("tombs",tombs)}
    if(r.sha&&sig(m)===sig(r.data))break;
    const body={message:"Mise à jour de la collection",content:b64e(JSON.stringify({version:1,updated:new Date().toISOString(),items:m.items,deleted:m.deleted})),...(r.sha?{sha:r.sha}:{})};
    const w=await gh("collection.json",{method:"PUT",body:JSON.stringify(body)});
    if(w.ok)break;
    if(w.status===409||w.status===422)continue;
    if(w.status===401||w.status===403||w.status===404)throw new Error("auth");
    throw new Error("http "+w.status);
   }
   sStat(`Synchronisé à ${new Date().toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"})} avec ${sync.repo} (${items.length} objets).`);
  }catch(e){
   sStat(e.message==="auth"?"Synchronisation refusée : vérifiez le nom du dépôt et la clé (droit « Contents : Read and write » sur ce dépôt).":navigator.onLine===false?"Hors ligne : les modifications seront envoyées au retour de la connexion.":"La synchronisation a échoué, nouvel essai à la prochaine modification.",true);
  }
 })();
 await syncing;syncing=null;
 if(syncAgain){syncAgain=false;return doSync()}
}
function schedSync(){if(!sync)return;clearTimeout(syncT);syncT=setTimeout(doSync,1200)}
$("syncSave").onclick=()=>{
 const repo=$("syncRepo").value.trim().replace(/^https:\/\/github\.com\//,"").replace(/\/$/,""),token=$("syncToken").value.trim();
 if(!/^[\w.-]+\/[\w.-]+$/.test(repo)){sStat("Indiquez le dépôt sous la forme compte/dépôt.",true);return}
 if(token.length<20){sStat("Collez la clé d'accès GitHub.",true);return}
 sync={repo,token};try{localStorage.setItem(SK,JSON.stringify(sync))}catch(e){}
 $("syncToken").value="";$("syncBox").open=false;doSync();
};
$("syncNow").onclick=()=>{if(sync)doSync();else sStat("Configurez d'abord la synchronisation.",true)};
$("syncOff").onclick=()=>{sync=null;try{localStorage.removeItem(SK)}catch(e){}sStat("Synchronisation désactivée sur cet appareil. La collection reste enregistrée ici.")};
window.addEventListener("online",schedSync);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")schedSync()});
if(sync)$("syncRepo").value=sync.repo;

(async()=>{
 tombs=(await kvGet("tombs"))||{};
 let a=await idbGet();
 if(!a){a=loadLocal();if(a.length){items=a.map(x=>({...clean(x),id:x.id||newId()}));await saveAll();try{localStorage.removeItem(LS)}catch(e){}}}
 else items=a.map(x=>({...clean(x),id:x.id||newId()}));
 render();
 if(sync)doSync();
})();
render();
}
