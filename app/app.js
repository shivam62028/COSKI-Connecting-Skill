const skills=[
 {id:'chess',name:'Chess',glyph:'chess-knight',color:'#e3e0ff',ink:'#3d2f7d',idea:'Show one opening you trust'},
 {id:'coding',name:'Coding',glyph:'code-xml',color:'#d8f2e9',ink:'#0f5a45',idea:'Explain a shortcut you use every day'},
 {id:'speaking',name:'Public speaking',glyph:'mic',color:'#ffecc8',ink:'#744700',idea:'Share how you start a talk'},
 {id:'design',name:'Design',glyph:'palette',color:'#ffe2d2',ink:'#8a2f12',idea:'Fix one thing on a messy poster'},
 {id:'finance',name:'Personal finance',glyph:'indian-rupee',color:'#d9ebff',ink:'#154a86',idea:'Walk through a simple monthly budget'},
 {id:'photography',name:'Photography',glyph:'camera',color:'#f7dded',ink:'#7a1f54',idea:'Shoot one object in three kinds of light'},
 {id:'other',name:'Other skills',glyph:'shapes',color:'#e1ebf2',ink:'#37485a',idea:'Teach any small thing you do well'}
];
const pages=['home','shorts','explore','courses','tutors','opportunities','network','studio','profile'];
// 0 in a browser, 1 for the first Android app (it draws its own logo bar), 2+ for the current one.
const appShell=Number((navigator.userAgent.match(/CoskiAndroid\/(\d+)/)||[])[1]||0);
const isGuest=()=>new URLSearchParams(location.search).get('demo')==='1';
let storageKey='';
let state={name:'',bio:'',role:'learner',tutorProfile:{skill:'',price:0,headline:'',about:''},goals:[],completed:[],saved:[],connections:[],bookings:[],certificates:[],tutorRequests:[],blockedCreators:[],courses:[]};
let page='home',filter='For you',query='',shortIndex=0;
let tutorDirectory=[],tutorsLoading=false,tutorsError='';
let syncTimer,searchTimer;
const app=document.getElementById('app'),modalRoot=document.getElementById('modalRoot');
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const skill=id=>skills.find(item=>item.id===id);
const teaches=()=>['tutor','both'].includes(state.role);
const rupees=value=>'₹'+Number(value).toLocaleString('en-IN');
const clock=seconds=>{const s=Math.max(0,Math.round(Number(seconds)||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
function timeAgo(at){
 const minutes=Math.max(0,Math.round((Date.now()-Number(at))/60000));
 if(minutes<1)return 'just now';
 if(minutes<60)return minutes+' min ago';
 if(minutes<1440)return Math.floor(minutes/60)+' h ago';
 return Math.floor(minutes/1440)+' d ago';
}
const tint=item=>`--tint:${item.color};--ink:${item.ink}`;
const skillTile=(item,size=22)=>`<span class="tile" style="${tint(item)}">${glyph(item.glyph,size)}</span>`;
const initials=name=>String(name||'').trim().split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase()||'?';
function avatar(name){
 const code=[...String(name||'')].reduce((sum,char)=>sum+char.charCodeAt(0),0);
 return `<span class="avatar" style="${tint(skills[code%6])}" aria-hidden="true">${esc(initials(name))}</span>`;
}
function notify(message){
 const toast=document.getElementById('toast');toast.textContent=message;toast.className='show';
 clearTimeout(toast.timer);toast.timer=setTimeout(()=>toast.className='',3500);
}
async function saveNow(){
 if(!storageKey)throw Error('Sign in to save changes');
 clearTimeout(syncTimer);
 const response=await fetch('/api/profile',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(state)});
 if(!response.ok){const result=await response.json().catch(()=>({}));throw Object.assign(Error(result.error||'Could not save your profile'),{status:response.status})}
 localStorage.setItem(storageKey,JSON.stringify(state));
}
function save(){
 if(!storageKey)return;
 localStorage.setItem(storageKey,JSON.stringify(state));
 clearTimeout(syncTimer);
 syncTimer=setTimeout(()=>saveNow().catch(error=>notify(error.status===400?error.message:'Could not save to your account. Please retry.')),500);
}

/* Sheets */
const sheetHeader=title=>`<div class="modal-header"><h2 id="sheetTitle">${title}</h2><button class="icon-btn close" data-action="close-modal" aria-label="Close">${glyph('x')}</button></div>`;
let sheetOpener;
function openModal(html){
 if(typeof clearChatTyping==='function')clearChatTyping();
 if(!modalRoot.firstChild)sheetOpener=document.activeElement;
 modalRoot.innerHTML=`<div class="modal-backdrop" id="backdrop"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="sheetTitle" tabindex="-1">${html}</div></div>`;
 document.body.classList.add('sheet-open');
 modalRoot.querySelector('.modal').focus({preventScroll:true});syncChrome();
}
function closeModal(force=false){
 if(!modalRoot.firstChild)return;
 if(!force&&modalRoot.querySelector('[data-draft]')&&!confirm('Discard this video?'))return;
 if(typeof clearChatTyping==='function')clearChatTyping();
 modalRoot.innerHTML='';document.body.classList.remove('sheet-open');
 if(sheetOpener?.isConnected)sheetOpener.focus({preventScroll:true});
 resumeReel();syncChrome();
}
function joinSheet(reason){
 openModal(sheetHeader('Join COSKI')+`<p>${esc(reason)}</p><div class="stack"><a class="btn primary" href="./signup.html">Create an account</a><a class="btn" href="./signin.html">Sign in</a></div>`);
}
function goalModal(){
 openModal(sheetHeader('What do you want to learn?')+`<p>Videos about these skills appear first.</p><div class="chips wrap">${skills.map(item=>`<button type="button" class="chip" data-toggle-goal="${item.id}" aria-pressed="${state.goals.includes(item.id)}">${glyph(item.glyph,18)}${item.name}</button>`).join('')}</div><button class="btn primary wide" data-action="close-modal">Done</button>`);
}

/* Pages */
const pageHead=(title,text='',extra='')=>`<div class="page-head"><h1>${title}</h1>${text?`<p>${text}</p>`:''}${extra}</div>`;
const learnTabs=()=>`<div class="segments learn-tabs" role="group" aria-label="Learn">${[['explore','Skills'],['courses','Courses'],['tutors','Tutors'],['opportunities','Opportunities']].map(([id,name])=>`<button data-page="${id}" aria-pressed="${page===id}">${name}</button>`).join('')}</div>`;
const emptyState=(title,text,action='')=>`<div class="empty"><h2>${title}</h2><p>${text}</p>${action}</div>`;
async function loadTutors(){
 if(tutorsLoading)return;
 tutorsLoading=true;tutorsError='';
 try{const response=await fetch('/api/tutors');if(!response.ok)throw Error();tutorDirectory=(await response.json()).tutors||[]}
 catch{tutorsError='Tutors are temporarily unavailable.'}
 finally{tutorsLoading=false;if(page==='tutors')render()}
}
function tutorsPage(){
 const cards=tutorDirectory.map(tutor=>{
  const topic=skill(tutor.skill)||skill('other');
  return `<article class="person"><div class="person-top">${avatar(tutor.name)}<div><h2>${esc(tutor.name)}</h2><p>${esc(topic.name)}</p></div>${tutor.price?`<strong>${rupees(tutor.price)}<small>per session</small></strong>`:''}</div><h3>${esc(tutor.headline)}</h3><p>${esc(tutor.about||tutor.bio)}</p><button type="button" class="btn small" data-member-tutor="${esc(tutor.key)}">View profile</button></article>`;
 }).join('');
 const invite=teaches()?'<button class="btn primary" data-page="studio">Write your tutor profile</button>':'';
 return `${learnTabs()}${pageHead('Tutors','',developmentStatus('1:1 bookings and payments'))}${tutorsError?emptyState(tutorsError,'Check your connection and try again.','<button class="btn" data-retry-tutors>Try again</button>'):cards?`<div class="people">${cards}</div>`:tutorsLoading?'<p class="lead">Loading tutors…</p>':emptyState('No tutors yet','Tutors appear here once they write a profile.',invite)}`;
}
function studioPage(){
 const offer=state.tutorProfile||{};
 return `${pageHead('Tutor profile','This is what learners see under Tutors.')}<div class="split"><form id="tutorProfileForm" class="form"><label for="teachSkill">Skill you teach</label><select id="teachSkill" name="skill" required><option value="">Choose a skill</option>${skills.map(item=>`<option value="${item.id}" ${offer.skill===item.id?'selected':''}>${item.name}</option>`).join('')}</select><label for="teachPrice">Price per session (₹)</label><input id="teachPrice" name="price" type="number" inputmode="numeric" min="1" max="100000" value="${Number(offer.price)||''}" required><label for="teachHeadline">Headline</label><input id="teachHeadline" name="headline" maxlength="80" required placeholder="Chess for complete beginners" value="${esc(offer.headline||'')}"><label for="teachAbout">About your lessons</label><textarea id="teachAbout" name="about" maxlength="400" required placeholder="What will a learner be able to do after a few sessions?">${esc(offer.about||'')}</textarea><button class="btn primary" type="submit">Save tutor profile</button></form><aside><div class="panel"><div class="rows"><button data-page="courses">${glyph('graduation-cap')}<span>Your courses</span>${glyph('chevron-right')}</button></div>${developmentStatus('Bookings, payments and tutor verification')}</div></aside></div>`;
}
function editProfileForm(){
 return `<form id="profileForm" class="form"><label for="profileName">Your name</label><input id="profileName" name="name" maxlength="60" autocomplete="name" value="${esc(state.name)}" required><label for="profileBio">About you</label><textarea id="profileBio" name="bio" maxlength="220" placeholder="What are you learning or teaching?">${esc(state.bio)}</textarea><label for="profileRole">How you use COSKI</label><select id="profileRole" name="role"><option value="learner" ${state.role==='learner'?'selected':''}>I’m here to learn</option><option value="tutor" ${state.role==='tutor'?'selected':''}>I’m here to teach</option><option value="both" ${state.role==='both'?'selected':''}>Both</option></select><button class="btn primary" type="submit">Save profile</button></form>`;
}
function developmentStatus(feature) {
 return `<div class="feature-status">${esc(feature)} <span class="dev-badge">In development</span></div>`;
}

function profilePage(){
 const guest=!storageKey;
 if(guest)return `<div class="page-head"><h1>Profile</h1></div>${emptyState('You’re browsing as a guest','Join to post videos, comment and connect with other learners.','<div class="stack"><a class="btn primary" href="./signup.html">Create an account</a><a class="btn" href="./signin.html">Sign in</a></div>')}<div class="rows"><a href="/privacy.html">${glyph('shield-check')}<span>Privacy and community rules</span>${glyph('chevron-right')}</a></div>`;
 const row=(attrs,icon,text,note='')=>`<button ${attrs}>${glyph(icon)}<span>${text}</span>${note?`<small>${note}</small>`:''}${glyph('chevron-right')}</button>`;
 return `<div class="account"><div class="account-me"><div class="me"><span class="avatar own">${esc(initials(state.name))}</span><div><h1>${esc(state.name)}</h1><p>${teaches()&&state.tutorProfile?.headline?esc(state.tutorProfile.headline):state.role==='both'?'Learner and tutor':state.role==='tutor'?'Tutor':'Learner'}</p></div></div>${state.bio?`<p class="lead">${esc(state.bio)}</p>`:''}
 <div class="rows">${row('id="myVideos"','clapperboard','My videos')}${row('data-action="goal-modal"','target','Skills I want to learn',state.goals.length||'')}${row('data-page="network"','inbox','Inbox and connections')}${teaches()?row('data-page="studio"','presentation','Tutor profile'):''}${row('id="reviewVideos"'+(videoPermissions?.reviewer?'':' hidden'),'shield-check','Review uploads')}</div></div>
 <div class="account-work">${teaches()?tutorDashboard()+`<details class="publish"><summary>${glyph('pencil')}Edit profile</summary>${editProfileForm()}</details>`:'<h2 class="section">Edit profile</h2>'+editProfileForm()}</div>
 <div class="rows quiet account-more">${state.blockedCreators?.length?`<button id="unblockCreators">${glyph('eye-off')}<span>Unblock all hidden creators</span></button>`:''}<a href="/privacy.html">${glyph('shield-check')}<span>Privacy and community rules</span></a><a href="/privacy.html#delete">${glyph('trash')}<span>Delete my account</span></a><a href="/" data-logout target="_top">${glyph('log-out')}<span>Log out</span></a></div></div>`;
}

/* Rendering and navigation */
function render(){
 reelFeedCleanup();if(page!=='shorts')reelPausedId=null;
 document.body.dataset.view=page;
 document.querySelectorAll('.side-nav [data-page],.dock [data-page]').forEach(button=>{
  const on=button.dataset.page===page||(button.dataset.group==='learn'&&['courses','tutors','opportunities'].includes(page));
  button.classList.toggle('active',on);on?button.setAttribute('aria-current','page'):button.removeAttribute('aria-current');
 });
 document.getElementById('sideName').textContent=state.name||'Your profile';
 document.getElementById('sideRole').textContent=state.role==='both'?'Learner and tutor':state.role==='tutor'?'Tutor':'Learner';
 document.getElementById('studioNav').hidden=!teaches();
 const views={home:homePage,shorts:shortsPage,courses:coursesPage,explore:explorePage,tutors:tutorsPage,opportunities:opportunitiesPage,network:networkPage,studio:studioPage,profile:profilePage};
 app.innerHTML=(views[page]||homePage)();
 document.querySelectorAll('.own').forEach(el=>el.textContent=initials(state.name));
 if(page==='shorts')bindReelFeed();else loadCovers();
 if(page==='profile'&&storageKey&&teaches())loadTutorMetrics();
 syncChrome();
}
// Tells the Android app which colours belong behind the status and navigation bars.
function syncChrome(){
 const reels=page==='shorts'&&innerWidth<=850,sheet=Boolean(modalRoot.firstChild);
 const native=window.CoskiApp;if(!native)return;
 if(native.chrome)native.chrome(reels?'#080f1c':sheet?'#606872':'#ffffff',reels&&!sheet?'#080f1c':'#ffffff',reels);
 else native.setReelMode?.(reels);
}
function openPage(next){
 clearTimeout(searchTimer);
 page=pages.includes(next)?next:'home';filter=['home','shorts'].includes(page)?'For you':'All';query='';shortIndex=0;
 document.getElementById('globalSearch').value='';document.body.classList.remove('searching');
 render();window.scrollTo(0,0);
 if(page==='courses')loadCourseCatalog();
 if(page==='tutors')loadTutors();
 if(page==='opportunities')loadOpportunityFeeds();
 if(page==='network')loadNetwork();
}
const pageUrl=id=>location.pathname+location.search+(id==='home'?'':'#'+id);
// Every page is a history entry, so Back returns to the previous page instead of leaving COSKI.
function go(next){
 if(next===page){
  if(['home','shorts'].includes(next)&&!query){window.scrollTo({top:0,behavior:'smooth'});loadCommunityVideos()}
  if(next!=='shorts'&&query)openPage(next);
  return;
 }
 history.replaceState({...history.state,y:window.scrollY},'');
 history.pushState({},'',pageUrl(next));openPage(next);
}
let skipPop=false;
addEventListener('popstate',()=>{
 if(currentCall)closeCall(!currentCall.outgoing && !currentCall.answering ? 'call-decline' : 'call-end');
 if(skipPop){skipPop=false;return}
 if(modalRoot.firstChild){skipPop=true;history.forward();closeModal();return}
 openPage(location.hash.slice(1)||'home');window.scrollTo(0,history.state?.y||0);
});
// The Android Back button asks this first. True means COSKI handled it.
window.coskiBack=()=>{
 if(closeCall(currentCall && !currentCall.outgoing && !currentCall.answering ? 'call-decline' : 'call-end'))return true;
 if(modalRoot.firstChild){closeModal();return true}
 if(document.body.classList.contains('searching')){openPage('home');return true}
 return false;
};
function openReels(id,topic){
 if(topic)filter=topic;
 const list=feedItems(),index=id?list.findIndex(video=>video.id===id):0;
 if(index<0)return;
 history.replaceState({...history.state,y:window.scrollY},'');history.pushState({},'',pageUrl('shorts'));
 page='shorts';shortIndex=index;document.body.classList.remove('searching');render();window.scrollTo(0,0);
}
document.addEventListener('click',event=>{
 const button=event.target.closest('button,[data-short]');
 if(!button){if(event.target.id==='backdrop')closeModal();return}
 const data=button.dataset;
 if(data.page){go(data.page);return}
 if(data.short){openReels(data.short);return}
 if(data.filter){filter=data.filter;shortIndex=0;render();return}
 if(data.skill){openReels('',data.skill);return}
 if(data.toggleGoal){state.goals=state.goals.includes(data.toggleGoal)?state.goals.filter(id=>id!==data.toggleGoal):[...state.goals,data.toggleGoal];save();button.setAttribute('aria-pressed',state.goals.includes(data.toggleGoal));return}
 if(data.action==='goal-modal'){goalModal();return}
 if(data.action==='close-modal'){const goals=modalRoot.querySelector('[data-toggle-goal]');closeModal();if(goals&&page!=='shorts')render();return}
 if(button.id==='unblockCreators'&&confirm('Show videos from every hidden creator again?')){state.blockedCreators=[];save();render();return}
 if(button.id==='openSearch'){document.body.classList.add('searching');document.getElementById('globalSearch').focus();return}
 if(button.hasAttribute('data-retry-tutors'))loadTutors();
});
document.addEventListener('submit',async event=>{
 if(event.target.id==='profileForm'){
  event.preventDefault();const data=new FormData(event.target);
  const {name,bio,role}=state;
  state.name=String(data.get('name')).trim();state.bio=String(data.get('bio')).trim();state.role=String(data.get('role'));
  try{await saveNow();render();notify('Profile saved')}catch(error){Object.assign(state,{name,bio,role});notify(error.message)}
 }
 if(event.target.id==='tutorProfileForm'){
  event.preventDefault();const data=new FormData(event.target);
  if(!teaches())return notify('Choose “I’m here to teach” in your profile first.');
  const previous=state.tutorProfile;
  state.tutorProfile={skill:String(data.get('skill')),price:Number(data.get('price')),headline:String(data.get('headline')).trim(),about:String(data.get('about')).trim()};
  try{await saveNow();render();loadTutors();notify('Tutor profile saved')}catch(error){state.tutorProfile=previous;notify(error.message)}
 }
});
document.getElementById('globalSearch').addEventListener('input',event=>{
 const value=event.target.value.trim().toLowerCase();
 clearTimeout(searchTimer);
 searchTimer=setTimeout(()=>{
  if(page!=='home'){history.pushState({},'',pageUrl('home'));page='home'}
  filter='All';query=value;render();
 },250);
});
document.addEventListener('keydown',event=>{
 if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();document.getElementById('globalSearch').focus()}
 if(event.key==='Escape'){if(currentCall){window.coskiBack();return}if(modalRoot.firstChild)closeModal();else document.body.classList.remove('searching')}
 // Keep keyboard focus inside an open sheet.
 const modal=modalRoot.querySelector('.modal');
 if(event.key==='Tab'&&modal){
  const items=[...modal.querySelectorAll('a[href],button,input,select,textarea,video[controls]')].filter(el=>!el.disabled&&el.offsetParent);
  const first=items[0],last=items[items.length-1],active=document.activeElement;
  if(!items.length)event.preventDefault();
  else if(event.shiftKey&&(active===first||active===modal)){event.preventDefault();last.focus()}
  else if(!event.shiftKey&&(active===last||!modal.contains(active))){event.preventDefault();first.focus()}
 }
});
// The bottom tabs would sit on top of the phone keyboard, so hide them while typing.
const typing=el=>el?.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]),textarea');
document.addEventListener('focusin',event=>document.body.classList.toggle('typing',typing(event.target)));
document.addEventListener('focusout',()=>setTimeout(()=>document.body.classList.toggle('typing',typing(document.activeElement)),0));
addEventListener('offline',()=>notify('You’re offline. Videos may not load.'));
addEventListener('resize',syncChrome);

