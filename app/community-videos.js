let communityVideos=[],videoFeedError='',videoBusy=false,videoLoading=false,videoPage=0,videoHasMore=false;
let fetchedAt=0, pendingFeed, feedKey=null, feedRequest=0, moreFailedAt=0;
let reelFeedCleanup=()=>{},reelPausedId=null;
// Filters and search run on the server so they cover every video, not only the loaded page.
function currentFeedKey(){
 const params=new URLSearchParams();
 if(skill(filter))params.set('skill',filter);
 if(['Shorts','Community'].includes(filter))params.set('kind','short');
 if(filter==='Tutor lessons')params.set('kind','long');
 if(query)params.set('q',query);
 return params.toString();
}
function ensureFeed(){
 if(feedKey!==currentFeedKey()||(!videoLoading&&!videoFeedError&&Date.now()-fetchedAt>300000))loadCommunityVideos();
}
function feedItems(){
 const list=communityVideos.filter(video=>!state.blockedCreators?.includes(video.creatorKey));
 const visible=list.filter(video=>filter==='All'||filter==='For you'||
  (filter==='Shorts'&&video.kind!=='long')||
  (filter==='Tutor lessons'&&video.kind==='long')||
  (filter==='Community'&&video.kind!=='long')||
  video.skill===filter);
 if(filter==='For you'&&state.goals?.length){
  return [...visible].sort((a,b)=>Number(state.goals.includes(b.skill))-Number(state.goals.includes(a.skill)));
 }
 return visible;
}
function shortsPage(){
 ensureFeed();
 const list=window.currentShortList=feedItems();
 shortIndex=Math.max(0,Math.min(shortIndex,Math.max(0,list.length-1)));
 const topics=['For you','All','Shorts','Tutor lessons',...skills.map(x=>x.id)];
 const head=`<div class="page-head"><h1>Skill Videos</h1><div class="create-actions"><button class="create" data-create aria-label="Record a video">+ Record</button><button class="more-create" data-gallery aria-label="Choose a video from gallery" title="Choose from gallery">⋯</button></div></div><div class="video-tools"><button id="myVideos" class="text-link">My uploads</button><button id="reviewVideos" class="text-link" ${videoPermissions?.reviewer?'':'hidden'}>Review uploads</button></div><div class="topics">${topics.map(id=>`<button class="chip ${filter===id?'active':''}" data-filter="${id}">${esc(skill(id)?.name||id)}</button>`).join('')}</div>`;
 if(!list.length)return head+`<div class="reel-empty"><h2>${videoLoading?'Loading member videos…':videoFeedError||(feedKey?'No videos here yet.':'Your video feed starts here.')}</h2><p>${videoFeedError?'Try loading the feed again.':'Only videos shared by COSKI members appear here. Choose an interest or share a skill to get started.'}</p><div><button class="btn orange" data-create>Post a short video</button>${videoFeedError?'<button class="btn light" data-retry>Retry</button>':'<button class="btn light" data-page="home">Back to home</button>'}</div></div>`;
 return head+`<div class="reel-layout"><div class="reel-feed" id="reelFeed" role="region" aria-label="Skill videos. Scroll vertically to watch the next video" tabindex="0">${list.map((s,i)=>`<article class="reel-item" data-reel="${i}" aria-label="${esc(s.title)}"><video class="reel-video" ${i===shortIndex?`src="${esc(s.url)}"`:''} data-src="${esc(s.url)}" muted playsinline ${s.kind==='long'?'':'loop'} preload="${i===shortIndex?'metadata':'none'}" aria-label="${esc(s.title)} video"></video><div class="reel-gradient"></div><div class="reel-copy"><span>${s.kind==='long'?'TUTOR LESSON':esc(skill(s.skill)?.name||'Skill video').toUpperCase()}</span><h2>${esc(s.title)}</h2><p>By ${esc(s.creator)}</p></div><div class="reel-tools"><button type="button" data-reel-play aria-label="Pause or play">${glyph('play')}</button><button type="button" data-reel-mute aria-label="Unmute video">♩<small>Sound</small></button><button data-like="${esc(s.id)}" aria-label="Like video">♡<small>Like</small></button><button data-comments="${esc(s.id)}" aria-label="Comments">💬<small>Comment</small></button><button data-send="${esc(s.id)}" aria-label="Share video">➤<small>Share</small></button><button data-report="${esc(s.id)}" aria-label="Report video">⋯<small>Report</small></button></div><span class="reel-count">${i+1} / ${list.length}</span></article>`).join('')}</div><aside class="reel-side"><h2>Made by members</h2><p>Scroll for the next video. Tap to pause or play.</p>${videoHasMore?'<button class="btn" id="loadMoreVideos">Load more videos</button>':''}${videoFeedError?'<button class="text-link" data-retry>Retry loading</button>':''}</aside></div>`;
}
function showPlaybackStatus(video) {
 const notice=document.createElement('div');
 notice.className='playback-status';
 notice.setAttribute('role','status');
 notice.innerHTML='Video temporarily unavailable <button type="button" class="btn light">Retry</button>';
 const failed=()=>{
  if(video.getAttribute('src') && !notice.isConnected)video.after(notice);
 };
 video.addEventListener('error',failed);
 video.addEventListener('loadedmetadata',()=>notice.remove());
 notice.querySelector('button').onclick=()=>{
  notice.remove();
  reelPausedId=null;
  video.load();
  video.play().catch(()=>{}); // Playback can require a separate tap. Media errors restore the notice.
 };
 if(video.error)failed();
}
function bindReelFeed(){
 const feed=document.getElementById('reelFeed');if(!feed)return;
 const cards=[...feed.querySelectorAll('.reel-item')];
 let activeIndex=-1;
 const activeVideo=()=>cards[activeIndex]?.querySelector('video');
 const playVideo=video=>{
  if(document.hidden||!video||!video.paused||reelPausedId===window.currentShortList[activeIndex]?.id)return;
  video.play().catch(()=>{
   // Autoplay with audio can be denied even after the viewer unmutes a reel.
   if(!video.muted){video.muted=true;video.play().catch(()=>{})}
  });
 };
 const activate=index=>{
  if(index<0||index>=cards.length)return;
  if(index!==activeIndex){
   if(activeIndex>=0)reelPausedId=null;
   activeIndex=index;
  }
  shortIndex=index;
  cards.forEach((card,i)=>{
   const video=card.querySelector('video');
   if(Math.abs(i-index)>1){video.pause();video.removeAttribute('src');video.load();return}
   if(!video.getAttribute('src'))video.src=video.dataset.src;
   if(i===index){card.classList.add('active');playVideo(video);loadReelStats(window.currentShortList[index].id,card)}
   else{video.pause();card.classList.remove('active')}
  });
  if(videoHasMore&&index>=cards.length-2&&!videoLoading&&Date.now()-moreFailedAt>10000)loadCommunityVideos(false);
 };
 const toggleVideo=card=>{
  const video=card.querySelector('video'),id=window.currentShortList[Number(card.dataset.reel)]?.id;
  if(video.paused){reelPausedId=null;playVideo(video)}
  else{reelPausedId=id;video.pause()}
 };
 feed.addEventListener('scroll',()=>activate(Math.round(feed.scrollTop/feed.clientHeight)),{passive:true});
 feed.addEventListener('keydown',e=>{if(!['ArrowDown','ArrowUp'].includes(e.key))return;e.preventDefault();feed.scrollTo({top:Math.max(0,Math.min(cards.length-1,shortIndex+(e.key==='ArrowDown'?1:-1)))*feed.clientHeight,behavior:'smooth'})});
 feed.addEventListener('click',e=>{if(e.target.closest('button'))return;const card=e.target.closest('.reel-item');if(card)toggleVideo(card)});
 cards.forEach((card,i)=>{
  const video=card.querySelector('video'),button=card.querySelector('[data-reel-play]');
  showPlaybackStatus(video);
  button.onclick=()=>toggleVideo(card);
  video.onplay=()=>{button.innerHTML='❚❚<small>Pause</small>';button.setAttribute('aria-label','Pause video')};
  video.onpause=()=>{button.innerHTML=glyph('play')+'<small>Play</small>';button.setAttribute('aria-label','Play video')};
  video.onended=()=>{const s=window.currentShortList[i];if(s&&!s.url&&!state.completed.includes(s.id)){state.completed.push(s.id);save()}};
 });
 const onVisibility=()=>{if(document.hidden)cards.forEach(card=>card.querySelector('video').pause());else playVideo(activeVideo())};
 document.addEventListener('visibilitychange',onVisibility);
 window.addEventListener('pageshow',onVisibility);
 reelFeedCleanup=()=>{document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('pageshow',onVisibility);cards.forEach(card=>card.querySelector('video').pause());reelFeedCleanup=()=>{}};
 feed.scrollTop=shortIndex*feed.clientHeight;activate(shortIndex);
}
function updateFeed(){
 if(page==='home'){render();return}
 if(page!=='shorts')return;
 const active=window.currentShortList?.[shortIndex];
 const list=feedItems();
 shortIndex=Math.max(0,list.findIndex(v=>v.id===active?.id));
 render();
}
document.addEventListener('click',event=>{
 const el=event.target.closest('button');
 if(!el)return;
 if(el.dataset.block&&confirm('Hide all videos by this creator?')){
  state.blockedCreators=[...new Set([...(state.blockedCreators||[]),el.dataset.block])].slice(-250);
  save();shortIndex=0;render();notify('Creator blocked');return;
 }
 if(el.id==='unblockCreators'&&confirm('Unblock all creators?')){
  state.blockedCreators=[];save();render();return;
 }
 if(el.hasAttribute('data-create')||el.hasAttribute('data-gallery')){
  app.querySelector('video')?.pause();
  openComposer(el.hasAttribute('data-gallery')?'gallery':'camera');
 }
 if(el.dataset.feedId){
  shortIndex=window.currentShortList.findIndex(v=>v.id===el.dataset.feedId);
  render();
 }
 if(el.id==='loadMoreVideos'||el.hasAttribute('data-retry'))loadCommunityVideos(!videoHasMore);
 if(el.id==='myVideos')showMyVideos();
});
async function showMyVideos(){
 if(new URLSearchParams(location.search).get('demo')==='1')return notify('Sign in to see your uploads.');
 try{
  const videos=await getMyVideos();
  openModal(`<div class="modal-header"><h2>My uploads</h2><button class="close" data-action="close-modal" aria-label="Close">&times;</button></div><p>Uploads appear here as soon as they arrive. Videos needing human review stay private until approved.</p><div class="upload-list" id="myUploadList"></div><p class="mini-note">Statuses refresh automatically while this window is open.</p><button class="btn light" id="refreshMyVideos">Refresh status</button>${videoPermissions?.reviewer?'<button class="btn light" id="openReviewQueue">Review videos</button>':''}`);
  const list=document.querySelector('#myUploadList');
  renderMyVideoList(list,videos);
  refreshMyVideoList(list);
 }catch(error){notify(error.message)}
}
function renderMyVideoList(list,videos){
 const labels={pending:'Upload incomplete',review:'Needs human review',published:'Live in Skill Videos',rejected:'Not approved'};
 list.innerHTML=videos.map(v=>`<article><strong>${esc(v.title)}</strong><span>${v.status==='scanning'?(v.scanStartedAt?'Automatic checks running':'Waiting for automatic checks'):(labels[v.status]||'Processing')}</span>${v.reason&&v.reason!=='Clear'?'<small>'+esc(v.reason)+'</small>':''}</article>`).join('')||'<p>No uploads yet.</p>';
}
async function refreshMyVideoList(list){
 await new Promise(resolve=>setTimeout(resolve,5000));
 if(!list.isConnected)return;
 try{renderMyVideoList(list,await getMyVideos())}catch{list.insertAdjacentHTML('beforeend','<p>Upload status is temporarily unavailable. Tap Refresh status.</p>');return}
 if(list.isConnected)refreshMyVideoList(list);
}
async function getMyVideos(){
 const data=await featureRequest('Your upload list','/api/videos',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'my-videos'})});
 return data.videos;
}
async function watchUpload(id,status){
 for(let attempt=0;attempt<33&&status.isConnected;attempt++){
  await new Promise(resolve=>setTimeout(resolve,attempt<15?2000:5000));
  if(!status.isConnected)break;
  if(document.hidden)continue;
  try{
   const video=(await getMyVideos()).find(item=>item.id===id);
   if(!video)continue;
   if(video.status==='scanning'||video.status==='pending')continue;
   if(video.status==='published'){
    status.textContent='Your video is live in Skill Videos. Other members can watch it now.';
    loadCommunityVideos();
   }else if(video.status==='review'){
    status.textContent=`Your video needs human review${video.reason?` (${video.reason})`:''}. It stays private until approved.`;
   }else if(video.status==='rejected'){
    status.textContent='This video was not approved for Skill Videos.';
   }
   return;
  }catch{status.textContent='Upload status is temporarily unavailable. Check My uploads again later.';return;}
 }
 if(status.isConnected)status.textContent='Still screening. You can leave this page and check My uploads later.';
}
document.addEventListener('click',e=>{if(e.target.closest('#refreshMyVideos'))showMyVideos();if(e.target.closest('#openReviewQueue'))showQueue().catch(error=>notify(error.message))});
function openComposer(source='camera'){
 if(!storageKey){openModal('<div class="modal-header"><h2>Join COSKI to post</h2><button class="close" data-action="close-modal" aria-label="Close">×</button></div><p>Create an account to share your own skill video.</p><p><a class="btn orange" href="./signup.html">Create an account</a> <a class="btn light" href="./signin.html">Sign in</a></p>');return}
 openModal(`<button class="close" aria-label="Close" data-action="close-modal">&times;</button><form id="videoPostForm" class="card profile-panel"><h2>Create a skill video</h2><div class="create-actions"><button type="button" class="create" id="recordVideo">● Record video</button><button type="button" class="more-create" id="galleryVideo" aria-label="Choose a video from gallery" title="Choose from gallery">⋯</button></div><p id="fileChoice">Record a video or use ⋯ to choose one from your gallery.</p><p>Show or explain a skill in your own video. Movie clips, unrelated footage and unclear audio may need review.</p><p>Shorts: up to 90 seconds / 30 MB. Tutor lessons: up to 20 minutes / 200 MB. Five uploads per day. Videos stay private while screened.</p><label for="videoTitle">Title</label><input id="videoTitle" name="title" required maxlength="100"><label for="videoSkill">Skill</label><select id="videoSkill" name="skill" required>${skills.map(item=>`<option value="${item.id}">${item.name}</option>`).join('')}</select><label for="videoKind">Format</label><select id="videoKind" name="kind"><option value="short">Short video — everyone</option>${['tutor','both'].includes(state.role)?'<option value="long">Long lesson — tutors</option>':''}</select><input id="videoFile" name="video" type="file" accept="video/mp4,.mp4" required class="video-file-picker" aria-label="MP4 video"><label><input type="checkbox" required style="width:auto"> I have permission to post this video and agree to the <a href="/privacy.html#rules">community rules</a>.</label><button class="btn orange" type="submit">Submit for screening</button><p id="videoPostStatus" role="status"></p></form>`);
 const file=document.getElementById('videoFile');
 const choose=kind=>{if(kind==='camera')file.setAttribute('capture','environment');else file.removeAttribute('capture');file.click()};
 document.getElementById('recordVideo').onclick=()=>choose('camera');
 document.getElementById('galleryVideo').onclick=()=>choose('gallery');
 file.onchange=()=>{document.getElementById('fileChoice').textContent=file.files[0]?.name||'No video selected';};
 choose(source);
}
function loadCommunityVideos(reset=true){
 if(videoLoading&&feedKey===currentFeedKey())return pendingFeed;
 pendingFeed=fetchVideoPage(reset);
 return pendingFeed;
}
async function fetchVideoPage(reset){
 const key=currentFeedKey(),request=++feedRequest;
 if(key!==feedKey){feedKey=key;reset=true;communityVideos=[];videoHasMore=false;}
 if(reset)videoFeedError='';
 videoLoading=true;const nextPage=reset?1:videoPage+1;
 try{
  const r=await fetch(`/api/videos?page=${nextPage}${key?'&'+key:''}`);if(!r.ok)throw Error();const data=await r.json();
  if(request!==feedRequest)return pendingFeed;
  const known=new Set(reset?[]:communityVideos.map(video=>video.id));
  communityVideos=[...(reset?[]:communityVideos),...data.videos.filter(video=>!known.has(video.id))];
  fetchedAt=Date.now();videoPage=nextPage;videoHasMore=Boolean(data.hasMore);videoFeedError='';moreFailedAt=0;
 }catch{
  if(request!==feedRequest)return pendingFeed;
  // Keep the current list on screen. Rendering here would restart playback and request the page again.
  if(!reset){videoLoading=false;moreFailedAt=Date.now();notify('More videos are temporarily unavailable. Try again shortly.');return}
  videoFeedError='Videos are temporarily unavailable.';
  if(communityVideos.length)notify('Feed refresh is temporarily unavailable. Showing earlier videos.');
 }
 videoLoading=false;updateFeed();
}
async function uploadVideoFile({file,title,kind,skill:videoSkill,courseId='',status}){
 if(!file?.size||file.size>(kind==='short'?30:200)*1024*1024)throw Error('Choose a video within the size limit.');
 status.textContent='Preparing upload…';
 const prepared=await featureRequest('Video upload','/api/videos',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'prepare',title,kind,skill:videoSkill,courseId,size:file.size})});
 status.textContent='Uploading video. Keep this page open…';
 await new Promise((resolve,reject)=>{const xhr=new XMLHttpRequest();xhr.open('PUT',prepared.uploadUrl);xhr.setRequestHeader('Content-Type','video/mp4');xhr.upload.onprogress=e=>{if(e.lengthComputable)status.textContent=`Uploading ${Math.round(e.loaded/e.total*100)}%…`;};xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(Error('Upload failed. Please try again.'));xhr.onerror=()=>reject(Error('Connection interrupted. Please try again.'));xhr.send(file);});
 status.textContent='Submitting for screening…';
 await featureRequest('Video submission','/api/videos',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'publish',id:prepared.id})});
 return prepared.id;
}
document.addEventListener('submit',async event=>{
 if(event.target.id!=='videoPostForm')return;
 event.preventDefault();if(videoBusy)return;
 const form=event.target,status=form.querySelector('[role=status]'),button=form.querySelector('button');
 if(new URLSearchParams(location.search).get('demo')==='1'){status.textContent='Sign in to upload your video.';return;}
 const data=new FormData(form);
 videoBusy=true;button.disabled=true;
 try{
  const id=await uploadVideoFile({file:data.get('video'),title:data.get('title'),kind:data.get('kind'),skill:data.get('skill'),status});
  form.reset();status.textContent='Uploaded. Screening is in progress. This status will update automatically.';
  notify('Uploaded. Screening in progress');watchUpload(id,status);
 }catch(error){status.textContent=error.message}finally{videoBusy=false;button.disabled=false}
});
