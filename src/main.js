import './style.css';
import './flight-update.css';
import './mobile-polish.css';
import { FlightGame } from './game.js';
import { FlightView } from './view.js';
import { FlightInput } from './input.js';
import { AudioEngine } from './audio.js';
import { VERSION, MISSIONS, PILOTS, AIRCRAFT, DIFFICULTIES, UPGRADES, clamp, dist } from './config.js';
import { readProgress, campaignFor, recordMission, loadoutForStage, resumeStageFor, markMissionStarted } from './progress.js';
import { createSaveStore, encodeBackup, decodeBackup } from './save-store.js';
import { AdaptiveQuality } from './adaptive-quality.js';
import { flightGuide } from './flight-guide.js';

const $=id=>document.getElementById(id);
const saveStore=createSaveStore(),initialSave=saveStore.load(),stored=initialSave.data;
let progress=readProgress(stored),saveStatus=initialSave.status,qualityController;
const settings=readSettings(stored.settings);
let pilot=savedChoice(PILOTS,stored.pilot,'niko'),difficulty=savedChoice(DIFFICULTIES,stored.difficulty,'rookie'),aircraft=savedChoice(AIRCRAFT,stored.aircraft,'helicopter'),selectedMission=0,game=null,view,input,audio,screen='menu',audioStarted=false,toastUntil=0,lastFrame=0,accumulator=0,uiClock=0;
let graphicsRecovery='ready',recoveryAudioHold=false,transition=null,entrySnapshot=null;
const handledResults=new WeakSet();
const CAMPAIGN_RESCUES=MISSIONS.reduce((total,mission)=>total+mission.sites.length,0);
const PLATFORM_NAMES={boat:'boat',train:'train',convoy:'convoy'};
const WEATHER_NAMES={rain:'RAIN',snow:'SNOW',embers:'EMBERS',ash:'ASHFALL'};
const FIELD_GUIDE={
  harbor:{label:'SWINGING CARGO',hint:'Keep clear of the marked cargo sweep above the docks.'},
  canal:{label:'CROSSING AIR TRAFFIC',hint:'Watch the marked flight lane. Let crossing aircraft pass.'},
  islands:{label:'LIGHTNING + WIND',hint:'Fly out of storm rings and steer against the gusts.'},
  canyon:{label:'CARGO + AIR TRAFFIC',hint:'Watch for cargo sweeps and crossing aircraft between the copper cliffs.'},
  snow:{label:'SNOW + AIR TRAFFIC',hint:'Clear gust warnings and watch the marked flight lanes above the ice.'},
  citadel:{label:'CARGO + TRAFFIC + STORMS',hint:'Watch for cargo sweeps, crossing aircraft and storm rings around the citadel.'},
  rain:{label:'RAIN + AIR TRAFFIC',hint:'Cross the flooded delta. Watch aircraft lanes and leave marked storm rings.'},
  wildfire:{label:'FIRE + HEAT BURSTS',hint:'Leave the marked heat rings before they ignite. Your shield can block a burst.'},
  glacier:{label:'SNOW + BLIZZARD GUSTS',hint:'Follow the research train and leave warning rings before each blizzard gust.'},
  volcano:{label:'ASH + HEAT + LIGHTNING',hint:'Clear heat rings and storm warnings as you cross the lava field.'}
};
const WARNING_LABELS={cargo:'CARGO SWING',traffic:'AIR TRAFFIC',storm:'STORM WARNING',fire:'HEAT WARNING',bomb:'BOMBER WARNING',bomber:'BOMBER WARNING'};
const GUIDE_ICONS={
  repair:'<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14"/></svg>',
  boss:'<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m12 2 10 10-10 10L2 12Z M12 8v8M8 12h8"/></svg>',
  rescue:'<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="m7.5 12 3 3 6-6"/></svg>',
  controls:'<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 19 19 5M6 5h13v13"/></svg>'
};
const campaign=()=>campaignFor(progress,aircraft,difficulty);
const platformName=rescue=>PLATFORM_NAMES[rescue?.platform?.type]||'';
const fieldGuide=mission=>FIELD_GUIDE[mission.mapKind]||FIELD_GUIDE.harbor;
const missionBoss=mission=>mission.bossName||'Gunship';
const weatherName=weather=>WEATHER_NAMES[weather?.kind]||'';
const perfectResult=count=>Number.isFinite(count)&&count>0?` · ${count} PERFECT / +${count*250} BONUS`:'';
function setText(id,value){const element=$(id);if(element.textContent!==value)element.textContent=value;}
function savedChoice(choices,value,fallback){return typeof value==='string'&&Object.hasOwn(choices,value)?value:fallback;}
function setGuideIcon(kind){
  const iconKind=typeof kind==='string'&&Object.hasOwn(GUIDE_ICONS,kind)?kind:'controls',element=$('guide-icon');
  if(element.dataset.kind!==iconKind){element.innerHTML=GUIDE_ICONS[iconKind];element.dataset.kind=iconKind;}
}
function readSettings(value={}){
  const source=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
  return {muted:source.muted===true,music:source.music!==false,quality:['auto','high','low'].includes(source.quality)?source.quality:'auto',reduceMotion:typeof source.reduceMotion==='boolean'?source.reduceMotion:matchMedia('(prefers-reduced-motion:reduce)').matches,coach:source.coach!==false};
}
function saveData(){return {...progress,pilot,difficulty,aircraft,settings:{...settings}};}
function syncStorageNote(){
  const note=$('storage-note');if(!note)return;
  note.hidden=saveStatus==='ready';note.dataset.state=saveStatus;
  note.textContent=saveStatus==='recovered'?'Your last good save was recovered. Back up progress in Settings.':saveStatus==='unavailable'?'Saving is unavailable in this browser. Back up progress in Settings before leaving.':'';
}
function persist(){const ok=saveStore.save(saveData());saveStatus=ok?'ready':'unavailable';syncStorageNote();return ok;}
function touchMode(){return input?.coarse??matchMedia('(pointer:coarse)').matches;}
function pairedHint(keyboard,touch){return '<span class="keyboard-specific">'+keyboard+'</span><span class="touch-specific">'+touch+'</span>';}
function syncControlHints(){
  const plane=(game?.aircraft||aircraft)==='airplane',touch=touchMode();
  $('aircraft-help').textContent=aircraft==='airplane'?(touch?'Stick left/right banks · Up/down changes speed · Fly through green rings':'A / D bank · W / S speed · Fly through green rings'):(touch?'Left stick flies · Let go above green rings to lower the winch':'WASD fly · Release above moving rescues to winch');
  $('movement-hint').innerHTML=plane?'<kbd>A D</kbd> BANK <kbd>W S</kbd> THROTTLE':'<kbd>W A S D</kbd> FLY';
  const stickLabel=$('touch-stick').querySelector('span');if(stickLabel)stickLabel.textContent=plane?'BANK + SPEED':'FLY';
  $('game-canvas').setAttribute('aria-label',touch?(plane?'Airplane flight area. Left stick banks and changes speed. Right buttons fire, launch rockets, boost and shield. Fly through green rescue rings.':'Helicopter flight area. Left stick flies. Release over green rings to winch. Right buttons fire, launch rockets, boost and shield.'):(plane?'Airplane flight area. A and D bank. W and S change speed. Space assists fire. Fly through green rescue rings. Escape pauses.':'Helicopter flight area. WASD flies. Release over green rings to winch. Mouse aims and fires. Space assists fire. Escape pauses.'));
}
function chooseQuality(preference){
  settings.quality=preference;qualityController.touch=touchMode();
  view.setQuality(qualityController.reset(preference));
}
function exportProgress(){
  const blob=new Blob([encodeBackup(saveData())],{type:'application/json'});
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download='night-chopper-progress.json';document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  const status=$('backup-status');if(status)status.textContent='Backup downloaded. Keep it to restore your campaign on another browser.';
}
async function importProgress(file){
  if(!file||screen!=='settings-menu')return;
  try{
    if(file.size>262144)throw new Error('Choose a Night Chopper progress backup smaller than 256 KB.');
    const data=decodeBackup(await file.text());if(screen!=='settings-menu')return;
    const restored=readProgress(data);
    const restoredPilot=savedChoice(PILOTS,data.pilot,'niko'),restoredDifficulty=savedChoice(DIFFICULTIES,data.difficulty,'rookie'),restoredAircraft=savedChoice(AIRCRAFT,data.aircraft,'helicopter'),restoredSettings=readSettings(data.settings);
    const count=Object.values(restored.campaigns).reduce((n,c)=>n+Object.keys(c.records).length,0);
    screen='restore-menu';dialog('YOUR SAVED FLIGHTS','Restore this backup?',count+' completed map records. This replaces the campaign progress and preferences on this browser.');
    action('RESTORE PROGRESS',()=>{
      progress=restored;
      pilot=restoredPilot;difficulty=restoredDifficulty;aircraft=restoredAircraft;
      Object.assign(settings,restoredSettings);chooseQuality(settings.quality);
      audio.setMuted(settings.muted);audio.setMusicEnabled(settings.music);
      selectedMission=resumeStageFor(campaign());persist();goMenu();
    },true);
    action('KEEP CURRENT PROGRESS',()=>showSettings(false));focusDialog();
  }catch(error){const status=$('backup-status');if(status)status.textContent=error.message||'That file could not be restored. Your current progress is unchanged.';}
}
function suspendTransition(){
  if(transition&&transition.deadline!==null){transition.remaining=Math.max(0,transition.deadline-performance.now());transition.deadline=null;transition.suspended=true;}
}
function resumeTransition(){
  if(document.hidden||!document.hasFocus()||graphicsRecovery!=='ready')return;
  if(transition?.suspended){transition.suspended=false;if(!transition.held)transition.deadline=performance.now()+transition.remaining;}
}
function formatTime(seconds){const s=Math.floor(seconds);return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;}
function scoreText(score){return String(Math.floor(score)).padStart(6,'0');}
function saveScore(){if(game){progress.best=Math.max(progress.best,game.score);persist();}}
function clearInputs(){input?.setEnabled(false);document.body.classList.remove('playing');if($('flight-objective'))$('flight-objective').hidden=true;}
function audioUnlock(){if(graphicsRecovery!=='ready')return;audioStarted=true;const result=audio.unlock();result?.catch?.(()=>{});audio.setMuted(settings.muted);audio.setMusicEnabled(settings.music);return result;}
function toggleSound(){if(graphicsRecovery!=='ready')return;if(!audioStarted){settings.muted=false;audioUnlock();}else{settings.muted=!settings.muted;audio.setMuted(settings.muted);if(!settings.muted)audioUnlock();}persist();updateSoundButtons();}
function updateSoundButtons(){for(const id of ['menu-sound','game-sound']){$(id).textContent=settings.muted?'♪̸':'♫';$(id).setAttribute('aria-label',settings.muted?'Unmute sound':'Mute sound');$(id).setAttribute('aria-pressed',String(!settings.muted));$(id).title=settings.muted?'Sound off · M':'Sound on · M';}}
function toast(text,duration=3500,tone='neutral'){$('toast').textContent=text;$('toast').dataset.tone=tone;toastUntil=performance.now()+duration;$('toast').classList.add('visible');}
function closeDialog(){$('overlay').hidden=true;}
function dialog(kicker,title,description){clearInputs();$('overlay').dataset.screen=screen;$('dialog-kicker').textContent=kicker;$('dialog-title').textContent=title;$('dialog-description').textContent=description;$('dialog-content').replaceChildren();$('dialog-actions').replaceChildren();$('overlay').hidden=false;$('overlay').querySelector('.dialog').scrollTop=0;}
function action(label,handler,primary=false){const b=document.createElement('button');b.className=primary?'primary':'secondary';b.textContent=label;b.addEventListener('click',()=>{if(graphicsRecovery!=='ready')return;audioUnlock();audio.play('ui');handler();});$('dialog-actions').appendChild(b);return b;}
function focusDialog(){
  requestAnimationFrame(()=>{
    if(graphicsRecovery==='ready'&&!$('overlay').hidden)($('dialog-actions').querySelector('button')||$('dialog-content').querySelector('button'))?.focus();
  });
}
function buildMissionMenu(){
  $('mission-list').innerHTML=MISSIONS.map((mission,index)=>`<button data-mission="${index}" class="mission-card${index===0?' selected':''}" aria-pressed="${index===0}"><span class="mission-number">${String(index+1).padStart(2,'0')}</span><span class="mission-copy"><small>${weatherName(mission.weather)?`${weatherName(mission.weather)} / `:''}${mission.sites.length} RESCUES</small><b>${mission.name}</b></span><i class="mission-state">${index===0?'READY ↗':'PREVIEW ◇'}</i></button>`).join('');
  $('campaign-summary').innerHTML=`${MISSIONS.length} MAPS<span class="note-divider">/</span>${CAMPAIGN_RESCUES} LIVES TO SAVE<span class="note-divider">/</span>${Object.keys(AIRCRAFT).length} WAYS TO FLY`;
  setText('campaign-map-count',`${MISSIONS.length} MAPS · ${CAMPAIGN_RESCUES} RESCUES`);
}
function syncMenu(){
  const saved=campaign(),mission=MISSIONS[selectedMission],locked=selectedMission>saved.unlocked,resumeStage=resumeStageFor(saved);
  document.querySelectorAll('[data-pilot]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pilot===pilot)));
  document.querySelectorAll('[data-difficulty]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.difficulty===difficulty)));
  document.querySelectorAll('[data-aircraft]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.aircraft===aircraft)));
  document.querySelectorAll('[data-mission]').forEach(b=>{
    const i=Number(b.dataset.mission),isLocked=i>saved.unlocked,m=MISSIONS[i],record=saved.records[i];
    b.disabled=false;b.classList.toggle('locked',isLocked);b.classList.toggle('selected',i===selectedMission);b.setAttribute('aria-pressed',String(i===selectedMission));
    b.setAttribute('aria-label','Level '+(i+1)+': '+m.name+'. '+m.sites.length+' rescues. Boss: '+missionBoss(m)+'. '+(isLocked?'Preview only; complete the previous level to unlock.':record?'Completed; ready to replay.':'Ready to fly.'));
    b.querySelector('.mission-state').textContent=isLocked?'PREVIEW ◇':record?'★'.repeat(record.medal||1)+'  ↗':'READY ↗';
  });
  const continuing=saved.started&&saved.inProgress&&selectedMission===resumeStage;
  $('launch').disabled=locked;
  $('launch-title').textContent=locked?'CLEAR LEVEL '+selectedMission+' FIRST':(continuing?'CONTINUE LEVEL ':saved.records[selectedMission]?'REPLAY LEVEL ':'FLY LEVEL ')+(selectedMission+1);
  $('launch-kicker').textContent=locked?'MAP PREVIEW / KEEP YOUR CAMPAIGN GOING':AIRCRAFT[aircraft].name.toUpperCase()+' / '+DIFFICULTIES[difficulty].name.toUpperCase();
  const next=$('campaign-continue');next.hidden=!saved.started||selectedMission===resumeStage;
  $('continue-kicker').textContent=saved.inProgress?'CONTINUE YOUR CAMPAIGN':'RETURN TO YOUR LATEST MAP';
  $('continue-title').textContent='Level '+(resumeStage+1)+' · '+MISSIONS[resumeStage].name;
  next.title='Restart this level with saved upgrades. Completed maps stay cleared.';
  $('selected-map-title').textContent=mission.name;
  $('selected-map-detail').textContent=mission.terrain+' · '+mission.sites.length+' RESCUES · '+mission.threat+' THREAT';
  $('selected-map-warning').textContent='WATCH FOR '+fieldGuide(mission).label;
  $('selected-map-boss').textContent='FINAL RESCUE / DEFEAT '+missionBoss(mission).toUpperCase();
  const record=saved.records[selectedMission];
  $('selected-map-record').textContent=record?'YOUR RECORD · '+'★'.repeat(record.medal)+' · '+scoreText(record.score)+(record.bestTime?' · '+formatTime(record.bestTime):''):'GOLD WINGS · UNDER 3:10 · LESS THAN 45 DAMAGE';
  const records=Object.values(saved.records),wings=records.reduce((total,r)=>total+r.medal,0);
  $('campaign-map-count').textContent=records.length+' / '+MISSIONS.length+' CLEARED · '+wings+' / '+(MISSIONS.length*3)+' WINGS';
  $('craft-model').textContent=AIRCRAFT[aircraft].model;$('craft-type').textContent=AIRCRAFT[aircraft].tag;
  $('best-flight').textContent='BEST '+scoreText(progress.best);$('craft-callsign').textContent=PILOTS[pilot].callsign;
  syncControlHints();updateSoundButtons();syncStorageNote();
}
function resumeAudio(){recoveryAudioHold=false;audio.setPaused(false);}
function beginFlying(){
  if(graphicsRecovery!=='ready'||game?.state!=='briefing')return;
  closeDialog();screen='playing';game.start();input.reset();input.setEnabled(true);accumulator=0;lastFrame=performance.now();$('game-canvas').focus({preventScroll:true});document.body.classList.add('playing');resumeAudio();audio.setWeather(game.mission.weather,true);audio.play('boost');
  const hint=`${missionBoss(game.mission).toUpperCase()} GUARDS THE FINAL RESCUE`;
  toast(`LEVEL ${game.stage+1} · ${game.mission.name.toUpperCase()} — ${hint}`,4800);
}
function enterMission(next,autoStart=false){
  if(graphicsRecovery!=='ready')return;
  transition=null;game=next;selectedMission=next.stage;
  markMissionStarted(progress,next.aircraft,next.difficulty,next.stage);persist();
  entrySnapshot={score:next.score,totalRescued:next.totalRescued,totalKills:next.totalKills,perfectRescues:next.perfectRescues||0};
  screen='briefing';$('menu').hidden=true;$('hud').hidden=false;view.setGame(game);audio.setAircraft(game.aircraft);resumeAudio();audio.setWeather(game.mission.weather,false);audio.setIntensity(.15);audio.setRotor({speed:.3,active:true,boost:false});
  document.body.classList.toggle('airplane-mode',game.aircraft==='airplane');syncControlHints();
  const m=game.mission,plane=game.aircraft==='airplane',guide=fieldGuide(m),record=campaign().records[m.index];
  if(autoStart){beginFlying();updateHUD();return;}
  dialog('LEVEL '+String(m.index+1).padStart(2,'0')+' OF '+MISSIONS.length+' / '+AIRCRAFT[game.aircraft].name.toUpperCase()+' / '+DIFFICULTIES[game.difficulty].name.toUpperCase(),m.name,m.description);
  $('dialog-content').innerHTML='<div class="briefing-grid"><div><strong>01</strong><span>'+(plane?'Keep flying. Bank into green rings, including the ones on moving vehicles.':'Fly above green rescue rings. Let go to match a moving vehicle and winch.')+'</span><small>'+pairedHint(plane?'A / D BANK · W / S THROTTLE':'WASD FLY · RELEASE TO WINCH',plane?'LEFT STICK BANKS + CHANGES SPEED':'LEFT STICK FLIES · LET GO TO WINCH')+'</small></div><div class="boss-brief"><strong>02</strong><span>Defeat '+missionBoss(m)+' to unlock the last survivor.</span><small>EVERY MAP HAS A REQUIRED BOSS</small></div><div><strong>03</strong><span>Pick up the final survivor to finish. Secure all '+game.totalRescues+' here.</span><small>'+(m.index<MISSIONS.length-1?'NEXT LEVEL STARTS AUTOMATICALLY':'FINAL MAP · COMPLETE THE CAMPAIGN')+'</small></div></div><div class="briefing-intel"><span>WATCH THE MAP</span><strong>'+guide.label+'</strong><p>'+guide.hint+'</p></div><p class="caption-note">'+pairedHint((plane?'Cannons face forward.':'Point and hold click to fire.')+' Space assists your aim. E fires a rocket; Q shields you.','Hold FIRE for assisted aim. Tap ROCKET for a guided shot; tap SHIELD for protection.')+' The blue base repairs and reloads.</p><div class="flight-record"><span>'+(record?'YOUR PERSONAL BEST':'EARN YOUR GOLD WINGS')+'</span><strong>'+(record?'★'.repeat(record.medal)+' · '+scoreText(record.score)+(record.bestTime?' · '+formatTime(record.bestTime):''):'Finish under 3:10. Take less than 45 damage.')+'</strong><small>Completed maps and upgrades are saved. A continued mission starts fresh.</small></div>';
  action('LET’S FLY ↗',beginFlying,true);action('BACK TO HANGAR',goMenu);focusDialog();updateHUD();
}
function startMission(){if(graphicsRecovery!=='ready'||selectedMission>campaign().unlocked)return;audioUnlock();enterMission(new FlightGame({pilot,difficulty,aircraft,stage:selectedMission,upgrades:loadoutForStage(campaign(),selectedMission)}));}
function goMenu(){transition=null;saveScore();clearInputs();screen='menu';game=null;selectedMission=resumeStageFor(campaign());closeDialog();$('hud').hidden=true;$('menu').hidden=false;view.setMenu(pilot,selectedMission,aircraft);audio.setAircraft(aircraft);resumeAudio();audio.setWeather(null,false);audio.setRotor({active:false,speed:0,boost:false});audio.setIntensity(.05);syncMenu();$('launch').focus({preventScroll:true});}
function resume(){if(graphicsRecovery!=='ready'||!game||game.state!=='paused')return;closeDialog();screen='playing';game.resume();input.reset();input.setEnabled(true);audioUnlock();resumeAudio();audio.setWeather(game.mission.weather,true);document.body.classList.add('playing');$('game-canvas').focus({preventScroll:true});}
function pause(){if(!game||game.state!=='playing')return;game.pause();screen='paused';audio.setPaused(true);showPause();}
function showPause(){
  dialog('FLIGHT ON HOLD','Take a breath.',`${PILOTS[game.pilot].name}, your aircraft is holding position. The city can wait a moment.`);
  $('dialog-content').innerHTML=`<div class="debrief"><div><strong>${scoreText(game.score)}</strong><span>SCORE</span></div><div><strong>${game.rescuedCount} / ${game.totalRescues}</strong><span>RESCUED</span></div><div><strong>${formatTime(game.time)}</strong><span>FLIGHT TIME</span></div><div><strong>${game.lives}</strong><span>AIRCRAFT</span></div></div>`;
  action('BACK TO THE SKY ↗',resume,true);action('FLIGHT SCHOOL',()=>showManual(true));action('SETTINGS',()=>showSettings(true));action('HANGAR',confirmMenu);focusDialog();
}
function confirmMenu(){dialog('RETURN TO HANGAR','End this flight?','Completed districts and your best score stay saved. Your current district will restart on your next flight.');action('KEEP FLYING',resume,true);action('RETURN TO HANGAR',goMenu);focusDialog();}
function showManual(paused=false){
  const plane=(paused?game.aircraft:aircraft)==='airplane';
  screen=paused?'manual':'manual-menu';
  dialog('A LITTLE COURAGE. A WHOLE SKY.','Flight school',plane?'Your airplane keeps moving. Bank through green skyhook rings, even on moving boats, trains, and convoys.':'Fly above a green rescue ring and let go of movement. Match the moving deck and lower the winch.');
  const keyboard=plane?[['A / D · ← / →','Bank left or right'],['W / S · ↑ / ↓','Speed up or slow down'],['MOUSE + CLICK','Fire in the forward arc'],['SPACE','Assisted fire at a drone ahead']]:[['WASD / ARROWS','Fly in any direction'],['RELEASE MOVEMENT','Match the rescue and lower the winch'],['MOUSE + CLICK','Aim and hold to fire'],['SPACE','Assisted fire at a nearby drone']];
  keyboard.push(['E / RIGHT CLICK','Launch a guided rocket'],['SHIFT','Boost — recharges when released'],['Q','Shield for 3 seconds'],['ESC / P','Pause the flight'],['M','Toggle sound']);
  const touch=plane?[['LEFT / RIGHT','Bank with the left stick'],['UP / DOWN','Change speed with the left stick']]:[['LEFT STICK','Fly in any direction'],['LET GO','Match a rescue and lower the winch']];
  touch.push(['HOLD FIRE',plane?'Assisted shots in front of your plane':'Assisted shots toward nearby drones'],['TAP ROCKET','Launch a guided rocket'],['HOLD BOOST','Speed up — recharges when released'],['TAP SHIELD','3 seconds of protection'],['Ⅱ BUTTON','Pause and open settings']);
  const rows=items=>items.map(([key,label])=>'<div><kbd>'+key+'</kbd><span>'+label+'</span></div>').join('');
  $('dialog-content').innerHTML='<div class="manual-grid keyboard-specific">'+rows(keyboard)+'</div><div class="manual-grid touch-specific">'+rows(touch)+'</div><p class="perfect-tip"><strong>✦ PERFECT RESCUE · +250</strong><span>'+(plane?'Avoid hits and fly through the center of a moving skyhook ring.':'Stay centered above a moving deck. Finish the winch without taking a hit.')+'</span></p><section class="patrol-school" aria-label="Enemy patrol guide"><h3>Know your patrols</h3><div class="patrol-guide"><article data-role="chaser"><span>KEEP MOVING</span><strong>Chaser</strong><p>Fast and close. Turn to face it as you fly.</p></article><article data-role="escort"><span>FLY AROUND IT</span><strong>Shield escort</strong><p>Blue front shield? Attack its side or its recharge gap.</p></article><article data-role="bomber"><span>LEAVE THE RING</span><strong>Bomber</strong><p>An orange ring marks the blast. Fly out before it lands.</p></article></div></section><section class="boss-school"><span>THE LAST RESCUE</span><strong>Boss first. Then bring them home.</strong><p>Every map has a named gunship. The final survivor stays locked until it is defeated. Follow the boss marker, dodge its announced volleys, and use rockets. When the ring turns green, '+(plane?'fly through it':'return and lower the winch')+' to finish.</p></section><div class="flight-record"><span>CHASE YOUR PERSONAL BEST</span><strong>Gold: under 3:10 and less than 45 damage.</strong><small>Silver: less than 160 damage. Every completed rescue mission earns wings. Your best time, score, and medal stay on the map card.</small></div><p class="manual-note"><strong>'+MISSIONS.length+' maps. '+CAMPAIGN_RESCUES+' people to save.</strong> Snow, rain, fire and ash make each route different. Leave marked hazard rings before the warning ends. Boss defeated + everyone rescued = level complete.<br><br>Choose an upgrade between levels. After level '+MISSIONS.length+', the campaign ends until you choose to replay. '+(plane?'Fly over the blue base to repair and reload.':'Hover above the blue H to repair and reload.')+'<br><br>Continue returns you to your current level with saved upgrades. It starts that mission fresh. Back up or restore progress in Settings.</p>';
  action(paused?'BACK TO FLIGHT':'READY FOR TAKEOFF',()=>{if(paused)resume();else{screen='menu';closeDialog();$('launch').focus();}},true);focusDialog();
}
function showSettings(paused=false){
  screen=paused?'settings':'settings-menu';
  dialog('YOUR FLIGHT DECK','Make it your own.','Tune the flight, keep your progress, and make the controls comfortable.');
  const checked=value=>value?'checked':'',selected=value=>settings.quality===value?'selected':'';
  $('dialog-content').innerHTML='<label class="setting-row"><span>Sound effects<small>Engines, weather, rescue signals and warnings</small></span><input id="setting-sound" type="checkbox" '+checked(!settings.muted)+'></label><label class="setting-row"><span>Original soundtrack<small>A quiet synth score that builds with the action</small></span><input id="setting-music" type="checkbox" '+checked(settings.music)+'></label><label class="setting-row"><span>Visual quality<small>Auto keeps phones light and adapts if flight slows down</small></span><select id="setting-quality"><option value="auto" '+selected('auto')+'>Auto</option><option value="high" '+selected('high')+'>High</option><option value="low" '+selected('low')+'>Performance</option></select></label><label class="setting-row"><span>Flight guidance<small>Helpful cues for controls, repairs and the last rescue</small></span><input id="setting-coach" type="checkbox" '+checked(settings.coach)+'></label><label class="setting-row"><span>Reduce motion<small>Steady camera and quieter flight effects</small></span><input id="setting-motion" type="checkbox" '+checked(settings.reduceMotion)+'></label><section class="save-tools"><span class="field-label">YOUR CAMPAIGN</span><p>Keep a copy of all aircraft, difficulty, upgrade and medal progress.</p><div><button id="save-backup" class="secondary">BACK UP PROGRESS ↓</button><button id="load-backup" class="secondary" '+(paused?'disabled':'')+'>RESTORE A BACKUP ↑</button><input id="restore-file" type="file" accept=".json,application/json" hidden></div><small id="backup-status" role="status">'+(saveStatus==='unavailable'?'Browser saving is unavailable. Download a backup before leaving.':paused?'Return to the hangar to restore a backup.':'Progress is saved on this browser. A downloaded backup can move it to another one.')+'</small></section><p class="caption-note">Headphones bring out the engines and weather. If sound is silent, check the device volume and the game sound button.</p>';
  $('setting-sound').onchange=e=>{settings.muted=!e.target.checked;audioUnlock();audio.setMuted(settings.muted);updateSoundButtons();persist();};
  $('setting-music').onchange=e=>{settings.music=e.target.checked;audioUnlock();audio.setMusicEnabled(settings.music);persist();};
  $('setting-quality').onchange=e=>{chooseQuality(e.target.value);persist();};
  $('setting-motion').onchange=e=>{settings.reduceMotion=e.target.checked;persist();};
  $('setting-coach').onchange=e=>{settings.coach=e.target.checked;persist();};
  $('save-backup').onclick=exportProgress;
  $('load-backup').onclick=()=>{if(!paused)$('restore-file').click();};
  $('restore-file').onchange=e=>importProgress(e.target.files?.[0]);
  action(paused?'BACK TO FLIGHT':'BACK TO HANGAR',()=>{if(paused)resume();else{screen='menu';closeDialog();$('launch').focus();}},true);focusDialog();
}
function missionComplete(){
  if(!game||handledResults.has(game))return;handledResults.add(game);
  const stats=game.stats,previousRecord=campaign().records[game.stage];
  const recordMessage=!previousRecord?'FIRST CLEAR':!previousRecord.bestTime?'FLIGHT TIME RECORDED':stats.time<previousRecord.bestTime?'NEW PERSONAL BEST · '+formatTime(stats.time):'';
  recordMission(progress,game);persist();audio.setIntensity(.1);audio.setRotor({active:false,speed:0,boost:false});audio.setWeather(null,false);audio.play('win');clearInputs();screen='complete';
  if(game.state==='victory'||game.stage===MISSIONS.length-1){showVictory(recordMessage);return;}
  const available=UPGRADES.filter(u=>game.upgrades[u.id]<u.max),nextMap=MISSIONS[game.stage+1];
  const upgradeChoices=available.length?`<div class="upgrade-grid">${available.map((u,i)=>`<button class="upgrade-card" data-upgrade="${u.id}" aria-pressed="${i===0}"><span>FREE UPGRADE / ${i===0?'RECOMMENDED':'YOUR CHOICE'}</span><i>${i===0?'✓':'+'}</i><strong>${u.name}</strong><small>${u.description}</small></button>`).join('')}</div>`:'<div class="loadout-complete"><strong>FULLY UPGRADED · READY TO FLY</strong><p>All four systems are at maximum. Your aircraft is repaired, rearmed, and ready for the next map.</p></div>';
  transition={source:game,upgrade:available[0]?.id,remaining:7000,deadline:performance.now()+7000,held:false};
  prepareNextFlight(transition.upgrade);
  dialog(`LEVEL ${game.stage+1} COMPLETE / BOSS DOWN + CREW SAFE`,`${game.mission.name}. Clear.`,`${PILOTS[game.pilot].name}, ${missionBoss(game.mission)} is down and all ${game.totalRescues} survivors are safe. Your aircraft is ready for level ${game.stage+2}. ${available.length?`Choose a free upgrade; ${available[0].name.toLowerCase()} is selected.`:'Your loadout is fully upgraded.'}`);
  $('dialog-content').innerHTML=`<div class="medals">${'★'.repeat(stats.medal)}${'☆'.repeat(3-stats.medal)}<small>${stats.medal===3?'GOLD WINGS':stats.medal===2?'SILVER WINGS':'MISSION COMPLETE'}</small></div><div class="debrief"><div><strong>${scoreText(stats.score)}</strong><span>SCORE</span></div><div><strong>${game.totalRescues} / ${game.totalRescues}</strong><span>HOME SAFE</span></div><div><strong>${formatTime(stats.time)}</strong><span>FLIGHT TIME</span></div><div><strong>${stats.kills}</strong><span>DRONES DOWN</span></div></div><div class="next-flight"><div><span>AUTO TAKEOFF / LEVEL ${game.stage+2}</span><strong>${nextMap.name}</strong><small>${nextMap.sites.length} survivors · ${nextMap.terrain.toLowerCase()} · tougher patrols</small></div><div class="takeoff-clock"><b id="next-countdown" aria-live="off">7</b><small>SECONDS</small></div></div>${upgradeChoices}`;
  $('dialog-content').querySelector('.medals small').textContent+=perfectResult(stats.perfectRescues);
  if(recordMessage)$('dialog-content').querySelector('.medals small').textContent+=' · '+recordMessage;
  document.querySelectorAll('[data-upgrade]').forEach(b=>b.addEventListener('click',()=>{if(!prepareNextFlight(b.dataset.upgrade))return;document.querySelectorAll('[data-upgrade]').forEach(card=>{const chosen=card===b;card.setAttribute('aria-pressed',String(chosen));card.querySelector('i').textContent=chosen?'✓':'+';});audio.play('ui');}));
  action(`FLY LEVEL ${game.stage+2} NOW ↗`,beginNextMission,true);
  const hold=action('HOLD HERE',()=>{if(!transition)return;transition.held=!transition.held;if(transition.held){if(transition.deadline!==null)transition.remaining=Math.max(0,transition.deadline-performance.now());transition.deadline=null;hold.textContent='RESUME COUNTDOWN';}else{transition.deadline=performance.now()+transition.remaining;transition.suspended=false;hold.textContent='HOLD HERE';}});hold.id='hold-countdown';
  action('HANGAR',goMenu);focusDialog();updateHUD();
}
function prepareNextFlight(upgrade){
  if(!transition)return false;
  const next=transition.source.nextMission(upgrade);if(!next)return false;
  transition.upgrade=upgrade;transition.next=next;
  campaignFor(progress,next.aircraft,next.difficulty).loadouts[next.stage]={...next.upgrades};persist();return true;
}
function beginNextMission(){
  if(graphicsRecovery!=='ready'||!transition||game!==transition.source)return;
  const next=transition.next;if(!next)return;
  selectedMission=next.stage;persist();audio.play('levelUp');enterMission(next,true);
}
function updateTransition(now){
  if(!transition||screen!=='complete')return;
  const remaining=transition.deadline===null?transition.remaining:Math.max(0,transition.deadline-now);
  const count=$('next-countdown');if(count){count.textContent=transition.held?'Ⅱ':String(Math.ceil(remaining/1000));count.title=transition.held?'Countdown paused':'Next level starts automatically';}
  if(!transition.held&&transition.deadline!==null&&remaining<=0)beginNextMission();
}
function showVictory(recordMessage=''){
  transition=null;screen='victory';audio.setWeather(null,false);dialog(`CAMPAIGN COMPLETE / ALL ${MISSIONS.length} LEVELS`,'Everyone. Home safe.',`${PILOTS[game.pilot].name}, ${missionBoss(game.mission)} is down. Your ${AIRCRAFT[game.aircraft].name.toLowerCase()} campaign on ${DIFFICULTIES[game.difficulty].name} is complete.`);
  $('dialog-content').innerHTML=`<div class="campaign-finish"><span class="finish-mark" aria-hidden="true">✦</span><div><span>THE COMPLETE CAMPAIGN</span><strong>${CAMPAIGN_RESCUES}<small> / ${CAMPAIGN_RESCUES} HOME SAFE</small></strong><p>${MISSIONS.length} maps cleared · every boss defeated</p></div></div><div class="medals">★ ★ ★<small>${PILOTS[game.pilot].callsign} / MISSION ACCOMPLISHED</small></div><div class="debrief"><div><strong>${scoreText(game.score)}</strong><span>RUN SCORE</span></div><div><strong>${game.totalRescued}</strong><span>RESCUED THIS RUN</span></div><div><strong>${game.totalKills}</strong><span>DRONES THIS RUN</span></div><div><strong>${game.totalRescues} / ${game.totalRescues}</strong><span>FINAL MAP RESCUES</span></div></div><p class="manual-note">Your campaign is saved. All ${MISSIONS.length} maps remain open in this aircraft and difficulty. Return to the hangar, revisit a favorite, or replay from level one whenever you are ready.<br><br>For Niko & Kyrie. Keep a little courage in the cockpit.</p>`;
  if(recordMessage)$('dialog-content').querySelector('.medals small').textContent+=' · '+recordMessage;
  if(game.perfectRescues)$('dialog-content').querySelector('.medals small').textContent+=` · ${game.perfectRescues} PERFECT RESCUES THIS RUN`;
  action('BACK TO HANGAR ↗',goMenu,true);action('REPLAY FROM LEVEL 1',()=>{selectedMission=0;startMission();});focusDialog();
}
function showDefeat(){
  if(screen==='defeat')return;
  saveScore();clearInputs();screen='defeat';audio.play('lose');audio.setRotor({active:false,speed:0,boost:false});audio.setWeather(null,false);dialog('FLIGHT ENDED','One more try?','The rescue crew has your back. Restart this district with your upgrades, a fresh aircraft, and everything you learned.');
  $('dialog-content').innerHTML=`<div class="debrief"><div><strong>${scoreText(game.score)}</strong><span>SCORE</span></div><div><strong>${game.rescuedCount} / ${game.totalRescues}</strong><span>RESCUED</span></div><div><strong>${formatTime(game.time)}</strong><span>FLIGHT TIME</span></div><div><strong>${game.kills}</strong><span>DRONES DOWN</span></div></div>`;
  action('TRY AGAIN ↗',()=>{enterMission(new FlightGame({pilot:game.pilot,difficulty:game.difficulty,aircraft:game.aircraft,stage:game.stage,upgrades:{...game.upgrades},...entrySnapshot}));},true);action('HANGAR',goMenu);focusDialog();
}
function updateWarningHUD(){
  let warning=game?.state==='playing'?game.activeWarning:null;
  if(game?.state==='playing'){
    const bomb=game.hazards.filter(h=>h.kind==='bomb'&&!h.hit&&h.age<h.delay&&dist(game.player,h)<h.r+35).sort((a,b)=>(a.delay-a.age)-(b.delay-b.age))[0];
    if(bomb&&(!warning||(warning.phase!=='active'&&bomb.delay-bomb.age<warning.remaining)))warning={kind:'bomb',phase:'warning',remaining:bomb.delay-bomb.age,text:'BOMBER RUN · LEAVE THE ORANGE CIRCLE'};
  }
  const visible=!!warning?.text;
  $('flight-warning').hidden=!visible;$('hud').classList.toggle('has-flight-warning',visible);
  if(!visible)return;
  $('flight-warning').dataset.kind=warning.kind||'danger';
  $('flight-warning').dataset.effect=warning.effect||'';
  $('flight-warning').dataset.phase=warning.phase||'warning';
  setText('warning-label',warning.effect==='snow'?'BLIZZARD GUST':WARNING_LABELS[warning.kind]||'FLIGHT WARNING');
  const divider=WARNING_LABELS[warning.kind]?warning.text.indexOf(' · '):-1;
  setText('warning-text',divider>=0?warning.text.slice(divider+3):warning.text);
  const active=warning.phase==='active',timed=Number.isFinite(warning.remaining);$('warning-time').hidden=!active&&!timed;
  if(active||timed)setText('warning-time',active||warning.remaining<=0?'NOW':`${Math.ceil(warning.remaining)}s`);
}
function updateHUD(){if(!game)return;const p=game.player,target=game.target,boss=game.boss;
  const plane=game.aircraft==='airplane',finished=game.rescuedCount===game.totalRescues,remaining=game.totalRescues-game.rescuedCount,locked=!!game.finalRescueLocked,bossName=game.bossName||missionBoss(game.mission);
  const moving=platformName(target),objective=plane?(moving?`Fly through the ${moving} skyhook`:'Fly through the green ring'):(moving?`Match the ${moving} rescue`:'Hover over a green beacon');
  $('hud-model').textContent=AIRCRAFT[game.aircraft].model.replace('–',' / ');$('hud-callsign').textContent=`${PILOTS[game.pilot].callsign} / ${plane?'PLANE':'HELO'}`;$('district-label').textContent=`LEVEL ${game.stage+1} / ${game.mission.name.toUpperCase()}`;
  const bossCountdown=Math.max(0,Math.ceil(game.bossWarning||0));
  const missionObjective=finished?'Everyone secured · level complete!':locked?(boss?`FINAL RESCUE LOCKED · Defeat ${bossName} · ${Math.round(dist(p,boss))} m`:`FINAL RESCUE LOCKED · ${bossName} inbound${bossCountdown?` ${bossCountdown}s`:''}`):`${remaining===1?(game.mission.boss&&game.bossDefeated?'FINAL RESCUE UNLOCKED':'LAST SURVIVOR'):`${remaining} survivors left`} · ${objective} · ${Math.round(dist(p,target))} m`;
  setText('objective',missionObjective);$('objective').classList.toggle('rescue-locked',locked);
  $('score').textContent=scoreText(game.score);$('crew-count').textContent=`${game.rescuedCount} / ${game.totalRescues}`;$('flight-timer').textContent=formatTime(game.time);$('aircraft-status').textContent=plane?`AIRPLANE · ${Math.round(Math.hypot(p.vx,p.vz)*3.6)} KM/H`:'HELICOPTER · HOVER RESCUE';$('health').textContent=String(Math.ceil(p.hp/p.maxHp*100));$('hull-fill').style.width=`${p.hp/p.maxHp*100}%`;$('hull-fill').style.background=p.hp<p.maxHp*.3?'#ff885f':'#aff0cc';$('boost-fill').style.width=`${p.energy}%`;$('lives').textContent='◆ '.repeat(game.lives).trim();$('rockets').textContent=String(p.rockets).padStart(2,'0');$('shield-status').textContent=p.shield>0?'ACTIVE':p.shieldCd>0?`${Math.ceil(p.shieldCd)}s`:'READY';$('shield-status').style.color=p.shieldCd>0&&p.shield<=0?'#88a5b8':'#aff0cc';
  const perfect=Number.isFinite(game.perfectRescues)?game.perfectRescues:0;$('perfect-count').hidden=perfect<=0;setText('perfect-value',String(perfect));
  updateWarningHUD();
  const bossVisible=!!boss||bossCountdown>0;$('boss-hud').hidden=!bossVisible;$('hud').classList.toggle('has-boss',bossVisible);
  if(bossVisible){
    $('boss-hud').dataset.state=boss?'active':'inbound';setText('boss-name',bossName.toUpperCase());setText('boss-instruction',locked?'FINAL RESCUE LOCKED':'DEFEAT TO UNLOCK THE LAST RESCUE');
    setText('boss-phase',boss?`PHASE 0${boss.phase+1}`:`INBOUND · ${bossCountdown}s`);$('boss-meter').hidden=!boss;
    if(boss)$('boss-fill').style.width=`${clamp(boss.hp/boss.maxHp,0,1)*100}%`;
  }
  const rescue=game.hoverTarget,nearBase=dist(p,game.mission.base)<(plane?12:9);let value=0,label='';
  const lockedNearby=locked&&game.rescues.some(r=>game.isRescueLocked(r)&&dist(p,r)<game.rescueRadius+5);
  if(lockedNearby){label=`RESCUE LOCKED · DEFEAT ${bossName.toUpperCase()}`;}
  else if(rescue){
    const carrier=platformName(rescue),relativeSpeed=Math.hypot(p.vx-(rescue.vx||0),p.vz-(rescue.vz||0));
    value=rescue.progress;label=carrier?(relativeSpeed>=8?`LET GO · MATCH THE ${carrier.toUpperCase()}`:`${carrier.toUpperCase()} RESCUE · WINCH LOWERING`):(relativeSpeed>=8?'RELEASE MOVEMENT TO HOVER':'HOLD STEADY · WINCH LOWERING');
  }
  else if(nearBase&&game.cargo&&!plane){value=game.baseProgress;label='OPTIONAL BASE STOP · CREW DISEMBARKING';}
  else if(nearBase&&game.time>5){value=p.hp/p.maxHp;label=plane?'SUPPLY PASS · REPAIRING + REARMING':'HOME BASE · REPAIRING + REARMING';}
  $('rescue-progress').hidden=!label;$('rescue-progress').classList.toggle('rescue-locked',!!lockedNearby);$('winch-meter').hidden=!!lockedNearby;if(label){$('winch-text').textContent=label;$('rescue-progress').querySelector('i').style.width=`${value*100}%`;$('winch-meter').setAttribute('aria-valuenow',String(Math.round(value*100)));}
  const guide=flightGuide(game,{touch:touchMode(),enabled:settings.coach,warning:!$('flight-warning').hidden||!!label});
  $('flight-objective').hidden=!guide;
  if(guide){$('flight-objective').dataset.kind=guide.kind;setGuideIcon(guide.kind);setText('guide-title',guide.title);setText('guide-text',guide.text);}
  $('touch-rocket').dataset.ready=String(p.rockets>0);
  $('touch-shield').dataset.ready=String(p.shieldCd<=0||p.shield>0);
  $('touch-shield').textContent=p.shield>0?'ACTIVE':p.shieldCd>0?Math.ceil(p.shieldCd)+'s':'SHIELD';
  $('touch-shield').setAttribute('aria-label',p.shield>0?'Shield active':p.shieldCd>0?'Shield recharges in '+Math.ceil(p.shieldCd)+' seconds':'Activate shield');
  $('touch-boost').style.setProperty('--boost-charge',clamp(p.energy,0,100)+'%');
  $('combo').hidden=game.combo<3;if(game.combo>=3)$('combo').innerHTML=`×${Math.min(4,1+Math.floor(game.combo/3))} <span>STREAK</span>`;
}
function handleEvents(){for(const e of game.drainEvents()){
  view.event(e);
  if(e.type==='rescue')audio.play(e.perfect?'perfectRescue':'rescue');
  else if(['fire','rocket','explosion','hit','delivery','shield','pickup'].includes(e.type))audio.play(e.type);
  const hazardWarning=e.type==='mapWarning'||e.type==='bombWarning';
  if(hazardWarning)audio.play('hazardWarning');
  if(e.type==='shieldBlock')audio.play('shieldBlock');
  if(e.type==='mapActive'&&e.kind==='storm'&&e.effect!=='snow')audio.play('thunder');
  if(e.type==='rescue'&&e.perfect){
    const carrier=PLATFORM_NAMES[e.platform];toast(`PERFECT ${carrier?`${carrier.toUpperCase()} `:''}RESCUE · +250 BONUS`,3800,'perfect');
  }else if(e.type==='bossIncoming'){
    toast(`${(e.bossName||game.bossName||missionBoss(game.mission)).toUpperCase()} INBOUND · DEFEAT TO UNLOCK THE FINAL RESCUE`,5000,'boss');
  }else if(e.type==='bossSpawn'){
    toast(`${(e.bossName||game.bossName||missionBoss(game.mission)).toUpperCase()} HAS ARRIVED · FOLLOW THE BOSS MARKER`,3500,'boss');
  }else if(e.type==='bossDown'){
    toast(`${(e.bossName||game.bossName||missionBoss(game.mission)).toUpperCase()} DOWN · ${e.unlocked?'FINAL RESCUE UNLOCKED. GO BRING THEM HOME!':'KEEP RESCUING. THE LAST PICKUP IS CLEAR.'}`,4500,'perfect');
  }else if(e.text&&!hazardWarning&&e.type!=='mapActive')toast(e.text,e.type==='bossIncoming'?5000:3500);
  if(e.type==='bossIncoming'||e.type==='bossTell')audio.play('warning');if(e.type==='bossDown')audio.play('win');if(e.type==='complete')missionComplete();if(e.type==='lose')showDefeat();
}}
function frame(now){
  requestAnimationFrame(frame);if(graphicsRecovery!=='ready')return;const frameStarted=performance.now(),rawFrameMs=now-lastFrame;const dt=Math.min(rawFrameMs/1000||.016,.06);lastFrame=now;if(document.hidden)return;
  if(game?.state==='playing'){
    accumulator=Math.min(accumulator+dt,.12);const aim=view.aimAt(input.mouse.x,input.mouse.y),controls=accumulator>=1/60?input.sample(aim):{};
    while(accumulator>=1/60&&game.state==='playing'){game.tick(1/60,controls);accumulator-=1/60;}handleEvents();
    const threat=game.boss?1:game.enemies.filter(e=>dist(e,game.player)<48).length*.14;
    audio.setIntensity(clamp(threat+.15,0,1));audio.setRotor({speed:Math.min(1,Math.hypot(game.player.vx,game.player.vz)/game.speed),boost:game.player.boosting,active:game.state==='playing'});
  }else{accumulator=0;if(screen==='menu')audio.setRotor({active:false,speed:0,boost:false});}
  // Terminal screens follow simulation state as well as events: a drained event can never hide the result.
  if(game&&['complete','victory'].includes(game.state)&&!handledResults.has(game))missionComplete();
  if(game?.state==='defeat'&&screen!=='defeat')showDefeat();
  updateTransition(now);
  audio.update(dt);view.update(dt,now/1000);
  const fallback=qualityController.observe(rawFrameMs,game?.state==='playing');if(fallback)view.setQuality(fallback);
  if(import.meta.env.DEV){$('game-canvas').dataset.renderMs=(performance.now()-frameStarted).toFixed(1);$('game-canvas').dataset.frameDt=dt.toFixed(3);$('game-canvas').dataset.renderer=view.compatibility?'software':'webgl';}uiClock+=dt;if(uiClock>.075){uiClock=0;updateHUD();}
  $('damage-vignette').style.opacity=game?.player.hitFlash>0?String(game.player.hitFlash*(settings.reduceMotion ? .35 : 1.4)):'0';if(toastUntil&&now>toastUntil){$('toast').classList.remove('visible');toastUntil=0;}
  if(input.mouse.active&&!input.coarse){
    $('crosshair').style.left=`${input.mouse.x}px`;$('crosshair').style.top=`${input.mouse.y}px`;
    let outside=false;if(game?.aircraft==='airplane'){const aim=view.aimAt(input.mouse.x,input.mouse.y);if(aim){const angle=Math.atan2(aim.x-game.player.x,-(aim.z-game.player.z))-game.player.angle;outside=Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))>.55;}}
    $('crosshair').classList.toggle('out-of-arc',outside);
  }
}
function installGraphicsRecovery(){
  const canvas=$('game-canvas'),recoveryDialog=$('fatal'),reload=$('fatal-reload');
  const controls=[canvas,$('menu'),$('hud'),$('overlay')];
  const activationKeys=['Enter','NumpadEnter','Space'];
  const heldKeys=new Set();
  function guardActivation(event){
    if(!activationKeys.includes(event.code))return;
    if(event.type==='keydown'&&!event.repeat){
      if(graphicsRecovery==='ready'||event.target===reload)heldKeys.delete(event.code);
      else heldKeys.add(event.code);
    }
    if(!heldKeys.has(event.code))return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if(event.type==='keyup')heldKeys.delete(event.code);
  }
  window.addEventListener('keydown',guardActivation,true);
  window.addEventListener('keyup',guardActivation,true);

  function failRecovery(error){
    graphicsRecovery='failed';
    $('fatal-message').textContent='Graphics could not recover. Reload to restart your saved mission.';
    console.error('Graphics recovery failed',error);
  }
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    graphicsRecovery='lost';
    recoveryAudioHold=true;
    for(const key of activationKeys)heldKeys.add(key);
    pause();clearInputs();audio.setPaused(true);suspendTransition();persist();
    if(transition){
      transition.held=true;
      $('hold-countdown').textContent='RESUME COUNTDOWN';
    }
    for(const control of controls)control.inert=true;
    $('fatal-title').textContent='Graphics paused.';
    $('fatal-message').textContent='Your flight is paused while graphics recover. If it does not return, reload to restart this mission. Completed maps and upgrades stay saved.';
    reload.textContent='Reload this mission';
    recoveryDialog.hidden=false;
    recoveryDialog.focus({preventScroll:true});
    try{
      if(!view.prepareGraphicsRecovery())throw new Error('Could not prepare the lost graphics context');
    }catch(error){failRecovery(error);}
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    if(graphicsRecovery!=='lost')return;
    graphicsRecovery='drawing';
    try{
      if(!view.restoreGraphics())throw new Error('The retained scene did not draw');
    }catch(error){failRecovery(error);return;}
    // A key held on the reload control must also be released before it can
    // activate whichever game action receives focus next.
    for(const key of activationKeys)heldKeys.add(key);
    graphicsRecovery='ready';
    lastFrame=performance.now();accumulator=0;
    for(const control of controls)control.inert=false;
    recoveryDialog.hidden=true;
    if(!$('overlay').hidden)focusDialog();
    else{
      const launch=$('launch');
      (launch.disabled?$('mission-list').querySelector('.selected'):launch)?.focus({preventScroll:true});
    }
  });
}
function init(){
  try{
    buildMissionMenu();selectedMission=resumeStageFor(campaign());
    audio=new AudioEngine();audio.setMuted(settings.muted);audio.setMusicEnabled(settings.music);
    view=new FlightView($('game-canvas'),settings);
    qualityController=new AdaptiveQuality(settings.quality,{touch:matchMedia('(pointer:coarse)').matches,compatibility:view.compatibility});
    view.setQuality(qualityController.level);
    input=new FlightInput($('game-canvas'),{
      onPause:()=>{
        if(graphicsRecovery!=='ready')return;
        if(game?.state==='playing')pause();
        else if(game?.state==='paused')resume();
        else if(transition)$('hold-countdown')?.click();
        else if(screen.endsWith('-menu')){screen='menu';closeDialog();}
      },
      onSound:toggleSound,onInteraction:audioUnlock,
      onModeChange:touch=>{
        if(graphicsRecovery!=='ready')return;
        syncControlHints();
        if(touch&&settings.quality==='auto'&&qualityController.level==='high'){
          qualityController.touch=true;view.setQuality(qualityController.reset('auto'));
        }
      }
    });
    document.querySelectorAll('[data-pilot]').forEach(b=>b.addEventListener('click',()=>{pilot=b.dataset.pilot;view.setPilot(pilot);persist();syncMenu();if(audioStarted)audio.play('ui');}));
    document.querySelectorAll('[data-aircraft]').forEach(b=>b.addEventListener('click',()=>{aircraft=b.dataset.aircraft;selectedMission=resumeStageFor(campaign());view.setMenu(pilot,selectedMission,aircraft);audio.setAircraft(aircraft);persist();syncMenu();if(audioStarted)audio.play('ui');}));
    document.querySelectorAll('[data-difficulty]').forEach(b=>b.addEventListener('click',()=>{difficulty=b.dataset.difficulty;selectedMission=resumeStageFor(campaign());view.setMenu(pilot,selectedMission,aircraft);persist();syncMenu();if(audioStarted)audio.play('ui');}));
    document.querySelectorAll('[data-mission]').forEach(b=>b.addEventListener('click',()=>{selectedMission=Number(b.dataset.mission);view.setMenu(pilot,selectedMission,aircraft);syncMenu();if(audioStarted)audio.play('ui');}));
    $('launch').onclick=startMission;
    $('campaign-continue').onclick=()=>{selectedMission=resumeStageFor(campaign());startMission();};
    $('manual').onclick=()=>showManual();$('settings').onclick=()=>showSettings();$('pause').onclick=pause;
    $('menu-sound').onclick=toggleSound;$('game-sound').onclick=toggleSound;
    document.querySelector('.wordmark').addEventListener('click',e=>e.preventDefault());
    $('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{$('fullscreen').title='Use the browser fullscreen or landscape mode on this device.';}};
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){pause();suspendTransition();input.reset();audio.setPaused(true);persist();}
      else{lastFrame=performance.now();accumulator=0;resumeTransition();audio.setPaused(graphicsRecovery!=='ready'||recoveryAudioHold||game?.state==='paused');}
    });
    window.addEventListener('blur',()=>{if(game?.state==='playing')pause();suspendTransition();});
    window.addEventListener('focus',()=>{if(!document.hidden)resumeTransition();});
    window.addEventListener('pagehide',()=>{pause();suspendTransition();input.reset();audio.setPaused(true);persist();});
    window.addEventListener('pageshow',()=>{lastFrame=performance.now();accumulator=0;});
    $('overlay').addEventListener('keydown',e=>{if(e.key!=='Tab')return;const focusable=[...$('overlay').querySelectorAll('button:not(:disabled),input:not([hidden]),select')],first=focusable[0],last=focusable[focusable.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}});
    installGraphicsRecovery();
    $('edition-version').textContent='V'+VERSION;
    syncMenu();view.setMenu(pilot,selectedMission,aircraft);audio.setAircraft(aircraft);
    $('loading').hidden=true;$('menu').hidden=false;requestAnimationFrame(frame);
  }catch(error){
    console.error('Flight deck initialization failed',error);$('loading').hidden=true;
    $('fatal-message').textContent='The flight deck could not start. Reload to try again. Your saved campaign is kept on this browser.';$('fatal').hidden=false;
    $('fatal').focus({preventScroll:true});
  }
}
init();
