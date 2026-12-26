const skills=[
 {id:'chess',name:'Chess',icon:'♟',color:'#e3e0ff'},
 {id:'design',name:'Design',icon:'◈',color:'#ffe2d2'},
 {id:'coding',name:'Coding',icon:'⌘',color:'#d8f2e9'},
 {id:'speaking',name:'Public speaking',icon:'◖',color:'#ffecc8'},
 {id:'finance',name:'Personal finance',icon:'₹',color:'#d9ebff'},
 {id:'photography',name:'Photography',icon:'◉',color:'#f7dded'},
 {id:'other',name:'Other skills',icon:'✳',color:'#e6eff5'}
];
let storageKey='';
let state={name:'',bio:'',role:'learner',tutorProfile:{skill:'',price:0,headline:'',about:''},goals:[],completed:[],saved:[],connections:[],bookings:[],certificates:[],tutorRequests:[],blockedCreators:[],courses:[]};
let page='home',filter='For you',query='',shortIndex=0;
let tutorDirectory=[],tutorsLoading=false,tutorsError='';
const app=document.getElementById('app'),modalRoot=document.getElementById('modalRoot');
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const skill=id=>skills.find(item=>item.id===id);
const developmentBadge = '<span class="dev-badge">In development</span>';
function developmentStatus(feature) {
 return `<div class="feature-status">${esc(feature)} ${developmentBadge}</div>`;
}
function interestTags() {
 return state.goals.length
   ? state.goals.map(id=>'<span>'+esc(skill(id)?.name||id)+'</span>').join('')
   : '<span>Choose your interests</span>';
}
const notify=message=>{const toast=document.getElementById('toast');toast.textContent=message;toast.className='toast-visible';clearTimeout(toast._timer);toast._timer=setTimeout(()=>toast.className='',3500)};
let syncTimer,searchTimer;
async function saveNow(){
 if(!storageKey)throw Error('Sign in to save changes');
 clearTimeout(syncTimer);
 await featureRequest('Saving your profile','/api/profile',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(state)});
 localStorage.setItem(storageKey,JSON.stringify(state));
}
function save(){
 if(!storageKey)return;
 localStorage.setItem(storageKey,JSON.stringify(state));
 clearTimeout(syncTimer);
 syncTimer=setTimeout(()=>saveNow().catch(error=>notify(error.message)),500);
}
function openModal(html){
 if (!modalRoot.firstChild && !history.state?.dialog) {
  rememberPage();
  history.pushState({...history.state, dialog:true}, '');
 }
 modalRoot.innerHTML=`<div class="modal-backdrop" id="backdrop"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;modalRoot.querySelector('.close')?.focus()}
function closeModal(restoreHistory=true){
 if (!modalRoot.firstChild) return;
 modalRoot.innerHTML='';
 if(restoreHistory && history.state?.dialog) history.back();
 const video=document.querySelector('.reel-item.active video');if(video&&!reelPausedId)video.play().catch(()=>{})}
function goalModal(){
 openModal(`<div class="modal-header"><div><h2>Choose your interests</h2><p>Videos about your interests appear first.</p></div><button class="close" data-action="close-modal" aria-label="Close">×</button></div><div class="goal-choices">${skills.map(item=>`<button type="button" class="chip ${state.goals.includes(item.id)?'active':''}" data-toggle-goal="${item.id}" aria-pressed="${state.goals.includes(item.id)}">${item.icon} ${item.name}</button>`).join('')}</div><button class="btn orange" data-action="close-modal">Done</button>`);
}
function networkPage(){return `<div class="page-head"><div><div class="eyebrow">YOUR COMMUNITY</div><h1>My network</h1><p>Connect with members and share their videos.</p></div></div><div class="card profile-panel"><h2>Learn together</h2><p>Invite someone using their COSKI account email. Once they accept, you can send videos to them from the feed.</p><button class="btn orange" data-network>Open connections and inbox</button></div>`}
async function loadTutors(){
 if(tutorsLoading)return;
 tutorsLoading=true;tutorsError='';
 try{const response=await fetch('/api/tutors');if(!response.ok)throw Error();tutorDirectory=(await response.json()).tutors||[]}
 catch{tutorsError='Tutor profiles are temporarily unavailable.'}
 finally{tutorsLoading=false;if(page==='tutors')render()}
}
function tutorsPage(){
 const list=tutorDirectory.filter(tutor=>!query||`${tutor.name} ${tutor.headline} ${tutor.about} ${skill(tutor.skill)?.name||''}`.toLowerCase().includes(query));
 return `<div class="page-head"><div><div class="eyebrow">TEACHING COMMUNITY</div><h1>Find a tutor</h1><p>Browse tutor profiles and session rates.</p>${developmentStatus('1:1 bookings')}</div></div>${tutorsError?`<div class="empty">${tutorsError}<p><button class="btn light" data-retry-tutors>Retry</button></p></div>`:list.length?`<div class="grid tutor-grid">${list.map(tutor=>`<article class="card person-card"><div class="person-top"><div class="avatar">${esc(tutor.name.trim().split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase())}</div><div><h3>${esc(tutor.name)}</h3><p>${esc(skill(tutor.skill)?.name||'Skill tutor')}</p></div></div><h3>${esc(tutor.headline)}</h3><p class="person-bio">${esc(tutor.about||tutor.bio)}</p>${tutor.price?`<strong>$${Number(tutor.price)} / session</strong>`:''}</article>`).join('')}</div>`:`<div class="empty"><strong>${tutorsLoading?'Loading tutor profiles…':'No tutor profiles yet'}</strong>Tutors who complete their teaching profile will appear here.</div>`}`;
}
function studioPage(){
 const offer=state.tutorProfile||{};
 return `<div class="page-head"><div><div class="eyebrow">YOUR TEACHING SPACE</div><h1>Tutor Studio</h1><p>Describe your lessons so learners can find you.</p>${developmentStatus('Tutor skill verification')}</div></div><form id="tutorProfileForm" class="card profile-panel"><label for="teachSkill">Skill you teach</label><select id="teachSkill" name="skill" required><option value="">Choose a skill</option>${skills.map(item=>`<option value="${item.id}" ${offer.skill===item.id?'selected':''}>${item.name}</option>`).join('')}</select><label for="teachPrice">Price per session (USD)</label><input id="teachPrice" name="price" type="number" min="1" max="1000" value="${Number(offer.price)||''}" required>${developmentStatus('Bookings and payments')}<label for="teachHeadline">Teaching headline</label><input id="teachHeadline" name="headline" maxlength="80" required placeholder="What do you teach?" value="${esc(offer.headline||'')}"><label for="teachAbout">About your lessons</label><textarea id="teachAbout" name="about" maxlength="400" required placeholder="Describe your experience and approach">${esc(offer.about||'')}</textarea><button class="btn orange" type="submit">Publish tutor profile</button><p class="mini-note">Your profile and rate will appear in Find Tutors. Listing a rate does not charge learners.</p></form><p><button class="btn light" data-page="courses">Create a course listing</button> <button class="btn light" data-create>Post a lesson video</button></p>`;
}
function editProfilePage(){
 return `<div class="page-head"><div><div class="eyebrow">YOUR STORY</div><h1>Your profile</h1><p>Tell members what you are learning or teaching.</p></div></div><form id="profileForm" class="card profile-panel"><label for="profileName">Your name</label><input id="profileName" name="name" maxlength="60" value="${esc(state.name)}" required><label for="profileBio">About you</label><textarea id="profileBio" name="bio" maxlength="220" placeholder="What are you learning?">${esc(state.bio)}</textarea><label for="profileRole">How you use COSKI</label><select id="profileRole" name="role"><option value="learner" ${state.role==='learner'?'selected':''}>Learner</option><option value="tutor" ${state.role==='tutor'?'selected':''}>Tutor</option><option value="both" ${state.role==='both'?'selected':''}>Learner and tutor</option></select><label>Interests</label><div class="tags" id="interestTags">${interestTags()}</div><button type="button" class="btn light" data-action="goal-modal">Edit interests</button><p><button class="btn orange" type="submit">Save profile</button></p><p><a href="/privacy.html">Privacy and community rules</a> · <a href="/privacy.html#delete">Request account deletion</a></p>${state.blockedCreators?.length?'<button type="button" class="text-link" id="unblockCreators">Unblock video creators</button>':''}<p><a class="small-link" href="/" data-logout target="_top">Log out</a></p></form>`;
}
function profilePage(){
 if(!['tutor','both'].includes(state.role))return editProfilePage();
 return tutorDashboard();
}
function render(){
 reelFeedCleanup();if(page!=='shorts')reelPausedId=null;
 document.body.classList.toggle('reels-active',page==='shorts');window.CoskiApp?.setReelMode(page==='shorts');
 document.querySelectorAll('[data-page]').forEach(button=>button.classList.toggle('active',button.dataset.page===page));
 document.getElementById('sideName').textContent=state.name||'Your profile';
 document.getElementById('sideRole').textContent=state.role==='both'?'Learner & tutor':state.role==='tutor'?'Tutor account':'Learner account';
 document.getElementById('studioNav').hidden=!['tutor','both'].includes(state.role);
 const views={home:homePage,shorts:shortsPage,courses:coursesPage,explore:explorePage,tutors:tutorsPage,network:networkPage,studio:studioPage,profile:profilePage};
 app.innerHTML=(views[page]||homePage)();bindDiscovery();
 if (page === 'profile' && app.querySelector('.tutor-dashboard')) bindTutorDashboard();
}
// Browser Back and Android Back use the same page history. Keep search text out of URLs.
const destinations = new Set(['home','shorts','courses','tutors','explore','profile','network','studio']);
function allowedPage(next) {
 return destinations.has(next) && (next!=='studio'||['tutor','both'].includes(state.role));
}
function rememberPage() {
 history.replaceState({page,filter,query,shortIndex}, '');
}
function go(next, options={}) {
 if (!allowedPage(next)) next='home';
 clearTimeout(searchTimer);
 const wasDialog=Boolean(history.state?.dialog);
 if (wasDialog) closeModal(false);
 if (!options.restore && !wasDialog) rememberPage();
 const changed=next!==page;
 page=next;
 filter=options.filter??(['home','shorts'].includes(next)?'For you':'All');
 query=options.query??'';
 shortIndex=options.shortIndex??0;
 if(!options.restore) {
  const url=new URL(location.href);
  url.searchParams.delete('video');
  url.hash=next==='home'?'':next;
  const method=changed&&!wasDialog?'pushState':'replaceState';
  history[method]({page,filter,query,shortIndex},'',url);
 }
 document.getElementById('globalSearch').value=query;
 document.querySelector('.sidebar').classList.remove('open');
 render();window.scrollTo(0,0);
 if(next==='courses')loadCourseCatalog();
 if(next==='tutors')loadTutors();
}
window.addEventListener('popstate', event=>{
 if(modalRoot.firstChild) {
  closeModal(false);
  if(event.state?.page===page) return;
 }
 const entry=event.state;
 if(entry?.dialog) { rememberPage(); return; }
 // A button dismissing a dialog also pops its entry. Preserve the underlying form.
 if(entry?.page===page && entry.filter===filter && entry.query===query && entry.shortIndex===shortIndex)return;
 go(entry?.page||location.hash.slice(1)||'home',{...entry,restore:true});
});
window.addEventListener('pageshow', event=>{
 if (event.persisted && storageKey) location.reload();
});
document.addEventListener('click',event=>{
 const button=event.target.closest('button,[data-short]');
 if(!button){if(event.target.id==='backdrop')closeModal();return}
 const data=button.dataset;
 if(data.page){go(data.page);return}
 if(data.short){const index=feedItems().findIndex(video=>video.id===data.short);if(index>=0)go('shorts',{filter,query,shortIndex:index});return}
 if(data.filter){filter=data.filter;shortIndex=0;rememberPage();render();return}
 if(data.skill){go('shorts',{filter:data.skill});return}
 if(data.toggleGoal){state.goals=state.goals.includes(data.toggleGoal)?state.goals.filter(id=>id!==data.toggleGoal):[...state.goals,data.toggleGoal];save();
  const tags=document.getElementById('interestTags');
  if(tags)tags.innerHTML=interestTags();
  else if(page==='home'||page==='shorts')render();
  button.classList.toggle('active',state.goals.includes(data.toggleGoal));
  button.setAttribute('aria-pressed',String(state.goals.includes(data.toggleGoal)));
  return;
 }
 if(data.action==='goal-modal'){goalModal();return}
 if(data.action==='close-modal'){closeModal();return}
 if(button.hasAttribute('data-retry-tutors'))loadTutors();
 if(button.hasAttribute('data-retry-account'))location.reload();
});
document.addEventListener('submit',async event=>{
 if(event.target.id==='profileForm'){
  event.preventDefault();const data=new FormData(event.target);
  const {name,bio,role}=state;
  state.name=String(data.get('name')).trim();state.bio=String(data.get('bio')).trim();state.role=String(data.get('role'));
  if(!storageKey)return notify('Sign in to save your profile.');
  try{await saveNow();render();window.scrollTo(0,0);notify('Profile saved')}catch(error){Object.assign(state,{name,bio,role});notify(error.message)}
 }
 if(event.target.id==='tutorProfileForm'){
  event.preventDefault();const data=new FormData(event.target);
  if(!['tutor','both'].includes(state.role))return notify('Choose Tutor in your profile first.');
  const previous=state.tutorProfile;
  state.tutorProfile={skill:String(data.get('skill')),price:Number(data.get('price')),headline:String(data.get('headline')).trim(),about:String(data.get('about')).trim()};
  try{await saveNow();render();loadTutors();notify('Tutor profile published')}catch(error){state.tutorProfile=previous;notify(error.message)}
 }
});
document.getElementById('globalSearch').addEventListener('input',event=>{
 const value=event.target.value.trim().toLowerCase();
 clearTimeout(searchTimer);
 searchTimer=setTimeout(()=>{
  const cursor=event.target.selectionStart;
  go('home',{filter:'All',query:value});
  event.target.setSelectionRange(cursor,cursor);
 },250);
});
document.getElementById('menuToggle').onclick=()=>document.querySelector('.sidebar').classList.toggle('open');
document.getElementById('openGoal').onclick=goalModal;
document.getElementById('openProfile').onclick=()=>go('profile');
document.getElementById('editProfileSide').onclick=()=>go('profile');
document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();document.getElementById('globalSearch').focus()}if(event.key==='Escape')closeModal()});
app.innerHTML='<div class="empty">Loading COSKI…</div>';
async function hydrateFromServer(){
 if(new URLSearchParams(location.search).get('demo')==='1'){
  state.name='Guest';
  const exit=document.querySelector('.logout-link');exit.textContent='Join COSKI';exit.href='./signup.html';exit.removeAttribute('data-logout');
  const banner=document.createElement('div');banner.className='demo-banner';banner.textContent='Browse videos shared by COSKI members. Sign in to post, like, comment or connect.';document.querySelector('.topbar').after(banner);
  render();loadCommunityVideos();return;
 }
 try{
  const response=await fetch('/api/profile');if(response.status===401){
   const shared=new URLSearchParams(location.search).get('video');
   location.replace(shared?'/portal.html?demo=1&video='+encodeURIComponent(shared):'/signin.html');return;
  }if(!response.ok)throw Error();
  const data=await response.json();if(!data.profile||!data.account?.id)throw Error();
  storageKey='coski-profile-'+data.account.id;state={...state,...data.profile,accountEmail:data.account.id.replace(/^email:/,'')};
  let signup={};try{signup=JSON.parse(sessionStorage.getItem('coski-signup')||'{}')}catch{}
  // Sign-up choices apply to new accounts only; returning members keep their saved profile.
  const joined=signup.name&&['learner','tutor','both'].includes(signup.role);
  if(joined&&(data.firstLogin||signup.isNew)){
   sessionStorage.setItem('coski-signup',JSON.stringify({...signup,isNew:true}));
   const name=state.name;
   state.name=String(signup.name).trim().slice(0,60);state.role=signup.role;
   try{await saveNow()}catch(error){if(error.status!==400)throw error;state.name=name;await saveNow();notify(error.message)}
  }else if(joined)notify('Welcome back. We kept your existing profile.');
  sessionStorage.removeItem('coski-signup');
  if(data.firstLogin&&!joined){page='profile';notify('Choose the name other members will see.')}
  render();loadCommunityVideos();
 }catch{app.innerHTML='<div class="empty">Your account is temporarily unavailable.<p><button class="btn light" data-retry-account>Retry</button></p></div>'}
}
hydrateFromServer().then(async()=>{
 if(!storageKey && new URLSearchParams(location.search).get('demo')!=='1')return;
 const requested=location.hash.slice(1);
 if(page==='home' && allowedPage(requested))go(requested,{restore:true});
 await openSharedLesson();
 if(!history.state?.dialog)rememberPage();
 if(storageKey)loadReviewAccess();
});
