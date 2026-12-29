const chatTime = new Intl.DateTimeFormat(undefined, {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'});
let activeChat;
let inboxRefreshRunning = false;

function chatRow(connection, name) {
 const summary = connection.chat;
 return `<button type="button" class="chat-row" data-chat="${esc(connection.id)}">
  ${avatar(name)}<span><strong>${esc(name)}</strong><small>${summary ? esc((summary.mine ? 'You: ' : '') + summary.text) : 'Start a conversation'}</small></span>
  ${summary?.unread ? '<span class="chat-unread" aria-label="Unread messages">New</span>' : glyph('message-circle')}
 </button>`;
}

function seenByPeer(message,receipt) {
 return Boolean(receipt && (message.sentAt<receipt.sentAt ||
  (message.sentAt===receipt.sentAt && message.id<=receipt.id)));
}
function receiptMarkup(seen) {
 return '<span class="chat-receipt '+(seen?'is-seen':'')+'"><span aria-hidden="true">'+(seen?'✓✓':'✓')+'</span> '+(seen?'Seen':'Sent')+'</span>';
}
function chatBubble(message,receipt) {
 return `<article class="chat-bubble ${message.mine ? 'chat-mine' : ''}" data-message="${esc(message.id)}">
  <p>${esc(message.text)}</p><time datetime="${esc(message.sentAt)}">${esc(chatTime.format(new Date(message.sentAt)))}</time>${message.mine?receiptMarkup(seenByPeer(message,receipt)):''}
 </article>`;
}

function drawChat(chat, mode) {
 const list = chat.root.querySelector('#chatHistory');
 const bubbles = chat.root.querySelector('#chatMessages');
 const existingIds=new Set([...bubbles.querySelectorAll('[data-message]')].map(node=>node.dataset.message));
 const previousHeight = list.scrollHeight;
 const previousTop = list.scrollTop;
 const atBottom = previousHeight - previousTop - list.clientHeight < 100;
 const messages = [...chat.messages.values()].sort((a,b) => a.sentAt.localeCompare(b.sentAt) || a.id.localeCompare(b.id));
 bubbles.innerHTML = messages.map(message=>chatBubble(message,chat.peerRead)).join('') || '<p class="chat-empty">No messages yet. Say hello.</p>';
 if(mode!=='prepend')bubbles.querySelectorAll('[data-message]').forEach(node=>{if(!existingIds.has(node.dataset.message))node.classList.add('chat-arrived')});
 chat.root.querySelector('#olderChat').hidden = !chat.hasOlder;
 if (mode === 'prepend') list.scrollTop = previousTop + list.scrollHeight - previousHeight;
 else if (mode === 'latest' || atBottom) list.scrollTop = list.scrollHeight;
}

async function markIncomingRead(chat) {
 if (document.hidden || !chat.root.isConnected || !callRoot.hidden) return;
 const history = chat.root.querySelector('#chatHistory');
 if (history.scrollHeight - history.scrollTop - history.clientHeight >= 100) return;
 const incoming = [...chat.messages.values()].filter(message => !message.mine)
   .sort((a,b) => b.sentAt.localeCompare(a.sentAt) || b.id.localeCompare(a.id))[0];
 if (!incoming || chat.marked === incoming.id) return;
 try {
  const data = await socialRequest('read-chat',{connection:chat.connection,message:incoming.id});
  if (data.read) {
   chat.marked = incoming.id;
   const entry = inbox?.connections.find(item => item.id === chat.connection);
   if (entry?.chat) entry.chat.unread = false;
   showInboxCount();
  }
 } catch { /* Retry the read acknowledgement during the next refresh. */ }
}

async function loadChat(chat, older = false) {
 if (!chat.root.isConnected || chat.loading) return;
 chat.loading = true;
 const status = chat.root.querySelector('#chatStatus');
 const olderButton = chat.root.querySelector('#olderChat');
 olderButton.disabled = true;
 try {
  const oldest = [...chat.messages.values()].sort((a,b)=>a.sentAt.localeCompare(b.sentAt)||a.id.localeCompare(b.id))[0];
  const cursor = older && oldest ? '&before=' + encodeURIComponent(oldest.id) : '';
  const data = await socialRead('?chat=' + encodeURIComponent(chat.connection) + cursor);
  if (!chat.root.isConnected) return;
  chat.peerRead = data.peerRead || chat.peerRead;
  renderChatPresence(chat,data.typing);
  const initial = !chat.loaded;
  const gap = !older && !initial && chat.messages.size > 0 && data.messages.length > 0
   && data.hasOlder && !data.messages.some(message => chat.messages.has(message.id));
  const changed = initial || gap || data.messages.some(message => !chat.messages.has(message.id));
  if (gap) chat.messages.clear();
  if (initial || older || gap) chat.hasOlder = data.hasOlder;
  data.messages.forEach(message => chat.messages.set(message.id,message));
  chat.loaded = true;
  if (changed || older) drawChat(chat, older ? 'prepend' : initial || gap ? 'latest' : 'keep');
  else chat.root.querySelectorAll('.chat-mine[data-message]').forEach(bubble=>{
   const message=chat.messages.get(bubble.dataset.message);
   const seen=seenByPeer(message,chat.peerRead);
   const receipt=bubble.querySelector('.chat-receipt');
   if(receipt && receipt.classList.contains('is-seen')!==seen)receipt.outerHTML=receiptMarkup(seen);
  });
  if (status.dataset.source === 'history') status.textContent = '';
  if (!older) await markIncomingRead(chat);
 } catch (error) {
  if (status.dataset.source !== 'send' || !status.textContent) {
   status.dataset.source = 'history';
   status.textContent = chat.loaded ? 'Messages could not refresh. Reconnecting…' : error.message;
  }
 } finally {
  olderButton.disabled = false;
  chat.loading = false;
 }
}

function openChat(connection) {
 const name = received(connection) ? connection.fromName : connection.toName;
 openModal(sheetHeader(esc(name)) + callButtons(connection) + `<button class="text-link" type="button" data-member-connection="${esc(connection.id)}">View profile</button><div class="chat-thread">
  <div id="chatHistory" class="chat-history" role="log" aria-label="Conversation history">
   <button id="olderChat" class="text-link" type="button" hidden>Load earlier messages</button>
   <div id="chatMessages" class="chat-messages"><p class="chat-empty">Loading messages…</p></div>
  </div>
  <div id="chatTyping" class="chat-typing" role="status" aria-live="polite" hidden><span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span><span>Typing…</span></div>
  <p id="chatStatus" class="chat-status" role="status"></p>
  <form id="chatForm" class="chat-form">
    <textarea name="message" rows="2" maxlength="2000" required enterkeyhint="send" aria-label="Message" placeholder="Write a message"></textarea>
    <button class="btn primary" type="submit" aria-label="Send message">${glyph('send',20)}</button>
  </form></div>`);
 const chat = {connection: connection.id, root: modalRoot.querySelector('.modal'), messages: new Map()};
 activeChat = chat;
 chat.typingChain=Promise.resolve();
 const form = chat.root.querySelector('#chatForm');
 const input = form.elements.message;
 const status = chat.root.querySelector('#chatStatus');
 chat.root.querySelector('#olderChat').onclick = () => loadChat(chat, true);
 chat.root.querySelector('#chatHistory').addEventListener('scrollend', () => markIncomingRead(chat));
 input.addEventListener('input',()=>{
  clearTimeout(chat.typingStopTimer);
  const typing=Boolean(input.value.trim());
  if(!typing)sendTyping(chat,false);
  else {
   if(!chat.typingSent || Date.now()-(chat.lastTyping||0)>2500)sendTyping(chat,true);
   chat.typingStopTimer=setTimeout(()=>sendTyping(chat,false),5000);
  }
 });
 input.addEventListener('blur',()=>sendTyping(chat,false));
 input.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
   event.preventDefault();
   if (!chat.sending && input.value.trim()) form.requestSubmit();
  }
 });
 form.onsubmit = async event => {
  event.preventDefault();
  const text = input.value.trim();
  if (chat.sending || !text) return;
  if (chat.retry?.text !== text) chat.retry = {text, requestId: crypto.randomUUID()};
  chat.sending = true;
  sendTyping(chat,false);
  const button = form.querySelector('button');
  button.disabled = true;
  status.dataset.source = 'send';
  status.textContent = 'Sending…';
  try {
   const {message} = await socialRequest('send-chat',{connection:chat.connection,...chat.retry});
   if (!chat.root.isConnected) return;
   chat.retry = null;
   if (input.value.trim() === text) input.value = '';
   else if(input.value.trim())sendTyping(chat,true);
   chat.messages.set(message.id,message);
   drawChat(chat,'latest');
   status.textContent = '';
  } catch (error) {
   status.textContent = error.message + ' Your draft is still here.';
  } finally {
   chat.sending = false;
   button.disabled = false;
  }
 };
 loadChat(chat);
}

