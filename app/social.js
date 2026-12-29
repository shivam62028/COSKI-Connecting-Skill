const socialRequest=async(action,data={})=>{
 const response=await fetch('/api/social',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,...data})});
 const body=await response.json();if(!response.ok)throw Error(body.error||'Please try again');return body;
};
const socialRead=async(query='')=>{
 const response=await fetch('/api/social'+query);
 const body=await response.json();if(!response.ok)throw Error(body.error||'Please try again');return body;
};
const count=(value,name)=>value?String(value):name;
async function loadReelStats(id,card){
 if(!card||card.dataset.statsId===id)return;card.dataset.statsId=id;
 try{const data=await socialRead('?video='+encodeURIComponent(id));if(!card.isConnected)return;
  const like=card.querySelector('[data-like]'),comments=card.querySelector('[data-comments]');
  like.querySelector('small').textContent=count(data.likes,'Like');like.setAttribute('aria-pressed',data.liked);like.setAttribute('aria-label',`Like video, ${data.likes} likes`);
  comments.querySelector('small').textContent=count(data.commentCount,'Comment');comments.setAttribute('aria-label',`Comments, ${data.commentCount}`);
 }catch{card.dataset.statsId=''}
}
async function openComments(id){
 const data=await socialRead('?video='+encodeURIComponent(id));
 const list=data.comments.map(item=>`<article>${avatar(item.author)}<div><strong>${esc(item.author)}</strong> <small>${timeAgo(item.createdAt)}</small><p>${esc(item.text)}</p></div></article>`).join('');
 const form=storageKey?`<form id="commentForm" class="comment-form"><input name="comment" maxlength="300" required autocomplete="off" enterkeyhint="send" placeholder="Add a helpful comment" aria-label="Your comment"><button class="icon-btn send" aria-label="Post comment">${glyph('send')}</button></form>`:'<a class="btn primary wide" href="./signin.html">Sign in to comment</a>';
 openModal(sheetHeader('Comments')+`<div class="comments">${list||'<p>No comments yet. Say what helped you.</p>'}</div>${form}`);
 const commentForm=document.getElementById('commentForm');if(!commentForm)return;
 commentForm.onsubmit=async event=>{
  event.preventDefault();const button=commentForm.querySelector('button');button.disabled=true;
  try{
   await socialRequest('comment',{video:id,text:event.target.elements.comment.value});await openComments(id);
   const card=app.querySelector('.reel-item.active');if(card){card.dataset.statsId='';loadReelStats(id,card)}
  }catch(error){button.disabled=false;notify(error.message)}
 };
}
async function shareLink(id){
 const title=communityVideos.find(video=>video.id===id)?.title||'A skill video on COSKI';
 const url=new URL('portal.html',location.href);url.searchParams.set('video',id);
 if(window.CoskiApp?.share)return window.CoskiApp.share(title,url.href);
 try{
  if(navigator.share)await navigator.share({title,url:url.href});
  else{await navigator.clipboard.writeText(url.href);notify('Link copied')}
 }catch(error){if(error.name!=='AbortError')notify('Could not share. Please try again.')}
}
async function openShare(id){
 const accepted=(await socialRead()).connections.filter(item=>item.status==='accepted');
 openModal(sheetHeader('Share')+`<button class="btn primary wide" id="shareOutside">${glyph('share-2')}Send a link</button><h3 class="section">Send to a connection</h3><div class="rows">${accepted.map(item=>{const name=item.from==='email:'+state.accountEmail?item.toName:item.fromName;return `<button data-send-to="${esc(item.id)}">${avatar(name)}<span>${esc(name)}</span>${glyph('send')}</button>`}).join('')||'<p>You have no connections yet. Add people in your inbox.</p>'}</div>`);
 document.querySelectorAll('[data-send-to]').forEach(button=>button.onclick=async()=>{
  button.disabled=true;
  try{await socialRequest('share',{video:id,title:window.currentShortList.find(x=>x.id===id)?.title,connection:button.dataset.sendTo});closeModal();notify('Sent')}
  catch(error){button.disabled=false;notify(error.message)}
 });
 document.getElementById('shareOutside').onclick=()=>{closeModal();shareLink(id)};
}

