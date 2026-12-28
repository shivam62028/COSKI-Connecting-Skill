let currentCall;
let checkingCalls = false;
let nextIncomingCheck = 0;
const callRoot = document.getElementById('callRoot');
const callApi = (action, call, extra={}) => featureRequest('Calling','/api/social',{
 method:'POST',headers:{'Content-Type':'application/json'},
 body:JSON.stringify({action,connection:call.connection,id:call.id,...extra})
});

function callButtons(connection) {
 return `<div class="call-chat-controls" aria-label="Call controls">
  <button type="button" class="btn small" data-call-mode="voice" data-call-peer="${esc(connection.id)}">${glyph('phone',18)}Voice call</button>
  <button type="button" class="btn small" data-call-mode="video" data-call-peer="${esc(connection.id)}">${glyph('video',18)}Video call</button>
 </div>`;
}

function callPanel(call, incoming=false) {
 const label = call.mode === 'video' ? 'Video' : 'Voice';
 callRoot.hidden = false;
 for(const el of document.querySelectorAll('.app-shell,.dock,#modalRoot'))el.inert=true;
 callRoot.innerHTML = `<section class="call-panel" role="dialog" aria-modal="true" aria-labelledby="callHeading">
  <h2 id="callHeading">${label} call with ${esc(call.name)}</h2>
  <p id="callStatus" role="status">${incoming?'Incoming call':'Requesting media access…'}</p>
  <div class="call-media" ${call.mode === 'video' ? '' : 'hidden'}>
   <video id="callRemoteVideo" autoplay playsinline aria-label="Their camera"></video>
   <video id="callLocal" autoplay muted playsinline aria-label="Your camera"></video>
  </div>
  <audio id="callRemoteAudio" autoplay></audio>
  <button type="button" class="btn" id="callPlay" hidden>Enable call audio</button>
  <div class="call-actions">
   <button type="button" class="btn primary" id="answerCall" ${incoming?'':'hidden'}>Accept</button>
   <button type="button" class="btn" id="muteCall" aria-pressed="false" hidden>Mute</button>
   <button type="button" class="btn" id="cameraCall" aria-pressed="false" hidden>Camera off</button>
   <button type="button" class="btn call-end" id="endCall">${incoming?'Decline':'End call'}</button>
  </div>
 </section>`;
 callRoot.querySelector(incoming?'#answerCall':'#endCall').focus();
 callRoot.querySelector('#endCall').onclick = () => closeCall(incoming && !call.answering ? 'call-decline' : 'call-end');
 callRoot.querySelector('#answerCall').onclick = () => answerCall(call);
 callRoot.querySelector('#muteCall').onclick = event => toggleCallTrack(call,event.currentTarget,'audio');
 callRoot.querySelector('#cameraCall').onclick = event => toggleCallTrack(call,event.currentTarget,'video');
 callRoot.querySelector('#callPlay').onclick = () => playCallMedia(call);
}
function callStatus(call, message) {
 if (currentCall === call) callRoot.querySelector('#callStatus').textContent = message;
}
function toggleCallTrack(call, button, kind) {
 const tracks = call.stream?.getTracks().filter(track=>track.kind === kind) || [];
 if (!tracks.length) return;
 const enabled = !tracks[0].enabled;
 tracks.forEach(track=>{track.enabled = enabled;});
 button.setAttribute('aria-pressed',String(!enabled));
 button.textContent = kind === 'audio' ? enabled?'Mute':'Unmute' : enabled?'Camera off':'Camera on';
}
function remoteMedia(call) {
 return callRoot.querySelector(call.mode === 'video'?'#callRemoteVideo':'#callRemoteAudio');
}
function playCallMedia(call) {
 if (currentCall !== call) return;
 const button = callRoot.querySelector('#callPlay');
 remoteMedia(call).play().then(()=>{button.hidden=true},()=>{button.hidden=false});
}
function closeCall(action, message = '') {
 const call = currentCall;
 if (!call) return false;
 currentCall = null;
 nextIncomingCheck = Date.now() + 4000;
 call.peer?.close();
 call.stream?.getTracks().forEach(track=>track.stop());
 callRoot.innerHTML='';
 callRoot.hidden=true;
 for(const el of document.querySelectorAll('.app-shell,.dock,#modalRoot'))el.inert=false;
 if (call.opener?.isConnected) call.opener.focus();
 if (action && call.id) callApi(action,call).catch(()=>{});
 if (message) notify(message);
 return true;
}
function callProblem(error) {
 if (error.name === 'NotAllowedError' || error.name === 'SecurityError') return 'Allow microphone and camera access in your browser or Android settings.';
 if (error.name === 'NotFoundError') return 'A microphone or camera is unavailable.';
 if (error.name === 'NotReadableError') return 'The microphone or camera may already be in use.';
 return error.message || 'Could not set up the call.';
}

