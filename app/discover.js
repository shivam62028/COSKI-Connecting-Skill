const glyph=key=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${portalIcons[key]||''}</svg>`;
document.querySelectorAll('[data-icon]').forEach(icon=>icon.outerHTML=glyph(icon.dataset.icon));
document.querySelector('.search-wrap span').innerHTML=glyph('search');
if (/Mac|iPhone|iPad/.test(navigator.platform)) document.querySelector('.search-wrap kbd').textContent='⌘ K';
document.querySelector('#openGoal').innerHTML=glyph('target');
document.querySelector('#menuToggle').innerHTML=glyph('menu');
document.querySelector('.brand').insertAdjacentHTML('afterend',`<button class="dismiss" aria-label="Close menu">${glyph('x')}</button>`);
document.querySelector('.dismiss').onclick=()=>document.querySelector('.sidebar').classList.remove('open');

function videoTime(duration) {
  if (!Number.isFinite(duration) || duration <= 0) return '';
  const seconds = Math.ceil(duration);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
function videoCard(video) {
  const category = skill(video.skill) || skill('other');
  return `<article class="member-video">
    <button type="button" data-short="${esc(video.id)}" aria-label="Watch ${esc(video.title)}">
      <span class="member-video-cover" style="--cover:${category.color}">
        <span class="video-label">${video.kind === 'long' ? 'Lesson' : 'Short'}</span>
        <span class="video-symbol">${glyph('topic-' + category.id)}</span>
        <span class="video-length">${videoTime(video.duration)}</span>
        ${glyph('play')}
      </span>
      <strong>${esc(video.title)}</strong>
      <small>${esc(category.name)} · ${esc(video.creator)}</small>
    </button>
  </article>`;
}
function homePage(){
 ensureFeed();
 const first=state.name.trim().split(/\s+/)[0]||'there';
 const list=feedItems(),narrowed=Boolean(feedKey);
 const topics=['For you','All',...skills.map(s=>s.id)];
 const intro = query
   ? `<div class="greet"><h1>Results for “${esc(query)}”</h1><button data-page="home">${glyph('x')} Clear search</button></div>`
   : `<div class="greet"><h1>Welcome, ${esc(first)}</h1><button data-action="goal-modal">${glyph('target')} My interests</button></div>
      <section class="member-hero">
        <span class="eyebrow">LEARN TOGETHER</span>
        <h2>What will you try today?</h2>
        <p>Find a short lesson or teach someone a skill you love.</p>
        <div>
          <button class="btn orange" data-page="shorts">${glyph('play')} Watch videos</button>
          <button class="btn light" data-create>${glyph('plus')} Post a short</button>
        </div>
      </section>`;
 const emptyAction = videoFeedError
   ? '<button class="btn light" data-retry>Retry</button>'
   : narrowed ? '<button class="btn light" data-page="home">Show all videos</button>'
              : '<button class="btn light" data-page="courses">Browse courses</button>';
 return `${intro}
 <div class="section-title"><div><h2>${query?'Matching videos':'Member videos'}</h2>${query?'':`<p>${state.goals.length?'Your interests appear first.':'Choose interests to shape your feed.'}</p>`}</div>${list.length && !query?'<button class="text-link" data-page="shorts">Open feed →</button>':''}</div>
 <div class="topics">${topics.map(id=>`<button class="chip ${filter===id?'active':''}" data-filter="${id}">${esc(skill(id)?.name||id)}</button>`).join('')}</div>
 ${list.length?`<div class="member-video-grid">${(narrowed?list:list.slice(0,12)).map(videoCard).join('')}</div>${narrowed&&videoHasMore?'<p><button class="btn light" id="loadMoreVideos">Load more videos</button></p>':''}`:`<div class="empty"><strong>${videoLoading?'Loading member videos…':videoFeedError||(query?'No matching videos':narrowed?'No videos in this topic yet':'No member videos yet')}</strong>${videoFeedError||videoLoading?'':query?'Try another word or topic.':narrowed?'Explore another topic or post the first short.':'Be the first to share something you know.'}${videoLoading?'':`<p>${emptyAction}</p>`}</div>`}`;
}
function explorePage(){
 return `<div class="page-head"><div><div class="eyebrow">YOUR INTERESTS</div><h1>Explore skills</h1><p>Pick a topic to find videos made by members.</p>${developmentStatus('Progress tracking, tests and certificates')}</div><button class="btn dark" data-action="goal-modal">Edit my interests</button></div><div class="grid skill-grid">${skills.map(s=>`<article class="card skill-card"><div class="skill-icon" style="background:${s.color}">${s.icon}</div><h3>${s.name}</h3><p>Videos made by members</p><div class="bottom"><button class="small-link" data-skill="${s.id}">Browse videos →</button></div></article>`).join('')}</div>`;
}
async function findSharedVideo(id) {
 if(communityVideos.some(video=>video.id===id))return '';
 try {
  const data=await featureRequest('Shared video','/api/videos?video='+encodeURIComponent(id));
  if(!data.video)return 'This video is no longer available';
  communityVideos.push(data.video);
  return '';
 } catch(error) {
  return error.status===404 ? 'This video is no longer available' : error.message;
 }
}
async function openSharedLesson(){
 let id=new URLSearchParams(location.search).get('video');
 try{
  // Visitors can watch a shared video first; keep it so it opens again after they sign in.
  if(!storageKey){if(id)sessionStorage.setItem('coski-video',id)}
  else{id||=sessionStorage.getItem('coski-video');sessionStorage.removeItem('coski-video')}
 }catch{}
 if(!id)return;
 await loadCommunityVideos();
 const issue=await findSharedVideo(id);
 page='shorts';filter='All';query='';
 const index=feedItems().findIndex(video=>video.id===id);
 shortIndex=Math.max(0,index);render();
 if(index<0)notify(issue||'This video is no longer available');
}
function bindDiscovery(){
 document.querySelectorAll('.own').forEach(el=>el.textContent=state.name.trim().split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase()||'ME');
 if(page==='shorts')bindReelFeed();
}
