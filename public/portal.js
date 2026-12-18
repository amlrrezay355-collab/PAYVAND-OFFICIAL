(function(){
"use strict";
const $p=id=>document.getElementById(id);
let portalUser=null,portalPage="home",portalClasses=[],activeGroupId=null,activeQuizId=null,quizDraft=[],lastQuizFocusEvent=0,homeSlideTimer=null,homeProgressTimer=null,activeClassroom=null,recordingActive=false;
function reportQuizFocus(eventType){const form=$p("quizAttemptForm");if(!form||!activeQuizId||Date.now()-lastQuizFocusEvent<1800)return;lastQuizFocusEvent=Date.now();request("quizzes/"+activeQuizId+"/events","POST",{event:eventType}).catch(()=>{});}
const labels={student:"دانش‌آموز",teacher:"معلم",admin:"مدیر",school_admin:"مدیر مدرسه",creator:"سازنده",owner:"سازنده",vip:"ویژه",representative:"نماینده"};
const nav=[
 ["home","home","خانه"],["messages","message","پیام‌رسان"],["virtualClass","video","کلاس مجازی"],["classMembers","users","عضویت دانش‌آموزان"],
 ["announcements","bell","اطلاعیه‌ها"],["dailyTasks","sun","تکلیف روزانه"],["quizzes","quiz","آزمون‌ها"],["timetable","calendar","برنامه هفتگی"],["studyPlanner","spark","برنامه‌ریز هوشمند"],["library","book","کتابخانه"],["profile","user","حساب کاربری"],["attendance","calendar","حضور و غیاب"],["support","message","پشتیبانی"],["creator","spark","پنل سازنده"],["admin","settings","مدیریت"]
];
const iconPaths={
 home:"<path d='m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'/><path d='M9 21v-6h6v6'/>",
 message:"<path d='M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z'/>",
 broadcast:"<path d='M4 10v4h3l5 4V6l-5 4H4z'/><path d='M16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12'/>",
 class:"<rect x='3' y='4' width='18' height='16' rx='2'/><path d='M7 8h10M7 12h10M7 16h6'/>",
 users:"<path d='M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2'/><circle cx='10' cy='7' r='4'/><path d='M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8'/>",
 bell:"<path d='M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9'/><path d='M10 21h4'/>",
 task:"<path d='m9 11 2 2 4-4'/><path d='M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9'/><path d='M16 3h5v5'/><path d='m21 3-9 9'/>",
 sun:"<circle cx='12' cy='12' r='4'/><path d='M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42'/>",
 quiz:"<path d='M9 11a3 3 0 1 1 5.2 2c-1.2 1.2-2.2 1.5-2.2 3'/><path d='M12 20h.01'/><circle cx='12' cy='12' r='10'/>",
 calendar:"<rect x='3' y='5' width='18' height='16' rx='2'/><path d='M16 3v4M8 3v4M3 10h18'/>",
 book:"<path d='M4 19.5A2.5 2.5 0 0 1 6.5 17H20'/><path d='M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z'/><path d='M8 7h8M8 11h8'/>",
 spark:"<path d='m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z'/><path d='m19 14 1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1L19 14z'/>",
 settings:"<circle cx='12' cy='12' r='3'/><path d='m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.6-1.4-2.4L7.3 15a8 8 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.6 1.4 2.4-1.4 1.1a8 8 0 0 1-.1 2z'/>"
};
const iconSvg=(name,size=22)=>"<svg class='pv-icon-art' width='"+size+"' height='"+size+"' viewBox='0 0 24 24' aria-hidden='true' focusable='false'><defs><linearGradient id='pv-icon-gradient' x1='2' y1='2' x2='22' y2='22' gradientUnits='userSpaceOnUse'><stop stop-color='currentColor'/><stop offset='1' stop-color='currentColor' stop-opacity='.68'/></linearGradient></defs><g fill='none' stroke='url(#pv-icon-gradient)' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'>"+(iconPaths[name]||iconPaths.spark)+"</g></svg>";
Object.assign(iconPaths,{"mic":"<rect x='9' y='2' width='6' height='12' rx='3'/><path d='M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8'/>","camera":"<rect x='3' y='6' width='13' height='12' rx='2'/><path d='m16 10 5-3v10l-5-3z'/>","screen":"<rect x='3' y='4' width='18' height='13' rx='2'/><path d='M8 21h8m-4-4v4m-3-9 3-3 3 3'/>","hand":"<path d='M8 12V5a2 2 0 0 1 4 0v6-8a2 2 0 0 1 4 0v9-6a2 2 0 0 1 4 0v9c0 5-3 8-8 8h-1c-3 0-5-2-7-5l-2-3a2 2 0 0 1 3-2l3 3'/>","chat":"<path d='M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a9 9 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3h.5a8.5 8.5 0 0 1 8 8z'/><path d='M8 10h8m-8 4h5'/>","board":"<rect x='3' y='3' width='18' height='14' rx='2'/><path d='M8 21h8m-4-4v4M7 8h10M7 12h6'/>","record":"<circle cx='12' cy='12' r='9'/><circle cx='12' cy='12' r='3' fill='currentColor' stroke='none'/>","participants":"<circle cx='9' cy='8' r='3'/><path d='M3 20v-1a6 6 0 0 1 12 0v1M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1'/>","end":"<path d='M4 15a13 13 0 0 1 16 0l-2 4-4-2v-2a5 5 0 0 0-4 0v2l-4 2z'/>","phoneOff":"<path d='M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1M5.2 14.8A19.8 19.8 0 0 1 2.1 6.2 2 2 0 0 1 4.1 4h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.7L7.2 12a16 16 0 0 0 4.8 4.8l1.8-1.8a2 2 0 0 1 1.7-.6l2.8.5M3 3l18 18'/>"});
Object.assign(iconPaths,{"clipboard":"<rect x='5' y='4' width='14' height='17' rx='2'/><path d='M9 4.5h6a1.5 1.5 0 0 0-3-1.5h0A1.5 1.5 0 0 0 9 4.5Z'/><path d='M8 11h8M8 15h8'/>","video":"<rect x='3' y='6' width='13' height='12' rx='2'/><path d='m16 10 5-3v10l-5-3z'/>","clock":"<circle cx='12' cy='12' r='9'/><path d='M12 7v5l3 2'/>","chart":"<path d='M3 3v18h18'/><rect x='7' y='12' width='3' height='6' rx='1'/><rect x='13' y='8' width='3' height='10' rx='1'/><rect x='19' y='5' width='2' height='13' rx='1'/>","user":"<circle cx='12' cy='8' r='4'/><path d='M4 21a8 8 0 0 1 16 0'/>","shield":"<path d='M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z'/><path d='m9 12 2 2 4-4'/>","search":"<circle cx='10.8' cy='10.8' r='6.8'/><path d='m16 16 5 5'/>","plus":"<path d='M12 5v14M5 12h14'/>","send":"<path d='m22 2-7 20-4-9-9-4Z'/><path d='M22 2 11 13'/>","edit":"<path d='M12 20h9'/><path d='M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z'/>","trash":"<path d='M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6'/><path d='M10 11v5m4-5v5'/>","download":"<path d='M12 3v12m-5-5 5 5 5-5'/><path d='M4 19v2h16v-2'/>","upload":"<path d='M12 16V4m-5 5 5-5 5 5'/><path d='M4 18v3h16v-3'/>","more":"<circle cx='5' cy='12' r='1'/><circle cx='12' cy='12' r='1'/><circle cx='19' cy='12' r='1'/>"});
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function classTeacherNames(c){const raw=String(c?.teacherNames||"");return (raw?raw.split("|||"):[c?.teacherName||""]).map(x=>String(x).trim()).filter(Boolean);}
function openTeacherNamesPopup(raw){
 const names=String(raw||"").split("|||").filter(Boolean),overlay=document.createElement("div");overlay.className="pv-manage-overlay";
 overlay.innerHTML='<section class="pv-manage-dialog" role="dialog" aria-modal="true"><header><div><b>دبیران این کلاس</b><small>'+names.length+' دبیر ثبت‌شده</small></div><button type="button" data-manage-close aria-label="بستن">×</button></header><input class="pv-manage-search" type="search" placeholder="جست‌وجوی نام دبیر..."><div class="pv-manage-results">'+(names.length?names.map(n=>'<div class="pv-manage-row"><b>'+esc(n)+'</b><span>دبیر کلاس</span></div>').join(""):'<p>دبیری تعیین نشده است.</p>')+'</div></section>';
 const host=$p("portalWorkspace")||document.body;host.append(overlay);const search=overlay.querySelector(".pv-manage-search");
 search.addEventListener("input",()=>{const q=search.value.trim().toLowerCase();overlay.querySelectorAll(".pv-manage-row").forEach(row=>row.hidden=!!q&&!row.textContent.toLowerCase().includes(q));});
 overlay.addEventListener("click",e=>{if(e.target===overlay||e.target.closest("[data-manage-close]"))overlay.remove();});search.focus();
}
function openClassManagePopup(id,title){
 const template=$p("manage-class-"+id);if(!template)return;const overlay=document.createElement("div");overlay.className="pv-manage-overlay";
 overlay.innerHTML='<section class="pv-manage-dialog pv-manage-dialog-wide" role="dialog" aria-modal="true"><header><div><b>'+esc(title||"مدیریت کلاس")+'</b><small>برای پیدا کردن افراد، نام یا شناسه را جست‌وجو کن.</small></div><button type="button" data-manage-close aria-label="بستن">×</button></header><input class="pv-manage-search" type="search" placeholder="جست‌وجوی نام، نام کاربری یا شناسه..."><div class="pv-manage-dialog-body">'+template.innerHTML+'</div></section>';
 const host=$p("portalWorkspace")||document.body;host.append(overlay);const search=overlay.querySelector(".pv-manage-search");
 search.addEventListener("input",()=>{const q=search.value.trim().toLowerCase();overlay.querySelectorAll(".pv-manage-row").forEach(row=>row.hidden=!!q&&!row.textContent.toLowerCase().includes(q));overlay.querySelectorAll("select option").forEach(option=>{option.hidden=!!q&&!!option.value&&!option.textContent.toLowerCase().includes(q);});});
 overlay.addEventListener("click",e=>{if(e.target===overlay||e.target.closest("[data-manage-close]"))overlay.remove();});search.focus();
}
function classTeacherButton(c){const names=classTeacherNames(c);return '<button type="button" class="btn secondary" data-show-teachers="'+esc(names.join("|||"))+'">'+(names.length?"مشاهده دبیران · "+names.length:"دبیر تعیین نشده")+'</button>';}
const manager=()=>["admin","school_admin","creator","owner"].includes(String(portalUser?.role||"").toLowerCase());
const teacher=()=>manager()||portalUser?.role==="teacher";
async function request(path,method="GET",body){
 const apiPath=path==="profile"?"/api/profile":"/api/platform/"+path;
 const res=await fetch(apiPath,{method,credentials:"same-origin",cache:"no-store",headers:body?{"Content-Type":"application/json"}:{},body:body?JSON.stringify(body):undefined});
 const data=await res.json().catch(()=>({message:"پاسخ سرور قابل خواندن نیست."}));
 if(!res.ok){const err=new Error((data.message||"درخواست انجام نشد.")+(data.diagnostic?" [کد: "+data.diagnostic+"]":""));err.data=data;throw err;}
 return data;
}
let bookdarPdfJsPromise=null;
const bookdarTextCache=new Map();
function normalizeBookdar(value){return String(value||'').normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[ۀة]/g,'ه').replace(/[\u064B-\u065F\u0670]/g,'').replace(/[ـ]/g,'').replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim().toLowerCase();}
async function loadBookdarPdfJs(){
 if(window.pdfjsLib)return window.pdfjsLib;
 if(!bookdarPdfJsPromise)bookdarPdfJsPromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';script.onload=()=>{if(!window.pdfjsLib){reject(new Error('ابزار خواندن PDF بارگذاری نشد.'));return;}window.pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';resolve(window.pdfjsLib)};script.onerror=()=>reject(new Error('بارگذاری ابزار PDF ناموفق بود؛ اتصال اینترنت را بررسی کن.'));document.head.append(script)});
 return bookdarPdfJsPromise;
}
async function extractBookdarPdf(item,pdfjs){
 const cached=bookdarTextCache.get(String(item.id));if(cached)return cached;
 const response=await fetch(item.url,{credentials:'same-origin',cache:'no-store'});if(!response.ok)throw new Error('دریافت PDF ناموفق بود.');
 const bytes=new Uint8Array(await response.arrayBuffer()),pdf=await pdfjs.getDocument({data:bytes}).promise,pages=[];
 for(let n=1;n<=pdf.numPages;n++){const page=await pdf.getPage(n),content=await page.getTextContent(),text=content.items.map(x=>x.str||'').join(' ').replace(/\s+/g,' ').trim();if(text)pages.push({page:n,text,normalized:normalizeBookdar(text)});}
 const result={id:item.id,title:item.title,pages};bookdarTextCache.set(String(item.id),result);return result;
}
async function runBookdarSearch(){
 const input=$p('bookdarQuery'),status=$p('bookdarStatus'),results=$p('bookdarResults'),button=$p('bookdarSearchBtn'),query=normalizeBookdar(input?.value||'');
 if(!query){status.textContent='موضوع یا عبارت موردنظرت را بنویس.';return;}button.disabled=true;results.innerHTML='';status.textContent='در حال بررسی متن PDFهای کتابخانه…';
 try{const d=await request('library'),items=(d.items||[]).filter(x=>/^\/api\/platform\/media\/\d+\/download(?:$|\?)/.test(String(x.url||'')));
 if(!items.length){status.textContent='هنوز PDF قابل جست‌وجویی در کتابخانه ثبت نشده است. PDFها را بارگذاری کن.';return;}
 const pdfjs=await loadBookdarPdfJs(),tokens=query.split(' ').filter(x=>x.length>1),matches=[],errors=[];
 for(const item of items){try{const doc=await extractBookdarPdf(item,pdfjs);for(const p of doc.pages){const at=p.normalized.indexOf(query),score=at>=0?100:tokens.reduce((sum,t)=>sum+(p.normalized.includes(t)?1:0),0);if(score>0){const pos=at>=0?at:Math.max(0,p.normalized.indexOf(tokens.find(t=>p.normalized.includes(t))||'')),start=Math.max(0,pos-150);matches.push({title:doc.title,page:p.page,score,snippet:p.text.slice(start,start+380)});}}}catch(error){errors.push(item.title);}}
 matches.sort((a,b)=>b.score-a.score);
 if(matches.length){status.textContent=matches.length+' بخش مرتبط در '+items.length+' PDF بررسی‌شده پیدا شد.';results.innerHTML=matches.slice(0,30).map(m=>'<article class="portal-card"><div class="portal-inline" style="justify-content:space-between"><b>'+esc(m.title)+'</b><span class="portal-chip">صفحه '+m.page+'</span></div><p>'+esc(m.snippet)+'…</p></article>').join('');}
 else status.textContent='عبارت موردنظر در متن PDFها پیدا نشد. شاید PDF اسکن‌شده و فاقد متن باشد.';
 if(errors.length)status.textContent+=' بعضی فایل‌ها خوانده نشدند: '+errors.join('، ');
 }catch(error){status.textContent=error.message||'جست‌وجو انجام نشد.';}finally{button.disabled=false;}
}
function shell(){
 if($p("portalLayout"))return;
 const dash=$p("dashboard"),head=dash.querySelector(".dash-head"),messenger=dash.querySelector(".messenger");
 const layout=document.createElement("div");layout.id="portalLayout";
 try{if(localStorage.getItem("payvand-nav-collapsed")==="1")layout.classList.add("nav-collapsed")}catch{}
 const navEl=document.createElement("aside");navEl.id="portalNav";
 const work=document.createElement("section");work.id="portalWorkspace";
 layout.append(navEl,work);head.insertAdjacentElement("afterend",layout);
 const messagePage=document.createElement("div");messagePage.id="portalMessages";messagePage.append(messenger);
 work.append(messagePage);
 const mobileStyle=document.createElement("style");
 mobileStyle.id="payvandResponsiveStyle";
 mobileStyle.textContent=`
 #portalLayout{display:grid;grid-template-columns:230px minmax(0,1fr);gap:18px;max-width:1440px;margin:18px auto;padding:0 18px;align-items:start}
 #portalNav{position:sticky;top:14px;display:flex;flex-direction:column;gap:7px;padding:14px;background:var(--panel,#fff);border:1px solid var(--line,#e5e7eb);border-radius:18px;min-width:0}
 .portal-nav-title{font-weight:800;padding:8px 10px 14px}
 .portal-nav-btn{text-align:right;border:0;border-radius:12px;padding:12px 13px;background:transparent;color:inherit;display:flex;align-items:center;gap:10px;cursor:pointer}
 .portal-nav-btn.active{background:rgba(37,99,235,.11);color:#2563eb;font-weight:800}
 #portalWorkspace{min-width:0;width:100%}
 #portalPageContent{max-width:1100px;margin:0 auto}
 .portal-grade-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin:14px 0 24px}
 .portal-grade-card{background:var(--panel,#fff);border:1px solid var(--line,#e5e7eb);border-radius:18px;padding:18px;box-shadow:0 8px 24px rgba(15,23,42,.05)}
 .portal-grade-card h3{margin:0 0 8px}.portal-grade-card p{line-height:1.8}
 .portal-grade-card a{display:inline-flex;margin-top:8px;padding:10px 14px;border-radius:12px;background:#2563eb;color:#fff;text-decoration:none;font-weight:700}
 @media(max-width:850px){#portalLayout{grid-template-columns:1fr;gap:12px;padding:0 10px}#portalNav{position:static;flex-direction:row;overflow-x:auto;white-space:nowrap;scrollbar-width:thin;padding:8px}#portalNav .portal-nav-title{display:none}.portal-nav-btn{flex:0 0 auto;padding:10px 12px}#portalWorkspace{width:100%}.portal-grade-grid{grid-template-columns:1fr}}
 @media(max-width:600px){#portalLayout{margin:8px auto;padding:0 7px}.portal-page-head h1{font-size:22px}.portal-form{grid-template-columns:1fr!important}.portal-form .wide{grid-column:1!important}.portal-card{padding:14px!important;border-radius:15px!important}.portal-inline{flex-wrap:wrap}.portal-inline>*{max-width:100%;min-width:0}.portal-actions{flex-wrap:wrap}.portal-actions button{flex:1 1 auto}.messenger{height:calc(100dvh - 135px);min-height:420px;margin:8px auto;padding:0 7px;grid-template-columns:minmax(0,1fr)!important;gap:8px}.messenger.mobile-chat-open{grid-template-columns:minmax(0,1fr)!important}.chat-sidebar,.chat-main{border-radius:15px}.messages{padding:12px}.message-compose{gap:7px;padding:8px}.message-compose textarea{min-width:0}}
 `;
 document.head.append(mobileStyle);
}
function drawNav(){
 const navEl=$p("portalNav");
 const collapsed=$p("portalLayout")?.classList.contains("nav-collapsed")||false;
 navEl.innerHTML='<div class="portal-nav-heading"><div class="portal-nav-title">فضای آموزشی پیوند</div><button id="portalNavToggle" class="portal-nav-arrow" type="button" aria-label="'+(collapsed?"باز کردن منو":"بستن منو")+'" aria-expanded="'+String(!collapsed)+'" title="'+(collapsed?"باز کردن منو":"بستن منو")+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button></div>';
 const toggle=$p("portalNavToggle");
 toggle.addEventListener("click",()=>{const layout=$p("portalLayout");if(!layout)return;const isCollapsed=layout.classList.toggle("nav-collapsed");toggle.setAttribute("aria-expanded",String(!isCollapsed));toggle.setAttribute("aria-label",isCollapsed?"باز کردن منو":"بستن منو");toggle.title=isCollapsed?"باز کردن منو":"بستن منو";toggle.classList.toggle("is-collapsed",isCollapsed);try{localStorage.setItem("payvand-nav-collapsed",isCollapsed?"1":"0")}catch{}});
 toggle.classList.toggle("is-collapsed",collapsed);
 nav.forEach(([key,icon,title])=>{
  const role=String(portalUser?.role||"student").toLowerCase();
  if(key==="admin"&&!manager())return;
  if(key==="classMembers"&&!manager())return;
  if(key==="attendance"&&!teacher())return;
  if(key==="studyPlanner"&&!["student","representative"].includes(role))return;
  if((key==="creator"||key==="support")&&!["creator","owner"].includes(role))return;
  const b=document.createElement("button");b.className="portal-nav-btn"+(portalPage===key?" active":"");b.type="button";
  b.innerHTML='<span class="portal-nav-icon">'+iconSvg(icon)+'</span><span class="portal-nav-label">'+title+'</span>';
  b.addEventListener("click",()=>go(key));navEl.append(b);
 });
}
async function mountMessengerHub(){
 const sidebar=document.querySelector("#portalMessages .chat-sidebar");
 const list=$p("conversationList");
 if(!sidebar||!list)return;
 let tabs=$p("pvMessengerTabs");
 if(!tabs){
  tabs=document.createElement("div");tabs.id="pvMessengerTabs";tabs.className="pv-messenger-tabs";
  sidebar.querySelector(".messenger-search")?.insertAdjacentElement("afterend",tabs);
  const caption=sidebar.querySelector(".list-caption");if(caption)caption.textContent="فهرست ارتباطات";
  list.classList.add("pv-unified-list");
 }
 const kinds=[["all","همه"],["contacts","مخاطبین"],["groups","گروه‌ها"],["channels","کانال‌ها"],["classes","کلاس‌ها"]];
 if(!tabs.dataset.ready){
  tabs.innerHTML=kinds.map(([id,label],i)=>'<button type="button" data-kind="'+id+'" class="'+(i===0?"active":"")+'">'+label+'</button>').join("");
  tabs.addEventListener("click",e=>{const b=e.target.closest("[data-kind]");if(!b)return;tabs.querySelectorAll("button").forEach(x=>x.classList.toggle("active",x===b));const run=tabs._renderKind;if(run)run(b.dataset.kind).catch(err=>{list.textContent=err.message})});
  tabs.dataset.ready="1";
 }
 let managerLink=$p("pvClassManageLink");
 if(manager()&&!managerLink){managerLink=document.createElement("button");managerLink.id="pvClassManageLink";managerLink.type="button";managerLink.className="pv-class-manage-link";managerLink.textContent="⚙ مدیریت اعضا و نمایندگان کلاس‌ها";managerLink.addEventListener("click",()=>go("classes"));tabs.insertAdjacentElement("afterend",managerLink)}
 if(!manager()&&managerLink)managerLink.remove();
 let data={contacts:[],conversations:[],groups:[],channels:[],classes:[]};
 try{
  const [contacts,conversations,groups,channels,classes]=await Promise.all([
   getApi("/api/contacts"),getApi("/api/conversations"),request("groups"),request("channels"),request("classes")
  ]);
  data={contacts:contacts.contacts||[],conversations:conversations.conversations||[],groups:groups.groups||[],channels:channels.channels||[],classes:classes.classes||[]};
 }catch(err){list.textContent="دریافت فهرست ارتباطات ناموفق بود: "+err.message;return}
 function row(title,sub,kind,item,icon){
  const b=document.createElement("button");b.type="button";b.className="pv-unified-item";b.innerHTML='<span class="pv-unified-avatar">'+esc(icon)+'</span><span class="pv-unified-meta"><b>'+esc(title)+'</b><small>'+esc(sub||"")+'</small></span><span class="pv-unified-arrow">‹</span>';
  b.dataset.search=(title+" "+(sub||"")).toLowerCase();
  b.addEventListener("click",async()=>{
   try{
    if(kind==="contact")startConversation(item.username,item.fullName);
    else if(kind==="conversation")openConversation(item.id,item.otherName||item.title||"گفت‌وگو",item.otherUsername||"");
    else if(kind==="group")await showGroupChat(item.id);
    else if(kind==="class"){if(!item.groupId)throw Error("گروه گفت‌وگوی این کلاس هنوز ساخته نشده است.");await showGroupChat(item.groupId)}
    else if(kind==="channel"){
     const goBtn=document.createElement("button");goBtn.type="button";goBtn.dataset.openChannel=String(item.id);goBtn.dataset.channelTitle=item.title;goBtn.hidden=true;sidebar.append(goBtn);goBtn.click();goBtn.remove();
    }
   }catch(err){alert(err.message)}
  });
  list.append(b);
 }
 tabs._renderKind=renderKind;
 async function renderKind(kind){
  list.textContent="";
  if(kind==="all"||kind==="contacts"){
   const conversations=data.conversations,by=new Set(conversations.map(x=>String(x.otherUsername||"").toLowerCase()));
   if(kind==="all")conversations.forEach(x=>row(x.otherName||x.title||"گفت‌وگو",x.lastMessage||"گفت‌وگوی اخیر","conversation",x,"چ"));
   data.contacts.filter(x=>kind==="contacts"||!by.has(String(x.username||"").toLowerCase())).forEach(x=>row(x.fullName,"@"+x.username,"contact",x,(x.fullName||"م").slice(0,1)));
  }
  if(kind==="all"||kind==="groups")data.groups.forEach(x=>row(x.title,(x.memberCount||0)+" عضو · گروه","group",x,"گ"));
  if(kind==="all"||kind==="channels")data.channels.forEach(x=>row(x.title,(x.memberCount||0)+" دنبال‌کننده · کانال","channel",x,"ک"));
  if(kind==="all"||kind==="classes")data.classes.forEach(x=>row(x.name,"کلاس آموزشی · مشاهده دبیران در بخش کلاس‌ها","class",x,"ص"));
  if(!list.children.length)list.innerHTML='<div class="empty-state">در این بخش هنوز موردی وجود ندارد.</div>';
 }
 await renderKind(tabs.querySelector("button.active")?.dataset.kind||"all");
 const search=$p("userSearch");
 if(search&&!search.dataset.pvFilter){search.addEventListener("input",()=>{const q=search.value.trim().toLowerCase();list.querySelectorAll(".pv-unified-item").forEach(x=>x.style.display=!q||x.dataset.search.includes(q)?"flex":"none")});search.dataset.pvFilter="1"}
}
async function go(key){if(activeClassroom)classroomClose(true).catch(()=>{});const role=String(portalUser?.role||"student").toLowerCase();if(key==="attendance"&&!teacher()){alert("این بخش فقط برای معلم، مدیر و سازنده است.");return;}
 if(key==="studyPlanner"&&!["student","representative"].includes(role)){alert("برنامه‌ریز هوشمند مخصوص دانش‌آموزان است.");return;}if(key==="creator"&&!["creator","owner"].includes(role)){alert("این بخش فقط برای سازنده است.");return;}if(key==="admin"&&!manager()){alert("به این بخش دسترسی نداری.");return;}if(key==="classMembers"&&!manager()){alert("این بخش فقط برای مدیر و سازنده است.");return;}if(key==="support"&&!["creator","owner"].includes(role)){alert("این بخش فقط برای سازنده است.");return;}if(key!=="home"){if(homeSlideTimer){clearInterval(homeSlideTimer);homeSlideTimer=null}if(homeProgressTimer){clearInterval(homeProgressTimer);homeProgressTimer=null}}portalPage=key;drawNav();if(key==="messages"){$p("portalMessages").style.display="block";$p("portalPageContent")?.remove();await mountMessengerHub();return}
 $p("portalMessages").style.display="none";await render(key);}