async function mediaFor(call) {
 if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
  throw Error('Calls require a browser with microphone and camera support.');
 }
 if (window.CoskiApp && !window.CoskiApp.callMediaEnabled?.()) {
  throw Error('Open COSKI in Chrome to call from this Android version.');
 }
 const stream = await navigator.mediaDevices.getUserMedia({audio:true,video:call.mode==='video'});
 if (currentCall !== call) {
  stream.getTracks().forEach(track=>track.stop());
  throw Error('Call closed.');
 }
 call.stream = stream;
 callRoot.querySelector('#callLocal').srcObject = stream;
 callRoot.querySelector('#muteCall').hidden = false;
 callRoot.querySelector('#cameraCall').hidden = call.mode !== 'video';
}

async function createCallPeer(call) {
 const config = await callApi('call-ice',call);
 if (currentCall !== call) throw Error('Call closed.');
 call.relayed = config.relayed;
 const peer = new RTCPeerConnection({iceServers:config.iceServers});
 call.peer = peer;
 call.stream.getTracks().forEach(track=>peer.addTrack(track,call.stream));
 peer.ontrack = event => {
  if (currentCall !== call) return;
  const element = remoteMedia(call);
  if (event.streams[0]) element.srcObject = event.streams[0];
  else {
   element.srcObject ||= new MediaStream();
   element.srcObject.addTrack(event.track);
  }
  playCallMedia(call);
 };
 peer.onconnectionstatechange = () => {
  if (currentCall !== call) return;
  if (peer.connectionState === 'connected') {
   call.connectingSince = 0;
   callStatus(call,'Connected');
  }
  if (peer.connectionState === 'disconnected') {
   call.connectingSince ||= Date.now();
   callStatus(call,'Connection interrupted. Trying to reconnect…');
  }
  if (peer.connectionState === 'failed') closeCall('call-end',call.relayed?'The call connection failed. Please try again.':'These networks could not connect directly. A call relay is needed.');
 };
 return peer;
}

// Include the gathered ICE candidates in the offer and answer. Each peer sends one description.
async function gatherCallDescription(peer, description) {
 await peer.setLocalDescription(description);
 if (peer.iceGatheringState !== 'complete') await new Promise(resolve=>{
  const finish = () => {
   clearTimeout(timer);
   peer.removeEventListener('icegatheringstatechange',change);
   resolve();
  };
  const change = () => {if(peer.iceGatheringState === 'complete')finish()};
  const timer = setTimeout(finish,7000);
  peer.addEventListener('icegatheringstatechange',change);
  change();
 });
 return peer.localDescription;
}

async function dialCall(connection,mode,opener) {
 if (currentCall) return notify('End your current call before starting another.');
 const call = {connection:connection.id,mode,name:received(connection)?connection.fromName:connection.toName,opener,outgoing:true};
 currentCall = call;
 callPanel(call);
 try {
  await mediaFor(call);
  const data = await callApi('call-start',call,{mode});
  call.id = data.call.id;
  if (currentCall !== call) {await callApi('call-end',call);return}
  callStatus(call,'Setting up call…');
  const peer = await createCallPeer(call);
  const description = await gatherCallDescription(peer,await peer.createOffer());
  if (currentCall !== call) return;
  await callApi('call-ring',call,{description});
  if (currentCall !== call) return;
  call.ready = true;
  callStatus(call,'Ringing…');
 } catch(error) {
  if (currentCall === call) closeCall('call-end',callProblem(error));
 }
}