async function hydrateFromServer(){
 page=pages.includes(location.hash.slice(1))?location.hash.slice(1):'home';
 if(isGuest()){
  state.name='Guest';document.querySelector('.join-link').hidden=false;
  openPage(page);loadCommunityVideos();return;
 }
 try{
  const response=await fetch('/api/profile');if(response.status===401){
   const shared=new URLSearchParams(location.search).get('video');
   location.replace(shared?'/portal.html?demo=1&video='+encodeURIComponent(shared):page==='opportunities'?'/portal.html?demo=1#opportunities':'/signin.html');return;
  }
  if(!response.ok)throw Error();
  const data=await response.json();if(!data.profile||!data.account?.id)throw Error();
  storageKey='coski-profile-'+data.account.id;state={...state,...data.profile,accountEmail:data.account.id.replace(/^email:/,'')};
  let signup={};try{signup=JSON.parse(sessionStorage.getItem('coski-signup')||'{}')}catch{}
  // Sign-up choices apply to new accounts only; returning members keep their saved profile.
  const joined=signup.name&&['learner','tutor','both'].includes(signup.role),isNew=data.firstLogin||signup.isNew;
  if(joined&&isNew){
   sessionStorage.setItem('coski-signup',JSON.stringify({...signup,isNew:true}));
   const name=state.name;
   state.name=String(signup.name).trim().slice(0,60);state.role=signup.role;
   try{await saveNow()}catch(error){if(error.status!==400)throw error;state.name=name;await saveNow();notify(error.message)}
  }else if(joined)notify('Welcome back. We kept your existing profile.');
  sessionStorage.removeItem('coski-signup');
  if(data.firstLogin&&!joined){page='profile';notify('Choose the name other members will see.')}
  openPage(page);loadCommunityVideos();refreshInbox();
  if(joined&&isNew)goalModal();
 }catch{app.innerHTML=emptyState('COSKI could not load','Check your connection and try again.','<button class="btn primary" onclick="location.reload()">Try again</button>')}
 finally{window.CoskiApp?.ready?.()}
}
function startPortal(){
 document.querySelectorAll('[data-icon]').forEach(icon=>icon.outerHTML=glyph(icon.dataset.icon,22));
 if(appShell)document.documentElement.classList.add('in-app');
 if(appShell===1)document.documentElement.classList.add('app-header');
 app.innerHTML='<div class="loading" role="status" aria-label="Loading"><span class="ring"></span></div>';
 hydrateFromServer().then(openSharedLesson).then(()=>{window.CoskiApp?.ready?.();if(storageKey)loadReviewAccess()});
}
