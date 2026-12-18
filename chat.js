(()=>{'use strict';
const q=id=>document.getElementById(id),dlg=q('chat-dialog'),key='superspot.cars.chat',url='wss://superspot-monuments-relay.onrender.com/cars-chat';
let cfg;try{cfg=JSON.parse(localStorage.getItem(key)||'{}')||{};}catch{cfg={};}
const persist=()=>{try{localStorage.setItem(key,JSON.stringify(cfg));}catch{}};
const randomToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
let ws=null,timer=null,attempt=0,own='',active=cfg.active||'',unread=0,ready=false,enabled=!!cfg.enabled;
const contacts=new Map(Object.entries(cfg.contacts||{})),messages=[],pending=new Map();
let inviteFeedback='';
const norm=v=>v.trim().toUpperCase().replace(/[- ]/g,'');
const valid=v=>/^[A-F0-9]{16}$/.test(v);
const name=()=>q('player-name').value.trim().slice(0,16);
const status=t=>q('chat-status').textContent=t;
function send(m){if(ws?.readyState!==1)return false;try{ws.send(JSON.stringify(m));return true;}catch{return false;}}
function badge(){document.querySelectorAll('.chat-unread').forEach(e=>{e.hidden=!unread;e.textContent=String(unread);});}
function saveContacts(){cfg.contacts=Object.fromEntries([...contacts].slice(-30));persist();}
function select(code){inviteFeedback='';active=code;cfg.active=code;persist();if(!contacts.has(code)){contacts.set(code,code);saveContacts();}q('chat-to').value=code;render();}
function renderLobbyInvite(){
 const box=q('lobby-invite-actions'),d=state.live;
 if(!box)return;
 box.hidden=!(d&&d.role==='host'&&d.phase==='lobby'&&!d.back);
 if(box.hidden)return;
 const b=q('btn-chat-lobby'),pick=q('lobby-invite-contact');
 const list=[...contacts].filter(([code])=>valid(code)&&code!==own);
 if(!list.some(([code])=>code===active))active=list[0]?.[0]||'';
 const signature=JSON.stringify(list);
 if(pick.dataset.contacts!==signature){
  pick.replaceChildren();
  for(const [code,label] of list){const opt=document.createElement('option');opt.value=code;opt.textContent=label===code?'Contact · '+code.slice(-6):label;pick.append(opt);}
  const add=document.createElement('option');add.value='__add';add.textContent='+ Ajouter un contact';pick.append(add);
  pick.dataset.contacts=signature;
 }
 pick.value=active||'__add';pick.hidden=false;
 const label=contacts.get(active);
 b.textContent=label?'Inviter '+(label===active?'ce contact':label):'Choisir un contact';
 b.disabled=false;
 q('lobby-invite-feedback').textContent=inviteFeedback||(active&&!ready?(enabled?'Connexion à la messagerie…':'Active la messagerie pour inviter ce contact.'):active&&!d.relayReady?'Connexion de la salle au serveur…':'');

}
window.renderLobbyInvite=renderLobbyInvite;
function inviteNotice(m){
 const tray=q('chat-invite-notices');const card=document.createElement('article');card.className='invite-notice';
 const title=document.createElement('strong');title.textContent=m.name+' t’invite à un duel en direct';
 const detail=document.createElement('small');detail.textContent='Salle '+m.room;
 const actions=document.createElement('div');actions.className='invite-notice-actions';
 const yes=document.createElement('button');yes.className='btn primary';yes.textContent='Rejoindre';yes.type='button';yes.onclick=()=>{if(join(m.room))card.remove();};
 const no=document.createElement('button');no.className='btn ghost';no.textContent='Ignorer';no.type='button';no.onclick=()=>card.remove();
 actions.append(yes,no);card.append(title,detail,actions);
 while(tray.children.length>=3)tray.firstElementChild.remove();tray.append(card);
}
function render(){
 q('chat-own').textContent=own||'—';q('chat-copy').disabled=!own;
 const list=q('chat-contacts');list.replaceChildren();
 for(const [code,label] of contacts){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=label===code?'Contact · '+code.slice(-6):label;b.setAttribute('aria-pressed',String(code===active));b.onclick=()=>select(code);list.append(b);}
 const box=q('chat-messages');box.replaceChildren();
 for(const m of messages.filter(m=>m.from===active||m.to===active)){
  const el=document.createElement('div');el.className='chat-bubble'+(m.from===own?' mine':'');
  const label=document.createElement('small');label.textContent=(m.from===own?'Toi':m.name)+' · '+new Date(m.time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});el.append(label);
  if(m.text)el.append(document.createTextNode(m.text));
  if(m.room){const b=document.createElement('button');b.type='button';b.className='btn primary';b.textContent=m.from===own?'Invitation envoyée · '+m.room:'Rejoindre le duel · '+m.room;b.disabled=m.from===own;b.onclick=()=>join(m.room);el.append(b);}
  box.append(el);
 }
 if(!box.children.length)box.textContent=active?'Aucun message dans cette conversation.':'Choisis un contact pour commencer.';
 box.scrollTop=box.scrollHeight;q('chat-send').disabled=!ready||!active;
 const d=typeof state!=='undefined'?state.live:null;
 q('chat-invite').hidden=!(d&&d.role==='host'&&d.phase==='lobby'&&q('modal-duel').classList.contains('open'));q('chat-invite').disabled=!ready||!active;
 renderLobbyInvite();
}
function join(code){
 if(!/^[A-Z0-9]{5}$/.test(code))return false;
 if(document.body.dataset.screen!=='screen-home'&&!confirm('Quitter la partie actuelle pour rejoindre ce duel ?'))return false;
 if(document.body.dataset.screen!=='screen-home')goHome();
 if(state.live&&!confirm('Quitter la salle actuelle pour rejoindre ce duel ?'))return false;
 if(!checkIdentity()){if(dlg.open)dlg.close();return false;}
 if(dlg.open)dlg.close();openDuelModal(code);return true;
}
function connect(){
 if(!enabled||!name()||ws&&(ws.readyState===0||ws.readyState===1))return;
 if(!cfg.token){cfg.token=randomToken();persist();}
 status('Connexion à la messagerie…');const cur=ws=new WebSocket(url);
 cur.onopen=()=>send({type:'identify',token:cfg.token,name:name()});
 cur.onmessage=e=>{
  if(ws!==cur)return;let m;try{m=JSON.parse(e.data);}catch{return;}
  if(m.type==='chat-ready'){ready=true;attempt=0;own=m.code;status('Messagerie en ligne');render();return;}
  if(m.type==='chat-error'){if(pending.get(m.id)?.room){inviteFeedback=m.message||'Invitation impossible';renderLobbyInvite();}pending.delete(m.id);status(m.message||'Envoi impossible');toast(m.message||'Envoi impossible',4000);return;}
  if(m.type!=='chat-message'&&m.type!=='chat-sent')return;
  if(messages.some(x=>x.id===m.id&&x.from===m.from))return;
  messages.push(m);if(messages.length>150)messages.shift();
  if(m.type==='chat-sent'){pending.delete(m.id);status('Message envoyé');if(m.room){inviteFeedback='Invitation envoyée à '+(contacts.get(m.to)===m.to?'ce contact':contacts.get(m.to)||'ce contact');toast('Invitation envoyée',3000);}}
  else {contacts.set(m.from,m.name||m.from);saveContacts();if(!active){active=m.from;cfg.active=active;persist();}if(m.room&&/^[A-Z0-9]{5}$/.test(m.room))inviteNotice(m);if(!dlg.open||active!==m.from){unread++;badge();if(!m.room)toast('Nouveau message de '+m.name,3500);}}
  render();
 };
 cur.onclose=e=>{if(ws!==cur)return;ws=null;ready=false;pending.clear();render();if(!enabled)return;if(e.code===4000){enabled=false;status('Messagerie ouverte dans un autre onglet. Rouvre-la ici pour reprendre.');return;}status('Reconnexion à la messagerie…');timer=setTimeout(connect,Math.min(8000,1000*2**Math.min(attempt++,3)));};
 cur.onerror=()=>{if(ws===cur)status('Connexion indisponible, nouvelle tentative…');};
}
function open(){if(!name()){toast('Choisis ton pseudo avant d’ouvrir la messagerie.');return;}enabled=true;cfg.enabled=true;persist();unread=0;badge();if(!dlg.open)dlg.showModal();connect();render();}
function transmit(room=null){
 if(!ready||!active)return;if(room&&!state.live?.relayReady){toast('Connexion de la salle en cours. Réessaie.');return;}const text=room?'':q('chat-text').value.trim();if(!text&&!room)return;
 const id=crypto.randomUUID();const d=state.live;
 if(send({type:'send',id,to:active,text,room,hostId:room?d?.id:undefined})){pending.set(id,{room});if(room){inviteFeedback='Envoi de l’invitation…';renderLobbyInvite();}if(!room)q('chat-text').value='';status('Envoi…');setTimeout(()=>{if(pending.delete(id)){status('Envoi non confirmé. Réessaie.');if(room){inviteFeedback='Invitation non confirmée. Réessaie.';renderLobbyInvite();toast(inviteFeedback,3500);}}},8000);}
}
q('btn-chat').onclick=open;
function addLobbyContact(){
 open();q('chat-to').value='';q('chat-to').focus();
 status('Colle le code de contact de ton ami, puis clique sur Ouvrir.');
}
q('lobby-invite-contact').onchange=e=>{if(e.target.value==='__add'){renderLobbyInvite();addLobbyContact();return;}if(valid(e.target.value))select(e.target.value);};
q('lobby-add-contact').onclick=addLobbyContact;
q('btn-chat-lobby').onclick=()=>{if(!active){addLobbyContact();return;}if(!ready){open();return;}inviteFeedback='';if(state.live?.role==='host'&&state.live.phase==='lobby')transmit(state.live.code);};
q('chat-close').onclick=()=>dlg.close();
q('chat-contact').onsubmit=e=>{e.preventDefault();const code=norm(q('chat-to').value);if(!valid(code)||code===own){status('Code de contact invalide.');return;}select(code);};
q('chat-compose').onsubmit=e=>{e.preventDefault();transmit();};
q('chat-invite').onclick=()=>{if(state.live?.role==='host'&&state.live.phase==='lobby')transmit(state.live.code);};
q('chat-copy').onclick=async()=>{try{await navigator.clipboard.writeText(own);status('Code copié');}catch{status('Copie manuellement ton code de contact.');}};
q('chat-off').onclick=()=>{enabled=false;cfg.enabled=false;persist();clearTimeout(timer);ws?.close();ws=null;ready=false;own='';pending.clear();status('Messagerie désactivée');render();dlg.close();};
q('player-name').addEventListener('change',()=>{if(name()){if(ready)send({type:'name',name:name()});else connect();}});
addEventListener('online',connect);if(enabled)connect();render();
})();