(function(){
"use strict";
const $p=id=>document.getElementById(id);
let portalUser=null,portalPage="home",portalClasses=[],activeGroupId=null,activeQuizId=null;
const labels={student:"دانش‌آموز",teacher:"معلم",admin:"مدیر",creator:"سازنده",vip:"سازنده"};
const nav=[
 ["home","⌂","خانه"],["messages","✉","پیام‌رسان"],["classes","▦","کلاس‌های من"],["groups","◉","گروه‌ها"],
 ["announcements","▤","اطلاعیه‌ها"],["assignments","✓","تکالیف"],["quizzes","✎","آزمون‌ها"],["timetable","▦","برنامه هفتگی"],["library","▣","کتابخانه"],["admin","⚙","مدیریت"]
];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const manager=()=>["admin","creator","vip"].includes(String(portalUser?.role||"").toLowerCase());
const teacher=()=>manager()||portalUser?.role==="teacher";
async function request(path,method="GET",body){
 const res=await fetch("/api/platform/"+path,{method,credentials:"same-origin",cache:"no-store",headers:body?{"Content-Type":"application/json"}:{},body:body?JSON.stringify(body):undefined});
 const data=await res.json().catch(()=>({message:"پاسخ سرور قابل خواندن نیست."}));
 if(!res.ok)throw new Error(data.message||"درخواست انجام نشد.");
 return data;
}
function shell(){
 if($p("portalLayout"))return;
 const dash=$p("dashboard"),head=dash.querySelector(".dash-head"),messenger=dash.querySelector(".messenger");
 const layout=document.createElement("div");layout.id="portalLayout";
 const navEl=document.createElement("aside");navEl.id="portalNav";
 const work=document.createElement("section");work.id="portalWorkspace";
 layout.append(navEl,work);head.insertAdjacentElement("afterend",layout);
 const messagePage=document.createElement("div");messagePage.id="portalMessages";messagePage.append(messenger);
 work.append(messagePage);
}
function drawNav(){
 const navEl=$p("portalNav");navEl.innerHTML='<div class="portal-nav-title">فضای آموزشی پیوند</div>';
 nav.forEach(([key,icon,title])=>{
  if(key==="admin"&&!manager())return;
  const b=document.createElement("button");b.className="portal-nav-btn"+(portalPage===key?" active":"");b.type="button";
  b.innerHTML='<span class="portal-nav-icon">'+icon+'</span><span>'+title+'</span>';
  b.addEventListener("click",()=>go(key));navEl.append(b);
 });
}
async function go(key){portalPage=key;drawNav();if(key==="messages"){$p("portalMessages").style.display="block";$p("portalPageContent")?.remove();return}
 $p("portalMessages").style.display="none";await render(key);}
function page(title,desc,content){const w=$p("portalWorkspace");let old=$p("portalPageContent");if(old)old.remove();const el=document.createElement("div");el.id="portalPageContent";el.innerHTML='<div class="portal-page-head"><div><h1>'+esc(title)+'</h1><p>'+esc(desc||"")+'</p></div></div>'+content;w.append(el);return el;}
function empty(msg){return '<div class="portal-empty">'+esc(msg)+'</div>'}
function field(label,id,placeholder="",type="text"){return '<label>'+esc(label)+'<input id="'+id+'" type="'+type+'" placeholder="'+esc(placeholder)+'"></label>'}
function textArea(label,id,placeholder=""){return '<label class="wide">'+esc(label)+'<textarea id="'+id+'" placeholder="'+esc(placeholder)+'"></textarea></label>'}
function button(label,id){return '<button class="btn primary" id="'+id+'" type="button">'+esc(label)+'</button>'}
async function render(key){
 try{
 if(key==="home"){
  const d=await request("overview"),s=d.stats||{};
  const cards=[["کلاس‌ها",s.classes||0],["تکالیف",s.assignments||0],["اطلاعیه‌ها",s.announcements||0],["منابع کتابخانه",s.library||0]];
  page("سلام، "+(portalUser.fullName||portalUser.username),"نقش شما: "+(labels[portalUser.role]||portalUser.role),""
   +'<div class="portal-grid">'+cards.map(x=>'<div class="portal-stat"><strong>'+x[1]+'</strong><span>'+x[0]+'</span></div>').join("")+'</div>'
   +'<div class="portal-card"><h3>به پیوند خوش آمدی</h3><p>محیط یکپارچه ارتباط و آموزش؛ از نوار کناری بخش موردنظر را باز کن.</p><span class="portal-chip">حساب امن</span><span class="portal-chip">ذخیره‌سازی مرکزی</span><span class="portal-chip">دسترسی بر اساس نقش</span></div>'
   +'<h3>آخرین اطلاعیه‌ها</h3><div class="portal-list">'+(d.announcements||[]).map(a=>'<article class="portal-card"><h3>'+esc(a.title)+'</h3><p>'+esc(a.body)+'</p><small class="portal-muted">'+esc(a.authorName)+' · '+esc(a.createdAt)+'</small></article>').join("")+(d.announcements||[]).length?"":empty("هنوز اطلاعیه‌ای منتشر نشده است.")+'</div>');
 }else if(key==="classes"){
  const d=await request("classes");portalClasses=d.classes||[];
  const can=teacher();
  const form=can?'<h3>ساخت کلاس جدید</h3><div class="portal-form">'+field("نام کلاس","className","مثلاً هشتم / کلاس ۲")+field("درس","classSubject","مثلاً ریاضی")+textArea("توضیحات","classDescription","توضیح کوتاه درباره کلاس")+'<div class="wide">'+button("ساخت کلاس","createClassBtn")+'</div></div>':"";
  page("کلاس‌های من","کلاس‌های آموزشی و عضویت با کد کلاس",'<div class="portal-card"><div class="portal-inline"><input id="joinClassCode" placeholder="کد عضویت کلاس"><button class="btn secondary" id="joinClassBtn">پیوستن به کلاس</button></div></div>'+form+'<div class="portal-list">'+(portalClasses.map(c=>'<article class="portal-card"><h3>'+esc(c.name)+'</h3><p>'+esc(c.subject)+' · '+esc(c.description)+'</p><span class="portal-chip">مدرس: '+esc(c.teacherName)+'</span>'+(can?'<span class="portal-chip">کد عضویت: '+esc(c.joinCode)+'</span>':"")+'</article>').join("")||empty("هنوز عضو کلاسی نیستی."))+'</div>');
 }else if(key==="groups"){
  const d=await request("groups");
  page("گروه‌ها","گروه‌های گفت‌وگو و همکاری",'<div class="portal-form">'+field("نام گروه","groupTitle","مثلاً کلاس هشتم") +textArea("توضیحات","groupDescription")+'<div class="wide">'+button("ساخت گروه","createGroupBtn")+'</div></div><div class="portal-list">'+((d.groups||[]).map(g=>'<article class="portal-card"><h3>'+esc(g.title)+'</h3><p>'+esc(g.description)+'</p><span class="portal-chip">'+esc(g.memberCount)+' عضو</span><button class="btn secondary" data-group="'+g.id+'">باز کردن گفت‌وگو</button></article>').join(""))||empty("گروهی نداری؛ می‌توانی اولین گروهت را بسازی."))+'</div>');
 }else if(key==="announcements"){
  const d=await request("announcements");
  page("اطلاعیه‌ها","خبرها و اطلاع‌رسانی‌های مدرسه",(teacher()?'<div class="portal-form">'+field("عنوان اطلاعیه","annTitle","عنوان")+textArea("متن اطلاعیه","annBody","متن کامل")+'<div class="wide">'+button("انتشار اطلاعیه","publishAnnBtn")+'</div></div>':"")+'<div class="portal-list">'+((d.announcements||[]).map(a=>'<article class="portal-card"><h3>'+esc(a.title)+'</h3><p>'+esc(a.body)+'</p><small class="portal-muted">'+esc(a.authorName)+' · '+esc(a.createdAt)+'</small></article>').join(""))||empty("اطلاعیه‌ای وجود ندارد."))+'</div>');
 }else if(key==="assignments"){
  const [d,c]=await Promise.all([request("assignments"),request("classes")]);portalClasses=c.classes||[];
  page("تکالیف","تکالیف کلاسی و ارسال پاسخ",(teacher()?'<div class="portal-form"><label>کلاس<select id="assignmentClass">'+portalClasses.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join("")+'</select></label>'+field("عنوان تکلیف","assignmentTitle","عنوان")+textArea("شرح تکلیف","assignmentDescription") +field("مهلت تحویل","assignmentDue","2026-12-10","date")+'<div class="wide">'+button("ثبت تکلیف","createAssignmentBtn")+'</div></div>':"")+'<div class="portal-list">'+((d.assignments||[]).map(a=>'<article class="portal-card"><h3>'+esc(a.title)+'</h3><p>'+esc(a.description)+'</p><span class="portal-chip">'+esc(a.className)+'</span><span class="portal-chip">مهلت: '+esc(a.dueAt||"تعیین نشده")+'</span>'+(portalUser.role==="student"?'<textarea id="submission-'+a.id+'" placeholder="پاسخ تکلیف را بنویس...">'+esc(a.mySubmission||"")+'</textarea><button class="btn secondary" data-submit-assignment="'+a.id+'">ثبت پاسخ</button>':"")+'</article>').join(""))||empty("تکلیفی برای نمایش وجود ندارد."))+'</div>');
 }else if(key==="quizzes"){
  const d=await request("quizzes");
  page("آزمون‌ها","آزمون‌های آموزشی و ثبت نتیجه",(teacher()?'<div class="portal-form">'+field("عنوان آزمون","quizTitle","عنوان")+textArea("توضیحات","quizDescription")+field("متن سؤال","quizQuestion","سؤال اول")+field("گزینه‌ها با | جدا شوند","quizOptions","گزینه ۱ | گزینه ۲ | گزینه ۳")+field("شماره گزینه درست (از 1)","quizCorrect","1","number")+'<div class="wide">'+button("ساخت آزمون یک‌سؤالی","createQuizBtn")+'</div></div>':"")+'<div class="portal-list">'+((d.quizzes||[]).map(q=>'<article class="portal-card"><h3>'+esc(q.title)+'</h3><p>'+esc(q.description)+'</p><span class="portal-chip">'+esc(q.questionCount)+' سؤال</span><button class="btn secondary" data-quiz="'+q.id+'">شروع آزمون</button></article>').join(""))||empty("هنوز آزمونی منتشر نشده است."))+'</div>');
 }else if(key==="timetable"){
  const [d,c]=await Promise.all([request("timetable"),request("classes")]);portalClasses=c.classes||[];
  const days=["شنبه","یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه"];
  page("برنامه هفتگی","زمان‌بندی کلاس‌ها",(teacher()?'<div class="portal-form"><label>کلاس<select id="timeClass">'+portalClasses.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join("")+'</select></label><label>روز<select id="timeDay">'+days.map((x,i)=>'<option value="'+i+'">'+x+'</option>').join("")+'</select></label>'+field("درس","timeSubject","مثلاً علوم")+field("کلاس/اتاق","timeRoom","اتاق ۲")+field("شروع","timeStart","08:00","time")+field("پایان","timeEnd","09:00","time")+'<div class="wide">'+button("افزودن به برنامه","addTimetableBtn")+'</div></div>':"")+'<div class="portal-list">'+((d.entries||[]).map(t=>'<article class="portal-card"><h3>'+days[t.weekday]+' · '+esc(t.subject||t.className)+'</h3><p>'+esc(t.startTime)+' تا '+esc(t.endTime)+' · '+esc(t.room||"بدون اتاق")+'</p><span class="portal-chip">'+esc(t.className)+'</span></article>').join(""))||empty("برنامه‌ای ثبت نشده است."))+'</div>');
 }else if(key==="library"){
  const d=await request("library");
  page("کتابخانه دیجیتال","منابع آموزشی و پیوندهای مفید",(teacher()?'<div class="portal-form">'+field("عنوان منبع","libTitle","عنوان")+field("دسته‌بندی","libCategory","کتاب، ویدئو، جزوه")+textArea("توضیحات","libDescription")+field("نشانی اینترنتی","libUrl","https://...","url")+'<div class="wide">'+button("افزودن منبع","addLibraryBtn")+'</div></div>':"")+'<div class="portal-list">'+((d.items||[]).map(x=>'<article class="portal-card"><h3>'+esc(x.title)+'</h3><p>'+esc(x.description)+'</p><span class="portal-chip">'+esc(x.category)+'</span><p><a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">باز کردن منبع ↗</a></p></article>').join(""))||empty("کتابخانه هنوز خالی است."))+'</div>');
 }else if(key==="admin"){
  if(!manager()){go("home");return}
  const d=await request("users");
  page("مدیریت کاربران","مدیریت نقش‌ها و دسترسی‌ها",'<div class="portal-list">'+(d.users||[]).map(u=>'<article class="portal-card"><h3>'+esc(u.fullName)+' · #'+u.id+'</h3><p>@'+esc(u.username)+' · نقش فعلی: '+esc(labels[u.role]||u.role)+'</p><div class="portal-inline"><select id="role-'+u.id+'"><option value="student">دانش‌آموز</option><option value="teacher">معلم</option><option value="admin" '+(portalUser.role==="creator"?"":"disabled")+'>مدیر</option></select><button class="btn secondary" data-role-user="'+u.id+'">ذخیره نقش</button></div></article>').join("")+'</div>');
 }
 }catch(err){page("خطا در بارگذاری", "ارتباط با سرور برقرار نشد",empty(err.message));}
}
function bindActions(){
 const w=$p("portalWorkspace");
 w.addEventListener("click",async ev=>{
 const b=ev.target.closest("button");if(!b)return;
 try{
 if(b.id==="createClassBtn"){const d=await request("classes","POST",{name:$p("className").value,subject:$p("classSubject").value,description:$p("classDescription").value});alert("کلاس ساخته شد. کد عضویت: "+d.class.joinCode);go("classes")}
 if(b.id==="joinClassBtn"){await request("classes/join","POST",{code:$p("joinClassCode").value});alert("به کلاس پیوستی.");go("classes")}
 if(b.id==="createGroupBtn"){await request("groups","POST",{title:$p("groupTitle").value,description:$p("groupDescription").value});go("groups")}
 if(b.id==="publishAnnBtn"){await request("announcements","POST",{title:$p("annTitle").value,body:$p("annBody").value});alert("اطلاعیه منتشر شد.");go("announcements")}
 if(b.id==="createAssignmentBtn"){await request("assignments","POST",{classId:$p("assignmentClass").value,title:$p("assignmentTitle").value,description:$p("assignmentDescription").value,dueAt:$p("assignmentDue").value});alert("تکلیف ثبت شد.");go("assignments")}
 if(b.id==="createQuizBtn"){const opts=$p("quizOptions").value.split("|").map(x=>x.trim()).filter(Boolean);const correct=Number($p("quizCorrect").value)-1;await request("quizzes","POST",{title:$p("quizTitle").value,description:$p("quizDescription").value,questions:[{prompt:$p("quizQuestion").value,options:opts,correctIndex:correct}]});alert("آزمون ساخته شد.");go("quizzes")}
 if(b.id==="addTimetableBtn"){await request("timetable","POST",{classId:$p("timeClass").value,weekday:$p("timeDay").value,subject:$p("timeSubject").value,room:$p("timeRoom").value,startTime:$p("timeStart").value,endTime:$p("timeEnd").value});alert("برنامه ثبت شد.");go("timetable")}
 if(b.id==="addLibraryBtn"){await request("library","POST",{title:$p("libTitle").value,category:$p("libCategory").value,description:$p("libDescription").value,url:$p("libUrl").value});alert("منبع اضافه شد.");go("library")}
 if(b.dataset.submitAssignment){await request("submissions","POST",{assignmentId:b.dataset.submitAssignment,content:$p("submission-"+b.dataset.submitAssignment).value});alert("پاسخ ذخیره شد.");}
 if(b.dataset.quiz){const d=await request("quizzes/"+b.dataset.quiz);activeQuizId=b.dataset.quiz;const area=page(d.quiz.title,d.quiz.description,'<form id="quizAttemptForm">'+d.questions.map((q,i)=>'<div class="portal-question"><b>'+ (i+1)+'. '+esc(q.prompt)+'</b>'+q.options.map((o,j)=>'<label class="portal-option"><input type="radio" name="q'+q.id+'" value="'+j+'" required>'+esc(o)+'</label>').join("")+'</div>').join("")+'<button class="btn primary" type="submit">ثبت پاسخ‌ها</button></form>');area.querySelector("#quizAttemptForm").addEventListener("submit",async e=>{e.preventDefault();const answers={};d.questions.forEach(q=>{const selected=area.querySelector('input[name="q'+q.id+'"]:checked');if(selected)answers[q.id]=Number(selected.value)});const result=await request("quizzes/"+activeQuizId,"POST",{answers});alert("نتیجه: "+result.score+" از "+result.total);go("quizzes")});}
 if(b.dataset.group){const gid=b.dataset.group;const d=await request("groups/"+gid+"/messages");const area=page("گفت‌وگوی گروه","پیام‌های اعضای گروه",'<div id="groupMessages" class="portal-message-list">'+d.messages.map(m=>'<div class="portal-message">'+esc(m.body)+'<small>'+esc(m.senderName)+' · '+esc(m.createdAt)+'</small></div>').join("")+'</div><div class="portal-inline"><input id="groupMessageInput" placeholder="پیام گروه..."><button class="btn primary" id="sendGroupMessageBtn" data-send-group="'+gid+'">ارسال</button></div>');}
 if(b.dataset.sendGroup){await request("groups/"+b.dataset.sendGroup+"/messages","POST",{body:$p("groupMessageInput").value});go("groups")}
 if(b.dataset.roleUser){await request("users/"+b.dataset.roleUser+"/role","PUT",{role:$p("role-"+b.dataset.roleUser).value});alert("نقش ذخیره شد.");go("admin")}
 }catch(err){alert(err.message)}
 });
}
function mount(user){
 portalUser=user;shell();drawNav();bindActions();go("home");
}
const oldShow=window.showDashboard;
if(typeof oldShow==="function"){window.showDashboard=function(user){oldShow(user);mount(user)}}
if($p("dashboard")?.style.display==="block"&&!$p("portalLayout")){mount({fullName:$p("topUser").textContent,role:"student"})}
window.payvandPortal={go,mount};
})();