function page(title,desc,content){const w=$p("portalWorkspace");if($p("portalMessages"))$p("portalMessages").style.display="none";let old=$p("portalPageContent");if(old)old.remove();const el=document.createElement("div");el.id="portalPageContent";const role=String(portalUser?.role||"student").toLowerCase(),roleIcons={student:"book",representative:"task",teacher:"class",admin:"settings",school_admin:"settings",creator:"spark",owner:"spark",vip:"quiz"},roleNames={student:"فضای دانش‌آموز",representative:"فضای نماینده",teacher:"فضای معلم",admin:"فضای مدیر",school_admin:"فضای مدیر مدرسه",creator:"فضای سازنده",owner:"فضای سازنده",vip:"فضای ویژه"};el.innerHTML='<div class="portal-page-head"><div><h1>'+esc(title)+'</h1><p>'+esc(desc||"")+'</p><div class="pv-role-mark">'+iconSvg(roleIcons[role]||"user",20)+'<span>'+esc(roleNames[role]||"فضای کاربری")+'</span></div></div></div>'+content;w.append(el);return el;}
function empty(msg){return '<div class="portal-empty">'+esc(msg)+'</div>'}


let pvLiveKitSdkPromise=null;
function classroomLoadLiveKitSdk(){
  if(window.LivekitClient)return Promise.resolve(window.LivekitClient);
  if(pvLiveKitSdkPromise)return pvLiveKitSdkPromise;
  pvLiveKitSdkPromise=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="https://cdn.jsdelivr.net/npm/livekit-client@2.26.3/dist/livekit-client.umd.min.js";
    script.async=true;
    script.onload=()=>window.LivekitClient?resolve(window.LivekitClient):reject(new Error("کتابخانهٔ رسانه‌ای پیوند بارگذاری نشد."));
    script.onerror=()=>reject(new Error("دریافت کتابخانهٔ کلاس زنده ناموفق بود؛ اتصال شبکه را بررسی کن."));
    document.head.appendChild(script);
  });
  return pvLiveKitSdkPromise;
}
function classroomLiveKitIdentity(participant){
  const match=String(participant?.identity||"").match(/^user-(\d+)$/);
  return match?Number(match[1]):0;
}
function classroomLiveKitAttach(state,participant,track,isLocal){
  const id=isLocal?Number(portalUser.id):classroomLiveKitIdentity(participant);
  if(!id)return;
  const name=isLocal?(state.isHost?"دبیر · شما":"شما"):(participant?.name||participant?.identity||"شرکت‌کننده");
  classroomSetTile(state,id,name,null,isLocal);
  const tile=state.videoGrid?.querySelector('[data-video-user="'+String(id)+'"]');
  if(!tile)return;
  const video=tile.querySelector("video"),audio=tile.querySelector("audio");
  if(track.kind==="video"&&video){
    try{track.attach(video);video.autoplay=true;video.playsInline=true;video.muted=true;video.play().catch(()=>{});}catch{}
  }else if(track.kind==="audio"&&audio&&!isLocal){
    try{track.attach(audio);audio.autoplay=true;audio.playsInline=true;audio.muted=false;audio.play().catch(()=>{});}catch{}
  }
}
async function classroomConnectLiveKit(state){
  const issued=await request("classrooms/"+state.classId+"/livekit-token","POST",{});
  if(!issued?.token||!issued?.wsUrl)throw new Error(issued?.message||"مجوز اتصال امن کلاس دریافت نشد.");
  const sdk=await classroomLoadLiveKitSdk();
  const room=new sdk.Room({
    adaptiveStream:true,
    dynacast:true,
    stopLocalTrackOnUnpublish:true,
    videoCaptureDefaults:{resolution:sdk.VideoPresets?.h360?.resolution||{width:640,height:360},frameRate:20},
    publishDefaults:{videoEncoding:{maxBitrate:650000,maxFramerate:20},audioPreset:sdk.AudioPresets?.speech}
  });
  state.room=room;state.mediaEngine="livekit";
  const onSubscribed=(track,publication,participant)=>classroomLiveKitAttach(state,participant,track,false);
  const onUnsubscribed=(track,publication,participant)=>{
    try{track.detach();}catch{}
    const id=classroomLiveKitIdentity(participant);
    if(id&&state.videoGrid){
      const tile=state.videoGrid.querySelector('[data-video-user="'+String(id)+'"]');
      if(tile&&!tile.querySelector("video")?.srcObject&&!tile.querySelector("audio")?.srcObject)tile.remove();
    }
  };
  room.on(sdk.RoomEvent.TrackSubscribed,onSubscribed);
  room.on(sdk.RoomEvent.TrackUnsubscribed,onUnsubscribed);
  room.on(sdk.RoomEvent.ParticipantDisconnected,participant=>{
    const id=classroomLiveKitIdentity(participant);
    if(id)state.videoGrid?.querySelector('[data-video-user="'+String(id)+'"]')?.remove();
    classroomSetStatus(state,(participant.name||"شرکت‌کننده")+" از کلاس خارج شد.");
  });
  room.on(sdk.RoomEvent.ParticipantConnected,participant=>classroomSetStatus(state,(participant.name||"شرکت‌کننده")+" وارد کلاس شد."));
  room.on(sdk.RoomEvent.ConnectionStateChanged,status=>classroomSetStatus(state,status==="connected"?"اتصال امن کلاس برقرار است.":("وضعیت اتصال: "+status)));
  if(sdk.RoomEvent.Reconnecting)room.on(sdk.RoomEvent.Reconnecting,()=>classroomSetStatus(state,"اتصال اینترنت ناپایدار شد؛ پیوند در حال اتصال مجدد است…"));
  if(sdk.RoomEvent.Reconnected)room.on(sdk.RoomEvent.Reconnected,()=>classroomSetStatus(state,"اتصال کلاس دوباره برقرار شد."));
  if(sdk.RoomEvent.ParticipantPermissionChanged)room.on(sdk.RoomEvent.ParticipantPermissionChanged,()=>classroomLoadPermissions(state));
  room.on(sdk.RoomEvent.LocalTrackPublished,publication=>{
    if(publication.track)classroomLiveKitAttach(state,room.localParticipant,publication.track,true);
    classroomRefreshControls(state);
  });
  room.on(sdk.RoomEvent.LocalTrackUnpublished,publication=>{
    try{publication.track?.detach();}catch{}
    classroomRefreshControls(state);
  });
  await room.connect(issued.wsUrl,issued.token,{autoSubscribe:true});
  classroomSetTile(state,portalUser.id,state.isHost?"دبیر · شما":"شما",null,true);
  for(const participant of room.remoteParticipants.values()){
    for(const publication of participant.trackPublications.values()){
      if(publication.isSubscribed&&publication.track)classroomLiveKitAttach(state,participant,publication.track,false);
    }
  }
  if(state.isHost||state.isTeacher||state.isManager){
    try{
      await room.localParticipant.setCameraEnabled(true,{resolution:sdk.VideoPresets?.h360?.resolution||{width:640,height:360},frameRate:20});
      classroomSetStatus(state,"تصویر دبیر فعال شد؛ دانش‌آموزان با میکروفون و دوربین خاموش وارد می‌شوند.");
    }catch(error){classroomSetStatus(state,"اتصال برقرار شد؛ دوربین دبیر در دسترس نیست: "+error.message);}
    try{await room.localParticipant.setMicrophoneEnabled(true,{echoCancellation:true,noiseSuppression:true,autoGainControl:true});}catch{}
  }else{
    classroomSetStatus(state,"وارد کلاس شدی. دوربین و میکروفونت خاموش‌اند و فقط با اجازهٔ دبیر فعال می‌شوند.");
  }
  classroomRefreshControls(state);
}
async function classroomLiveKitToggleMedia(state,kind){
  const permission=kind==="audio"?"microphone":"camera";
  if(!classroomCanUse(state,permission)){classroomSetStatus(state,"برای فعال‌کردن این رسانه باید دبیر اجازه بدهد.");return;}
  if(!state.room?.localParticipant)throw new Error("اتصال رسانه‌ای کلاس برقرار نیست.");
  const participant=state.room.localParticipant;
  const enabled=kind==="audio"?participant.isMicrophoneEnabled:participant.isCameraEnabled;
  if(kind==="audio")await participant.setMicrophoneEnabled(!enabled,{echoCancellation:true,noiseSuppression:true,autoGainControl:true});
  else{
    const sdk=window.LivekitClient;
    await participant.setCameraEnabled(!enabled,{resolution:sdk?.VideoPresets?.h360?.resolution||{width:640,height:360},frameRate:20});
  }
  classroomRefreshControls(state);
}