/* Inbox */
let inbox=null,inboxError='';
const received=item=>item.to==='email:'+state.accountEmail;
function showInboxCount(){
 const waiting=(inbox?.connections||[]).filter(item=>item.chat?.unread||(item.status==='pending'&&received(item))).length;
 document.querySelectorAll('[data-inbox-count]').forEach(badge=>{badge.hidden=!waiting;badge.textContent=waiting});
}
async function refreshInbox(){
 try{inbox=await socialRead();inboxError=''}catch(error){inboxError=error.message}
 showInboxCount();
}
async function loadNetwork(){
 if(!storageKey)return;
 await refreshInbox();if(page==='network'&&!document.activeElement?.closest?.('#connectForm'))render();
}
function networkPage(){
 const head=pageHead('Inbox');
 if(!storageKey)return head+emptyState('Sign in to see your inbox','Messages, connection requests and shared videos appear here.','<div class="stack"><a class="btn primary" href="./signup.html">Create an account</a><a class="btn" href="./signin.html">Sign in</a></div>');
 if(!inbox)return head+(inboxError?emptyState('Inbox could not load',esc(inboxError),'<button class="btn" id="retryInbox">Try again</button>'):'<div class="loading"><span class="ring"></span></div>');
 const name=item=>received(item)?item.fromName:item.toName;
 const requests=inbox.connections.filter(item=>item.status==='pending'&&received(item)),sent=inbox.connections.filter(item=>item.status==='pending'&&!received(item)),friends=inbox.connections.filter(item=>item.status==='accepted');
<<<<<<< Updated upstream
 const person=(item,extra)=>`<article>${avatar(name(item))}<span>${esc(name(item))}</span>${extra}</article>`;
 return head+'<div class="split"><div>'+(requests.length?`<h2 class="section">Wants to connect</h2><div class="rows">${requests.map(item=>person(item,`<button class="btn primary small" data-accept="${esc(item.id)}">Accept</button>`)).join('')}</div>`:'')
=======
 const person=(item,extra)=>`<article>${avatar(name(item))}<span><button type="button" class="text-link" data-member-connection="${esc(item.id)}">${esc(name(item))}</button></span>${extra}</article>`;
 return head+(requests.length?`<h2 class="section">Wants to connect</h2><div class="rows">${requests.map(item=>person(item,`<button class="btn primary small" data-accept="${esc(item.id)}">Accept</button>`)).join('')}</div>`:'')
>>>>>>> Stashed changes
 +`<h2 class="section">Messages</h2>${friends.length?`<div class="rows">${friends.sort((a,b)=>(b.chat?.sentAt||'').localeCompare(a.chat?.sentAt||'')).map(item=>chatRow(item,name(item))).join('')}</div>`:'<p class="lead">Once you connect with someone, you can message them here.</p>'}`
 +`<h2 class="section">Shared videos</h2>${inbox.shares.length?`<div class="rows">${inbox.shares.map(item=>`<button data-open-shared="${esc(item.video)}"><span class="play-ring small"></span><span><strong>${esc(item.title)}</strong><small>${esc(item.fromName)}, ${timeAgo(item.createdAt)}</small></span>${glyph('chevron-right')}</button>`).join('')}</div>`:'<p class="lead">Videos your connections send you will be here.</p>'}</div>
 <aside><form id="connectForm" class="form inline panel"><label for="connectEmail">Connect with someone on COSKI</label><div><input id="connectEmail" type="email" name="email" required autocomplete="off" placeholder="Their account email"><button class="btn primary">Send request</button></div></form>${sent.length?`<div><h2 class="section">Sent requests</h2><div class="rows">${sent.map(item=>person(item,'<small>Request sent</small>')).join('')}</div></div>`:''}</aside></div>`;
}
document.addEventListener('submit',async event=>{
 if(event.target.id!=='connectForm')return;
 event.preventDefault();
 try{await socialRequest('connect',{email:event.target.elements.email.value});document.activeElement?.blur();await refreshInbox();render();notify('Request sent')}catch(error){notify(error.message)}
});
document.addEventListener('click',async event=>{
 const button=event.target.closest('button');if(!button)return;
 const {like,comments,send,accept,openShared}=button.dataset;
 try{
  if(button.id==='retryInbox'){inboxError='';render();await loadNetwork();return}
  if(like){
   if(!storageKey)return joinSheet('You need an account to like videos.');
   const on=button.getAttribute('aria-pressed')!=='true',label=button.querySelector('small');
   button.setAttribute('aria-pressed',on);label.textContent=count(Math.max(0,(Number(label.textContent)||0)+(on?1:-1)),'Like');
   const card=button.closest('.reel-item');
   try{await socialRequest('like',{video:like})}finally{card.dataset.statsId='';loadReelStats(like,card)}
  }else if(comments)await openComments(comments);
  else if(send){if(storageKey)await openShare(send);else await shareLink(send)}
  else if(accept){button.disabled=true;await socialRequest('accept',{id:accept});await refreshInbox();render();notify('You’re connected')}
  else if(openShared){
   if(feedKey)await loadCommunityVideos();else if(videoLoading)await pendingFeed;
   await includeVideo(openShared);
   if(feedItems().some(video=>video.id===openShared))openReels(openShared,'All');else notify('This video is no longer available');
  }
 }catch(error){notify(error.message)}
});