document.addEventListener('click', event => {
 const button = event.target.closest('[data-chat]');
 if (!button) return;
 const connection = inbox?.connections.find(item => item.id === button.dataset.chat && item.status === 'accepted');
 if (connection) openChat(connection);
});

async function refreshChatInbox() {
 if (inboxRefreshRunning || document.hidden || page !== 'network' || !storageKey || modalRoot.firstChild) return;
 if (document.activeElement?.matches('input, textarea')) return;
 inboxRefreshRunning = true;
 const before = JSON.stringify(inbox);
 try {
  await refreshInbox();
  if (page === 'network' && !modalRoot.firstChild && before !== JSON.stringify(inbox)
      && !document.activeElement?.matches('input, textarea')) {
   const focusedChat = document.activeElement?.dataset?.chat;
   render();
   if (focusedChat) app.querySelector('[data-chat="' + CSS.escape(focusedChat) + '"]')?.focus({preventScroll:true});
  }
 } finally {
  inboxRefreshRunning = false;
 }
}

setInterval(() => {
 if (activeChat && !activeChat.root.isConnected) {
  activeChat = null;
  refreshChatInbox();
 }
 if (activeChat && !document.hidden) loadChat(activeChat);
}, 2000);

function sendTyping(chat,typing) {
 if(typing && (document.hidden || !chat.root.isConnected))return;
 if(!typing && !chat.typingSent)return;
 chat.typingSent=typing;
 chat.lastTyping=Date.now();
 chat.typingChain=chat.typingChain.then(()=>socialRequest('typing-chat',{connection:chat.connection,typing})).catch(()=>{});
}
function clearChatTyping() {
 if(!activeChat)return;
 clearTimeout(activeChat.typingStopTimer);
 clearTimeout(activeChat.typingHideTimer);
 sendTyping(activeChat,false);
}
function renderChatPresence(chat,typing) {
 const indicator=chat.root.querySelector('#chatTyping');
 clearTimeout(chat.typingHideTimer);
 indicator.hidden=!typing;
 if(typing)chat.typingHideTimer=setTimeout(()=>{indicator.hidden=true},7000);
}
setInterval(refreshChatInbox, 18000);
document.addEventListener('visibilitychange', () => {
 if (document.hidden) {clearChatTyping();return;}
 if (activeChat?.root.isConnected) loadChat(activeChat);
 else refreshChatInbox();
});