async function classroomSendSignal(state,toUserId,type,payload){
  try{return await request("classrooms/"+state.classId+"/signals","POST",{toUserId,type,payload})}
  catch(error){classroomSetStatus(state,"اختلال کوتاه در هماهنگی اتصال: "+error.message);return null}
}
function classroomSetStatus(state,message){
  if(state&&state.statusNode&&state.statusNode.isConnected)state.statusNode.textContent=message;
}
function classroomAddChat(state,message,sender,system){
  const log=state.chatNode;if(!log)return;
  const item=document.createElement("div");item.className="pv-classroom-chat-item"+(system?" is-system":"");
  const who=document.createElement("b");who.textContent=system?"پیوند":(sender||"کاربر");
  const body=document.createElement("p");body.textContent=String(message||"").slice(0,500);
  item.append(who,body);log.append(item);log.scrollTop=log.scrollHeight;
}
function classroomSetTile(state,userId,name,stream,isLocal){
  const grid=state.videoGrid;if(!grid)return;
  let tile=grid.querySelector('[data-video-user="'+String(userId)+'"]');
  if(!tile){
    tile=document.createElement("article");tile.className="pv-video-tile";tile.dataset.videoUser=String(userId);
    const video=document.createElement("video");video.autoplay=true;video.playsInline=true;video.muted=true;
    const audio=document.createElement("audio");audio.autoplay=true;audio.playsInline=true;audio.muted=!!isLocal;audio.dataset.local=isLocal?"1":"0";audio.className="pv-classroom-remote-audio";
    const caption=document.createElement("div");caption.className="pv-video-caption";
    const label=document.createElement("span");label.className="pv-video-name";
    const badge=document.createElement("small");badge.className="pv-video-badge";badge.textContent=isLocal?"شما":"شرکت‌کننده";
    caption.append(label,badge);tile.append(video,audio,caption);grid.append(tile);
  }
  tile.querySelector(".pv-video-name").textContent=name||"شرکت‌کننده";
  const video=tile.querySelector("video"),audio=tile.querySelector("audio");
  if(stream&&video.srcObject!==stream){video.srcObject=stream;video.play().catch(()=>{});}
  if(stream&&audio.srcObject!==stream){audio.srcObject=stream;if(!isLocal)audio.play().catch(()=>{});}
}
function classroomUnlockAudio(state){
  state.videoGrid?.querySelectorAll("audio:not([data-local=\"1\"])").forEach(audio=>{audio.muted=false;audio.play().catch(()=>{});});
  classroomSetStatus(state,"صدای شرکت‌کنندگان فعال شد؛ صدای میکروفون خودت از بلندگوی خودت پخش نمی‌شود.");
}
function classroomSetupChannel(state,remoteId,channel){
  state.channels.set(Number(remoteId),channel);
  channel.onopen=()=>classroomSetStatus(state,"ارتباط با "+(state.peerNames.get(Number(remoteId))||"کلاس")+" برقرار شد.");
  channel.onmessage=event=>{
    let data;try{data=JSON.parse(event.data)}catch{return}
    if(data.kind==="chat"){
      classroomAddChat(state,data.message,data.senderName,false);
      if(state.isHost){
        const relay=JSON.stringify(data);
        for(const [id,ch] of state.channels)if(id!==Number(remoteId)&&ch.readyState==="open")try{ch.send(relay)}catch{}
      }
    }else if(data.kind==="hand"&&state.isHost){
      classroomAddChat(state,"درخواست صحبت ارسال کرد.",data.senderName,true);
    }
  };
  channel.onclose=()=>{if(state.channels.get(Number(remoteId))===channel)state.channels.delete(Number(remoteId));};
}
async function classroomCreatePeer(state,remoteId,remoteName,makeOffer){
  remoteId=Number(remoteId);
  if(state.peers.has(remoteId))return state.peers.get(remoteId);
  let iceServers=[{urls:"stun:stun.cloudflare.com:3478"},{urls:"stun:stun.l.google.com:19302"}];
  try{
    const turn=await request("classrooms/"+state.classId+"/ice","POST",{peerUserId:remoteId});
    if(Array.isArray(turn.iceServers)&&turn.iceServers.length)iceServers=turn.iceServers;
  }catch(error){
    classroomSetStatus(state,"TURN در دسترس نیست؛ اتصال مستقیم امتحان می‌شود. "+error.message);
  }
  const pc=new RTCPeerConnection({iceServers,iceCandidatePoolSize:10,bundlePolicy:"max-bundle"});
  state.peers.set(remoteId,pc);state.peerNames.set(remoteId,remoteName||"شرکت‌کننده");state.pendingCandidates.set(remoteId,[]);
  if(state.localStream)state.localStream.getTracks().forEach(track=>{try{pc.addTrack(track,state.localStream);}catch(error){classroomSetStatus(state,"افزودن رسانه "+track.kind+" ناموفق بود: "+error.message);}});classroomTuneVideoSender(state,pc);
  if(!state.localStream?.getVideoTracks().length){try{pc.addTransceiver("video",{direction:"recvonly"});}catch{}}
  pc.remoteStream=new MediaStream();
  pc.ontrack=event=>{
    const track=event.track;
    if(track&&!pc.remoteStream.getTracks().some(t=>t.id===track.id))pc.remoteStream.addTrack(track);
    const renderRemote=()=>{
      const stream=pc.remoteStream;
      classroomSetTile(state,remoteId,state.peerNames.get(remoteId),stream,false);
      const tile=state.videoGrid?.querySelector('[data-video-user="'+String(remoteId)+'"]');
      const video=tile?.querySelector("video");
      if(video){
        video.setAttribute("autoplay","");
        video.setAttribute("playsinline","");
        video.muted=true;
        video.autoplay=true;
        video.playsInline=true;
        if(video.srcObject!==stream)video.srcObject=stream;
        video.play().catch(error=>classroomSetStatus(state,"تصویر دریافت شد اما پخش مرورگر مسدود شد: "+error.message));
      }
      if(track?.kind==="video")classroomSetStatus(state,"ترک تصویر از "+(state.peerNames.get(remoteId)||"شرکت‌کننده")+" دریافت شد؛ وضعیت: "+track.readyState+(track.muted?" (در انتظار فریم)":""));
    };
    renderRemote();
    if(track){
      track.addEventListener("unmute",renderRemote);
      track.addEventListener("mute",()=>{if(track.kind==="video")classroomSetStatus(state,"ارسال فریم ویدئو از دستگاه مقابل موقتاً متوقف شده است.");});
      track.addEventListener("ended",()=>classroomSetStatus(state,"رسانه شرکت‌کننده قطع شد."));
    }
  };
  pc.onicecandidate=event=>{if(event.candidate)classroomSendSignal(state,remoteId,"candidate",event.candidate.toJSON?event.candidate.toJSON():event.candidate);};
  pc.onconnectionstatechange=()=>{
    if(pc.connectionState==="failed")classroomSetStatus(state,"اتصال رسانه‌ای ناموفق شد؛ شبکه ممکن است به مسیر واسط نیاز داشته باشد.");
    else if(pc.connectionState==="connected")classroomSetStatus(state,"اتصال زنده برقرار است.");
  };
  pc.oniceconnectionstatechange=()=>{
    const id=Number(remoteId),status=pc.iceConnectionState;
    if(status==="connected"||status==="completed"){
      const timer=state.restartTimers?.get(id);if(timer)clearTimeout(timer);
      state.restartTimers?.delete(id);state.restartAttempts?.set(id,0);
      classroomSetStatus(state,"ارتباط تصویری با "+(state.peerNames.get(id)||"شرکت‌کننده")+" برقرار است.");
    }else if(status==="checking"){
      classroomSetStatus(state,"در حال پیدا کردن مسیر ارتباط تصویری…");
    }else if(status==="disconnected"||status==="failed"){
      classroomSetStatus(state,"ارتباط تصویر ناپایدار شد؛ پیوند در حال تلاش برای اتصال مجدد است…");
      if(state.restartTimers?.has(id))clearTimeout(state.restartTimers.get(id));
      const timer=setTimeout(()=>{
        state.restartTimers?.delete(id);
        if(state.closed||!state.peers.has(id)||!["disconnected","failed"].includes(pc.iceConnectionState))return;
        if(state.isHost)classroomRestartPeer(state,id,pc);
        else classroomSendSignal(state,id,"ice-restart-request",{});
      },status==="failed"?700:3500);
      state.restartTimers?.set(id,timer);
    }
  };
  if(state.isHost){
    const channel=pc.createDataChannel("payvand-class-chat");classroomSetupChannel(state,remoteId,channel);
    const offer=await pc.createOffer();await pc.setLocalDescription(offer);
    await classroomSendSignal(state,remoteId,"offer",pc.localDescription);
  }else{
    pc.ondatachannel=event=>classroomSetupChannel(state,remoteId,event.channel);
  }
  return pc;
}
async function classroomRestartPeer(state,remoteId,pc){
  if(state.closed||!state.isHost||!pc||pc.signalingState!=="stable")return;
  const attempts=Number(state.restartAttempts?.get(Number(remoteId))||0);
  if(attempts>=2){classroomSetStatus(state,"اتصال با یکی از دستگاه‌ها برقرار نشد؛ آن شرکت‌کننده باید یک‌بار از کلاس خارج و دوباره وارد شود.");return;}
  state.restartAttempts?.set(Number(remoteId),attempts+1);
  try{
    const offer=await pc.createOffer({iceRestart:true});
    await pc.setLocalDescription(offer);
    await classroomSendSignal(state,remoteId,"offer",pc.localDescription);
    classroomSetStatus(state,"در حال بازسازی مسیر ارتباط تصویری…");
  }catch(error){classroomSetStatus(state,"تلاش برای اتصال مجدد ناموفق بود: "+error.message);}
}
async function classroomFlushCandidates(state,remoteId,pc){
  const queue=state.pendingCandidates.get(Number(remoteId))||[];
  while(queue.length){const candidate=queue.shift();try{await pc.addIceCandidate(new RTCIceCandidate(candidate));}catch{}}
}
async function classroomProcessSignals(state){
  if(state.closed||state.signalsBusy)return;state.signalsBusy=true;
  try{
    const d=await request("classrooms/"+state.classId+"/signals?after="+state.signalCursor);
    for(const signal of d.signals||[]){
      state.signalCursor=Math.max(state.signalCursor,Number(signal.id)||0);
      const from=Number(signal.fromUserId),name=state.peerNames.get(from)||"شرکت‌کننده";
      if(signal.type==="ice-restart-request"){if(state.isHost){const peer=state.peers.get(from);if(peer)await classroomRestartPeer(state,from,peer);}continue;}
      if(signal.type==="hand"){if(state.isHost)classroomAddChat(state,"درخواست صحبت فرستاد.",name,true);continue;}
      let pc=state.peers.get(from);
      if(!pc&&state.isHost)pc=await classroomCreatePeer(state,from,name,true);
      if(!pc)continue;
      if(signal.type==="offer"&&!state.isHost){
        await pc.setRemoteDescription(new RTCSessionDescription(signal.payload));
        await classroomFlushCandidates(state,from,pc);
        const answer=await pc.createAnswer();await pc.setLocalDescription(answer);
        await classroomSendSignal(state,from,"answer",pc.localDescription);
      }else if(signal.type==="answer"&&state.isHost){
        await pc.setRemoteDescription(new RTCSessionDescription(signal.payload));
        await classroomFlushCandidates(state,from,pc);
      }else if(signal.type==="candidate"){
        if(pc.remoteDescription)try{await pc.addIceCandidate(new RTCIceCandidate(signal.payload));}catch{}
        else state.pendingCandidates.get(from)?.push(signal.payload);
      }
    }
  }catch(error){if(!state.closed)classroomSetStatus(state,error.message);}
  finally{state.signalsBusy=false;}
}
function classroomVideoBudget(state){
  const count=Math.max(1,Number(state.participants?.length||1));
  if(state.isHost){
    if(count<=4)return {bitrate:750000,fps:24};
    if(count<=10)return {bitrate:500000,fps:20};
    return {bitrate:320000,fps:15};
  }
  return {bitrate:700000,fps:20};
}
function classroomTuneVideoSender(state,pc){
  const sender=pc?.getSenders?.().find(item=>item.track?.kind==="video");
  if(!sender?.getParameters||!sender?.setParameters)return;
  try{
    const budget=classroomVideoBudget(state),params=sender.getParameters();
    if(!params.encodings?.length)params.encodings=[{}];
    const encoding=params.encodings[0];
    const changed=encoding.maxBitrate!==budget.bitrate||encoding.maxFramerate!==budget.fps||params.degradationPreference!=="balanced";
    if(!changed)return;
    encoding.maxBitrate=budget.bitrate;
    encoding.maxFramerate=budget.fps;
    params.degradationPreference="balanced";
    sender.setParameters(params).catch(()=>{});
  }catch{}
}
async function classroomAcquireMedia(){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)return new MediaStream();
  let stream=null;
  const video={width:{ideal:640,max:1280},height:{ideal:360,max:720},frameRate:{ideal:20,max:24},facingMode:"user"};
  try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video});}
  catch{
    try{stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});}
    catch{try{stream=await navigator.mediaDevices.getUserMedia({audio:false,video});}catch{return new MediaStream();}}
  }
  stream.getTracks().forEach(track=>track.enabled=false);
  return stream;
}
function classroomRenderParticipants(state){
  const list=state.peopleNode;if(!list)return;
  list.textContent="";
  (state.participants||[]).forEach(p=>{
    const row=document.createElement("div");row.className="pv-classroom-person";
    const avatar=document.createElement("span");avatar.className="pv-classroom-person-avatar";avatar.textContent=(p.displayName||"ک").slice(0,1);
    const meta=document.createElement("div");meta.className="pv-classroom-person-meta";
    const name=document.createElement("b");name.textContent=p.displayName||"کاربر";
    const sub=document.createElement("small");sub.textContent=p.isHost?"دبیر برگزارکننده":(p.canSpeak?"اجازه صحبت دارد":"شنونده");
    meta.append(name,sub);row.append(avatar,meta);
    if((state.isTeacher||state.isManager)&&!p.isHost){
      const permit=document.createElement("button");permit.type="button";permit.className="pv-classroom-permission";
      permit.textContent=p.canSpeak?"لغو اجازه":"اجازه صحبت";
      permit.addEventListener("click",async()=>{
        permit.disabled=true;
        try{await request("classrooms/"+state.classId+"/participants/"+p.userId+"/permission","POST",{canSpeak:!p.canSpeak});await classroomSyncParticipants(state);}
        catch(error){classroomSetStatus(state,error.message)}finally{permit.disabled=false;}
      });
      row.append(permit);
      for(const [key,label] of [["camera","دوربین"],["board","تخته"]]){
        const allowed=!!state.allPermissions?.[Number(p.userId)]?.[key];
        const extra=document.createElement("button");extra.type="button";extra.className="pv-classroom-permission";
        extra.textContent=(allowed?"لغو ":"اجازه ")+label;
        extra.addEventListener("click",async()=>{extra.disabled=true;try{await classroomSetPermission(state,p.userId,key,!allowed);}catch(error){classroomSetStatus(state,error.message);}finally{extra.disabled=false;}});
        row.append(extra);
      }
    }
    list.append(row);
  });
  const countNode=state.countNode;if(countNode)countNode.textContent=(state.participants||[]).length+" / ۲۵";
  const own=(state.participants||[]).find(p=>Number(p.userId)===Number(portalUser.id));
  if(own&&!state.isHost&&state.canSpeak!==!!own.canSpeak){
    state.canSpeak=!!own.canSpeak;
    if(!state.canSpeak&&state.localStream){const audio=state.localStream.getAudioTracks()[0];if(audio)audio.enabled=false;if(!classroomCanUse(state,"camera")){const video=state.localStream.getVideoTracks()[0];if(video)video.enabled=false;}}
    if(state.mediaEngine==="livekit"&&state.room?.localParticipant&&!state.isHost){
      if(!classroomCanUse(state,"microphone"))state.room.localParticipant.setMicrophoneEnabled(false).catch(()=>{});
      if(!classroomCanUse(state,"camera"))state.room.localParticipant.setCameraEnabled(false).catch(()=>{});
    }
    classroomRefreshControls(state);
  }
}
async function classroomSyncParticipants(state){
  if(state.closed||state.peopleBusy)return;state.peopleBusy=true;
  try{
    const d=await request("classrooms/"+state.classId+"/participants");
    state.participants=d.participants||[];
    if(state.mediaEngine==="livekit"){
      const host=state.participants.find(p=>p.isHost);
      if(!host)throw new Error("دبیر از کلاس خارج شده است.");
    }else if(state.isHost){
      for(const p of state.participants)if(!p.isHost&&!state.peers.has(Number(p.userId)))await classroomCreatePeer(state,p.userId,p.displayName,true);
      for(const pc of state.peers.values())classroomTuneVideoSender(state,pc);
    }else{
      const host=state.participants.find(p=>p.isHost);
      if(!host)throw new Error("دبیر از کلاس خارج شده است.");
      state.peerNames.set(Number(host.userId),host.displayName||"دبیر");
    }
    classroomRenderParticipants(state);
  }catch(error){classroomSetStatus(state,error.message);}
  finally{state.peopleBusy=false;}
}
function classroomRefreshControls(state){
  if(!state.controlsNode)return;
  state.controlsNode.querySelectorAll("[data-media]").forEach(btn=>{
    const kind=btn.dataset.media,allowed=classroomCanUse(state,kind==="audio"?"microphone":"camera");btn.disabled=!allowed;
    const track=state.localStream?.getTracks().find(t=>t.kind===kind);
    const livekitEnabled=state.mediaEngine==="livekit"?(kind==="audio"?!!state.room?.localParticipant?.isMicrophoneEnabled:!!state.room?.localParticipant?.isCameraEnabled):null;
    const enabled=state.mediaEngine==="livekit"?livekitEnabled:!!track?.enabled;
    btn.classList.toggle("is-on",!!enabled);
    btn.textContent=(kind==="audio"?"میکروفون ":"دوربین ")+(enabled?"روشن":"خاموش")+(allowed?"":" · اجازه دبیر لازم است");
  });
  const hand=state.controlsNode.querySelector("[data-hand]");
  if(hand)hand.hidden=state.isHost||state.isTeacher||state.isManager;
}
async function classroomToggleMedia(state,kind){
  const permission=kind==="audio"?"microphone":"camera";if(!classroomCanUse(state,permission)){classroomSetStatus(state,"برای فعال‌کردن "+(kind==="audio"?"میکروفون":"دوربین")+" باید دبیر اجازه بدهد.");return;}
  const track=state.localStream?.getTracks().find(t=>t.kind===kind);
  if(!track){classroomSetStatus(state,"دسترسی "+(kind==="audio"?"میکروفون":"دوربین")+" در این دستگاه فراهم نیست.");return;}
  track.enabled=!track.enabled;classroomRefreshControls(state);
}
function classroomBroadcast(state,data,exceptId){
  const message=JSON.stringify(data);
  for(const [id,ch] of state.channels)if(id!==Number(exceptId)&&ch.readyState==="open")try{ch.send(message)}catch{}
}
function classroomCanUse(state,key){return !!(state.isHost||state.isTeacher||state.isManager||key==="materials"||(key==="microphone"&&state.canSpeak)||state.permissions?.[key]);}
async function classroomLoadPermissions(state){
  try{
    const d=await request("classrooms/"+state.classId+"/permissions");
    const mine={},all={};
    for(const p of d.permissions||[]){if(Number(p.userId)===Number(portalUser.id))mine[p.permission]=!!p.enabled;all[Number(p.userId)]=all[Number(p.userId)]||{};all[Number(p.userId)][p.permission]=!!p.enabled;}
    state.permissions=mine;state.allPermissions=all;
    if(!classroomCanUse(state,"microphone")){const a=state.localStream?.getAudioTracks()[0];if(a)a.enabled=false;}
    if(!classroomCanUse(state,"camera")){const v=state.localStream?.getVideoTracks()[0];if(v)v.enabled=false;}
    classroomRefreshControls(state);
    classroomRefreshBoardTools(state);if(state.isTeacher||state.isManager)classroomRenderParticipants(state);
  }catch(error){classroomSetStatus(state,"دریافت دسترسی‌های کلاس انجام نشد: "+error.message);}
}
async function classroomSetPermission(state,userId,permission,enabled){
  await request("classrooms/"+state.classId+"/permissions","POST",{userId:Number(userId),permission,enabled:!!enabled});
  await classroomSyncParticipants(state);
  await classroomLoadPermissions(state);
}
async function classroomRequestPermission(state,requestType){
  try{
    const d=await request("classrooms/"+state.classId+"/requests","POST",{requestType});
    classroomSetStatus(state,d.message||"درخواست برای دبیر فرستاده شد.");
  }catch(error){classroomSetStatus(state,error.message);}
}
async function classroomLoadRequests(state){
  if((!state.isTeacher&&!state.isManager)||state.closed||state.requestsBusy)return;
  state.requestsBusy=true;
  try{
    const d=await request("classrooms/"+state.classId+"/requests");
    state.requestsNode.textContent="";
    for(const item of d.requests||[]){
      const row=document.createElement("div");row.className="pv-classroom-request";
      const label=document.createElement("span");label.textContent=item.displayName+" · "+({help:"درخواست کمک",microphone:"میکروفون",camera:"دوربین",board:"وایت‌برد",materials:"فایل آموزشی",screen:"اشتراک صفحه"}[item.requestType]||item.requestType);
      const approve=document.createElement("button");approve.type="button";approve.textContent="اجازه";
      approve.addEventListener("click",async()=>{approve.disabled=true;try{await request("classrooms/"+state.classId+"/requests","POST",{requestId:item.id,grant:true});await classroomLoadRequests(state);await classroomSyncParticipants(state);}catch(e){classroomSetStatus(state,e.message)}});
      const deny=document.createElement("button");deny.type="button";deny.textContent="رد";
      deny.addEventListener("click",async()=>{deny.disabled=true;try{await request("classrooms/"+state.classId+"/requests","POST",{requestId:item.id,grant:false});await classroomLoadRequests(state);}catch(e){classroomSetStatus(state,e.message)}});
      row.append(label,approve,deny);state.requestsNode.append(row);
    }
  }catch(error){if(!state.closed)classroomSetStatus(state,error.message);}
  finally{state.requestsBusy=false;}
}
function classroomDrawBoardEvent(state,event){
  const canvas=state.boardCanvas,ctx=canvas?.getContext("2d");if(!ctx||!event)return;
  if(event.type==="clear"){ctx.clearRect(0,0,canvas.width,canvas.height);return;}
  if(event.type==="text"){ctx.fillStyle=event.color||"#172554";ctx.font="bold 26px sans-serif";ctx.fillText(String(event.text||"").slice(0,160),Number(event.x||0)*canvas.width,Number(event.y||0)*canvas.height);return;}
  if(event.type==="stroke"&&Array.isArray(event.points)&&event.points.length>1){
    ctx.strokeStyle=event.color||"#1d4ed8";ctx.lineWidth=Number(event.width)||4;ctx.lineCap="round";ctx.lineJoin="round";
    ctx.beginPath();ctx.moveTo(event.points[0][0]*canvas.width,event.points[0][1]*canvas.height);
    for(const point of event.points.slice(1))ctx.lineTo(point[0]*canvas.width,point[1]*canvas.height);
    ctx.stroke();
  }
}
async function classroomSendBoardEvent(state,event){
  try{const d=await request("classrooms/"+state.classId+"/board","POST",{event});state.boardCursor=Math.max(state.boardCursor,Number(d.id)||0);}
  catch(error){classroomSetStatus(state,error.message);}
}
async function classroomLoadBoard(state){
  if(state.closed||state.boardBusy)return;state.boardBusy=true;
  try{
    const d=await request("classrooms/"+state.classId+"/board?after="+state.boardCursor);
    for(const item of d.events||[]){
      state.boardCursor=Math.max(state.boardCursor,Number(item.id)||0);
      if(Number(item.userId)!==Number(portalUser.id))classroomDrawBoardEvent(state,item.event);
    }
  }catch(error){if(!state.closed)classroomSetStatus(state,error.message);}
  finally{state.boardBusy=false;}
}
function classroomRefreshBoardTools(state){
  const allowed=classroomCanUse(state,"board");
  if(state.boardDrawButton)state.boardDrawButton.disabled=!allowed;
  if(state.boardTextButton)state.boardTextButton.disabled=!allowed;
  if(state.boardClearButton)state.boardClearButton.disabled=!allowed;
  if(state.boardCanvas)state.boardCanvas.style.cursor=allowed?"crosshair":"default";
}
function classroomSetupBoard(state){
  const canvas=state.boardCanvas;if(!canvas)return;
  canvas.width=1000;canvas.height=560;
  const ctx=canvas.getContext("2d");ctx.lineCap="round";ctx.lineJoin="round";
  let drawing=false,points=[];
  canvas.addEventListener("pointerdown",event=>{
    if(!classroomCanUse(state,"board"))return;
    drawing=true;points=[];canvas.setPointerCapture(event.pointerId);
    const r=canvas.getBoundingClientRect(),x=(event.clientX-r.left)/r.width,y=(event.clientY-r.top)/r.height;
    points.push([x,y]);ctx.strokeStyle="#1d4ed8";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(x*canvas.width,y*canvas.height);
  });
  canvas.addEventListener("pointermove",event=>{
    if(!drawing)return;
    const r=canvas.getBoundingClientRect(),x=(event.clientX-r.left)/r.width,y=(event.clientY-r.top)/r.height;
    points.push([x,y]);ctx.lineTo(x*canvas.width,y*canvas.height);ctx.stroke();
  });
  const finish=()=>{if(!drawing)return;drawing=false;if(points.length>1)classroomSendBoardEvent(state,{type:"stroke",points,color:"#1d4ed8",width:4});};
  canvas.addEventListener("pointerup",finish);canvas.addEventListener("pointercancel",finish);
  state.boardDrawButton?.addEventListener("click",()=>classroomSetStatus(state,classroomCanUse(state,"board")?"روی تخته بکش.":"برای نوشتن روی تخته از دبیر اجازه بگیر."));
  state.boardTextButton?.addEventListener("click",async()=>{
    if(!classroomCanUse(state,"board"))return;
    const value=prompt("متن موردنظر برای درج روی تخته:");
    if(!value?.trim())return;
    const event={type:"text",text:value.trim().slice(0,160),x:.08,y:.18,color:"#172554"};
    classroomDrawBoardEvent(state,event);await classroomSendBoardEvent(state,event);
  });
  state.boardClearButton?.addEventListener("click",async()=>{
    if(!classroomCanUse(state,"board"))return;
    const event={type:"clear"};classroomDrawBoardEvent(state,event);await classroomSendBoardEvent(state,event);
  });
  classroomRefreshBoardTools(state);
}
async function classroomOpenMaterial(state,item){
  try{
    const detail=await request("classrooms/"+state.classId+"/materials?id="+item.id);
    state.materialViewer.textContent="";
    state.materialViewer.classList.add("is-open");
    const toolbar=document.createElement("div");toolbar.className="pv-classroom-material-toolbar";
    const title=document.createElement("b");title.textContent=item.fileName||"محتوای درس";
    const close=document.createElement("button");close.type="button";close.textContent="بستن تخته";close.addEventListener("click",()=>{state.materialViewer.textContent="";state.materialViewer.classList.remove("is-open");});
    toolbar.append(title,close);state.materialViewer.append(toolbar);
    if(item.mimeType==="application/pdf"){
      const frame=document.createElement("iframe");frame.src=detail.material.dataUrl+"#toolbar=1&navpanes=1&view=FitH";frame.title=item.fileName;frame.className="pv-classroom-material-frame";frame.setAttribute("allow","fullscreen");state.materialViewer.append(frame);
    }else{
      const image=document.createElement("img");image.src=detail.material.dataUrl;image.alt=item.fileName;image.className="pv-classroom-material-image";state.materialViewer.append(image);
    }
    state.materialViewer.scrollIntoView({behavior:"smooth",block:"nearest"});
    classroomSetStatus(state,"محتوای درس روی تختهٔ نمایش باز شد.");
  }catch(error){classroomSetStatus(state,error.message);}
}
async function classroomLoadMaterials(state){
  if(state.closed||state.materialsBusy||!classroomCanUse(state,"materials"))return;state.materialsBusy=true;
  try{
    const d=await request("classrooms/"+state.classId+"/materials");
    state.materialsList.textContent="";
    const items=d.materials||[];
    for(const item of items){
      const btn=document.createElement("button");btn.type="button";btn.className="pv-classroom-material-link";btn.textContent=item.fileName;
      btn.addEventListener("click",()=>classroomOpenMaterial(state,item));
      state.materialsList.append(btn);
    }
    const newest=items[0];
    if(newest&&!state.isTeacher&&!state.isManager&&Number(newest.id)>Number(state.lastAutoMaterialId||0)){
      state.lastAutoMaterialId=Number(newest.id);
      await classroomOpenMaterial(state,newest);
    }
  }catch(error){if(!state.closed)classroomSetStatus(state,error.message);}
  finally{state.materialsBusy=false;}
}
async function classroomUploadMaterial(state,file){
  if((!state.isTeacher&&!state.isManager)||!file)return;
  if(file.size>1024*1024){classroomSetStatus(state,"حجم فایل باید کمتر از ۱ مگابایت باشد.");return;}
  if(!["image/png","image/jpeg","image/webp","application/pdf"].includes(file.type)){classroomSetStatus(state,"فقط تصویر PNG/JPG/WEBP یا PDF قابل بارگذاری است.");return;}
  const reader=new FileReader();
  reader.onload=async()=>{try{
    const saved=await request("classrooms/"+state.classId+"/materials","POST",{fileName:file.name,mimeType:file.type,dataUrl:String(reader.result)});
    classroomSetStatus(state,"فایل آموزشی بارگذاری شد؛ تختهٔ نمایش در حال بازشدن است.");
    await classroomLoadMaterials(state);
    await classroomOpenMaterial(state,{id:saved.id,fileName:saved.fileName||file.name,mimeType:saved.mimeType||file.type});
  }catch(error){classroomSetStatus(state,error.message);}};
  reader.onerror=()=>classroomSetStatus(state,"خواندن فایل ناموفق بود.");
  reader.readAsDataURL(file);
}
function classroomToggleSidePanel(state,panel){
  const grid=state.studio?.querySelector(".pv-classroom-session-grid");
  if(!grid)return;
  grid.classList.toggle("pv-hide-"+panel);
  const btn=state.studio.querySelector('[data-toggle-panel="'+panel+'"]');
  if(btn)btn.textContent=grid.classList.contains("pv-hide-"+panel)?"نمایش "+(panel==="people"?"شرکت‌کنندگان":"گفت‌وگو"):"بستن "+(panel==="people"?"شرکت‌کنندگان":"گفت‌وگو");
}
async function classroomCheckVideo(state){
  if(state.closed)return;
  for(const [peerId,pc] of state.peers){
    try{
      const stats=await pc.getStats();
      let inbound=null,outbound=null,pair=null;
      stats.forEach(report=>{
        if(report.type==="inbound-rtp"&&report.kind==="video"&&!report.isRemote)inbound=report;
        if(report.type==="outbound-rtp"&&report.kind==="video"&&!report.isRemote)outbound=report;
        if(report.type==="candidate-pair"&&report.state==="succeeded"&&(report.selected||report.nominated))pair=report;
      });
      if(state.isHost)classroomTuneVideoSender(state,pc);
      if(inbound){
        const frames=Number(inbound.framesDecoded||inbound.framesReceived||0);
        if(frames===0){classroomSetStatus(state,"تصویر "+(state.peerNames.get(peerId)||"شرکت‌کننده")+" وصل شده اما هنوز فریم دریافت نشده؛ دوربین و اتصال اینترنت دستگاه مقابل بررسی شود.");continue;}
        const received=Number(inbound.packetsReceived||0),lost=Number(inbound.packetsLost||0),loss=received+lost?lost/(received+lost):0;
        const fps=Number(inbound.framesPerSecond||0),jitter=Number(inbound.jitter||0),rtt=Number(pair?.currentRoundTripTime||0)*1000;
        if(loss>0.08||fps>0&&fps<8||jitter>0.08){
          classroomSetStatus(state,"کیفیت ارتباط با "+(state.peerNames.get(peerId)||"شرکت‌کننده")+" ضعیف است · افت بسته "+Math.round(loss*100)+"٪ · "+(fps?Math.round(fps)+" فریم/ثانیه":"")+" · تأخیر "+Math.round(rtt)+"ms");
        }
      }else if(outbound&&Number(outbound.framesEncoded||0)===0){
        classroomSetStatus(state,"دوربین محلی به اتصال افزوده شده اما هنوز فریم خروجی تولید نمی‌کند؛ مجوز دوربین و تنظیمات دستگاه را بررسی کن.");
      }
    }catch{}
  }
}
async function classroomLoadChat(state){
  if(state.closed||state.chatBusy)return;state.chatBusy=true;
  try{
    const d=await request("classrooms/"+state.classId+"/chat?after="+state.chatCursor);
    for(const m of d.messages||[]){
      state.chatCursor=Math.max(state.chatCursor,Number(m.id)||0);
      classroomAddChat(state,m.message,m.senderName,false);
    }
  }catch(error){classroomSetStatus(state,"دریافت پیام‌های کلاس با مشکل روبه‌رو شد: "+error.message);}
  finally{state.chatBusy=false;}
}
async function classroomSendChat(state){
  const input=state.chatInput;if(!input)return;
  const message=input.value.trim();if(!message)return;
  input.disabled=true;
  try{
    const d=await request("classrooms/"+state.classId+"/chat","POST",{message});
    if(d.message){state.chatCursor=Math.max(state.chatCursor,Number(d.message.id)||0);classroomAddChat(state,d.message.message,d.message.senderName,false);}
    input.value="";
  }catch(error){classroomSetStatus(state,"ارسال پیام انجام نشد: "+error.message);}
  finally{input.disabled=false;input.focus();}
}
function classroomMenuDialog(state,title,lines,withAudio){
  const overlay=document.createElement("div");overlay.className="pv-classroom-menu-overlay";
  const card=document.createElement("section");card.className="pv-classroom-menu-dialog";
  const head=document.createElement("header");const heading=document.createElement("b");heading.textContent=title;
  const close=document.createElement("button");close.type="button";close.textContent="×";close.setAttribute("aria-label","بستن");
  close.addEventListener("click",()=>overlay.remove());head.append(heading,close);card.append(head);
  const content=document.createElement("div");content.className="pv-classroom-menu-details";
  lines.forEach(line=>{const p=document.createElement("p");p.textContent=line;content.append(p);});card.append(content);
  if(withAudio){
    const audio=document.createElement("button");audio.type="button";audio.className="pv-classroom-menu-action";audio.textContent="فعال‌سازی صدای کلاس";
    audio.addEventListener("click",()=>classroomUnlockAudio(state));card.append(audio);
    const devices=document.createElement("button");devices.type="button";devices.className="pv-classroom-menu-action";devices.textContent="بررسی دستگاه‌های صوتی";
    devices.addEventListener("click",async()=>{
      try{const all=await navigator.mediaDevices.enumerateDevices();const names=all.filter(x=>x.kind==="audioinput"||x.kind==="audiooutput").map(x=>(x.kind==="audioinput"?"میکروفون: ":"بلندگو: ")+(x.label||"دستگاه صوتی"));content.textContent="";(names.length?names:["دستگاه صوتی شناسایی نشد."]).forEach(line=>{const p=document.createElement("p");p.textContent=line;content.append(p);});}
      catch{classroomSetStatus(state,"مرورگر اجازهٔ بررسی دستگاه‌ها را نداد.");}
    });card.append(devices);
  }
  overlay.addEventListener("click",event=>{if(event.target===overlay)overlay.remove();});
  overlay.append(card);state.studio.append(overlay);
}
function classroomShowMenu(state){
  const old=state.studio.querySelector(".pv-classroom-overflow-menu");
  if(old){old.remove();return;}
  const menu=document.createElement("div");menu.className="pv-classroom-overflow-menu";
  [["user-info","User Info"],["connection-status","Connection Status"],["settings","Settings"],["exit","Exit"]].forEach(([action,label])=>{
    const item=document.createElement("button");item.type="button";item.textContent=label;
    item.addEventListener("click",async()=>{
      menu.remove();
      if(action==="user-info"){
        classroomMenuDialog(state,"User Info",[
          "نام: "+(portalUser?.fullName||"کاربر"),
          "نام کاربری: "+(portalUser?.username||"—"),
          "نقش: "+(labels[String(portalUser?.role||"").toLowerCase()]||portalUser?.role||"کاربر"),
          "کلاس: "+state.className,
          "شناسه کاربر: "+(portalUser?.id??"—")
        ]);
      }else if(action==="connection-status"){
        const lines=["وضعیت اینترنت مرورگر: "+(navigator.onLine?"متصل":"قطع")];
        if(state.mediaEngine==="livekit")lines.push("موتور رسانه‌ای: LiveKit SFU · وضعیت: "+(state.room?.state||"قطع"));
        else if(!state.peers.size)lines.push("هنوز اتصال رسانه‌ای فعالی ثبت نشده است.");
        for(const [id,pc] of state.peers)lines.push((state.peerNames.get(id)||"شرکت‌کننده")+" · اتصال: "+pc.connectionState+" · ICE: "+pc.iceConnectionState+" · سیگنال: "+pc.signalingState);
        classroomMenuDialog(state,"Connection Status",lines);
      }else if(action==="settings"){
        classroomMenuDialog(state,"Settings",[
          "صدای کلاس: از دکمهٔ فعال‌سازی صدا استفاده کن.",
          "دوربین و میکروفون: دانش‌آموز فقط پس از اجازهٔ دبیر می‌تواند آن‌ها را روشن کند.",
          "برای تغییر مجوزهای مرورگر، تنظیمات سایت را از نوار آدرس مرورگر باز کن."
        ],true);
      }else if(action==="exit"){
        await classroomClose(true);await go("virtualClass");
      }
    });
    menu.append(item);
  });
  state.studio.querySelector(".pv-classroom-session-head")?.append(menu);
}
function classroomAnnounceRecording(state,message){
  classroomAddChat(state,message,"پیوند",true);
  if(state.mediaEngine==="livekit"){
    request("classrooms/"+state.classId+"/chat","POST",{message}).then(d=>{
      if(d.message)state.chatCursor=Math.max(state.chatCursor,Number(d.message.id)||0);
    }).catch(()=>classroomSetStatus(state,"اطلاع‌رسانی ضبط به همهٔ افراد کلاس ارسال نشد."));
    return;
  }
  const payload=JSON.stringify({kind:"chat",message,senderName:"پیوند"});
  for(const channel of state.channels.values())if(channel.readyState==="open")try{channel.send(payload)}catch{}
}
async function classroomStartRecording(state){
  if(!state||state.recording||!state.studio)return;
  if(!navigator.mediaDevices?.getDisplayMedia||typeof MediaRecorder==="undefined"){
    classroomSetStatus(state,"ضبط صفحه در این مرورگر پشتیبانی نمی‌شود؛ از مرورگر به‌روز روی رایانه استفاده کن.");
    return;
  }
  if(!confirm("ضبط، تصویر صفحهٔ کلاس و صدای قابل‌دریافت را روی همین دستگاه ذخیره می‌کند و به سرور پیوند ارسال نمی‌شود. پیش از شروع، همهٔ شرکت‌کنندگان را مطلع کن و رضایت لازم را بگیر. ادامه می‌دهی؟"))return;
  try{
    const capture=await navigator.mediaDevices.getDisplayMedia({video:true,audio:true});
    const mimeTypes=["video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"];
    const mimeType=mimeTypes.find(type=>MediaRecorder.isTypeSupported(type))||"";
    const recorder=new MediaRecorder(capture,mimeType?{mimeType}:undefined);
    state.recording=true;state.recordingStream=capture;state.recorder=recorder;state.recordingChunks=[];
    const button=state.studio.querySelector("#pvClassroomRecord");
    if(button){button.textContent="⏹ توقف ضبط";button.dataset.recording="1";}
    recorder.ondataavailable=event=>{if(event.data?.size)state.recordingChunks.push(event.data)};
    recorder.onerror=()=>classroomSetStatus(state,"در ضبط مشکلی پیش آمد؛ ضبط را متوقف و دوباره امتحان کن.");
    recorder.onstop=()=>{
      const chunks=state.recordingChunks||[];
      if(chunks.length){
        const blob=new Blob(chunks,{type:recorder.mimeType||"video/webm"});
        const url=URL.createObjectURL(blob),link=document.createElement("a");
        link.href=url;link.download="Payvand-Class-"+String(state.className||"Class").replace(/[^\p{L}\p{N}-]+/gu,"-")+".webm";
        document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
        classroomSetStatus(state,"ضبط پایان یافت؛ فایل ویدئو روی دستگاهت ذخیره شد.");
      }else classroomSetStatus(state,"فایل ضبطی دریافت نشد؛ ممکن است مرورگر ضبط را پشتیبانی نکند.");
      capture.getTracks().forEach(track=>track.stop());
      state.recording=false;state.recordingStream=null;state.recorder=null;state.recordingChunks=[];
      const control=state.studio?.querySelector("#pvClassroomRecord");
      if(control){control.textContent="● ضبط کلاس";control.dataset.recording="0";}
    };
    const videoTrack=capture.getVideoTracks()[0];
    if(videoTrack)videoTrack.addEventListener("ended",()=>{if(recorder.state!=="inactive")recorder.stop()},{once:true});
    recorder.start(1000);
    classroomAnnounceRecording(state,"ضبط کلاس با اطلاع‌رسانی آغاز شد.");
    classroomSetStatus(state,"ضبط فعال است؛ تصویر صفحهٔ کلاس روی دستگاه معلم ذخیره می‌شود، نه روی سرور.");
  }catch(error){
    classroomSetStatus(state,"ضبط شروع نشد یا مجوز ضبط صفحه داده نشد: "+(error.message||""));
  }
}
function classroomStopRecording(state){
  if(!state?.recorder||state.recorder.state==="inactive")return;
  classroomAnnounceRecording(state,"ضبط کلاس متوقف شد؛ فایل روی دستگاه معلم ذخیره می‌شود.");
  try{state.recorder.stop()}catch{}
}
async function classroomClose(sendServer){
  const state=activeClassroom;if(!state)return;
  if(state.recorder&&state.recorder.state!=="inactive")classroomStopRecording(state);
  activeClassroom=null;state.closed=true;
  clearInterval(state.signalTimer);clearInterval(state.peopleTimer);clearInterval(state.heartbeatTimer);clearInterval(state.chatTimer);clearInterval(state.boardTimer);clearInterval(state.requestTimer);clearInterval(state.materialsTimer);clearInterval(state.videoTimer);
  for(const timer of state.restartTimers?.values()||[])clearTimeout(timer);
  state.restartTimers?.clear();
  for(const pc of state.peers.values())try{pc.close()}catch{}
  state.localStream?.getTracks().forEach(track=>track.stop());
  if(state.room){try{await state.room.disconnect();}catch{}state.room=null;}
  if(sendServer)try{await request("classrooms/"+state.classId+"/"+(state.isHost?"end":"leave"),"POST",{});}catch{}
}
async function classroomEnter(area,classId,className,action){
  if(activeClassroom)await classroomClose(true);
  const studio=area.querySelector("#pvClassroomStudio");
  if(!studio)return;
  studio.innerHTML='<div class="pv-classroom-loading"><span class="pv-classroom-spinner"></span><b>در حال آماده‌سازی کلاس '+esc(className)+'</b><small>اتاق اختصاصی پیوند در حال بازشدن است…</small></div>';
  try{
    if(action==="start")await request("classrooms/"+classId+"/start","POST",{});
    const joined=await request("classrooms/"+classId+"/join","POST",{});
    const state={classId:Number(classId),className,isHost:!!joined.isHost,isTeacher:!!joined.isTeacher,isManager:!!joined.isManager,hostId:Number(joined.hostId),canSpeak:!!joined.canSpeak,
      roomId:joined.roomId,signalCursor:0,signalsBusy:false,peopleBusy:false,closed:false,mediaEngine:"livekit",room:null,peers:new Map(),peerNames:new Map(),pendingCandidates:new Map(),restartTimers:new Map(),restartAttempts:new Map(),permissions:{},boardCursor:0,boardBusy:false,requestsBusy:false,materialsBusy:false,
      channels:new Map(),participants:[],localStream:null,signalTimer:null,peopleTimer:null,heartbeatTimer:null,chatTimer:null,boardTimer:null,requestTimer:null,materialsTimer:null,videoTimer:null,chatCursor:0,chatBusy:false};
    activeClassroom=state;
    studio.innerHTML='<div class="pv-classroom-session-head"><div><span class="pv-classroom-session-live"><i></i> کلاس زنده</span><h3>'+esc(className)+'</h3><small>حداکثر ۲۵ شرکت‌کننده · دوربین دانش‌آموزان با اجازهٔ دبیر</small></div><div class="pv-classroom-head-actions"><button type="button" data-toggle-panel="people">بستن شرکت‌کنندگان</button><button type="button" data-toggle-panel="chat">بستن گفت‌وگو</button><button type="button" class="pv-classroom-menu-button" data-classroom-menu aria-label="منوی کلاس" title="منوی کلاس">⋮</button><button type="button" class="pv-classroom-fullscreen" id="pvClassroomFullscreen" title="نمایش تمام‌صفحه">⛶ تمام‌صفحه</button><button type="button" id="pvClassroomRecord" class="pv-classroom-record" data-recording="0">● ضبط کلاس</button><button type="button" class="pv-classroom-exit" id="pvClassroomExit">'+(state.isHost?"پایان کلاس":"خروج از کلاس")+'</button></div></div>'+
      '<div class="pv-classroom-session-grid"><main class="pv-classroom-main"><div class="pv-video-grid" id="pvClassroomVideoGrid"></div><div class="pv-classroom-controls" id="pvClassroomControls"><button type="button" data-media="audio">میکروفون خاموش</button><button type="button" data-media="video">دوربین خاموش</button><button type="button" data-audio-unlock>فعال‌سازی صدای کلاس</button><button type="button" data-hand '+(state.isHost||state.isTeacher||state.isManager?'hidden':'')+'>✋ دست بلند کردن</button></div>'+
      '<div class="pv-classroom-request-tools"><b>درخواست از دبیر</b><button type="button" data-request-permission="help">کمک می‌خواهم</button><button type="button" data-request-permission="microphone">اجازه میکروفون</button><button type="button" data-request-permission="camera">اجازه دوربین</button><button type="button" data-request-permission="board">اجازه نوشتن روی تخته</button><button type="button" data-request-permission="materials">دسترسی به فایل درس</button></div>'+
      '<section class="pv-classroom-board"><header><b>تخته وایت‌برد کلاس</b><span>نوشتن و ترسیم هم‌زمان</span></header><div class="pv-classroom-board-tools"><button type="button" id="pvBoardDraw">قلم</button><button type="button" id="pvBoardText">نوشتن متن</button><button type="button" id="pvBoardClear">پاک‌کردن تخته</button></div><canvas id="pvClassroomBoard" aria-label="تخته وایت‌برد کلاس"></canvas></section>'+
      '<section class="pv-classroom-materials"><header><b>تختهٔ نمایش و محتوای درس</b><span>PDF و تصویر · بازشدن خودکار پس از بارگذاری</span></header>'+((state.isTeacher||state.isManager)?'<label class="pv-classroom-upload">بارگذاری فایل درس یا تصویر<input type="file" id="pvClassroomUpload" accept="application/pdf,image/png,image/jpeg,image/webp"></label>':'')+'<div id="pvClassroomMaterialsList"></div><div id="pvClassroomMaterialViewer"></div></section>'+
      '<div class="pv-classroom-status" id="pvClassroomStatus">در حال برقراری ارتباط مستقیم…</div></main>'+
      '<aside class="pv-classroom-side"><section class="pv-classroom-panel pv-classroom-people-panel"><header><b>شرکت‌کنندگان</b><span id="pvClassroomCount">۰ / ۲۵</span></header><div id="pvClassroomPeople"></div><div id="pvClassroomRequests"></div></section><section class="pv-classroom-panel pv-classroom-chat-panel"><header><b>گفت‌وگوی کلاس</b><span>پیام‌های همین جلسه</span></header><div class="pv-classroom-chat-log" id="pvClassroomChatLog"></div><div class="pv-classroom-chat-compose"><input id="pvClassroomChatInput" maxlength="500" placeholder="پیام خود را بنویس…"><button type="button" id="pvClassroomChatSend">ارسال</button></div></section></aside></div>'
    state.videoGrid=studio.querySelector("#pvClassroomVideoGrid");state.statusNode=studio.querySelector("#pvClassroomStatus");
    state.peopleNode=studio.querySelector("#pvClassroomPeople");state.countNode=studio.querySelector("#pvClassroomCount");
    state.controlsNode=studio.querySelector("#pvClassroomControls");state.chatNode=studio.querySelector("#pvClassroomChatLog");
    state.chatInput=studio.querySelector("#pvClassroomChatInput");if(state.isTeacher||state.isManager)studio.querySelector(".pv-classroom-request-tools")?.remove();state.studio=studio;state.requestsNode=studio.querySelector("#pvClassroomRequests");state.boardCanvas=studio.querySelector("#pvClassroomBoard");state.boardDrawButton=studio.querySelector("#pvBoardDraw");state.boardTextButton=studio.querySelector("#pvBoardText");state.boardClearButton=studio.querySelector("#pvBoardClear");state.materialsList=studio.querySelector("#pvClassroomMaterialsList");state.materialViewer=studio.querySelector("#pvClassroomMaterialViewer");
    classroomSetStatus(state,"در حال اتصال به موتور امن کلاس…");
    await classroomConnectLiveKit(state);
    state.controlsNode.querySelectorAll("[data-media]").forEach(btn=>btn.addEventListener("click",async()=>{btn.disabled=true;try{await classroomLiveKitToggleMedia(state,btn.dataset.media);}catch(error){classroomSetStatus(state,error.message);}finally{btn.disabled=false;}}));
    studio.querySelectorAll("[data-toggle-panel]").forEach(btn=>btn.addEventListener("click",()=>classroomToggleSidePanel(state,btn.dataset.togglePanel)));
    studio.querySelectorAll("[data-request-permission]").forEach(btn=>btn.addEventListener("click",()=>classroomRequestPermission(state,btn.dataset.requestPermission)));
    studio.querySelector("#pvClassroomUpload")?.addEventListener("change",event=>classroomUploadMaterial(state,event.target.files?.[0]));
    classroomSetupBoard(state);
    state.controlsNode.querySelector("[data-audio-unlock]")?.addEventListener("click",()=>classroomUnlockAudio(state));
    studio.querySelector("[data-classroom-menu]")?.addEventListener("click",()=>classroomShowMenu(state));
    const recordButton=studio.querySelector("#pvClassroomRecord");
    if(!(state.isHost||state.isTeacher||state.isManager))recordButton?.remove();
    recordButton?.addEventListener("click",()=>{if(state.recording)classroomStopRecording(state);else classroomStartRecording(state)});
    const fullscreenButton=studio.querySelector("#pvClassroomFullscreen");
    fullscreenButton?.addEventListener("click",async()=>{
      try{
        if(studio.classList.contains("pv-fullscreen-fallback")){studio.classList.remove("pv-fullscreen-fallback");fullscreenButton.textContent="⛶ تمام‌صفحه";return;}
        if(document.fullscreenElement){await document.exitFullscreen();return;}
        if(studio.requestFullscreen){await studio.requestFullscreen();fullscreenButton.textContent="⤢ خروج از تمام‌صفحه";}
        else{studio.classList.add("pv-fullscreen-fallback");fullscreenButton.textContent="⤢ خروج از تمام‌صفحه";}
      }catch{
        studio.classList.add("pv-fullscreen-fallback");fullscreenButton.textContent="⤢ خروج از تمام‌صفحه";
      }
    });
    document.addEventListener("fullscreenchange",()=>{if(fullscreenButton&&document.fullscreenElement!==studio&&!studio.classList.contains("pv-fullscreen-fallback"))fullscreenButton.textContent="⛶ تمام‌صفحه";});
    studio.addEventListener("keydown",event=>{if(event.key==="Escape"&&studio.classList.contains("pv-fullscreen-fallback")){studio.classList.remove("pv-fullscreen-fallback");fullscreenButton.textContent="⛶ تمام‌صفحه";}});
    state.controlsNode.querySelector("[data-hand]")?.addEventListener("click",()=>classroomRequestPermission(state,"microphone"));
    studio.querySelector("#pvClassroomChatSend").addEventListener("click",()=>classroomSendChat(state));
    state.chatInput.addEventListener("keydown",event=>{if(event.key==="Enter")classroomSendChat(state)});
    studio.querySelector("#pvClassroomExit").addEventListener("click",async()=>{
      const host=state.isHost;await classroomClose(true);if(host)await go("virtualClass");else await go("virtualClass");
    });
    await classroomSyncParticipants(state);
    classroomRefreshControls(state);
    classroomSetStatus(state,state.localStream.getTracks().length?"برای فعال‌کردن رسانه از کنترل‌های پایین استفاده کن.":"وارد کلاس شدی؛ این دستگاه فعلاً رسانهٔ قابل‌دسترسی ندارد.");
    state.peopleTimer=setInterval(()=>{classroomSyncParticipants(state);classroomLoadPermissions(state);if(state.isTeacher||state.isManager)classroomLoadRequests(state);},3000);
    await classroomLoadPermissions(state);await classroomLoadRequests(state);await classroomLoadBoard(state);await classroomLoadMaterials(state);
    state.boardTimer=setInterval(()=>classroomLoadBoard(state),1200);state.requestTimer=setInterval(()=>classroomLoadRequests(state),2500);state.materialsTimer=setInterval(()=>classroomLoadMaterials(state),5000);
    
    await classroomLoadChat(state);
    state.chatTimer=setInterval(()=>classroomLoadChat(state),1800);
    state.heartbeatTimer=setInterval(()=>request("classrooms/"+state.classId+"/heartbeat","POST",{}).catch(()=>{}),10000);
    if(state.mediaEngine!=="livekit")classroomProcessSignals(state);
  }catch(error){
    if(activeClassroom)await classroomClose(true);
    studio.innerHTML='<div class="pv-classroom-error"><b>ورود به کلاس انجام نشد</b><p>'+esc(error.message)+'</p><button type="button" class="btn secondary" id="pvClassroomRetry">بازگشت به فهرست کلاس‌ها</button></div>';
    studio.querySelector("#pvClassroomRetry")?.addEventListener("click",()=>go("virtualClass"));
  }
}
function mountVirtualClassroom(area){
  area.querySelectorAll("[data-pv-room-action]").forEach(button=>{
    button.addEventListener("click",()=>classroomEnter(area,button.dataset.classId,button.dataset.className,button.dataset.pvRoomAction));
  });
}
function field(label,id,placeholder="",type="text"){return '<label>'+esc(label)+'<input id="'+id+'" type="'+type+'" placeholder="'+esc(placeholder)+'"></label>'}
function textArea(label,id,placeholder=""){return '<label class="wide">'+esc(label)+'<textarea id="'+id+'" placeholder="'+esc(placeholder)+'"></textarea></label>'}
function button(label,id){return '<button class="btn primary" id="'+id+'" type="button">'+esc(label)+'</button>'}
async function render(key){
 try{
  let title="",desc="",content="";
  if(key==="home"){
   if(homeSlideTimer){clearInterval(homeSlideTimer);homeSlideTimer=null}
   if(homeProgressTimer){clearInterval(homeProgressTimer);homeProgressTimer=null}
   const d=await request("overview"),s=d.stats||{},posts=d.announcements||[];
   title="خانه";desc="خوش آمدی، "+(portalUser.fullName||portalUser.username)+" · "+(labels[portalUser.role]||portalUser.role);
   const slides=[
    ["یادگیری، در یک قدمی تو","کلاس زنده و تجربه‌ای نزدیک‌تر به کلاس واقعی مدرسه.","ورود به کلاس مجازی","virtualClass","video","blue","کلاس مجازی","01"],
    ["همیشه در جریان گفتگوها","با دوستان و هم‌کلاسی‌ها در ارتباط باش؛ ساده، سریع و یک‌جا.","رفتن به پیام‌رسان","messages","message","teal","ارتباط مدرسه","02"],
    ["امروزت را هوشمندانه بچین","تکلیف‌ها، برنامهٔ هفتگی و منابع درسی همیشه همراه تو هستند.","دیدن تکلیف‌های امروز","dailyTasks","clipboard","violet","مسیر یادگیری","03"]
   ];
   content+='<section class="pv-home-carousel pv-home-hero"><div class="pv-home-slides">'+slides.map((x,i)=>'<article class="pv-home-slide tone-'+x[5]+' '+(i===0?'active':'')+'" data-home-slide="'+i+'"><div class="pv-home-copy"><span class="pv-home-eyebrow"><i></i>'+x[6]+'</span><h2>'+x[0]+'</h2><p>'+x[1]+'</p><button class="pv-home-cta" type="button" data-go="'+x[3]+'">'+x[2]+' <b>←</b></button></div><div class="pv-home-art" aria-hidden="true"><div class="pv-home-orbit orbit-one"></div><div class="pv-home-orbit orbit-two"></div><div class="pv-home-art-glow"></div><div class="pv-home-art-icon">'+iconSvg(x[4],78)+'</div><span class="pv-home-art-chip chip-top">'+iconSvg("spark",17)+' پیوند</span><span class="pv-home-art-chip chip-bottom">'+x[7]+' / 03</span></div></article>').join("")+'</div><div class="pv-home-controls">'+slides.map((x,i)=>'<button type="button" class="pv-home-dot '+(i===0?'active':'')+'" data-home-dot="'+i+'" aria-label="اسلاید '+(i+1)+'"></button>').join("")+'<span class="pv-home-progress"><i id="pvHomeProgress"></i></span><b id="pvHomeCount">۰۱ / ۰۳</b><button type="button" id="pvHomePause" aria-label="توقف اسلایدها">Ⅱ</button></div></section>';
   const quick=[["class","کلاس‌ها","classes","شش کلاس رسمی پایه‌های هفتم تا نهم"],["message","پیام‌رسان","messages","گفت‌وگوهای خصوصی و گروهی"],["users","گروه‌های من","groups","همراهی با هم‌کلاسی‌ها"],["video","کلاس مجازی","virtualClass","حضور در کلاس زنده"],["sun","تکلیف روزانه","dailyTasks","کارهای امروز مدرسه"],["calendar","برنامه هفتگی","timetable","برنامهٔ کلاس‌ها"],["book","کتابخانه","library","کتاب‌ها و منابع درسی"]];
   content+='<section class="pv-home-apps"><div class="pv-home-section-title"><div><small>همه‌چیز در دسترس تو</small><h2>فضای پیوند</h2></div><span>دسترسی سریع</span></div><div class="pv-home-app-grid">'+quick.map((x,i)=>'<button type="button" class="pv-home-app app-'+i+'" data-go="'+x[2]+'"><span class="pv-home-app-icon">'+iconSvg(x[0],25)+'</span><b>'+x[1]+'</b><small>'+x[3]+'</small><em>←</em></button>').join("")+'</div></section>';
   const metric=[["clipboard",s.assignments||0,"تکلیف‌ها","dailyTasks"],["bell",s.announcements||0,"اطلاعیه‌ها","announcements"],["book",s.library||0,"منابع آموزشی","library"]];
   content+='<section class="pv-home-bottom"><div class="pv-home-today"><div class="pv-home-section-title"><div><small>نگاهی به امروز</small><h2>همه‌چیز مرتب و آماده</h2></div><span class="pv-home-live"><i></i> همگام با سامانه</span></div><div class="pv-home-metrics">'+metric.map((x,i)=>'<button type="button" data-go="'+x[3]+'"><i class="metric-'+i+'">'+iconSvg(x[0],20)+'</i><span><b>'+x[1]+'</b><small>'+x[2]+'</small></span><em>←</em></button>').join("")+'</div><button type="button" class="pv-home-timetable" data-go="timetable"><span>'+iconSvg("calendar",22)+'</span><b>برنامهٔ امروزت را ببین</b><small>مشاهدهٔ برنامه هفتگی</small><em>←</em></button></div><div class="pv-home-news-panel"><div class="pv-home-section-title"><div><small>از مدرسه باخبر شو</small><h2>تازه‌ترین اطلاعیه‌ها</h2></div><button type="button" data-go="announcements">مشاهده همه ←</button></div><div class="pv-home-news">'+(posts.length?posts.slice(0,3).map(a=>'<article><i>'+iconSvg("bell",18)+'</i><div><b>'+esc(a.title)+'</b><p>'+esc(a.body)+'</p><small>'+esc(a.authorName||"مدرسه")+' · '+esc(a.createdAt||"")+'</small></div></article>').join(""):empty("هنوز اطلاعیه‌ای منتشر نشده است."))+'</div></div></section>';
  }else if(key==="studyPlanner"){
   if(!["student","representative"].includes(String(portalUser?.role||"student").toLowerCase()))throw Error("این بخش مخصوص دانش‌آموزان است.");
   const saved=await request("study-planner"),plan=saved.plan||null,days=["شنبه","یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه"];
   title="همراه‌درس پیوند";desc="برنامه‌ای شخصی، متعادل و قابل ویرایش بر اساس شرایط و وضعیت درسی تو.";
   content+='<section class="portal-card"><span class="portal-chip">برنامه‌ریز هوشمند</span><h2 style="margin:8px 0">اول شرایطت را به ما بگو</h2><p class="portal-muted">نمره‌ها را تقریبی وارد کن؛ این اطلاعات برای ساخت برنامه شخصی تو استفاده می‌شود.</p><div class="portal-form"><label>ساعت شروع مطالعه<input id="plannerStart" type="time" value="'+esc(plan?.preferences?.start||"15:30")+'"></label><label>ساعت پایان مطالعه<input id="plannerEnd" type="time" value="'+esc(plan?.preferences?.end||"20:30")+'"></label><label>روزهای مدرسه<input id="plannerSchoolDays" value="'+esc(plan?.preferences?.schoolDays||"شنبه تا چهارشنبه")+'"></label><label>ساعت مدرسه<input id="plannerSchoolHours" value="'+esc(plan?.preferences?.schoolHours||"۷:۳۰ تا ۱۳:۳۰")+'"></label><label class="wide">نمره هر درس (هر درس در یک خط؛ مثال: ریاضی: ۱۴)<textarea id="plannerGrades" rows="5" placeholder="ریاضی: ۱۴&#10;علوم: ۱۷&#10;فارسی: ۱۸">'+esc(plan?.preferences?.gradesText||"")+'</textarea></label><label class="wide">توضیحات شخصی و محدودیت‌ها<textarea id="plannerAbout" rows="4" placeholder="مثلاً دوشنبه‌ها کلاس زبان دارم یا پنجشنبه‌ها وقت آزاد بیشتری دارم...">'+esc(plan?.preferences?.about||"")+'</textarea></label><div class="wide"><button type="button" class="btn primary" id="plannerGenerateBtn">ساخت برنامه هفتگی من ✨</button></div></div></section>';
   const schedule=plan?.days||[];
   content+='<section class="portal-card"><div class="portal-inline" style="justify-content:space-between"><div><h3>برنامه هفتگی من</h3><p class="portal-muted">زمان‌ها و فعالیت‌ها را می‌توانی تغییر بدهی.</p></div><span class="portal-chip">قابل ویرایش</span></div><div id="plannerSchedule">'+(schedule.length?schedule.map((d,di)=>'<article class="portal-card" style="margin:12px 0"><h3>'+esc(d.day||days[di])+'</h3><div class="portal-list">'+(d.items||[]).map((x,xi)=>'<div class="portal-inline" style="gap:8px;padding:7px 0"><input type="time" data-plan-time="'+di+'-'+xi+'" value="'+esc(x.time||"")+'" style="max-width:125px"><input data-plan-title="'+di+'-'+xi+'" value="'+esc(x.title||"")+'" maxlength="100" style="flex:1;min-width:120px"><button type="button" class="btn secondary" data-plan-remove="'+di+'-'+xi+'">حذف</button></div>').join("")+'</div><button type="button" class="btn secondary" data-plan-add="'+di+'">+ افزودن فعالیت</button></article>').join(""):empty("هنوز برنامه‌ای نساخته‌ای؛ اطلاعاتت را وارد کن و برنامه بساز."))+'</div><div class="portal-actions"><button type="button" class="btn primary" id="plannerSaveBtn" '+(schedule.length?"":"disabled")+'>ذخیره تغییرات</button><button type="button" class="btn secondary" id="plannerRebuildBtn">ساخت دوباره برنامه</button></div><p id="plannerNotice" class="portal-muted" aria-live="polite"></p></section>';
  }else if(key==="profile"){
   const d=await request("profile"),u=d.profile||{};title="حساب کاربری";desc="پروفایل، مشخصات حساب و اطلاعات نمایشی خودت را مدیریت کن.";
   const avatar=u.avatarData?'<img id="profileAvatarPreview" src="'+esc(u.avatarData)+'" alt="تصویر پروفایل" style="width:104px;height:104px;border-radius:28px;object-fit:cover;border:3px solid var(--line)">':'<div id="profileAvatarPreview" style="width:104px;height:104px;border-radius:28px;display:grid;place-items:center;background:var(--panel2);font-size:32px">'+iconSvg("user",40)+'</div>';
   const created=u.createdAt?new Date(u.createdAt).toLocaleDateString("fa-IR"):"ثبت نشده";
   const role=labels[u.role]||u.role||"کاربر";
   content+='<section class="portal-card" style="padding:22px"><div class="portal-inline" style="align-items:center;gap:18px;flex-wrap:wrap">'+avatar+'<div style="flex:1;min-width:180px"><span class="portal-chip">حساب فعال</span><h2 style="margin:10px 0 4px">'+esc(u.fullName||portalUser.fullName||"کاربر پیوند")+'</h2><p class="portal-muted" style="margin:0">@'+esc(u.username||portalUser.username||"")+'</p><p style="margin:8px 0 0">'+esc(u.bio||"هنوز معرفی کوتاهی ننوشته‌ای.")+'</p></div><div class="portal-actions"><button class="btn secondary" type="button" id="copyProfileIdBtn" data-user-id="'+esc(u.id)+'">کپی شناسه</button></div></div></section>';
   content+='<div class="portal-grade-grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))"><article class="portal-grade-card"><small class="portal-muted">شناسه کاربری</small><h3>#'+esc(u.id)+'</h3><small>برای پیدا کردن و افزودن مخاطب</small></article><article class="portal-grade-card"><small class="portal-muted">نقش در پیوند</small><h3>'+esc(role)+'</h3><small>سطح دسترسی حساب</small></article><article class="portal-grade-card"><small class="portal-muted">عضویت از</small><h3>'+esc(created)+'</h3><small>تاریخ ایجاد حساب</small></article></div>';
   content+='<section class="portal-card"><h3>ویرایش اطلاعات شخصی</h3><p class="portal-muted">نام و تصویر تو در گفت‌وگوها و بخش‌های آموزشی نمایش داده می‌شود.</p><div class="portal-form"><label>نام و نام خانوادگی<input id="profileFullName" maxlength="80" value="'+esc(u.fullName||"")+'" autocomplete="name" required></label><label>نام کاربری<input id="profileUsername" maxlength="24" value="'+esc(u.username||"")+'" autocomplete="username" required><small class="portal-muted">۳ تا ۲۴ حرف انگلیسی، عدد یا زیرخط</small></label><label class="wide">درباره من<textarea id="profileBio" maxlength="160" rows="3" placeholder="علایق درسی یا معرفی کوتاه خودت را بنویس...">'+esc(u.bio||"")+'</textarea><small class="portal-muted">حداکثر ۱۶۰ نویسه</small></label><label class="wide">تصویر پروفایل<input id="profileAvatar" type="file" accept="image/png,image/jpeg,image/webp"><small class="portal-muted">فرمت PNG، JPG یا WebP؛ حداکثر ۳۰۰ کیلوبایت</small></label><div class="wide portal-actions">'+button("ذخیره تغییرات","profileSaveBtn")+'</div></div></section>';
   content+='<section class="portal-card"><h3>اطلاعات و امنیت حساب</h3><div class="portal-list"><div class="portal-inline" style="justify-content:space-between"><span>شناسه ثابت حساب</span><b>#'+esc(u.id)+'</b></div><div class="portal-inline" style="justify-content:space-between"><span>نام کاربری ورود</span><b dir="ltr">@'+esc(u.username||"")+'</b></div><div class="portal-inline" style="justify-content:space-between"><span>نقش حساب</span><b>'+esc(role)+'</b></div></div><p class="portal-muted">برای حفظ امنیت، رمز عبور یا کد ورودت را در اختیار هیچ‌کس قرار نده. تغییر رمز عبور از این صفحه در نسخه فعلی فعال نیست.</p></section>';
  }else if(key==="media"){
   const d=await request("media");title="مدیریت فایل‌ها و رسانه‌ها";desc="فایل‌ها، تصاویر و منابع آموزشی را در یک کتابخانه مشترک نگهداری کن.";
   if(teacher())content+='<form id="pvMediaForm" class="portal-form"><label>عنوان فایل<input id="mediaTitle" maxlength="100" placeholder="عنوان قابل نمایش" required></label><label>دسته‌بندی<select id="mediaCategory"><option>عمومی</option><option>کتاب و جزوه</option><option>تصویر</option><option>صوت</option><option>ویدیو</option><option>فایل آموزشی</option></select></label><label class="wide">توضیحات<textarea id="mediaDescription" maxlength="400" placeholder="توضیح کوتاه درباره فایل"></textarea></label><label class="wide">انتخاب فایل<input id="mediaFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif,audio/*,video/mp4,video/webm,.pdf,.txt" required><small class="portal-muted">حداکثر ۶۵۰ کیلوبایت برای هر فایل در این نسخه</small></label><div class="wide"><button class="btn primary" type="submit">بارگذاری فایل</button></div></form>';
   const items=d.items||[];content+='<div class="portal-list">'+(items.length?items.map(x=>{const url="/api/platform/media/"+x.id+"/download",preview=String(x.mimeType||"").startsWith("image/")?'<img src="'+url+'" alt="'+esc(x.title)+'" style="max-width:100%;max-height:180px;border-radius:12px;object-fit:contain">':String(x.mimeType||"").startsWith("audio/")?'<audio controls src="'+url+'" style="width:100%"></audio>':String(x.mimeType||"").startsWith("video/")?'<video controls src="'+url+'" style="max-width:100%;max-height:220px"></video>':"";return '<article class="portal-card"><div class="portal-inline" style="justify-content:space-between"><div><h3>'+esc(x.title)+'</h3><p>'+esc(x.description||"")+'</p><span class="portal-chip">'+esc(x.category)+'</span><span class="portal-chip">'+esc(x.fileName)+'</span></div><div class="portal-actions"><a class="btn secondary" href="'+url+'" download="'+esc(x.fileName)+'">دریافت فایل</a>'+(x.canDelete?'<button class="btn danger" data-media-delete="'+x.id+'">حذف</button>':"")+'</div></div>'+preview+'<small class="portal-muted">بارگذاری‌کننده: '+esc(x.uploaderName)+' · '+esc(x.createdAt)+'</small></article>'}).join(""):empty("هنوز فایلی بارگذاری نشده است."))+'</div>';
  }else if(key==="attendance"){
   if(!teacher())throw Error("این بخش فقط برای معلم، مدیر و سازنده است.");
   const cls=await request("classes");portalClasses=cls.classes||[];title="حضور و غیاب هوشمند";desc="ثبت وضعیت حضور، غیبت، تأخیر و موجه بودن غیبت دانش‌آموزان.";
   const canRecord=teacher(),today=new Date().toISOString().slice(0,10);
   if(canRecord){
    content+='<div class="portal-form"><label>کلاس<select id="attendanceClass">'+portalClasses.map(c=>'<option value="'+c.id+'">'+esc(c.name)+'</option>').join("")+'</select></label><label>تاریخ<input id="attendanceDate" type="date" value="'+today+'"></label><div class="wide">'+button("نمایش فهرست کلاس","attendanceLoadBtn")+'</div></div><div id="attendanceRoster" class="portal-list">'+empty("کلاس و تاریخ را انتخاب کن و فهرست را نمایش بده.")+'</div>';
   }else{
    const d=await request("attendance");content+='<div class="portal-list">'+((d.records||[]).length?(d.records||[]).map(x=>'<article class="portal-card"><h3>'+esc(x.className)+' · '+esc(x.date)+'</h3><span class="portal-chip">'+esc(({present:"حاضر",absent:"غایب",late:"تأخیر",excused:"غیبت موجه"})[x.status]||x.status)+'</span><p>'+esc(x.note||"بدون توضیح")+'</p></article>').join(""):empty("هنوز سابقه حضور و غیابی برای حساب تو ثبت نشده است."))+'</div>';
   }
  }else if(key==="classMembers"){
    if(!manager())throw Error("این بخش فقط برای مدیر و سازنده است.");
    const d=await request("classes");portalClasses=d.classes||[];
    title="مدیریت اعضای کلاس‌ها";desc="هر کلاس را باز کن تا فهرست اعضا و دبیران را در پنجره جست‌وجو‌دار مدیریت کنی.";
    const cards=[];
    for(const c of portalClasses){
     const m=await request("classes/"+c.id+"/members"),members=m.members||[];
     const studentMembers=members.filter(x=>["student","representative"].includes(String(x.role||"").toLowerCase()));
     const assignedIds=new Set(studentMembers.map(x=>Number(x.id))),available=(m.availableStudents||[]).filter(x=>!assignedIds.has(Number(x.id))),teachers=m.availableTeachers||[];
     const inner='<div class="portal-form"><b>افزودن دانش‌آموز</b><div class="portal-inline"><select class="pv-manage-select" id="enroll-student-'+c.id+'"><option value="">انتخاب دانش‌آموز</option>'+available.map(x=>'<option value="'+x.id+'">'+esc(x.fullName)+' · @'+esc(x.username)+' · #'+x.id+'</option>').join("")+'</select><button type="button" class="btn primary" data-enroll-class="'+c.id+'">افزودن به کلاس</button></div></div>'+
      '<div class="portal-form"><b>عضویت دبیران در این کلاس</b><div class="portal-inline"><select class="pv-manage-select" id="enroll-teacher-'+c.id+'" multiple size="6" style="min-width:220px">'+teachers.map(x=>'<option value="'+x.id+'" '+(x.isAssigned?"selected":"")+'>'+esc(x.fullName)+' · @'+esc(x.username)+'</option>').join("")+'</select><button type="button" class="btn secondary" data-set-teacher="'+c.id+'">ذخیره دبیران انتخاب‌شده</button></div></div>'+
      '<div class="portal-list"><b>دانش‌آموزان عضو کلاس</b>'+(studentMembers.length?studentMembers.map(x=>'<div class="portal-inline pv-manage-row" style="justify-content:space-between;padding:9px 0"><span><b>'+esc(x.fullName)+'</b><small class="portal-muted"> · @'+esc(x.username)+' · '+esc(x.role==="representative"?"نماینده":"دانش‌آموز")+'</small></span><button type="button" class="btn secondary" data-unenroll-class="'+c.id+'" data-user-id="'+x.id+'">حذف از کلاس</button></div>').join(""):empty("هنوز دانش‌آموزی عضو این کلاس نیست."))+'</div>'+
      '<div class="portal-list"><b>دبیران عضو کلاس</b>'+(teachers.filter(x=>x.isAssigned).length?teachers.filter(x=>x.isAssigned).map(x=>'<div class="portal-inline pv-manage-row"><span>'+esc(x.fullName)+' · @'+esc(x.username)+'</span><span class="portal-chip">دبیر</span></div>').join(""):empty("هنوز دبیری برای این کلاس انتخاب نشده است."))+'</div>';
     cards.push('<article class="portal-card pv-manage-name-card" data-class-search="'+esc(c.name.toLowerCase())+'"><button type="button" class="pv-manage-name-button" data-open-class-manage="'+c.id+'" data-class-title="'+esc(c.name)+'">'+esc(c.name)+'</button><template id="manage-class-'+c.id+'">'+inner+'<p class="portal-muted">'+members.length+' عضو · '+teachers.filter(x=>x.isAssigned).length+' دبیر</p></template></article>');
    }
    content='<label class="pv-admin-search-wrap">جست‌وجوی کلاس<input id="pvClassMembersSearch" type="search" placeholder="نام کلاس را بنویس..."></label><div class="portal-list" id="pvClassMembersList">'+(cards.join("")||empty("کلاسی برای مدیریت وجود ندارد."))+'</div>';
   }
   else if(key==="classes"){
   const d=await request("classes");portalClasses=d.classes||[];
   title="کلاس‌ها";desc="شش کلاس رسمی پایه‌های هفتم، هشتم و نهم و تعیین نماینده هر کلاس";
   content="";
   if(teacher())content+='<div class="portal-form">'+field("نام کلاس","className","مثلاً هشتم / کلاس ۲")+field("درس","classSubject","مثلاً ریاضی")+textArea("توضیحات","classDescription")+'<div class="wide">'+button("ساخت کلاس","createClassBtn")+'</div></div>';
   const classCards=[];
   for(const c of portalClasses){
    let repUi="";
    if(manager()){
     try{
      const m=await request("classes/"+c.id+"/members"),members=m.members||[],studentMembers=members.filter(x=>["student","representative"].includes(String(x.role||"").toLowerCase())),assigned=new Set(members.map(x=>Number(x.id)));
      const available=(m.availableStudents||[]).filter(x=>!assigned.has(Number(x.id)));
      const teachers=m.availableTeachers||[];
      repUi='<div class="portal-form"><b>دبیران این کلاس (امکان انتخاب چند دبیر)</b><div class="portal-inline"><select id="teacher-'+c.id+'" multiple size="5" style="min-width:220px">'+teachers.map(x=>'<option value="'+x.id+'" '+(x.isAssigned?"selected":"")+'>'+esc(x.fullName)+' · @'+esc(x.username)+'</option>').join("")+'</select><button class="btn secondary" data-set-teacher="'+c.id+'">ذخیره دبیران انتخاب‌شده</button></div><small class="portal-muted">برای انتخاب چند دبیر، کلید Ctrl را نگه دار و روی نام‌ها بزن.</small></div><div class="portal-form"><b>افزودن دانش‌آموز به کلاس</b><div class="portal-inline"><select id="add-student-'+c.id+'" multiple size="5" style="min-width:220px"><option value="">انتخاب دانش‌آموز</option>'+available.map(x=>'<option value="'+x.id+'">'+esc(x.fullName)+' · @'+esc(x.username)+' #'+x.id+'</option>').join("")+'</select><button class="btn secondary" data-add-student="'+c.id+'">افزودن به کلاس</button></div></div>';
      repUi+='<div class="portal-form"><b>اعضای این کلاس</b>'+(members.length?studentMembers.map(x=>'<div class="portal-inline pv-manage-row"><span>'+esc(x.fullName)+' · '+esc(x.role==="representative"?"نماینده":"دانش‌آموز")+'</span><button class="btn secondary" data-remove-student="'+c.id+'" data-user-id="'+x.id+'">حذف از کلاس</button></div>').join(""):'<p class="portal-muted">هنوز دانش‌آموزی به این کلاس اختصاص داده نشده است.</p>')+'</div>';
      repUi+='<div class="portal-inline"><select id="rep-'+c.id+'"><option value="">انتخاب نماینده کلاس</option>'+members.filter(x=>["student","representative"].includes(x.role)).map(x=>'<option value="'+x.id+'" '+(x.isRepresentative?"selected":"")+'>'+esc(x.fullName)+' · #'+x.id+'</option>').join("")+'</select><button class="btn secondary" data-set-rep="'+c.id+'">ثبت نماینده</button></div>';
      const current=members.find(x=>x.isRepresentative);if(current)repUi+='<p class="portal-muted">نماینده فعلی: '+esc(current.fullName)+'</p><button class="btn secondary" data-remove-rep="'+c.id+'">عزل نماینده</button>';
     }catch(e){repUi='<p class="portal-muted">فهرست اعضا هنوز در دسترس نیست: '+esc(e.message)+'</p>'}
    }
    if(manager()){classCards.push('<article class="portal-card pv-manage-name-card" data-class-search="'+esc(c.name.toLowerCase())+'"><button type="button" class="pv-manage-name-button" data-open-class-manage="'+c.id+'" data-class-title="'+esc(c.name)+'">'+esc(c.name)+'</button><template id="manage-class-'+c.id+'"><p class="portal-muted">'+esc(c.subject)+' · '+esc(c.description)+'</p><span class="portal-chip">دبیران</span>'+classTeacherButton(c)+(c.groupId?'<button class="btn primary" data-group="'+c.groupId+'">ورود به گفت‌وگوی کلاس</button>':"")+(teacher()?'<button type="button" class="portal-chip pv-code-toggle" data-class-code="'+esc(c.joinCode)+'" data-visible="0">نمایش کد عضویت</button>':"")+repUi+'</template></article>');}else{classCards.push('<article class="portal-card"><h3>'+esc(c.name)+'</h3><p>'+esc(c.subject)+' · '+esc(c.description)+'</p><span class="portal-chip">دبیران</span>'+classTeacherButton(c)+(c.groupId?'<button class="btn primary" data-group="'+c.groupId+'">ورود به گفت‌وگوی کلاس</button>':"")+(teacher()?'<button type="button" class="portal-chip pv-code-toggle" data-class-code="'+esc(c.joinCode)+'" data-visible="0">نمایش کد عضویت</button>':"")+repUi+'</article>');}
   }
   if(manager())content+='<label class="pv-admin-search-wrap">جست‌وجوی کلاس<input id="pvClassesSearch" type="search" placeholder="نام کلاس را بنویس..."></label>';content+='<div class="portal-list" id="pvClassesList">'+(classCards.join("")||empty("هنوز عضو کلاسی نیستی."))+'</div>';
  }else if(key==="groups"){
   const d=await request("groups");title="گروه‌ها";desc="گروه‌های گفت‌وگو و همکاری";
   content=(teacher()?'<div class="portal-form">'+field("نام گروه","groupTitle","مثلاً گروه علوم")+textArea("توضیحات","groupDescription")+'<div class="wide">'+button("ساخت گروه","createGroupBtn")+'</div></div>':"")+'<div class="portal-list">';
   const items=d.groups||[];
   content+=items.length?items.map(g=>'<article class="portal-card"><h3>'+esc(g.title)+' · #'+g.id+'</h3><p>'+esc(g.description)+'</p><span class="portal-chip">'+esc(g.memberCount)+' عضو</span><div class="portal-actions">'+(g.isMember?'<button class="btn primary" data-group="'+g.id+'">ورود به گفت‌وگو</button><button class="btn secondary" data-group-members="'+g.id+'">اعضای گروه</button>':'<button class="btn primary" data-join-group="'+g.id+'">عضویت در گروه</button>')+'</div></article>').join(""):empty("گروهی وجود ندارد.");
   content+='</div>';
  }else if(key==="channels"){
   const d=await request("channels");title="کانال‌ها";desc="کانال‌های پیوند و تازه‌ترین پیام‌های منتشرشده";
   const items=d.channels||[];
   content='<div class="portal-card"><div class="portal-inline" style="justify-content:space-between;align-items:center"><div><h3>فضای انتشار و اطلاع‌رسانی</h3><p>کانال‌های ساخته‌شده در این بخش نمایش داده می‌شوند.</p></div><button class="btn primary" data-go="messages">ساخت کانال جدید +</button></div></div><div class="portal-list">'+(items.length?items.map(c=>'<article class="portal-card"><div class="portal-inline" style="justify-content:space-between"><div><h3>'+esc(c.title)+'</h3><p>'+esc(c.description||"کانال پیوند")+'</p><span class="portal-chip">'+esc(c.memberCount||0)+' عضو</span></div><button class="btn primary" data-open-channel="'+c.id+'" data-channel-title="'+esc(c.title)+'">مشاهده کانال</button></div></article>').join(""):empty("هنوز کانالی ساخته نشده است. برای ساخت کانال از دکمه + در پیام‌رسان استفاده کن."))+'</div>';
  }else if(key==="announcements"){
   const pair=await Promise.all([request("announcements"),request("classes")]);const d=pair[0];portalClasses=pair[1].classes||[];
   title="اعلان‌ها و اطلاعیه‌ها";desc="اطلاع‌رسانی رسمی پیوند";
   const selectableClasses=portalClasses.filter(x=>manager()||Number(x.teacherId)===Number(portalUser.id)||x.isMember);
   if(teacher()){
    const audienceUi=["creator","owner"].includes(String(portalUser.role||"").toLowerCase())?'<label>محدوده اعلان<select id="annAudience"><option value="all">سراسری · همه کاربران</option><option value="class">فقط یک کلاس</option></select></label>':'<input id="annAudience" type="hidden" value="class">';
    content+='<div class="portal-form">'+field("عنوان اعلان","annTitle","عنوان مهم")+textArea("متن اعلان","annBody","پیام را واضح و کامل بنویس")+audienceUi+'<label id="annClassWrap">کلاس<select id="annClass">'+selectableClasses.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join("")+'</select></label><div class="wide">'+button("انتشار اعلان","publishAnnBtn")+'</div><p class="portal-muted">اعلان سراسری فقط توسط سازنده منتشر می‌شود.</p></div>';
   }
   const items=d.announcements||[];content+='<div class="portal-list">'+(items.length?items.map(a=>'<article class="portal-card announcement-card '+(a.isRead?"is-read":"is-unread")+'"><div class="announcement-top"><span class="portal-chip">'+(a.audience==="all"?"اعلان سراسری":"اعلان کلاسی")+'</span><span class="portal-muted">'+(a.isRead?"خوانده‌شده":"جدید")+'</span></div><h3>'+esc(a.title)+'</h3><p>'+esc(a.body)+'</p><small class="portal-muted">'+esc(a.authorName)+' · '+esc(a.createdAt)+'</small>'+((manager()||Number(a.authorId)===Number(portalUser.id))?'<div class="portal-actions"><button class="btn danger" data-delete-announcement="'+a.id+'">حذف اعلان</button></div>':"")+(a.isRead?"":'<div class="portal-actions"><button class="btn secondary" data-read-announcement="'+a.id+'">علامت‌گذاری به‌عنوان خوانده‌شده</button></div>')+'</article>').join(""):empty("اعلانی وجود ندارد."))+'</div>';
  }else if(key==="assignments"){
   const pair=await Promise.all([request("assignments"),request("classes")]);const d=pair[0];portalClasses=pair[1].classes||[];
   title="تکالیف";desc="تکالیف رسمی معلم و پاسخ‌های دانش‌آموزان";
   const selectableClasses=portalClasses.filter(x=>manager()||Number(x.teacherId)===Number(portalUser.id)||x.isMember);
   if(teacher())content+='<div class="portal-form"><label>کلاس<select id="assignmentClass">'+selectableClasses.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join("")+'</select></label>'+field("عنوان تکلیف","assignmentTitle","عنوان")+textArea("شرح تکلیف","assignmentDescription")+field("مهلت تحویل","assignmentDue","","date")+'<div class="wide">'+button("ثبت تکلیف","createAssignmentBtn")+'</div></div>';
   const items=d.assignments||[];content+='<div class="portal-list">'+(items.length?items.map(a=>'<article class="portal-card"><h3>'+esc(a.title)+'</h3><p>'+esc(a.description)+'</p><span class="portal-chip">'+esc(a.className)+'</span><span class="portal-chip">مهلت: '+esc(a.dueAt||"تعیین نشده")+'</span>'+(portalUser.role==="student"||portalUser.role==="representative"?'<textarea id="submission-'+a.id+'" placeholder="پاسخ تکلیف را بنویس...">'+esc(a.mySubmission||"")+'</textarea><button class="btn secondary" data-submit-assignment="'+a.id+'">ثبت پاسخ</button>':"")+'</article>').join(""):empty("تکلیفی برای نمایش وجود ندارد."))+'</div>';
  }else if(key==="dailyTasks"){
   const d=await request("daily-tasks");title="تکلیف روزانه";desc="تکلیف مربوط به امروز · تاریخ مدرسه: "+d.dayKey+" · نماینده آن را از روز قبل ثبت می‌کند.";
   const classes=d.classes||[],tasks=d.tasks||[];
   if(classes.some(c=>Number(c.representativeId)===Number(portalUser.id)))portalUser.role="representative";
   if(classes.length&&(manager()||teacher()||portalUser.role==="representative")){
    content+='<div class="portal-form"><label>کلاس<select id="dailyTaskClass">'+classes.map(c=>'<option value="'+c.id+'">'+esc(c.name)+'</option>').join("")+'</select></label>'+field("عنوان تکلیف روز آینده","dailyTaskTitle","مثلاً حل تمرین صفحه ۴۲")+textArea("توضیحات و جزئیات","dailyTaskDescription","درس، صفحه و تمرین‌ها را بنویس")+'<div class="wide">'+button("ثبت تکلیف روز آینده","saveDailyTaskBtn")+'</div></div>';
   }
   content+='<div class="portal-list">'+(tasks.length?tasks.map(t=>'<article class="portal-card"><h3><span class="portal-chip">'+(t.dayKey===d.dayKey?"امروز":"فردا")+'</span> '+esc(t.className)+' · '+esc(t.title)+'</h3><p>'+esc(t.description)+'</p><span class="portal-chip">ثبت‌کننده: '+esc(t.authorName)+'</span><span class="portal-chip">پاسخ‌ها: '+esc(t.submissionCount)+'</span>'+((manager()||Number(t.createdBy)===Number(portalUser.id))?'<div class="portal-actions"><button class="btn danger" data-delete-daily-task="'+t.id+'">حذف تکلیف</button></div>':"")+(t.dayKey===d.dayKey&&(portalUser.role==="student"||portalUser.role==="representative")?'<textarea id="dailyAnswer-'+t.id+'" placeholder="پاسخ تکلیف امروز...">'+esc(t.mySubmission||"")+'</textarea><button class="btn secondary" data-daily-submit="'+t.id+'">ثبت پاسخ</button>':"")+'</article>').join(""):empty("برای امروز هنوز تکلیفی ثبت نشده است."))+'</div>';
  }else if(key==="quizzes"){
   const pair=await Promise.all([request("quizzes"),request("classes")]);const d=pair[0];portalClasses=pair[1].classes||[];title="آزمون‌ها";desc="آزمون‌های زمان‌دار، تستی و تشریحی";
   const selectableClasses=portalClasses.filter(x=>manager()||Number(x.teacherId)===Number(portalUser.id)||x.isTeacher);
   if(teacher())content+='<div class="portal-form"><h3 class="wide">ساخت آزمون جدید</h3>'+field("عنوان آزمون","quizTitle","مثلاً آزمون فصل اول")+textArea("توضیحات","quizDescription")+'<label>کلاس مقصد<select id="quizClass" required>'+selectableClasses.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join("")+'</select></label>'+field("آخرین مهلت ثبت پاسخ","quizDueAt","","datetime-local")+'<div class="wide"><h4>افزودن سؤال</h4></div><label>نوع سؤال<select id="quizQuestionType"><option value="mcq">تستی</option><option value="essay">تشریحی</option></select></label>'+field("متن سؤال","quizQuestion","صورت سؤال")+ '<label id="quizOptionsWrap">گزینه‌ها (هر گزینه در یک خط)<textarea id="quizOptions" placeholder="گزینه اول&#10;گزینه دوم&#10;گزینه سوم"></textarea></label>'+field("شماره گزینه صحیح","quizCorrect","۱","number")+'<div class="wide portal-actions">'+button("افزودن سؤال به آزمون","addQuizQuestionBtn","secondary")+'<span id="quizDraftCount" class="portal-chip">۰ سؤال آماده</span></div><div class="wide" id="quizDraftList"></div><div class="wide">'+button("انتشار آزمون برای کلاس","createQuizBtn")+'</div></div>';
   const items=d.quizzes||[];content+='<div class="portal-list">'+(items.length?items.map(q=>'<article class="portal-card"><h3>'+esc(q.title)+'</h3><p>'+esc(q.description)+'</p><span class="portal-chip">'+esc(q.questionCount)+' سؤال</span>'+(q.dueAt?'<span class="portal-chip">پایان: '+esc(new Date(q.dueAt).toLocaleString("fa-IR"))+'</span>':"")+(q.canReview?'<button class="btn secondary" data-quiz-results="'+q.id+'">مشاهده پاسخ‌های دانش‌آموزان</button>':(q.submitted?'<span class="portal-chip">پاسخ ثبت شده</span>':(q.dueAt&&Date.parse(q.dueAt)<=Date.now()?'<span class="portal-chip">مهلت تمام شده</span>':'<button class="btn secondary" data-quiz="'+q.id+'">ورود به آزمون</button>')))+'</article>').join(""):empty("هنوز آزمونی منتشر نشده است."))+'</div>';
  }else if(key==="virtualClass"){
   const pair=await Promise.all([request("classes"),request("classrooms")]);
   const all=pair[0].classes||[],rooms=pair[1].rooms||[],roomMap=new Map(rooms.map(r=>[String(r.classId),r]));
   const role=String(portalUser?.role||"student").toLowerCase();
   const visible=manager()?all:(role==="teacher"?all.filter(c=>Number(c.teacherId)===Number(portalUser.id)||c.isTeacher):all.filter(c=>c.isMember));
   title="کلاس مجازی";desc="کلاس زنده، گفت‌وگوی درون‌کلاسی و مدیریت شرکت‌کنندگان";
   const cards=visible.map(c=>{
    const live=roomMap.get(String(c.id)),canHost=manager()||(role==="teacher"&&(Number(c.teacherId)===Number(portalUser.id)||c.isTeacher));
    const action=live?"join":(canHost?"start":"");
    const buttonText=live?"ورود به کلاس":(canHost?"شروع کلاس":"در انتظار دبیر");
    return '<article class="pv-classroom-class-card '+(live?"is-live":"")+'"><div class="pv-classroom-card-top"><span class="pv-classroom-card-icon">'+iconSvg("video",24)+'</span><span class="pv-classroom-card-state '+(live?"is-live":"")+'">'+(live?"در حال برگزاری":"اتاق آماده")+'</span></div><h3>'+esc(c.name)+'</h3><p>دبیران: '+classTeacherButton(c)+'</p><small>'+(live?(Number(live.participantCount||0)+" نفر حاضر · ظرفیت ۳۰ نفر"):"هنوز جلسه‌ای شروع نشده است.")+'</small><button type="button" '+(!action?"disabled":"")+' data-pv-room-action="'+action+'" data-class-id="'+esc(c.id)+'" data-class-name="'+esc(c.name)+'">'+buttonText+' '+(live?"←":"")+'</button></article>';
   }).join("");
   content='<section class="pv-classroom"><div class="pv-classroom-hero pv-classroom-hero-pro"><div class="pv-live-mark"><span></span> فضای کلاس زنده پیوند</div><div class="pv-classroom-heading"><div><h2>'+(role==="teacher"?"کلاس‌های تحت تدریس من":"کلاس‌های مجاز من")+'</h2><p>محیط آموزشی یکپارچه با پیوند · تصویر و صدا · گفت‌وگوی جلسه · مدیریت اجازه صحبت</p></div><div class="pv-classroom-hero-icon">'+iconSvg("video",42)+'</div></div><div class="pv-classroom-capacity"><span>'+iconSvg("users",18)+' حداکثر ۳۰ نفر در هر کلاس</span><span>'+iconSvg("shield",18)+' ورود فقط با عضویت مدرسه</span><span>'+iconSvg("clock",18)+' بدون ضبط خودکار</span></div></div><div class="pv-classroom-directory">'+(cards||'<div class="portal-empty">'+(role==="teacher"?"هنوز کلاسی به حساب تو اختصاص داده نشده است.":"هنوز عضو کلاسی نیستی.")+'</div>')+'</div><section class="pv-classroom-studio-wrap"><div class="pv-classroom-studio-title"><div><small>محیط جلسه</small><h3>اتاق زنده کلاس</h3></div><span>کاملاً داخل پیوند</span></div><div id="pvClassroomStudio" class="pv-classroom-studio"><div class="pv-classroom-loading"><span class="pv-classroom-studio-mark">'+iconSvg("video",32)+'</span><b>برای شروع یا ورود، یکی از کلاس‌ها را انتخاب کن</b><small>دانش‌آموز فقط پس از شروع دبیر می‌تواند وارد اتاق شود.</small></div></div></section><p class="pv-classroom-note">این نسخه از ارتباط مستقیم WebRTC استفاده می‌کند تا به سرویس رسانه‌ای پولی وابسته نباشد. کیفیت به اینترنت و سازگاری شبکهٔ شرکت‌کنندگان بستگی دارد؛ در بعضی شبکه‌ها که اتصال مستقیم را مسدود می‌کنند، صدا یا تصویر ممکن است برقرار نشود. برای کلاس‌های بزرگ با کیفیت تضمین‌شده به سرور رسانه‌ای واسط نیاز است.</p></section>';
   const classroomArea=page(title,desc,content);mountVirtualClassroom(classroomArea);return;
  }else if(key==="timetable"){
   const pair=await Promise.all([request("timetable"),request("classes")]);const d=pair[0];portalClasses=pair[1].classes||[];const days=["شنبه","یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه"];
   const selectableClasses=portalClasses.filter(x=>manager()||Number(x.teacherId)===Number(portalUser.id)||x.isMember);
   title="برنامه هفتگی";desc="زمان‌بندی کلاس‌ها";
   if(teacher())content+='<div class="portal-form"><label>کلاس<select id="timeClass">'+selectableClasses.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join("")+'</select></label><label>روز<select id="timeDay">'+days.map((x,i)=>'<option value="'+i+'">'+x+'</option>').join("")+'</select></label>'+field("درس","timeSubject","مثلاً علوم")+field("کلاس/اتاق","timeRoom","اتاق ۲")+field("شروع","timeStart","08:00","time")+field("پایان","timeEnd","09:00","time")+'<div class="wide">'+button("افزودن به برنامه","addTimetableBtn")+'</div></div>';
   const items=d.entries||[];content+='<div class="portal-list">'+(items.length?items.map(t=>'<article class="portal-card"><h3>'+days[t.weekday]+' · '+esc(t.subject||t.className)+'</h3><p>'+esc(t.startTime)+' تا '+esc(t.endTime)+' · '+esc(t.room||"بدون اتاق")+'</p><span class="portal-chip">'+esc(t.className)+'</span></article>').join(""):empty("برنامه‌ای ثبت نشده است."))+'</div>';
  }else if(key==="library"){
   let d;try{d=await request("library")}catch(err){if(err.data?.locked){title="کتابخانه موقتاً بسته است";desc="در زمان برگزاری آزمون، دسترسی کتابخانه برای این کلاس متوقف می‌شود.";content='<section class="portal-card"><h3>آزمون فعال: '+esc(err.data.exam?.title||"آزمون کلاسی")+'</h3><p>'+esc(err.message)+'</p><p>پایان مهلت: '+esc(err.data.exam?.dueAt?new Date(err.data.exam.dueAt).toLocaleString("fa-IR"):"ثبت‌شده در آزمون")+'</p><button class="btn primary" data-go="quizzes">بازگشت به آزمون‌ها</button></section>';return page(title,desc,content);}throw err;}title="کتابخانه دیجیتال";desc="کتاب‌های درسی پایه‌های هفتم، هشتم و نهم و منابع آموزشی";
   content+='<div class="portal-card"><h3>کتاب‌های رسمی درسی</h3><p>برای اطمینان از دریافت نسخه درست و به‌روز، کتاب‌ها از پایگاه رسمی کتاب‌های درسی آموزش‌وپرورش دریافت می‌شوند. سال تحصیلی و پایه را در پایگاه انتخاب کن.</p><div class="portal-grade-grid">'+[
    ["هفتم","پایه هفتم"],["هشتم","پایه هشتم"],["نهم","پایه نهم"]
   ].map(g=>'<article class="portal-grade-card"><h3>پایه '+g[0]+'</h3><p>فهرست کتاب‌های درسی، نسخه PDF و نسخه‌های به‌روز این پایه.</p><a href="https://chap.sch.ir/" target="_blank" rel="noopener noreferrer">مشاهده کتاب‌های '+g[1]+' ↗</a></article>').join("")+'</div><small class="portal-muted">منبع رسمی: پایگاه کتاب‌های درسی سازمان پژوهش و برنامه‌ریزی آموزشی</small></div>';
   if(teacher())content+='<div class="portal-card"><h3>افزودن کتاب یا منبع جدید</h3><p class="portal-muted">می‌توانی لینک وارد کنی یا فایل PDF را مستقیم بارگذاری کنی.</p><div class="portal-form">'+field("عنوان منبع","libTitle","عنوان")+field("دسته‌بندی","libCategory","مثلاً پایه هشتم / علوم")+textArea("توضیحات","libDescription")+field("نشانی اینترنتی (اختیاری)","libUrl","https://...","url")+'<label class="wide">یا انتخاب فایل PDF<input id="libPdfFile" type="file" accept="application/pdf,.pdf"><small class="portal-muted">فقط PDF؛ حداکثر ۶۵۰ کیلوبایت در این نسخه. یکی از لینک یا فایل را انتخاب کن.</small></label><div class="wide">'+button("افزودن به کتابخانه","addLibraryBtn")+'</div></div></div>';
   content+='<section class="portal-card bookdar-panel"><div class="portal-inline"><span class="portal-chip">بدون هوش مصنوعی</span><span class="portal-chip">جست‌وجوی متن PDF</span></div><h3>📚 کتابدار پیوند</h3><p>عبارت درسی‌ات را بنویس تا متن PDFهای کتابخانه را بگردم و صفحه‌های مرتبط را نشان بدهم. PDFهای جدید هم خودکار وارد جست‌وجو می‌شوند.</p><div class="portal-inline"><input id="bookdarQuery" type="search" placeholder="مثلاً فتوسنتز چیست؟" style="flex:1;min-width:180px"><button type="button" class="btn primary" id="bookdarSearchBtn">جست‌وجو در کتاب‌ها</button></div><p id="bookdarStatus" class="portal-muted" aria-live="polite">برای شروع، عبارت موردنظرت را بنویس.</p><div id="bookdarResults" class="portal-list"></div><small class="portal-muted">کتابدار نسخهٔ بدون هوش مصنوعی است: متن PDF را استخراج و جست‌وجو می‌کند؛ پاسخ مفهومی تولید نمی‌کند. PDFهای اسکن‌شده ممکن است قابل جست‌وجو نباشند.</small></section>';const items=d.items||[];content+='<h3>سایر منابع آموزشی</h3><div class="portal-list">'+(items.length?items.map(x=>'<article class="portal-card"><h3>'+esc(x.title)+'</h3><p>'+esc(x.description)+'</p><span class="portal-chip">'+esc(x.category)+'</span><p><a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">باز کردن منبع ↗</a></p></article>').join(""):empty("هنوز منبع دیگری اضافه نشده است."))+'</div>';
  }else if(key==="support"){
   const d=await request("support"),tickets=d.tickets||[],messages=d.messages||[],isCreator=["creator","owner"].includes(String(portalUser?.role||"").toLowerCase());
   title=isCreator?"مرکز پشتیبانی":"پشتیبانی پیوند";desc=isCreator?"پیام‌های کاربران را بررسی کن و پاسخ بده.":"سؤال یا مشکل خود را برای پشتیبانی پیوند ارسال کن.";
   content+='<div class="portal-card"><h3>ثبت درخواست پشتیبانی</h3><p>موضوع و توضیح مشکل را بنویس. پاسخ پشتیبانی در همین بخش نمایش داده می‌شود.</p><div class="portal-form">'+field("موضوع درخواست","supportSubject","مثلاً مشکل ورود به حساب")+textArea("شرح پیام","supportBody","مشکل یا پیشنهادت را کامل توضیح بده.")+'<div class="wide"><button class="btn primary" id="supportCreateBtn" type="button">ارسال به پشتیبانی</button></div></div></div>';
   content+='<h3>'+(isCreator?"درخواست‌های کاربران":"درخواست‌های من")+'</h3><div class="portal-list">'+(tickets.length?tickets.map(t=>{const thread=messages.filter(m=>Number(m.ticketId)===Number(t.id));return '<article class="portal-card"><div class="portal-inline" style="justify-content:space-between"><h3>'+esc(t.subject)+'</h3><span class="portal-chip">'+(t.status==="answered"?"پاسخ داده شد":t.status==="closed"?"بسته شده":"در انتظار پاسخ")+'</span></div>'+(isCreator?'<p>ارسال‌کننده: '+esc(t.fullName)+' · @'+esc(t.username)+'</p>':'')+'<div class="support-thread">'+thread.map(m=>'<div class="portal-card" style="margin:8px 0"><b>'+esc(m.senderName)+(m.isStaff?" · پشتیبانی پیوند":"")+'</b><p style="white-space:pre-wrap">'+esc(m.body)+'</p><small>'+esc(m.createdAt)+'</small></div>').join("")+'</div><div class="portal-form"><div class="wide"><label for="supportReply-'+t.id+'">پیام جدید</label><textarea id="supportReply-'+t.id+'" rows="3" placeholder="پاسخ یا توضیح تکمیلی..."></textarea></div><div class="wide"><button class="btn primary" type="button" data-support-reply="'+t.id+'">ارسال پیام</button></div></div></article>'}).join(""):empty("هنوز درخواست پشتیبانی ثبت نشده است."))+'</div>';
  }else if(key==="creator"){
   if(!["creator","owner"].includes(String(portalUser?.role||"").toLowerCase())){await go("home");return}
   const pair=await Promise.all([request("overview"),request("users")]);
   const stats=pair[0].stats||{},users=pair[1].users||[];
   title="پنل اختصاصی سازنده";desc="مرکز کنترل و مدیریت کل پیام‌رسان پیوند";
   content='<div class="portal-card"><h3>خوش آمدی، سازنده پیوند</h3><p>از این بخش می‌توانی کاربران و مدیران را مدیریت کنی، اطلاعیه سراسری منتشر کنی و بخش‌های آموزشی را کنترل کنی.</p><div class="portal-actions"><button class="btn primary" data-go="admin">مدیریت کاربران و مدیران</button><button class="btn secondary" data-go="announcements">انتشار اطلاعیه سراسری</button><button class="btn secondary" data-go="classes">مدیریت کلاس‌ها</button><button class="btn secondary" data-go="classMembers">مدیریت اعضای کلاس‌ها</button><button class="btn secondary" data-go="support">✉ پشتیبانی کاربران</button></div></div>';
   content+='<div class="portal-grid">'+[["حساب‌های قابل‌نمایش",users.length],["کلاس‌ها",stats.classes||0],["تکالیف",stats.assignments||0],["اطلاعیه‌ها",stats.announcements||0],["منابع کتابخانه",stats.library||0]].map(x=>'<div class="portal-stat"><strong>'+x[1]+'</strong><span>'+x[0]+'</span></div>').join("")+'</div>';
   content+='<div class="portal-card"><h3>اختیارات سازنده</h3><ul><li>تعیین یا تغییر مدیران</li><li>انتشار اطلاعیه برای همه کاربران</li><li>مدیریت کلاس‌ها و نمایندگان</li><li>مدیریت گروه‌ها و محتوای آموزشی</li><li>دسترسی مدیریتی به بخش‌های اصلی پیوند</li></ul><p class="portal-muted">برای حفظ مالکیت، نقش حساب سازنده از فهرست کاربران قابل تغییر نیست.</p></div>';
  }else if(key==="admin"){
   if(!manager()){await go("home");return}
   const d=await request("users");title="مدیریت کاربران";desc="مدیریت نقش‌ها و دسترسی‌ها";
   content='<div class="portal-card"><h3>تعریف نقش‌ها و سطح دسترسی</h3><div class="portal-actions"><button type="button" class="btn primary" data-go="classMembers">➕ عضویت دانش‌آموزان در کلاس‌ها</button><button type="button" class="btn secondary" data-go="classes">تنظیم دبیر و نماینده کلاس</button></div><p><b>سازنده:</b> بالاترین دسترسی؛ مدیریت مدیران و همه تنظیمات اصلی.</p><p><b>مدیر:</b> مدیریت کاربران عادی، کلاس‌ها و نمایندگان؛ بدون امکان تغییر سازنده یا تعیین مدیر دیگر.</p><p><b>معلم:</b> مدیریت کلاس‌های خودش، تکالیف، آزمون‌ها، برنامه و منابع آموزشی.</p><p><b>نماینده:</b> فقط در کلاس‌هایی که منصوب شده، امکان ثبت یا ویرایش تکلیف روزانه دارد.</p><p><b>دانش‌آموز:</b> عضویت در کلاس و گروه، گفت‌وگو، دیدن تکالیف و ثبت پاسخ.</p><p class="portal-muted">نماینده از بخش «کلاس‌های من» و با انتخاب یکی از اعضای همان کلاس تعیین می‌شود.</p></div><label class="pv-admin-search-wrap">جست‌وجوی کاربر<input id="pvUserManageSearch" type="search" placeholder="نام یا نام کاربری را بنویس..."></label><div class="portal-list" id="pvUserManageList">'+(d.users||[]).map(u=>'<article class="portal-card pv-manage-name-card" data-user-search="'+esc((u.fullName||"")+" "+(u.username||"")+" "+u.id).toLowerCase()+'"><button type="button" class="pv-manage-name-button" data-open-class-manage="user-'+u.id+'" data-class-title="'+esc(u.fullName)+'">'+esc(u.fullName)+'</button><template id="manage-class-user-'+u.id+'"><div class="pv-manage-row pv-user-manage-detail"><p><b>'+esc(u.fullName)+'</b> · #'+u.id+'</p><p>@'+esc(u.username)+' · نقش فعلی: '+esc(labels[u.role]||u.role)+' · وضعیت: '+(Number(u.isActive)===1?"فعال":"تعلیق‌شده")+'</p><div class="portal-inline"><select id="role-'+u.id+'" '+(u.role==="representative"?"disabled":"")+'><option value="student" '+(u.role==="student"?"selected":"")+'>دانش‌آموز</option><option value="teacher" '+(u.role==="teacher"?"selected":"")+'>معلم</option><option value="admin" '+(u.role==="admin"?"selected":"")+' '+(["creator","owner"].includes(String(portalUser.role||"").toLowerCase())?"":"disabled")+'>مدیر</option>'+(u.role==="representative"?'<option value="representative" selected disabled>نماینده کلاس</option>':"")+'</select><button type="button" class="btn secondary" data-role-user="'+u.id+'" '+(u.role==="representative"?"disabled":"")+'>ذخیره نقش</button></div>'+((["creator","owner"].includes(String(portalUser.role||"").toLowerCase())&&["student","representative"].includes(String(u.role||"").toLowerCase()))?'<div class="portal-actions"><button type="button" class="btn secondary" data-toggle-student="'+u.id+'" data-active="'+(Number(u.isActive)===1?"1":"0")+'">'+(Number(u.isActive)===1?"تعلیق دانش‌آموز":"رفع تعلیق")+'</button><button type="button" class="btn danger" data-delete-student="'+u.id+'">حذف دائمی حساب</button></div>':"")+'</div></template></article>').join("")+'</div>';
  }
  const homeArea=page(title,desc,content);
  const bindNameSearch=(inputId,listId,attr)=>{const input=homeArea.querySelector("#"+inputId),list=homeArea.querySelector("#"+listId);if(input&&list)input.addEventListener("input",()=>{const q=input.value.trim().toLowerCase();list.querySelectorAll("["+attr+"]").forEach(card=>{card.hidden=!!q&&!card.getAttribute(attr).includes(q)});});};
  bindNameSearch("pvUserManageSearch","pvUserManageList","data-user-search");bindNameSearch("pvClassMembersSearch","pvClassMembersList","data-class-search");bindNameSearch("pvClassesSearch","pvClassesList","data-class-search");
  if(key==="home")homeArea.classList.add("pv-home-page");
  if(key==="home"){
   let active=0,paused=false;
   const slides=[...homeArea.querySelectorAll("[data-home-slide]")],dots=[...homeArea.querySelectorAll("[data-home-dot]")],progress=homeArea.querySelector("#pvHomeProgress"),count=homeArea.querySelector("#pvHomeCount"),pauseBtn=homeArea.querySelector("#pvHomePause");
   const stop=()=>{if(homeSlideTimer){clearInterval(homeSlideTimer);homeSlideTimer=null}if(homeProgressTimer){clearInterval(homeProgressTimer);homeProgressTimer=null}};
   const show=n=>{active=(n+slides.length)%slides.length;slides.forEach((e,i)=>e.classList.toggle("active",i===active));dots.forEach((e,i)=>e.classList.toggle("active",i===active));if(count)count.textContent=["۰۱","۰۲","۰۳"][active]+" / ۰۳";if(progress)progress.style.width="0%"};
   const start=()=>{stop();if(paused||document.hidden)return;let elapsed=0;homeSlideTimer=setInterval(()=>{show(active+1);elapsed=0},5000);homeProgressTimer=setInterval(()=>{elapsed=Math.min(5000,elapsed+100);if(progress)progress.style.width=(elapsed/50)+"%"},100)};
   dots.forEach(e=>e.addEventListener("click",()=>{show(Number(e.dataset.homeDot));start()}));
   pauseBtn?.addEventListener("click",()=>{paused=!paused;pauseBtn.textContent=paused?"▶":"Ⅱ";if(paused)stop();else start()});
   homeArea.addEventListener("click",e=>{if(e.target.closest("[data-go]"))stop()});
   homeArea.addEventListener("pointerenter",stop);homeArea.addEventListener("pointerleave",start);
   document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();else if(portalPage==="home")start()},{once:true});
   start();
  }
 }catch(err){page("خطا در بارگذاری","ارتباط با سرور برقرار نشد",empty(err.message));}
}
async function showGroupChat(gid){
 const d=await request("groups/"+gid+"/messages"),groups=await request("groups");
 const group=(groups.groups||[]).find(x=>Number(x.id)===Number(gid))||{title:"گروه",description:""};
 const mediaHtml=m=>{if(!m.mediaData)return "";const u=esc(m.mediaData),t=String(m.mediaType||"");if(t.startsWith("image/"))return '<div class="pv-chat-attachment"><img src="'+u+'" alt="تصویر پیوست" style="max-width:min(100%,360px);max-height:300px;border-radius:12px"></div>';if(t.startsWith("video/"))return '<video controls style="display:block;max-width:min(100%,360px);max-height:300px;border-radius:12px" src="'+u+'"></video>';return '<a class="portal-chip" href="'+u+'" download="'+esc(m.mediaName||"file")+'">📎 '+esc(m.mediaName||"دریافت فایل")+'</a>'};
 const avatar=group.photoData?'<img src="'+esc(group.photoData)+'" alt="عکس گروه" style="width:48px;height:48px;border-radius:50%;object-fit:cover">':'👥';
 const controls=d.canManage?'<button type="button" data-g-action="edit">✏️ ویرایش نام و توضیحات</button><button type="button" data-g-action="photo">🖼 تغییر عکس گروه</button><button type="button" data-g-action="members">👥 مدیریت اعضا و مدیران</button><button type="button" data-g-action="'+(d.isClosed?"reopen":"close")+'">'+(d.isClosed?"🔓 بازگشایی گروه":"🔒 بستن موقت گروه")+'</button><button type="button" data-g-action="delete" class="danger">🗑 حذف گروه</button>':'';
 const area=page("گفت‌وگوی گروه","پیام‌رسان گروهی پیوند",'<section class="group-chat-shell"><header class="group-chat-head"><div class="group-chat-identity"><div class="group-chat-avatar">'+avatar+'</div><div><h2>'+esc(group.title)+'</h2><small>'+esc(group.description||"گفت‌وگوی اعضای گروه")+(d.isClosed?" · گروه بسته است":"")+'</small></div></div><div class="group-chat-menu-wrap"><button class="group-more-btn" id="groupMoreBtn" type="button" aria-label="گزینه‌های گروه">⋮</button><div class="group-more-menu" id="groupMoreMenu"><button type="button" data-g-action="members">👥 مشاهده اعضا</button>'+controls+'<button type="button" data-leave-group="'+gid+'">خروج از گروه</button></div></div></header><div class="group-chat-messages" id="groupMessages">'+(d.messages||[]).map(m=>'<article class="group-bubble '+(Number(m.senderId)===Number(portalUser.id)?"mine":"")+'"><b>'+esc(m.senderName)+'</b><div>'+esc(m.body||"")+'</div>'+mediaHtml(m)+'<small>'+esc(m.createdAt)+'</small></article>').join("")+'</div>'+(d.isClosed?'<p class="portal-muted">این گروه موقتاً بسته شده است.</p>':'<form class="group-compose" id="groupCompose"><input id="groupMessageInput" maxlength="4000" placeholder="پیام بنویس..." autocomplete="off"><label class="btn secondary" for="groupMediaFile" style="cursor:pointer">📎 پیوست</label><input id="groupMediaFile" type="file" accept="image/*,video/mp4,video/webm,.pdf,.txt,.zip,.doc,.docx,.xls,.xlsx,.ppt,.pptx" hidden><button class="btn primary" type="submit">ارسال</button></form>')+'</section>');
 const box=area.querySelector("#groupMessages");if(box)box.scrollTop=box.scrollHeight;
 area.querySelector("#groupMoreBtn")?.addEventListener("click",()=>area.querySelector("#groupMoreMenu")?.classList.toggle("show"));
 const upload=async file=>new Promise((resolve,reject)=>{const rd=new FileReader();rd.onload=()=>resolve(rd.result);rd.onerror=reject;rd.readAsDataURL(file)});
 area.querySelector("#groupCompose")?.addEventListener("submit",async ev=>{ev.preventDefault();const input=area.querySelector("#groupMessageInput"),body=input.value.trim(),file=area.querySelector("#groupMediaFile").files[0];if(!body&&!file)return;const send=ev.submitter;send.disabled=true;try{const payload={body};if(file){if(file.size>4000000)throw Error("حجم فایل باید کمتر از ۴ مگابایت باشد.");payload.mediaData=await upload(file);payload.mediaName=file.name;}await request("groups/"+gid+"/messages","POST",payload);await showGroupChat(gid)}catch(err){alert(err.message)}finally{send.disabled=false}});
 area.querySelectorAll("[data-g-action]").forEach(btn=>btn.addEventListener("click",async()=>{
  const action=btn.dataset.gAction;
  try{
   if(action==="edit"){const title=prompt("نام جدید گروه:",group.title);if(title===null)return;const description=prompt("توضیحات گروه:",group.description||"");if(description===null)return;await request("groups/"+gid+"/manage","POST",{action:"edit",title,description});}
   if(action==="photo"){const pick=document.createElement("input");pick.type="file";pick.accept="image/png,image/jpeg,image/webp";pick.onchange=async()=>{const f=pick.files[0];if(!f)return;if(f.size>1000000){alert("حجم عکس باید کمتر از ۱ مگابایت باشد.");return;}await request("groups/"+gid+"/manage","POST",{action:"edit",title:group.title,description:group.description||"",photoData:await upload(f)});await showGroupChat(gid)};pick.click();return;}
   if(action==="close"||action==="reopen"){await request("groups/"+gid+"/manage","POST",{action});}
   if(action==="delete"){if(!confirm("گروه و تمام پیام‌های آن حذف شود؟"))return;await request("groups/"+gid,"DELETE",{});alert("گروه حذف شد.");go("groups");return;}
   if(action==="members"){
    const m=await request("groups/"+gid+"/members");
    const list=(m.members||[]).map(x=>x.id+" - "+x.fullName+" (@"+x.username+")"+(x.isAdmin?" [مدیر]":"")).join("\n");
    if(!d.canManage){alert(list||"عضوی وجود ندارد.");return;}
    const choice=prompt("اعضای گروه (شناسه کاربر):\n"+list+"\n\nبرای تعیین مدیر شناسه را وارد کن؛ برای عزل مدیر عدد منفی شناسه؛ برای حذف عضو بنویس remove:شناسه.");
    if(!choice)return;
    if(choice.startsWith("remove:"))await request("groups/"+gid+"/manage","POST",{action:"remove-member",userId:Number(choice.slice(7))});
    else if(Number(choice)<0)await request("groups/"+gid+"/manage","POST",{action:"revoke",userId:Math.abs(Number(choice))});
    else await request("groups/"+gid+"/manage","POST",{action:"appoint",userId:Number(choice)});
   }
   await showGroupChat(gid);
  }catch(err){alert(err.message)}
 }));
}

