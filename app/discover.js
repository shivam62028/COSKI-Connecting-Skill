const topicChips=ids=>`<div class="chips scroll" role="group" aria-label="Filter videos">${ids.map(id=>`<button class="chip" data-filter="${id}" aria-pressed="${filter===id}">${esc(skill(id)?.name||id)}</button>`).join('')}</div>`;
function videoCard(video,lead=false){
 const topic=skill(video.skill)||skill('other');
 return `<article class="video-card ${lead?'lead-card':''}"><button type="button" data-short="${esc(video.id)}" aria-label="Watch ${esc(video.title)} by ${esc(video.creator)}"><span class="cover" style="${tint(topic)}" data-cover="${esc(video.id)}">${glyph(topic.glyph,lead?72:48)}<span class="play-ring"></span><span class="length">${clock(video.duration)}</span></span><strong>${esc(video.title)}</strong><small>${esc(video.creator)}</small></button><button type="button" class="text-link" data-member-video="${esc(video.id)}" aria-label="View ${esc(video.creator)}’s profile">View creator</button></article>`;
}
function homePage(){
 ensureFeed();
 const first=storageKey?state.name.trim().split(/\s+/)[0]:'';
 const list=feedItems(),narrowed=Boolean(feedKey);
 if(narrowed||query)return `<div class="page-head"><h1>${query?'Search results':'Videos'}</h1></div>${topicChips(['All',...skills.map(s=>s.id)])}${list.length?`<div class="video-grid">${list.map(video=>videoCard(video)).join('')}</div>${videoHasMore?'<button class="btn wide" id="loadMoreVideos">Load more videos</button>':''}`:videoLoading?'<div class="loading"><span class="ring"></span></div>':videoFeedError?emptyState('Videos are temporarily unavailable','Check your connection and try again.','<button class="btn" data-retry>Try again</button>'):emptyState(query?'No matching videos':'No videos in this topic yet',query?'Try another word or topic.':'Post the first one.')}`;
 const greeting=pageHead(first?'Hi '+esc(first):'Learn a skill in a minute');
 if(!list.length){
  if(videoLoading)return greeting+'<div class="loading"><span class="ring"></span></div>';
  if(videoFeedError)return greeting+emptyState('Videos are temporarily unavailable','Check your connection and try again.','<button class="btn" data-retry>Try again</button>');
  return greeting+`<section class="starter"><h2>No videos yet. Yours could be the first.</h2><p>Pick an idea and record it on your phone. A minute is enough.</p></section><div class="ideas">${skills.map(item=>`<button data-create="${item.id}">${skillTile(item)}<span><strong>${item.idea}</strong><small>${item.name}</small></span>${glyph('chevron-right')}</button>`).join('')}</div>`;
 }
 const [lead,...rest]=list;
 return `<section class="stage">${greeting}${videoCard(lead,true)}<div class="stage-skills"><div class="section-row"><h2 class="section">Skills</h2><button class="text-link" data-action="goal-modal">Choose yours</button></div><div class="skill-strip">${skills.map(item=>`<button data-skill="${item.id}">${skillTile(item)}<span>${item.name}</span></button>`).join('')}</div></div></section><div class="section-row"><h2 class="section">Latest videos</h2><button class="text-link" data-page="shorts">Play all</button></div><div class="video-grid">${(rest.length?rest:list).slice(0,12).map(video=>videoCard(video)).join('')}</div>`;
}
function explorePage(){
 return `${learnTabs()}${pageHead('Skills','',developmentStatus('Progress tracking, tests and certificates'))}<div class="skill-grid">${skills.map(item=>`<div class="op-skill" style="${tint(item)}"><button data-skill="${item.id}">${glyph(item.glyph,34)}<strong>${item.name}</strong></button><button class="text-link" data-opportunity-skill="${item.id}" aria-label="Find jobs and competitions for ${esc(item.name)}">Opportunities${glyph('chevron-right',18)}</button></div>`).join('')}</div><div class="actions"><button data-page="opportunities">${glyph('briefcase')}<span>Find jobs and competitions</span>${glyph('chevron-right')}</button><button data-action="goal-modal">${glyph('target')}<span>Skills I want to learn</span>${state.goals.length?`<small>${state.goals.length}</small>`:''}${glyph('chevron-right')}</button></div>`;
}
/* Show a real frame on each cover once it scrolls into view. The tinted icon stays if that fails. */
const coverFrames=new Map();
let coverQueue=Promise.resolve();
function grabFrame(video){
 return new Promise(resolve=>{
  const source=document.createElement('video');source.muted=true;source.playsInline=true;source.preload='metadata';
  const finish=frame=>{clearTimeout(timer);source.removeAttribute('src');source.load();resolve(frame)};
  const timer=setTimeout(()=>finish(null),8000);
  source.onloadedmetadata=()=>{source.currentTime=Math.min(1,(source.duration||2)/3)};
  source.onseeked=()=>{
   try{
    const canvas=document.createElement('canvas'),scale=Math.min(1,480/source.videoWidth);
    canvas.width=source.videoWidth*scale;canvas.height=source.videoHeight*scale;
    canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);finish(canvas);
   }catch{finish(null)}
  };
  source.onerror=()=>finish(null);source.src=video.url;
 });
}
const coverObserver=window.IntersectionObserver&&new IntersectionObserver(entries=>entries.forEach(entry=>{
 if(!entry.isIntersecting)return;
 const cover=entry.target,id=cover.dataset.cover;coverObserver.unobserve(cover);
 const show=frame=>{if(frame&&cover.isConnected){frame.setAttribute('aria-hidden','true');cover.prepend(frame);cover.classList.add('has-frame')}};
 if(coverFrames.has(id)){show(coverFrames.get(id));return}
 coverQueue=coverQueue.then(async()=>{
  const video=communityVideos.find(item=>item.id===id);
  if(!video||!cover.isConnected)return;
  const frame=await grabFrame(video);if(frame)coverFrames.set(id,frame);show(frame);
 });
}),{rootMargin:'120px'});
function loadCovers(){
 const link=navigator.connection;
 if(!coverObserver||link?.saveData||/2g/.test(link?.effectiveType||''))return;
 coverObserver.disconnect();
 app.querySelectorAll('[data-cover]').forEach(cover=>coverObserver.observe(cover));
}
async function openSharedLesson(){
 let id=new URLSearchParams(location.search).get('video');
 try{
  // Visitors can watch a shared video first; keep it so it opens again after they sign in.
  if(!storageKey){if(id)sessionStorage.setItem('coski-video',id)}
  else{id=id||sessionStorage.getItem('coski-video');sessionStorage.removeItem('coski-video')}
 }catch{}
 if(!id)return;
 await loadCommunityVideos();
 await includeVideo(id);
 if(modalRoot.firstChild)closeModal();
 page='shorts';filter='All';query='';
 const index=feedItems().findIndex(video=>video.id===id);
 shortIndex=Math.max(0,index);history.replaceState({},'',pageUrl('shorts'));render();
 if(index<0)notify('This video is no longer available');
}
async function includeVideo(id){
 if(communityVideos.some(video=>video.id===id))return;
 try{const response=await fetch('/api/videos?video='+encodeURIComponent(id));if(response.ok)communityVideos.push((await response.json()).video)}catch{}
}