async function answerCall(call) {
 if (currentCall !== call || call.answering) return;
 call.answering = true;
 callRoot.querySelector('#answerCall').hidden = true;
 callRoot.querySelector('#endCall').textContent = 'End call';
 callStatus(call,'Requesting media access…');
 try {
  await mediaFor(call);
  const peer = await createCallPeer(call);
  await peer.setRemoteDescription(call.offer);
  const description = await gatherCallDescription(peer,await peer.createAnswer());
  if (currentCall !== call) return;
  await callApi('call-answer',call,{description});
  if (currentCall !== call) return;
  call.ready = true;
  if (peer.connectionState !== 'connected') {
   call.connectingSince = Date.now();
   callStatus(call,'Connecting…');
  }
 } catch(error) {
  if (currentCall === call) closeCall('call-end',callProblem(error));
 }
}

async function checkCalls() {
 if (!storageKey || checkingCalls || (document.hidden && !currentCall)) return;
 const call = currentCall;
 if (call?.connectingSince && Date.now()-call.connectingSince > 30000) {
  closeCall('call-end',call.relayed?'The call could not connect. Please try again.':'These networks could not connect directly. A call relay is needed.');
  return;
 }
 if ((!call && Date.now()<nextIncomingCheck) || (call && !call.id)) return;
 checkingCalls = true;
 try {
  if (!call) {
   nextIncomingCheck=Date.now()+5000;
   if (window.CoskiApp && !window.CoskiApp.callMediaEnabled?.()) return;
   const data = await featureRequest('Calling','/api/social?calls=1');
   if (!currentCall && !document.hidden && data.incoming) {
    currentCall = data.incoming;
    callPanel(currentCall,true);
    navigator.vibrate?.(150);
   }
   return;
  }
  const data = await featureRequest('Calling','/api/social?call='+encodeURIComponent(call.connection)+'&id='+encodeURIComponent(call.id));
  if (currentCall !== call) return;
  const state = data.call;
  if (['ended','declined','expired'].includes(state.status)) {
   closeCall(null,state.status === 'expired' ? 'The call expired.' : state.status === 'declined' ? 'Call declined.' : 'Call ended.');
  } else if (call.outgoing && call.ready && state.answer && !call.peer.remoteDescription) {
   call.connectingSince = Date.now();
   callStatus(call,'Connecting…');
   await call.peer.setRemoteDescription(state.answer);
  }
  call.failures=0;
 } catch {
  if (call && currentCall === call && (call.failures=(call.failures||0)+1)>=3) {
   closeCall('call-end','The connection to COSKI was lost.');
  }
 } finally {
  checkingCalls = false;
 }
}

document.addEventListener('click',event=>{
 const control = event.target.closest('[data-call-mode]');
 if (!control) return;
 const connection = inbox?.connections.find(item=>item.id===control.dataset.callPeer && item.status==='accepted');
 if (connection) dialCall(connection,control.dataset.callMode,control);
});
callRoot.addEventListener('keydown',event=>{
 if(event.key!=='Tab')return;
 const buttons=[...callRoot.querySelectorAll('button:not([hidden]):not([disabled])')];
 const first=buttons[0],last=buttons[buttons.length-1];
 if(event.shiftKey && document.activeElement===first){event.preventDefault();last?.focus()}
 if(!event.shiftKey && document.activeElement===last){event.preventDefault();first?.focus()}
});
setInterval(checkCalls,2000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkCalls()});
addEventListener('pagehide',()=>{
 const call=currentCall;
 if (!call?.id) return;
 closeCall();
 fetch('/api/social',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},
  body:JSON.stringify({action:'call-end',connection:call.connection,id:call.id})}).catch(()=>{});
});