function bindActions(){
 const w=$p("portalWorkspace");
 document.addEventListener("visibilitychange",()=>{if(document.hidden)reportQuizFocus("visibility_hidden")});
 window.addEventListener("blur",()=>reportQuizFocus("window_blur"));
 w.addEventListener("change",ev=>{
  if(ev.target.id==="quizQuestionType"){
   const essay=ev.target.value==="essay",options=$p("quizOptionsWrap"),correct=$p("quizCorrect")?.parentElement;
   if(options)options.style.display=essay?"none":"";
   if(correct)correct.style.display=essay?"none":"";
   if(essay){if($p("quizOptions"))$p("quizOptions").value="";if($p("quizCorrect"))$p("quizCorrect").value="";}
  }
 });
 w.addEventListener("submit",async ev=>{if(ev.target.id!=="pvMediaForm")return;ev.preventDefault();try{const file=$p("mediaFile").files[0];if(!file)throw Error("یک فایل انتخاب کن.");if(file.size>665600)throw Error("حجم فایل باید حداکثر ۶۵۰ کیلوبایت باشد.");const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file)});await request("media","POST",{title:$p("mediaTitle").value,category:$p("mediaCategory").value,description:$p("mediaDescription").value,fileName:file.name,mimeType:file.type,fileData:data});alert("فایل با موفقیت بارگذاری شد.");await go("media")}catch(err){alert(err.message)}});
 w.addEventListener("change",ev=>{const input=ev.target;if(input?.id!=="profileAvatar")return;const file=input.files?.[0];if(!file)return;if(file.size>300000){alert("حجم عکس باید کمتر از ۳۰۰ کیلوبایت باشد.");input.value="";return;}const preview=$p("profileAvatarPreview");if(preview){const reader=new FileReader();reader.onload=()=>{if(preview.tagName==="IMG")preview.src=reader.result;else{const img=document.createElement("img");img.id="profileAvatarPreview";img.alt="پیش‌نمایش تصویر پروفایل";img.src=reader.result;img.style.cssText="width:104px;height:104px;border-radius:28px;object-fit:cover;border:3px solid var(--line)";preview.replaceWith(img)}};reader.readAsDataURL(file)}});
 w.addEventListener("click",async ev=>{
 const b=ev.target.closest("button");if(!b)return;
 try{

 if(b.id==="plannerGenerateBtn"||b.id==="plannerRebuildBtn"){
  const raw=$p("plannerGrades")?.value||"",digits=raw.replace(/[۰-۹٠-٩]/g,ch=>{const a="۰۱۲۳۴۵۶۷۸۹".indexOf(ch);return String(a>=0?a:"٠١٢٣٤٥٦٧٨٩".indexOf(ch))}),subjects=digits.split(/[\\n,؛;]+/).map(line=>{const m=line.trim().match(/^(.+?)\\s*[:：-]\\s*(\\d+(?:[.,]\\d+)?)$/);return m?{name:m[1].trim(),score:Math.max(0,Math.min(20,Number(m[2].replace(",","."))))}:null}).filter(Boolean);
  if(!subjects.length)throw Error("نمره درس‌ها را به شکل «ریاضی: ۱۴» وارد کن.");
  const start=$p("plannerStart").value||"15:30",end=$p("plannerEnd").value||"20:30",mins=t=>{const [h,m]=t.split(":").map(Number);return h*60+m},span=mins(end)-mins(start);if(span<90||span>720)throw Error("بازه مطالعه باید بین ۹۰ دقیقه تا ۱۲ ساعت باشد.");
  const ranked=[...subjects].sort((a,b)=>a.score-b.score),names=["شنبه","یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه"],days=[];
  for(let di=0;di<7;di++){let cursor=mins(start),daily=di>=4?Math.min(span,180):Math.min(span,140),count=Math.max(1,Math.min(3,Math.floor(daily/50))),items=[];for(let k=0;k<count;k++){const sub=ranked[(di+k*2)%ranked.length],duration=Math.max(25,Math.min(45,Math.floor(daily/count/5)*5));items.push({time:String(Math.floor(cursor/60)).padStart(2,"0")+":"+String(cursor%60).padStart(2,"0"),title:sub.name+" · تمرین و مرور ("+duration+" دقیقه)"});cursor+=duration+10;}days.push({day:names[di],items});}
  window.payvandPlannerDraft={preferences:{start,end,schoolDays:$p("plannerSchoolDays").value,schoolHours:$p("plannerSchoolHours").value,gradesText:raw,about:$p("plannerAbout").value},days};
  $p("plannerSchedule").innerHTML=days.map((d,di)=>'<article class="portal-card" style="margin:12px 0"><h3>'+d.day+'</h3><div class="portal-list">'+d.items.map((x,xi)=>'<div class="portal-inline" style="gap:8px;padding:7px 0"><input type="time" data-plan-time="'+di+'-'+xi+'" value="'+x.time+'" style="max-width:125px"><input data-plan-title="'+di+'-'+xi+'" value="'+esc(x.title)+'" maxlength="100" style="flex:1;min-width:120px"><button type="button" class="btn secondary" data-plan-remove="'+di+'-'+xi+'">حذف</button></div>').join("")+'</div><button type="button" class="btn secondary" data-plan-add="'+di+'">+ افزودن فعالیت</button></article>').join("");$p("plannerSaveBtn").disabled=false;$p("plannerNotice").textContent="برنامه پیشنهادی ساخته شد؛ قبل از ذخیره آن را ویرایش کن.";
 }
 if(b.dataset.planRemove){b.closest(".portal-inline")?.remove();$p("plannerSaveBtn").disabled=false;}
 if(b.dataset.planAdd){const di=Number(b.dataset.planAdd),card=b.closest("article"),items=card.querySelector(".portal-list"),xi=items.children.length,row=document.createElement("div");row.className="portal-inline";row.style.cssText="gap:8px;padding:7px 0";row.innerHTML='<input type="time" data-plan-time="'+di+'-'+xi+'" value="18:00" style="max-width:125px"><input data-plan-title="'+di+'-'+xi+'" value="مرور درس" maxlength="100" style="flex:1;min-width:120px"><button type="button" class="btn secondary" data-plan-remove="'+di+'-'+xi+'">حذف</button>';items.append(row);$p("plannerSaveBtn").disabled=false;}
 if(b.id==="plannerSaveBtn"){
  const preferences={start:$p("plannerStart").value,end:$p("plannerEnd").value,schoolDays:$p("plannerSchoolDays").value,schoolHours:$p("plannerSchoolHours").value,gradesText:$p("plannerGrades").value,about:$p("plannerAbout").value};
  const days=[...$p("plannerSchedule").querySelectorAll("article.portal-card")].map(card=>({day:card.querySelector("h3")?.textContent||"",items:[...card.querySelectorAll("[data-plan-title]")].map(input=>({time:$p("plannerSchedule").querySelector('[data-plan-time="'+input.dataset.planTitle+'"]')?.value||"",title:input.value.trim()})).filter(x=>x.title)}));
  if(!days.length||!days.some(d=>d.items.length))throw Error("حداقل یک فعالیت در برنامه قرار بده.");
  await request("study-planner","PUT",{preferences,days});$p("plannerNotice").textContent="برنامه‌ات ذخیره شد.";alert("برنامه هفتگی ذخیره شد.");
 }
 if(b.id==="copyProfileIdBtn"){const id=b.dataset.userId;if(id){try{await navigator.clipboard.writeText(String(id));alert("شناسه کاربری کپی شد.");}catch(_){const t=document.createElement("textarea");t.value=String(id);document.body.append(t);t.select();document.execCommand("copy");t.remove();alert("شناسه کاربری کپی شد.");}}}
 if(b.id==="profileSaveBtn"){const file=$p("profileAvatar")?.files?.[0];let avatarData=undefined;if(file){if(file.size>300000)throw Error("حجم عکس باید کمتر از ۳۰۰ کیلوبایت باشد.");avatarData=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file)})}const payload={fullName:$p("profileFullName").value,username:$p("profileUsername").value,bio:$p("profileBio").value};if(avatarData!==undefined)payload.avatarData=avatarData;const result=await request("profile","PUT",payload);portalUser.fullName=result.profile.fullName;portalUser.username=result.profile.username;alert("پروفایل ذخیره شد.");await go("profile")}
 if(b.id==="attendanceLoadBtn"){const classId=$p("attendanceClass").value,date=$p("attendanceDate").value;if(!classId||!date)throw Error("کلاس و تاریخ را انتخاب کن.");const d=await request("attendance?classId="+encodeURIComponent(classId)+"&date="+encodeURIComponent(date));const roster=d.roster||[];const host=$p("attendanceRoster");host.innerHTML=roster.length?'<div class="portal-card"><div class="portal-inline" style="justify-content:space-between"><b>'+esc(d.className||"فهرست دانش‌آموزان")+'</b><span class="portal-chip">'+esc(date)+'</span></div>'+roster.map(x=>'<div class="portal-inline" style="padding:10px 0;border-bottom:1px solid var(--line)"><span style="flex:1">'+esc(x.fullName)+' · #'+x.id+'</span><select data-att-status="'+x.id+'"><option value="present" '+(x.status==="present"?"selected":"")+'>حاضر</option><option value="absent" '+(x.status==="absent"?"selected":"")+'>غایب</option><option value="late" '+(x.status==="late"?"selected":"")+'>تأخیر</option><option value="excused" '+(x.status==="excused"?"selected":"")+'>غیبت موجه</option></select><input data-att-note="'+x.id+'" placeholder="توضیح کوتاه" value="'+esc(x.note||"")+'" style="max-width:180px"></div>').join("")+'<button type="button" class="btn primary" id="attendanceSaveBtn" data-class-id="'+classId+'" data-date="'+date+'">ذخیره حضور و غیاب</button></div>':empty("دانش‌آموزی در این کلاس ثبت نشده است.");}
 if(b.id==="attendanceSaveBtn"){const classId=Number(b.dataset.classId),date=b.dataset.date,records=[...$p("attendanceRoster").querySelectorAll("[data-att-status]")].map(x=>({userId:Number(x.dataset.attStatus),status:x.value,note:$p("attendanceRoster").querySelector('[data-att-note="'+x.dataset.attStatus+'"]')?.value||""}));await request("attendance","POST",{classId,date,records});alert("حضور و غیاب ذخیره شد.");await go("attendance")}
 if(b.dataset.mediaDelete){if(!confirm("این فایل برای همه کاربران حذف شود؟"))return;await request("media/"+b.dataset.mediaDelete,"DELETE",{});await go("media")}
 if(b.id==="supportCreateBtn"){const subject=$p("supportSubject").value.trim(),body=$p("supportBody").value.trim();if(subject.length<3||body.length<5)throw Error("موضوع و متن پیام را کامل وارد کن.");await request("support","POST",{subject,body});alert("درخواستت برای پشتیبانی ارسال شد.");await go("support")}
 if(b.dataset.supportReply){const body=$p("supportReply-"+b.dataset.supportReply).value.trim();if(body.length<2)throw Error("متن پیام را وارد کن.");await request("support/"+b.dataset.supportReply+"/messages","POST",{body});alert("پیام ارسال شد.");await go("support")}
 if(b.dataset.toggleStudent){const suspend=b.dataset.active==="1";if(!confirm(suspend?"این دانش‌آموز دیگر نمی‌تواند وارد پیوند شود. تعلیق شود؟":"دسترسی این دانش‌آموز دوباره فعال شود؟"))return;await request("users/"+b.dataset.toggleStudent+"/status","PUT",{active:!suspend});alert(suspend?"حساب دانش‌آموز تعلیق شد.":"تعلیق دانش‌آموز برداشته شد.");await go("admin")}
 if(b.dataset.deleteStudent){if(!confirm("حذف دائمی حساب دانش‌آموز و اطلاعات وابسته انجام شود؟ این کار قابل بازگشت نیست."))return;const phrase=prompt("برای تأیید حذف، عبارت حذف را وارد کن.");if(phrase!=="حذف")return;await request("users/"+b.dataset.deleteStudent,"DELETE");alert("حساب دانش‌آموز حذف شد.");await go("admin")}
 if(b.dataset.openClassManage){openClassManagePopup(b.dataset.openClassManage,b.dataset.classTitle||"مدیریت کلاس")}
 if(b.dataset.showTeachers!==undefined){openTeacherNamesPopup(b.dataset.showTeachers)}
 if(b.dataset.classCode!==undefined){const shown=b.dataset.visible==="1";b.dataset.visible=shown?"0":"1";b.textContent=shown?"نمایش کد عضویت":"کد عضویت: "+b.dataset.classCode;}
 if(b.dataset.setTeacher){const select=$p("enroll-teacher-"+b.dataset.setTeacher)||$p("teacher-"+b.dataset.setTeacher);const userIds=Array.from(select.selectedOptions).map(o=>Number(o.value));await request("classes/"+b.dataset.setTeacher+"/teacher","PUT",{userIds});alert(userIds.length+" دبیر برای کلاس ثبت شدند.");await go(portalPage==="classMembers"?"classMembers":"classes")}
 if(b.dataset.addStudent){const select=$p("add-student-"+b.dataset.addStudent),userIds=Array.from(select.selectedOptions).map(o=>Number(o.value)).filter(Number.isFinite);if(!userIds.length)throw Error("حداقل یک دانش‌آموز انتخاب کن.");b.disabled=true;try{for(const userId of userIds)await request("classes/"+b.dataset.addStudent+"/members","POST",{userId,action:"add"});alert(userIds.length+" دانش‌آموز به کلاس اضافه شدند.");await go("classes")}finally{b.disabled=false}}
 if(b.dataset.removeStudent){await request("classes/"+b.dataset.removeStudent+"/members","POST",{userId:Number(b.dataset.userId),action:"remove"});alert("دانش‌آموز از کلاس برداشته شد.");go("classes")}
 if(b.dataset.enrollClass){const sel=$p("enroll-student-"+b.dataset.enrollClass),userId=Number(sel?.value);if(!userId)throw Error("ابتدا یک دانش‌آموز را انتخاب کن.");b.disabled=true;try{const result=await request("classes/"+b.dataset.enrollClass+"/members","POST",{userId,action:"add"});alert(result.message||"عضویت دانش‌آموز ثبت شد.");await go("classMembers")}finally{b.disabled=false}}
 if(b.dataset.unenrollClass){if(!confirm("این دانش‌آموز از کلاس و گروه گفت‌وگوی آن خارج شود؟"))return;await request("classes/"+b.dataset.unenrollClass+"/members","POST",{userId:Number(b.dataset.userId),action:"remove"});alert("عضویت دانش‌آموز حذف شد.");await go("classMembers")}
 if(b.dataset.setRep){await request("classes/"+b.dataset.setRep+"/representative","PUT",{userId:$p("rep-"+b.dataset.setRep).value});alert("نماینده کلاس تعیین شد.");go("classes")}
 if(b.dataset.removeRep){await request("classes/"+b.dataset.removeRep+"/representative","DELETE");alert("نماینده عزل شد.");go("classes")}
 if(b.dataset.leaveGroup){await request("groups/"+b.dataset.leaveGroup+"/leave","POST",{});alert("از گروه خارج شدی.");go("groups")}
 if(b.dataset.joinGroup){await request("groups/"+b.dataset.joinGroup+"/join","POST",{});alert("عضویت در گروه انجام شد.");go("groups")}
 if(b.dataset.groupMembers){const d=await request("groups/"+b.dataset.groupMembers+"/members");page("اعضای گروه","فهرست اعضای گروه",'<div class="portal-actions"><button class="btn secondary" data-leave-group="'+b.dataset.groupMembers+'">خروج از گروه</button></div><div class="portal-list">'+d.members.map(m=>'<article class="portal-card"><b>'+esc(m.fullName)+'</b><p>@'+esc(m.username)+' · '+esc(labels[m.role]||m.role)+'</p></article>').join("")+'</div>')}
 if(b.id==="saveDailyTaskBtn"){const result=await request("daily-tasks","POST",{classId:$p("dailyTaskClass").value,title:$p("dailyTaskTitle").value,description:$p("dailyTaskDescription").value});alert("تکلیف روز آینده ثبت شد: "+result.dayKey);go("dailyTasks")}
 if(b.dataset.deleteDailyTask){if(confirm("این تکلیف و پاسخ‌های ثبت‌شده آن حذف شود؟")){await request("daily-tasks/"+b.dataset.deleteDailyTask,"DELETE");alert("تکلیف حذف شد.");go("dailyTasks")}}
 if(b.dataset.deleteAnnouncement){if(confirm("این اعلان برای همه حذف شود؟")){await request("announcements/"+b.dataset.deleteAnnouncement,"DELETE");alert("اعلان حذف شد.");go("announcements")}}
 if(b.dataset.dailySubmit){await request("daily-tasks/"+b.dataset.dailySubmit+"/submissions","POST",{content:$p("dailyAnswer-"+b.dataset.dailySubmit).value});alert("پاسخ ثبت شد.");go("dailyTasks")}
 if(b.id==="createClassBtn"){const d=await request("classes","POST",{name:$p("className").value,subject:$p("classSubject").value,description:$p("classDescription").value});alert("کلاس ساخته شد. کد عضویت: "+d.class.joinCode);go("classes")}
 if(b.id==="joinClassBtn"){await request("classes/join","POST",{code:$p("joinClassCode").value});alert("به کلاس پیوستی.");go("classes")}
 if(b.dataset.go){go(b.dataset.go)}
 if(b.id==="createGroupBtn"){await request("groups","POST",{title:$p("groupTitle").value,description:$p("groupDescription").value});go("groups")}
 if(b.id==="joinGroupBtn"){await request("groups/"+$p("joinGroupId").value+"/join","POST",{});alert("عضویت در گروه انجام شد.");go("groups")}
 if(b.dataset.readAnnouncement){await request("announcements/"+b.dataset.readAnnouncement+"/read","POST",{});go("announcements")}
 if(b.id==="publishAnnBtn"){const audience=$p("annAudience")?.value||"class";await request("announcements","POST",{title:$p("annTitle").value,body:$p("annBody").value,audience,classId:$p("annClass")?.value});alert("اعلان منتشر شد.");go("announcements")}
 if(b.id==="createAssignmentBtn"){await request("assignments","POST",{classId:$p("assignmentClass").value,title:$p("assignmentTitle").value,description:$p("assignmentDescription").value,dueAt:$p("assignmentDue").value});alert("تکلیف ثبت شد.");go("assignments")}
 if(b.id==="addQuizQuestionBtn"){const type=$p("quizQuestionType").value,prompt=$p("quizQuestion").value.trim();if(prompt.length<2){alert("متن سؤال را وارد کن.");return;}let q={type,prompt};if(type==="mcq"){const options=$p("quizOptions").value.split(/\n|\|/).map(x=>x.trim()).filter(Boolean),correct=Number($p("quizCorrect").value)-1;if(options.length<2||options.length>6||!Number.isInteger(correct)||correct<0||correct>=options.length){alert("حداقل دو گزینه و شماره گزینه صحیح معتبر وارد کن.");return;}q.options=options;q.correctIndex=correct;}else{q.options=[];q.correctIndex=-1;}quizDraft.push(q);const list=$p("quizDraftList");if(list)list.innerHTML=quizDraft.map((x,i)=>'<div class="portal-card"><b>سؤال '+(i+1)+' · '+(x.type==="mcq"?"تستی":"تشریحی")+'</b><p>'+esc(x.prompt)+'</p><button type="button" class="btn secondary" data-remove-quiz-question="'+i+'">حذف سؤال</button></div>').join("");$p("quizDraftCount").textContent=quizDraft.length+" سؤال آماده";$p("quizQuestion").value="";if($p("quizOptions"))$p("quizOptions").value="";if($p("quizCorrect"))$p("quizCorrect").value="";}
 if(b.dataset.removeQuizQuestion!==undefined){quizDraft.splice(Number(b.dataset.removeQuizQuestion),1);const list=$p("quizDraftList");if(list)list.innerHTML=quizDraft.map((x,i)=>'<div class="portal-card"><b>سؤال '+(i+1)+' · '+(x.type==="mcq"?"تستی":"تشریحی")+'</b><p>'+esc(x.prompt)+'</p><button type="button" class="btn secondary" data-remove-quiz-question="'+i+'">حذف سؤال</button></div>').join("");$p("quizDraftCount").textContent=quizDraft.length+" سؤال آماده";}
 if(b.id==="createQuizBtn"){const due=$p("quizDueAt").value;if(!quizDraft.length){alert("حداقل یک سؤال به آزمون اضافه کن.");return;}if(!due){alert("مهلت پایان آزمون را مشخص کن.");return;}if(!$p("quizClass").value){alert("کلاس مقصد را انتخاب کن.");return;}await request("quizzes","POST",{title:$p("quizTitle").value,description:$p("quizDescription").value,classId:$p("quizClass").value,dueAt:new Date(due).toISOString(),questions:quizDraft});quizDraft=[];alert("آزمون برای کلاس انتخاب‌شده منتشر شد.");go("quizzes");}
 if(b.id==="addTimetableBtn"){await request("timetable","POST",{classId:$p("timeClass").value,weekday:$p("timeDay").value,subject:$p("timeSubject").value,room:$p("timeRoom").value,startTime:$p("timeStart").value,endTime:$p("timeEnd").value});alert("برنامه ثبت شد.");go("timetable")}
 if(b.id==="bookdarSearchBtn"){await runBookdarSearch();}
 if(b.id==="addLibraryBtn"){const title=$p("libTitle").value.trim(),category=$p("libCategory").value.trim(),description=$p("libDescription").value.trim(),url=$p("libUrl").value.trim(),file=$p("libPdfFile")?.files?.[0];if(!title)throw Error("عنوان کتاب را وارد کن.");if(file&&url)throw Error("برای هر منبع فقط یکی از لینک یا فایل PDF را انتخاب کن.");let resourceUrl=url;if(file){if(file.type!=="application/pdf"&&!file.name.toLowerCase().endsWith(".pdf"))throw Error("فقط فایل PDF قابل بارگذاری است.");if(file.size>665600)throw Error("حجم PDF باید حداکثر ۶۵۰ کیلوبایت باشد.");const fileData=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error("خواندن فایل انجام نشد."));reader.readAsDataURL(file)});const saved=await request("media","POST",{title,category:"کتاب و جزوه",description,fileName:file.name,mimeType:"application/pdf",fileData});resourceUrl="/api/platform/media/"+saved.id+"/download";}if(!resourceUrl)throw Error("لینک یا فایل PDF را انتخاب کن.");await request("library","POST",{title,category,description,url:resourceUrl});alert("منبع به کتابخانه اضافه شد.");go("library")}
 if(b.dataset.submitAssignment){await request("submissions","POST",{assignmentId:b.dataset.submitAssignment,content:$p("submission-"+b.dataset.submitAssignment).value});alert("پاسخ ذخیره شد.");}
 if(b.dataset.quizResults){const d=await request("quizzes/"+b.dataset.quizResults+"/results"); const cards=d.attempts.map(a=>'<article class="portal-card"><h3>'+esc(a.studentName)+' · @'+esc(a.username)+'</h3><p>ثبت پاسخ: '+esc(a.submittedAt)+' · نمره تستی: '+esc(a.score)+' از '+esc(a.total)+'</p><p class="portal-muted">خروج یا تغییر تمرکز از صفحه آزمون: '+esc(a.focusLossCount||0)+' بار</p>'+d.questions.map((q,i)=>{const answer=a.answers[q.id];if(q.type==="essay")return '<div class="portal-question"><b>'+(i+1)+'. '+esc(q.prompt)+'</b><p>'+esc(answer||"بدون پاسخ")+'</p><span class="portal-chip">نیازمند بررسی معلم</span></div>';const selected=Number(answer);return '<div class="portal-question"><b>'+(i+1)+'. '+esc(q.prompt)+'</b><p>پاسخ دانش‌آموز: '+esc(q.options[selected]??"ثبت نشده")+'</p><p>پاسخ صحیح: '+esc(q.options[q.correctIndex]??"—")+'</p></div>';}).join("")+'</article>').join("");const submittedIds=new Set(d.attempts.map(a=>String(a.userId)));const eventCards=(d.focusEvents||[]).filter(x=>!submittedIds.has(String(x.userId))).map(x=>'<article class="portal-card"><h3>'+esc(x.studentName)+' · @'+esc(x.username)+'</h3><p class="portal-muted">خروج یا تغییر تمرکز از صفحه آزمون: '+esc(x.focusLossCount)+' بار</p><p>هنوز پاسخ نهایی ثبت نشده است · آخرین رویداد: '+esc(x.lastEvent)+'</p></article>').join("");page("پاسخ‌های آزمون: "+d.quiz.title,"بررسی پاسخ‌های ثبت‌شده و رویدادهای خروج دانش‌آموزان",cards+eventCards||empty("هنوز پاسخی ثبت نشده است."));}
 if(b.dataset.quiz){const d=await request("quizzes/"+b.dataset.quiz);activeQuizId=b.dataset.quiz;const questionsHtml=d.questions.map((q,i)=>'<div class="portal-question"><b>'+ (i+1)+'. '+esc(q.prompt)+'</b>'+(q.type==="essay"?'<textarea data-essay-answer="'+q.id+'" rows="5" placeholder="پاسخ تشریحی خود را بنویس..." required></textarea>':q.options.map((o,j)=>'<label class="portal-option"><input type="radio" name="q'+q.id+'" value="'+j+'" required>'+esc(o)+'</label>').join(""))+'</div>').join("");const area=page(d.quiz.title,"مهلت ثبت پاسخ: "+(d.quiz.dueAt?new Date(d.quiz.dueAt).toLocaleString("fa-IR"):"—"),'<form id="quizAttemptForm"><div class="portal-card"><b>آزمون زمان‌دار</b><p>پاسخ‌ها را تا پایان مهلت ثبت کن. پس از ثبت نهایی امکان ارسال دوباره وجود ندارد.</p></div>'+questionsHtml+'<button class="btn primary" type="submit">ثبت نهایی پاسخ‌ها</button></form>');area.querySelector("#quizAttemptForm").addEventListener("submit",async e=>{e.preventDefault();if(!confirm("پس از ثبت نهایی امکان ویرایش پاسخ‌ها وجود ندارد. ادامه می‌دهی؟"))return;const answers={};d.questions.forEach(q=>{if(q.type==="essay"){answers[q.id]=area.querySelector('[data-essay-answer="'+q.id+'"]').value.trim();}else{const selected=area.querySelector('input[name="q'+q.id+'"]:checked');if(selected)answers[q.id]=Number(selected.value)}});try{const result=await request("quizzes/"+activeQuizId,"POST",{answers});alert(result.message+(result.essayCount?"\nسؤال تشریحی برای نمره‌دهی به معلم ارسال شد.":"\nنمره تستی: "+result.score+" از "+result.total));go("quizzes")}catch(err){alert(err.message)}});}
 if(b.dataset.openChannel){
   const id=b.dataset.openChannel,title=b.dataset.channelTitle||"کانال";
   await request("channels/"+id+"/join","POST",{});
   const d=await request("channels/"+id+"/posts");
   const mediaHtml=p=>{if(!p.mediaData)return "";const u=esc(p.mediaData),t=String(p.mediaType||"");if(t.startsWith("image/"))return '<img src="'+u+'" alt="تصویر پیوست" style="max-width:min(100%,360px);max-height:300px;border-radius:12px">';if(t.startsWith("video/"))return '<video controls src="'+u+'" style="max-width:min(100%,360px);max-height:300px"></video>';return '<a href="'+u+'" download="'+esc(p.mediaName||"file")+'">📎 '+esc(p.mediaName||"دریافت فایل")+'</a>'};
   const area=page(title,"کانال پیوند"+(d.isClosed?" · بسته شده":""),'<section class="portal-card"><div class="portal-actions">'+(d.canManage?'<button class="btn secondary" id="channelEditBtn">ویرایش اطلاعات</button><button class="btn secondary" id="channelPhotoBtn">تغییر عکس</button><button class="btn secondary" id="channelMembersBtn">مدیریت اعضا و مدیران</button><button class="btn secondary" id="channelCloseBtn">'+(d.isClosed?"بازگشایی":"بستن موقت")+'</button><button class="btn secondary" id="channelDeleteBtn">حذف کانال</button>':"")+'</div><div class="portal-list" id="channelPosts">'+(d.posts.length?d.posts.map(p=>'<article class="portal-card"><h3>'+esc(p.senderName||"مدیر کانال")+'</h3><p>'+esc(p.body||"")+'</p>'+mediaHtml(p)+'<small class="portal-muted">'+esc(p.createdAt||"")+'</small></article>').join(""):empty("هنوز پیامی در این کانال منتشر نشده است."))+'</div>'+(d.canPost&&!d.isClosed?'<form id="portalChannelPostForm" class="portal-form"><label class="wide">متن پیام<textarea id="portalChannelPostBody" placeholder="پیام یا اطلاعیه کانال را بنویس..."></textarea></label><label class="wide">پیوست عکس، ویدیو یا فایل<input id="portalChannelFile" type="file" accept="image/*,video/mp4,video/webm,.pdf,.txt,.zip,.doc,.docx,.xls,.xlsx,.ppt,.pptx"></label><div class="wide"><button class="btn primary" type="submit">انتشار پیام</button></div></form>':"")+'</section>');
   const upload=async file=>new Promise((resolve,reject)=>{const rd=new FileReader();rd.onload=()=>resolve(rd.result);rd.onerror=reject;rd.readAsDataURL(file)});
   area.querySelector("#portalChannelPostForm")?.addEventListener("submit",async ev=>{ev.preventDefault();try{const body=area.querySelector("#portalChannelPostBody").value.trim(),file=area.querySelector("#portalChannelFile").files[0],payload={body};if(file){if(file.size>4000000)throw Error("حجم فایل باید کمتر از ۴ مگابایت باشد.");payload.mediaData=await upload(file);payload.mediaName=file.name;}await request("channels/"+id+"/posts","POST",payload);await go("channels")}catch(err){alert(err.message)}});
   area.querySelector("#channelEditBtn")?.addEventListener("click",async()=>{try{const nt=prompt("نام کانال:",d.title||title);if(nt===null)return;const nd=prompt("توضیحات کانال:",d.description||"");if(nd===null)return;await request("channels/"+id+"/manage","POST",{action:"edit",title:nt,description:nd});await go("channels")}catch(e){alert(e.message)}});
   area.querySelector("#channelPhotoBtn")?.addEventListener("click",()=>{const pick=document.createElement("input");pick.type="file";pick.accept="image/png,image/jpeg,image/webp";pick.onchange=async()=>{const f=pick.files[0];if(!f)return;if(f.size>1000000){alert("حجم عکس باید کمتر از ۱ مگابایت باشد.");return;}try{await request("channels/"+id+"/manage","POST",{action:"edit",title:d.title||title,description:d.description||"",photoData:await upload(f)});await go("channels")}catch(e){alert(e.message)}};pick.click()});
   area.querySelector("#channelCloseBtn")?.addEventListener("click",async()=>{try{await request("channels/"+id+"/manage","POST",{action:d.isClosed?"reopen":"close"});await go("channels")}catch(e){alert(e.message)}});
   area.querySelector("#channelDeleteBtn")?.addEventListener("click",async()=>{if(!confirm("کانال و تمام پیام‌های آن حذف شود؟"))return;try{await request("channels/"+id,"DELETE",{});alert("کانال حذف شد.");go("channels")}catch(e){alert(e.message)}});
   area.querySelector("#channelMembersBtn")?.addEventListener("click",async()=>{try{const m=await request("channels/"+id+"/members");const list=(m.members||[]).map(x=>x.id+" - "+x.fullName+" (@"+x.username+")"+(x.isAdmin?" [مدیر]":"")).join("\\n");const choice=prompt("اعضای کانال:\\n"+list+"\\n\\nشناسه برای تعیین مدیر؛ عدد منفی برای عزل مدیر؛ remove:شناسه برای حذف عضو.", "");if(!choice)return;if(choice.startsWith("remove:"))await request("channels/"+id+"/manage","POST",{action:"remove-member",userId:Number(choice.slice(7))});else if(Number(choice)<0)await request("channels/"+id+"/manage","POST",{action:"revoke",userId:Math.abs(Number(choice))});else await request("channels/"+id+"/manage","POST",{action:"appoint",userId:Number(choice)});await go("channels")}catch(e){alert(e.message)}});
  }
  if(b.dataset.group){await showGroupChat(b.dataset.group)}
 if(b.dataset.sendGroup){await request("groups/"+b.dataset.sendGroup+"/messages","POST",{body:$p("groupMessageInput").value});await showGroupChat(b.dataset.sendGroup)}
 if(b.dataset.roleUser){await request("users/"+b.dataset.roleUser+"/role","PUT",{role:$p("role-"+b.dataset.roleUser).value});alert("نقش ذخیره شد.");go("admin")}
 }catch(err){alert(err.message)}
 });
}
async function mount(user){
 // Refresh the role from the authenticated server session before building the interface.
 try{
  const response=await fetch("/api/me",{credentials:"same-origin",cache:"no-store"});
  const data=await response.json();
  if(data.success&&data.user)user=data.user;
 }catch(_){}
 // Ordinary student accounts must never attempt to claim the creator role.
 portalUser=user;shell();drawNav();bindActions();
 await go(["creator","owner"].includes(String(user?.role||"").toLowerCase())?"creator":"home");
}
const oldShow=window.showDashboard;
if(typeof oldShow==="function"){window.showDashboard=function(user){oldShow(user);mount(user)}}
if($p("dashboard")?.style.display==="block"&&!$p("portalLayout")){fetch("/api/me",{credentials:"same-origin"}).then(r=>r.json()).then(d=>{if(d.user)mount(d.user)}).catch(()=>{})}
window.payvandPortal={go,mount,getUser:()=>portalUser};
})();