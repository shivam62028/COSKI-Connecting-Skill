const socialRequest=async(action,data={})=>{
 const response=await fetch('/api/social',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,...data})});
 const body=await response.json();if(!response.ok)throw Error(body.error||'Please try again');return body;
};
const socialRead=async(query='')=>{
 const response=await fetch('/api/social'+query);
 const body=await response.json();if(!response.ok)throw Error(body.error||'Please try again');return body;
};
const signedIn=()=>Boolean(storageKey)&&new URLSearchParams(location.search).get('demo')!=='1';
function requireAccount(){if(signedIn())return true;notify('Sign in to use COSKI connections');return false}
async function loadReelStats(id,card){
 if(!card||card.dataset.statsId===id)return;card.dataset.statsId=id;
 try{const data=await socialRead('?video='+encodeURIComponent(id));if(!card.isConnected)return;
  const like=card.querySelector('[data-like]'),comments=card.querySelector('[data-comments]');
  if(like){like.innerHTML=(data.liked?'♥':'♡')+'<small>'+data.likes+' likes</small>';like.setAttribute('aria-pressed',data.liked)}
  if(comments)comments.innerHTML='💬<small>'+data.commentCount+' comments</small>';
 }catch{card.dataset.statsId=''}
}
function socialModal(title,body){openModal('<div class="modal-header"><h2>'+esc(title)+'</h2><button class="close" data-action="close-modal" aria-label="Close">×</button></div>'+body)}
async function openComments(id){
 const data=await socialRead('?video='+encodeURIComponent(id));
 socialModal('Comments','<div class="comments-list">'+data.comments.map(x=>'<article><strong>'+esc(x.author)+'</strong><p>'+esc(x.text)+'</p></article>').join('')+'</div><form id="commentForm"><textarea name="comment" maxlength="300" required placeholder="Add a helpful comment" aria-label="Your comment"></textarea><button class="btn orange">Post comment</button></form>');
 document.getElementById('commentForm').onsubmit=async e=>{
  e.preventDefault();if(!requireAccount())return;
  try{await socialRequest('comment',{video:id,text:e.target.elements.comment.value});await openComments(id);notify('Comment added')}
  catch(error){notify(error.message)}
 };
}
async function openConnections(id){
 const data=await socialRead();
 const accepted=data.connections.filter(x=>x.status==='accepted');
 socialModal('Share with a connection','<p>Select a COSKI connection to send this video.</p><div class="connection-list">'+(accepted.length?accepted.map(x=>'<button class="btn light" data-send-to="'+esc(x.id)+'">'+esc(x.from==='email:'+state.accountEmail?x.toName:x.fromName)+'</button>').join(''):'<p>No accepted connections yet. Invite a member below.</p>')+'</div><button class="btn outline" id="manageConnections">Manage connections</button><button class="btn outline" id="shareOutside">Share outside COSKI</button>');
 document.querySelectorAll('[data-send-to]').forEach(button=>button.onclick=async()=>{
  try{await socialRequest('share',{video:id,title:window.currentShortList.find(x=>x.id===id)?.title,connection:button.dataset.sendTo});closeModal();notify('Sent to your connection')}
  catch(error){notify(error.message)}
 });
 document.getElementById('manageConnections').onclick=()=>openNetworkDialog();
 document.getElementById('shareOutside').onclick=async()=>{
  const url=new URL('portal.html',location.href);url.searchParams.set('video',id);
  try{if(navigator.share)await navigator.share({title:'Watch this skill video on COSKI',url:url.href});else{await navigator.clipboard.writeText(url.href);notify('Video link copied')}}catch{}
 };
}
async function openNetworkDialog(){
 if(!requireAccount())return;
 try{
 const data=await socialRead();
 socialModal('My connections','<p>Invite an existing COSKI member using their email.</p><form id="connectForm"><input type="email" name="email" required placeholder="friend@example.com" aria-label="Member email"><button class="btn orange">Send request</button></form><div class="connection-list">'+data.connections.map(x=>{
  const received=x.to==='email:'+state.accountEmail;
  return '<article><strong>'+esc(received?x.fromName:x.toName)+'</strong><span>'+esc(x.status)+'</span>'+(received&&x.status==='pending'?'<button class="btn light" data-accept="'+esc(x.id)+'">Accept</button>':'')+'</article>'
 }).join('')+'</div><h3>Videos shared with me</h3><div class="connection-list">'+data.shares.map(x=>'<button class="btn light" data-open-shared="'+esc(x.video)+'">'+esc(x.fromName)+' shared '+esc(x.title)+'</button>').join('')+'</div>');
 document.getElementById('connectForm').onsubmit=async e=>{e.preventDefault();try{await socialRequest('connect',{email:e.target.elements.email.value});await openNetworkDialog();notify('Connection request sent')}catch(error){notify(error.message)}};
 document.querySelectorAll('[data-accept]').forEach(b=>b.onclick=async()=>{try{await socialRequest('accept',{id:b.dataset.accept});await openNetworkDialog()}catch(error){notify(error.message)}});
 document.querySelectorAll('[data-open-shared]').forEach(b=>b.onclick=async()=>{const id=b.dataset.openShared;closeModal();go('shorts');if(videoLoading)await pendingFeed;if(!communityVideos.some(video=>video.id===id)){try{const response=await fetch('/api/videos?video='+encodeURIComponent(id));if(response.ok)communityVideos.push((await response.json()).video)}catch{}}filter='All';const index=feedItems().findIndex(video=>video.id===id);if(index>=0){shortIndex=index;render()}else notify('This video is no longer available')});
 }catch(error){notify(error.message)}
}
document.addEventListener('click',async e=>{
 const button=e.target.closest('[data-like],[data-comments],[data-send],[data-network],[data-reel-mute]');
 if(!button)return;
 if(button.dataset.network!==undefined){openNetworkDialog();return}
 if(button.hasAttribute('data-reel-mute')){const video=button.closest('.reel-item')?.querySelector('video');if(video){video.muted=!video.muted;button.innerHTML=(video.muted?'♩':'♫')+'<small>'+(video.muted?'Sound':'Mute')+'</small>';button.setAttribute('aria-label',video.muted?'Unmute video':'Mute video')}return}
 const id=button.dataset.like||button.dataset.comments||button.dataset.send;
 if(button.dataset.like){
  if(!requireAccount())return;
  try{await socialRequest('like',{video:id});const card=button.closest('.reel-item');card.dataset.statsId='';loadReelStats(id,card)}catch(error){notify(error.message)}
 }else if(button.dataset.comments)openComments(id).catch(error=>notify(error.message));
 else if(!requireAccount()){const url=new URL('portal.html',location.href);url.searchParams.set('demo','1');url.searchParams.set('video',id);navigator.clipboard?.writeText(url.href).then(()=>notify('Video link copied')).catch(()=>notify('Sign in to share'))}
 else openConnections(id).catch(error=>notify(error.message));
});
