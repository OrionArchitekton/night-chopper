import './style.css';
import './flight-update.css';
import './mobile-polish.css';
import './hangar.css';
import './flight-hud.css';
import './sortie-dialog.css';
import { FlightGame } from './game.js';
import { blackoutBossCue, drawBlackoutCue } from './blackout-ring.js';
import { biomeBossCue, computeStageAltitudeEnvelope, syncBossEncounterTelegraph } from './boss-signatures.js';
import { laneContains } from './nc27-boss-encounters.js';
import { FlightInput, consumeEdgeControls, DEFAULT_KEY_BINDINGS, DEFAULT_GAMEPAD_BINDINGS } from './input.js';
import { AudioEngine, dispatchGameAudioEvent } from './audio.js';
import { VERSION, MISSIONS, PILOTS, AIRCRAFT, DIFFICULTIES, DIFFICULTY_PROFILES, TACTICAL_MODS, RISK_MODIFIERS, UPGRADES, UPGRADE_TRACK_IDS, TRACK_MAX_RANK, SAVE_SCHEMA_VERSION, SPECIALIST_KEYSTONES, STORM_SURGE_CONFIG, getSpecialistChoices, getSpecialistKeystone, cleanSpecializations, resolveLoadoutEffects, isStormSurgeUnlocked, WINGMATE_DOCTRINES, ENDLESS_PERKS, DAILY_MUTATORS, dailyMutatorForDate, CHALLENGE_RIBBONS, clamp, dist } from './config.js';
import { readProgress, campaignFor, recordMission, recordEndless, recordStormSurge, loadoutForStage, resumeStageFor, markMissionStarted, savePreset, ribbonsForStage } from './progress.js';
import { normalizeLivery } from './hangar-paint-shop.js';
import { createSaveStore, encodeBackup, decodeBackup } from './save-store.js';
import { AdaptiveQuality } from './adaptive-quality.js';
import { flightGuide } from './flight-guide.js';
import { pickupNotice, rescueCue } from './rescue-feedback.js';
import { stageTwistFor, activeUrgentRescue, chooseRadioOrder } from './mission-overhaul.js';
import { getEarlyMissionHudState } from './missions/missions-early.js';
import { getLateMissionHudState } from './missions/missions-late.js';
import { createHudNotificationQueue } from './hud-notifications.js';
import { sanitizeUiText, trapDialogFocus, DEFAULT_ASSIST_MODE, normalizeAssistMode, applyCoPilotAssistTick, REBINDABLE_ACTIONS, normalizeKeyMap, normalizeGamepadMap, assignKeyBinding, assignGamepadBinding, formatKeyCodeLabel, formatGamepadButtonLabel } from './accessibility.js';
import { HANGAR_BOOT_DEFER_MS, computeRenderAlpha, consumeOneShotControls, createRenderInterpolator } from './engine/frame-pacing.js';
import { renderMissionSliceHud, isBrandNewProgress, shouldHotLaunchFirstSortie, createFlightSchoolSequencer, condenseRescueStrip, shouldFadeFlightShortcuts, renderMedalTargetBreakdown, resolveRenderTierLevel } from './hud-stage-mechanics.js';

const $=id=>document.getElementById(id);
const saveStore=createSaveStore(),initialSave=saveStore.load(),stored=initialSave.data;
let progress=readProgress(stored),saveStatus=initialSave.status,qualityController;
const settings=readSettings(stored.settings);
let pilot=savedChoice(PILOTS,stored.pilot,'niko'),difficulty=savedChoice(DIFFICULTIES,stored.difficulty,'rookie'),aircraft=savedChoice(AIRCRAFT,stored.aircraft,'helicopter'),tacticalMod=savedChoice(TACTICAL_MODS,stored.tacticalMod,'standard'),riskMod=savedChoice(RISK_MODIFIERS,stored.riskMod,'none'),patrolMode='campaign',selectedMission=0,selectedPreset=0,game=null,view=null,input,audio,screen='menu',audioStarted=false,toastUntil=0,lastFrame=0,accumulator=0,uiClock=0;
let coopMode='solo',coopAutoFire=true,coopMod=null,coopVisualMod=null,coopLoading=false,coopModulesPromise=null,coopAttachPromise=null,prevDropInDown=false,paintTarget='p1';
let graphicsRecovery='ready',rebindGraphicsRestored=null,recoveryAudioHold=false,transition=null,entrySnapshot=null;
let viewReady=false,viewInitPromise=null,pendingLaunch=null,highEffectsRequested=false,hitstopElapsed=0;
let recentPickup = null;
let blackoutMarker = null;
const damageArcTimers = { top: 0, right: 0, bottom: 0, left: 0 };
let hitConfirmTimer = 0, killConfirmTimer = 0;
const hudNotifications=typeof createHudNotificationQueue==='function'?createHudNotificationQueue():null;
const renderInterpolator=typeof createRenderInterpolator==='function'?createRenderInterpolator():null;
const sampledPlayerPose={x:0,y:0,z:0,angle:0,bank:0,pitch:0};
const flightSchoolSeq=typeof createFlightSchoolSequencer==='function'?createFlightSchoolSequencer({minSpacingMs:4800}):null;
let hangarMenuSynced=false,advancedHangarExpanded=false,activeFlightInputSec=0,lastHoverCueMs=0,activeRebindCleanup=null;
function cancelPendingRebind(){if(activeRebindCleanup){const fn=activeRebindCleanup;activeRebindCleanup=null;fn();}}
function normalizeAssistSafe(raw){
  if(typeof normalizeAssistMode==='function')return normalizeAssistMode(raw);
  const s=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
  return {infiniteLives:s.infiniteLives===true,calmHazards:s.calmHazards===true,autoCountermeasures:s.autoCountermeasures===true,aimBankAssist:s.aimBankAssist===true,steadyGondola:s.steadyGondola===true};
}
function toGameAssist(am){
  const a=am&&typeof am==='object'?am:{};
  return {infiniteLives:a.infiniteLives===true,calmHazards:a.calmHazards===true,autoGuard:Boolean(a.autoCountermeasures||a.autoGuard),steadyCable:Boolean(a.steadyGondola||a.steadyCable),winchAssist:Boolean(a.aimBankAssist||a.winchAssist)};
}
function normalizeKeyMapSafe(raw){return typeof normalizeKeyMap==='function'?normalizeKeyMap(raw):{};}
function normalizeGpMapSafe(raw){return typeof normalizeGamepadMap==='function'?normalizeGamepadMap(raw):{};}
function normalizeQualityPref(raw){
  if(raw==='medium')return 'balanced';
  if(raw==='reduced')return 'performance';
  if(raw==='low_power'||raw==='low-power')return 'low';
  return typeof raw==='string'&&['auto','ultra','high','balanced','performance','low'].includes(raw)?raw:'auto';
}
const cleanUi=typeof sanitizeUiText==='function'?sanitizeUiText:v=>String(v??'').replace(/[\u2013\u2014\u2015]/g,'-');
const nowMs=()=>typeof performance!=='undefined'&&typeof performance.now==='function'?performance.now():0;
let lastMenuTrigger=null;
const handledResults=new WeakSet();
const CAMPAIGN_RESCUES=MISSIONS.reduce((total,mission)=>total+(mission.evacueeTotal??mission.sites.length),0);
const missionEvacCount=mission=>mission?.evacueeTotal??mission?.sites?.length??0;
const PLATFORM_NAMES={boat:'boat',train:'train',convoy:'convoy',gondola:'gondola'};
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
const WARNING_LABELS={cargo:'CARGO SWING',traffic:'AIR TRAFFIC',storm:'STORM WARNING',fire:'HEAT WARNING',bomb:'BOMBER WARNING',bomber:'BOMBER WARNING',flak:'HIGH-ALT FLAK',sam:'SAM RADAR LOCK',weather:'WEATHER FRONT'};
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
function setText(id,value){const element=$(id),clean=cleanUi(value);if(element&&element.textContent!==clean)element.textContent=clean;}
function savedChoice(choices,value,fallback){return typeof value==='string'&&Object.hasOwn(choices,value)?value:fallback;}
function setGuideIcon(kind){
  const iconKind=typeof kind==='string'&&Object.hasOwn(GUIDE_ICONS,kind)?kind:'controls',element=$('guide-icon');
  if(element.dataset.kind!==iconKind){element.innerHTML=GUIDE_ICONS[iconKind];element.dataset.kind=iconKind;}
}
const AUDIO_BUSES=['master','music','sfx','ambience'];
function normalizeBusVolumes(raw,legacyVolume){
  const src=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
  const masterFallback=Number.isFinite(legacyVolume)?clamp(legacyVolume,0,1):1;
  return {
    master:Number.isFinite(src.master)?clamp(src.master,0,1):masterFallback,
    music:Number.isFinite(src.music)?clamp(src.music,0,1):1,
    sfx:Number.isFinite(src.sfx)?clamp(src.sfx,0,1):1,
    ambience:Number.isFinite(src.ambience)?clamp(src.ambience,0,1):1
  };
}
function attachSettingProp(target,key,value,enumerable){
  Object.defineProperty(target,key,{value,writable:true,configurable:true,enumerable:Boolean(enumerable)});
}
function applyBusVolumes(){
  audio?.setBusVolumes?.(settings.volumes);
}
function applyAudioPreferences(){
  audio?.setDynamicRangeMode?.(settings.audioPreset||'theater');
  audio?.setSpatialMode?.(settings.spatialAudio||'hrtf');
  audio?.setRadioVoiceMode?.(settings.radioVoice||'on');
}
function playUiCue(cue='ui'){
  if(!audio)return false;
  if(typeof audio.playUi==='function')return audio.playUi(cue);
  return audio.play?.(cue==='endlessDraft'||cue==='perkPicked'?cue:'ui');
}
function readSettings(value={}){
  const source=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
  const hasVolumes=Boolean((source.volumes&&typeof source.volumes==='object'&&!Array.isArray(source.volumes))||Number.isFinite(source.volume));
  const hasSmartAlt=typeof source.smartAltitude==='boolean';
  const hasAudioPreset=typeof source.audioPreset==='string'&&['theater','night','night_laptop'].includes(source.audioPreset);
  const hasSpatialAudio=typeof source.spatialAudio==='string'&&['hrtf','stereo'].includes(source.spatialAudio);
  const hasRadioVoice=typeof source.radioVoice==='string'&&['on','brief','off'].includes(source.radioVoice);
  const hasHighContrast=typeof source.highContrast==='boolean';
  const hasHolidayLights=typeof source.holidayLights==='boolean';
  const defaultHoliday=new Date().getMonth()===11;
  const hasAssistMode=Boolean(source.assistMode&&typeof source.assistMode==='object'&&!Array.isArray(source.assistMode));
  const hasKeyMap=Boolean(source.keyMap&&typeof source.keyMap==='object'&&!Array.isArray(source.keyMap));
  const hasGpMap=Boolean(source.gamepadMap&&typeof source.gamepadMap==='object'&&!Array.isArray(source.gamepadMap));
  const parsed={muted:source.muted===true,music:source.music!==false,quality:normalizeQualityPref(source.quality),reduceMotion:typeof source.reduceMotion==='boolean'?source.reduceMotion:matchMedia('(prefers-reduced-motion:reduce)').matches,camera:['close','overview'].includes(source.camera)?source.camera:'mission',coach:source.coach!==false};
  attachSettingProp(parsed,'volumes',normalizeBusVolumes(source.volumes,source.volume),hasVolumes);
  attachSettingProp(parsed,'smartAltitude',hasSmartAlt?source.smartAltitude:true,hasSmartAlt);
  attachSettingProp(parsed,'audioPreset',hasAudioPreset?(source.audioPreset==='night_laptop'?'night':source.audioPreset):'theater',hasAudioPreset);
  attachSettingProp(parsed,'spatialAudio',hasSpatialAudio?source.spatialAudio:'hrtf',hasSpatialAudio);
  attachSettingProp(parsed,'radioVoice',hasRadioVoice?source.radioVoice:'on',hasRadioVoice);
  attachSettingProp(parsed,'highContrast',hasHighContrast?source.highContrast:false,hasHighContrast);
  attachSettingProp(parsed,'holidayLights',hasHolidayLights?source.holidayLights:defaultHoliday,hasHolidayLights);
  attachSettingProp(parsed,'assistMode',normalizeAssistSafe(source.assistMode),hasAssistMode);
  attachSettingProp(parsed,'keyMap',normalizeKeyMapSafe(source.keyMap),hasKeyMap);
  attachSettingProp(parsed,'gamepadMap',normalizeGpMapSafe(source.gamepadMap),hasGpMap);
  return parsed;
}
function saveData(){
  const savedSettings={...settings};
  if(Object.getOwnPropertyDescriptor(settings,'volumes')?.enumerable)savedSettings.volumes={...settings.volumes};
  for(const k of ['smartAltitude','audioPreset','spatialAudio','radioVoice','highContrast','holidayLights']){
    if(Object.getOwnPropertyDescriptor(settings,k)?.enumerable)savedSettings[k]=settings[k];
  }
  for(const objKey of ['assistMode','keyMap','gamepadMap']){
    if(Object.getOwnPropertyDescriptor(settings,objKey)?.enumerable&&settings[objKey]){
      savedSettings[objKey]={...settings[objKey]};
    }
  }
  return {saveSchemaVersion:SAVE_SCHEMA_VERSION,...progress,pilot,difficulty,aircraft,tacticalMod,riskMod,settings:savedSettings};
}
function applyAccessibilityAndBindings(){
  document.body?.classList?.toggle?.('high-contrast',Boolean(settings.highContrast));
  $('hud')?.classList?.toggle?.('high-contrast',Boolean(settings.highContrast));
  input?.setKeyBindings?.(settings.keyMap);
  input?.setGamepadBindings?.(settings.gamepadMap);
  if(game){
    game.assistMode={...(settings.assistMode||{})};
    game.assist=toGameAssist(settings.assistMode);
  }
}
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
  $('aircraft-help').textContent=aircraft==='airplane'?(touch?'Stick banks and changes speed · UP / DOWN control height':'A / D bank · W / S speed · R / F altitude'):(touch?'Left stick flies · UP / DOWN control height · Release stick to winch':'WASD fly · R / F altitude · Release movement to winch');
  $('movement-hint').innerHTML=(plane?'<kbd>A D</kbd> BANK <kbd>W S</kbd> THROTTLE':'<kbd>W A S D</kbd> FLY')+' <kbd>R F</kbd> ALTITUDE';
  const stickLabel=$('touch-stick').querySelector('span');if(stickLabel)stickLabel.textContent=plane?'BANK + SPEED':'FLY';
  const flightArea=plane?'Airplane flight area. Fly through green rescue rings.':'Helicopter flight area. Release movement above green rescue rings to winch.';
  const movement=plane?(touch?'Use the stick to bank and change speed.':'A and D bank. W and S change speed.'):(touch?'Use the stick to fly.':'WASD flies.');
  const altitude=touch?'Hold UP to climb or DOWN to descend.':'Hold R to climb or F to descend.';
  const actions=touch?'Right buttons fire, launch rockets, boost, shield, flare and coolant.':'Mouse aims and fires. Space assists fire. Escape pauses.';
  $('game-canvas').setAttribute('aria-label',[flightArea,movement,altitude,actions].join(' '));
}
function chooseQuality(preference){
  const nextPref=normalizeQualityPref(preference);
  settings.quality=nextPref;
  if(qualityController){
    qualityController.touch=touchMode();
    const autoOrMapped=qualityController.reset(nextPref);
    const resolved=qualityController.preference===nextPref?autoOrMapped:(typeof resolveRenderTierLevel==='function'?resolveRenderTierLevel(nextPref,autoOrMapped):autoOrMapped);
    view?.setQuality?.(resolved);
  }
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
    const restoredPilot=savedChoice(PILOTS,data.pilot,'niko'),restoredDifficulty=savedChoice(DIFFICULTIES,data.difficulty,'rookie'),restoredAircraft=savedChoice(AIRCRAFT,data.aircraft,'helicopter'),restoredMod=savedChoice(TACTICAL_MODS,data.tacticalMod,'standard'),restoredRisk=savedChoice(RISK_MODIFIERS,data.riskMod,'none'),restoredSettings=readSettings(data.settings);
    const count=Object.values(restored.campaigns).reduce((n,c)=>n+Object.keys(c.records).length,0);
    screen='restore-menu';dialog('YOUR SAVED FLIGHTS','Restore this backup?',count+' completed map records. This replaces the campaign progress and preferences on this browser.');
    action('RESTORE PROGRESS',()=>{
      progress=restored;
      pilot=restoredPilot;difficulty=restoredDifficulty;aircraft=restoredAircraft;tacticalMod=restoredMod;riskMod=restoredRisk;
      Object.assign(settings,restoredSettings);
      attachSettingProp(settings,'volumes',{...restoredSettings.volumes},Boolean(Object.getOwnPropertyDescriptor(restoredSettings,'volumes')?.enumerable));
      for(const k of ['smartAltitude','audioPreset','spatialAudio','radioVoice','highContrast','holidayLights']){
        attachSettingProp(settings,k,restoredSettings[k],Boolean(Object.getOwnPropertyDescriptor(restoredSettings,k)?.enumerable));
      }
      for(const objKey of ['assistMode','keyMap','gamepadMap']){
        attachSettingProp(settings,objKey,{...restoredSettings[objKey]},Boolean(Object.getOwnPropertyDescriptor(restoredSettings,objKey)?.enumerable));
      }
      chooseQuality(settings.quality);
      applyAccessibilityAndBindings();
      audio.setMuted(settings.muted);audio.setMusicEnabled(settings.music);applyBusVolumes();applyAudioPreferences();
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
function audioUnlock(){if(graphicsRecovery!=='ready')return;audioStarted=true;const result=audio.unlock();result?.catch?.(()=>{});audio.setMuted(settings.muted);audio.setMusicEnabled(settings.music);applyBusVolumes();applyAudioPreferences();return result;}
function toggleSound(){if(graphicsRecovery!=='ready')return;if(!audioStarted){settings.muted=false;audioUnlock();}else{settings.muted=!settings.muted;audio.setMuted(settings.muted);if(!settings.muted)audioUnlock();}persist();updateSoundButtons();}
function cycleCamera(){
  if(graphicsRecovery!=='ready')return;
  const order=['mission','close','overview'];
  settings.camera=order[(order.indexOf(settings.camera)+1)%order.length];
  persist();
  const labels={mission:'MISSION DEFAULT',close:'CLOSE CHASE',overview:'OVERHEAD'};
  if(game?.state==='playing')toast(`CAMERA · ${labels[settings.camera]}`,1900,'neutral','camera');
  if(audioStarted)audio.play('ui');
}
function toggleVisor(){
  if(graphicsRecovery!=='ready'||!game||game.state!=='playing'||!view)return;
  const active=view.toggleVisor();
  if(audioStarted)audio.play('visorToggle',{active});
  toast(active?'THERMAL / NVG VISOR ON':'VISOR STANDBY',1600,'neutral','visor');
  updateHUD();
}
function cycleDoctrine(){
  if(graphicsRecovery!=='ready'||!game||game.state!=='playing'||!game.relay)return;
  const {doctrine,name}=game.cycleWingmateDoctrine();
  const doc=WINGMATE_DOCTRINES[doctrine];
  if(audioStarted)audio.play('wingmateDoctrine');
  toast(`WINGMATE DOCTRINE · ${(name||doc?.name||doctrine).toUpperCase()}`,2000,'neutral','doctrine');
  updateHUD();
}
function renderRibbonList(ribbonIds=[]){
  if(!ribbonIds?.length)return '';
  const items=CHALLENGE_RIBBONS.filter(r=>ribbonIds.includes(r.id));
  if(!items.length)return '';
  return `<div class="ribbon-list">${items.map(r=>`<span class="ribbon-tag" title="${r.description}">${r.label}</span>`).join('')}</div>`;
}
function updateSoundButtons(){for(const id of ['menu-sound','game-sound']){$(id).textContent=settings.muted?'♪̸':'♫';$(id).setAttribute('aria-label',settings.muted?'Unmute sound':'Mute sound');$(id).setAttribute('aria-pressed',String(!settings.muted));$(id).title=settings.muted?'Sound off · M':'Sound on · M';}}
function toast(text,duration=3500,tone='neutral',category='',meta=null){
  const radioPref=settings.radioVoice||'on';
  if(radioPref==='off'&&['crit','evade','weatherFront','wingmateOrder','flare','suppress','chainBlast'].includes(category))return;
  if(radioPref==='brief'&&['crit','evade'].includes(category))return;
  const baseDuration=radioPref==='brief'&&tone!=='boss'?Math.min(duration,2200):duration;
  const effectiveDuration=Math.max(baseDuration,Number(meta?.minDwellMs)||0);
  const el=$('toast'),t=nowMs();
  if(meta&&game?.activeNotification&&game.activeNotification.type===meta.type){
    game.activeNotification._hudSyncedAt=game.activeNotification.startedAt;
  }
  if(hudNotifications){
    const tier=meta?.priorityLabel||meta?.tier;
    const key=meta?.cooldownKey||(meta?.channel&&meta.channel!=='general'?`${meta.channel}:${category||meta.type||text}`:(category||text));
    hudNotifications.push({text,duration:effectiveDuration,tone,category,tier,key,now:t},el);
    return;
  }
  el.textContent=cleanUi(text);el.dataset.tone=tone;toastUntil=t+effectiveDuration;el.classList.add('visible');
}
function syncActiveGameNotification(now){
  if(!hudNotifications||!game?.activeNotification)return;
  const active=game.activeNotification;
  if(!active.text||active._hudSyncedAt===active.startedAt)return;
  active._hudSyncedAt=active.startedAt;
  const key=active.channel&&active.channel!=='general'?`${active.channel}:${active.type||'alert'}`:(active.type||active.text);
  if(hudNotifications.active?.key===key||hudNotifications.queue.some(item=>item.key===key))return;
  const remMs=Math.max(Number(active.minDwellMs)||2500,Math.round(((active.expiresAt??(game.time+2.8))-game.time)*1000));
  const tone=active.channel==='boss'||active.channel==='threat'||active.channel==='hazard'?'boss':active.priorityLabel==='P2_TACTICAL'?'perfect':'neutral';
  hudNotifications.push({text:active.text,duration:remMs,tone,category:active.type||'mission',tier:active.priorityLabel,key,now},$('toast'));
}
function closeDialog(){cancelPendingRebind();$('overlay').hidden=true;}
function dialog(kicker,title,description){
  clearInputs();
  const overlay=$('overlay');
  overlay.dataset.screen=screen;
  const crew=PILOTS[game?.pilot || pilot];
  overlay.style.setProperty('--crew-color',crew.color);
  $('sortie-strip').hidden=!game;
  if(game){
    $('sortie-pilot').textContent=cleanUi(crew.name+' / '+crew.callsign);
    $('sortie-airframe').textContent=cleanUi(AIRCRAFT[game.aircraft].model+' '+AIRCRAFT[game.aircraft].name);
  }
  $('dialog-kicker').textContent=cleanUi(kicker);
  $('dialog-title').textContent=cleanUi(title);
  $('dialog-description').textContent=cleanUi(description);
  $('dialog-content').replaceChildren();
  $('dialog-actions').replaceChildren();
  overlay.hidden=false;
  $('sortie-scroll').scrollTop=0;
}
function action(label, handler, primary=false){
  const button=document.createElement('button');
  button.className=primary?'primary':'secondary';
  button.textContent=label;
  button.addEventListener('click',()=>{
    if(graphicsRecovery!=='ready')return;
    audioUnlock();
    playUiCue(primary?'uiSelect':'uiBack');
    handler();
  });
  $('dialog-actions').appendChild(button);
  return button;
}
function focusDialog(preferred){
  requestAnimationFrame(()=>{
    if(graphicsRecovery!=='ready'||$('overlay').hidden)return;
    const panel=$('sortie-scroll');
    panel.tabIndex=panel.scrollHeight>panel.clientHeight+1?0:-1;
    const button=preferred||$('dialog-actions').querySelector('button')||$('dialog-content').querySelector('button');
    button?.focus({preventScroll:true});
  });
}
function ensureProgressionMenuControls(){
  const modeOptions=$('mode-options');
  if(modeOptions&&typeof modeOptions.appendChild==='function'&&typeof document.createElement==='function'){
    const existing=typeof modeOptions.querySelector==='function'?modeOptions.querySelector('button[data-mode="storm_surge"]'):null;
    if(existing?.dataset?.mode!=='storm_surge'){
      const btn=document.createElement('button');
      btn.dataset.mode='storm_surge';
      btn.textContent='Storm Surge';
      btn.setAttribute('aria-pressed','false');
      modeOptions.appendChild(btn);
    }
  }
  const deckFields=$('flight-loadout')?.querySelector?.('.deck-fields');
  if(deckFields&&typeof deckFields.appendChild==='function'&&typeof document.createElement==='function'){
    const existingRow=$('specialization-row');
    if(!existingRow||!existingRow.id){
      const row=document.createElement('div');
      row.id='specialization-row';
      row.className='deck-mod specialist-row';
      row.setAttribute('role','group');
      row.setAttribute('aria-label','Specialist Keystones');
      row.hidden=true;
      row.innerHTML='<span class="deck-label">RANK-3 SPECIALIST KEYSTONES</span><div id="specialization-options" class="specialist-hangar-list"></div>';
      deckFields.appendChild(row);
    }
  }
}
function renderSpecializationMenu(loadout){
  const row=$('specialization-row'),box=$('specialization-options');
  if(!row||!box)return;
  const rank3Tracks=UPGRADE_TRACK_IDS.filter(track=>(loadout?.[track]||0)>=TRACK_MAX_RANK);
  row.hidden=rank3Tracks.length===0;
  if(!rank3Tracks.length){box.innerHTML='';return;}
  progress.specializations=cleanSpecializations(progress.specializations);
  box.innerHTML=rank3Tracks.map(track=>{
    const trackMeta=UPGRADES.find(u=>u.id===track);
    const activeId=progress.specializations[track];
    const choices=getSpecialistChoices(track);
    return `<div class="specialist-track-row" data-track="${track}">
      <span class="specialist-track-name">${trackMeta?.name||track}</span>
      <div class="level-options specialist-options">${choices.map(choice=>`<button type="button" data-keystone-track="${track}" data-keystone-id="${choice.id}" aria-pressed="${activeId===choice.id}" title="${choice.summary}">${choice.short}</button>`).join('')}</div>
    </div>`;
  }).join('');
}
function attachProgressionState(flightGame,upgrades,{stormSurge=false}={}){
  if(!flightGame)return flightGame;
  if(stormSurge){
    flightGame.stormSurge=true;
    const baseDailyMult=DAILY_MUTATORS[flightGame.mutator]?.scoreMult||1;
    flightGame.scoreMult=Number(((flightGame.scoreMult||1)*(STORM_SURGE_CONFIG.scoreMult/baseDailyMult)).toFixed(4));
  }
  progress.specializations=cleanSpecializations(progress.specializations);
  flightGame.specializations={...progress.specializations};
  flightGame.loadoutEffects=resolveLoadoutEffects({
    upgrades,
    specializations:flightGame.specializations,
    tacticalMod:flightGame.tacticalMod,
    aircraft:flightGame.aircraft
  });
  return flightGame;
}
function buildMissionMenu(){
  ensureProgressionMenuControls();
  $('flight-loadout').open = !matchMedia('(max-width: 760px)').matches;
  $('mission-list').innerHTML = MISSIONS.map((mission, index) => `
    <button data-mission="${index}" class="mission-card" aria-pressed="false">
      <span class="mission-number">${String(index + 1).padStart(2, '0')}</span>
      <span class="mission-copy"><b>${mission.name}</b></span>
      <i class="mission-state"></i>
    </button>`).join('');
  setText('campaign-summary', `${MISSIONS.length} maps · ${CAMPAIGN_RESCUES} survivors`);
}
function showCoopLoadFailure(targetGame,mode,droppedIn){
  if(input)input.coopActive=false;
  audio?.setCoopActive?.(false);
  if(targetGame!==game)return;
  if(droppedIn){
    coopMode='solo';
    toast('CO-OP MODULE FAILED TO LOAD · CONTINUING SOLO',3800,'warn','coopFail');
    return;
  }
  const m=game.mission;
  dialog(`Level ${String(m.index+1).padStart(2,'0')} / ${MISSIONS.length} · Co-Op Unavailable`,m.name,'The 2-Player Co-Op module failed to load. Retry 2P Co-Op or launch this sortie Solo.');
  $('dialog-content').innerHTML='<div class="brief-intel"><b>Co-Op Load Interrupted</b><span>Solo controls, arrow keys, and gamepad remain with Player 1 until Player 2 connects.</span></div>';
  action('RETRY 2P CO-OP',()=>{
    ensureCoopAttached(targetGame,mode,false).then(ok=>{
      if(ok&&targetGame===game&&game.state==='briefing')beginFlying();
    });
  },true);
  action('FLY SOLO INSTEAD',()=>{
    coopMode='solo';
    if(input)input.coopActive=false;
    audio?.setCoopActive?.(false);
    beginFlying();
  });
  action('BACK TO HANGAR',goMenu);
  focusDialog();
}
function loadCoopModules(){
  if(coopMod&&coopVisualMod)return Promise.resolve([coopMod,coopVisualMod]);
  if(coopModulesPromise)return coopModulesPromise;
  coopLoading=true;
  coopModulesPromise=Promise.all([import('./coop.js'),import('./coop-visual.js')]).then(([cMod,vMod])=>{
    coopMod=cMod;coopVisualMod=vMod;coopLoading=false;coopModulesPromise=null;
    return [cMod,vMod];
  }).catch(err=>{
    coopLoading=false;coopModulesPromise=null;
    throw err;
  });
  return coopModulesPromise;
}
function ensureCoopAttached(targetGame,mode=coopMode,droppedIn=false){
  if(!targetGame||mode==='solo')return Promise.resolve(false);
  if(targetGame.coop?.enabled)return Promise.resolve(true);
  const apply=(cMod,vMod)=>{
    if(!targetGame||targetGame!==game)return false;
    cMod.attachCoopToGame(targetGame,{mode,autoFire:coopAutoFire,droppedIn});
    if(input)input.coopActive=true;
    audio?.setCoopActive?.(true);
    view?.mountCoopVisual?.(vMod);
    if(droppedIn){
      audio?.play?.('wingmateJoined');
      const p2Name=PILOTS[targetGame.coop?.p2Pilot]?.name||'Kyrie';
      toast(`BLUEJAY DROP-IN · ${p2Name.toUpperCase()} JOINED THE SKY!`,3800,'perfect','coopDropIn');
    }
    updateHUD();
    return true;
  };
  if(coopMod&&coopVisualMod)return Promise.resolve(apply(coopMod,coopVisualMod));
  const req=loadCoopModules().then(([cMod,vMod])=>apply(cMod,vMod)).catch(()=>{
    showCoopLoadFailure(targetGame,mode,droppedIn);
    return false;
  });
  coopAttachPromise=req;
  return req;
}
function renderCoopMvpCards(flightGame){
  if(!flightGame?.coop?.enabled||!flightGame.coopEngine?.computeCoopMvpAwards)return '';
  const awards=flightGame.coopEngine.computeCoopMvpAwards(flightGame);
  if(!awards?.length)return '';
  return `<section class="coop-mvp-grid" aria-label="Co-Op Squad Awards">${awards.map(a=>`<article class="coop-mvp-card" style="--mvp-accent:${a.color}"><span>P${a.player} · ${a.name.toUpperCase()} (${a.callsign})</span><strong>${a.title}</strong><small>${a.detail}</small></article>`).join('')}</section>`;
}
function syncMenu(){
  hangarMenuSynced=true;
  const dailyInfo=dailyMutatorForDate();
  if(patrolMode==='daily')selectedMission=dailyInfo.stage;
  const saved=campaign(),mission=MISSIONS[selectedMission],stormUnlocked=isStormSurgeUnlocked(progress);
  const freshDeck=typeof isBrandNewProgress==='function'?isBrandNewProgress(progress):false;
  const hideAdvanced=freshDeck&&!advancedHangarExpanded&&patrolMode==='campaign'&&tacticalMod==='standard'&&riskMod==='none';
  for(const rowId of ['mod-row','risk-row','mode-row','preset-row']){const rowEl=$(rowId);if(rowEl)rowEl.hidden=hideAdvanced;}
  const advBtn=$('toggle-advanced-loadout');
  if(advBtn){
    advBtn.hidden=!freshDeck;
    advBtn.setAttribute('aria-expanded',String(!hideAdvanced));
    advBtn.textContent=hideAdvanced?'More flight options +':'Hide advanced options -';
  }
  const stormBtn=$('mode-options')?.querySelector?.('button[data-mode="storm_surge"]');
  if(stormBtn){
    stormBtn.disabled=!stormUnlocked;
    stormBtn.title=stormUnlocked?'Storm Surge Elite Remix (+35% score)':'Clear Stage 10 Campaign to unlock Storm Surge';
  }
  const stormSurge=patrolMode==='storm_surge',endless=patrolMode==='endless',daily=patrolMode==='daily';
  const locked=daily?false:stormSurge?(selectedMission>saved.unlocked&&!stormUnlocked):selectedMission>saved.unlocked;
  const resumeStage=resumeStageFor(saved);
  $('menu').dataset.crew = pilot;
  setText('crew-brief', `${coopMode==='solo'?'':(coopMode==='gunner'?'2P GUNNER · ':'2P CO-OP · ')}${PILOTS[pilot].callsign} · ${AIRCRAFT[aircraft].name} · ${DIFFICULTIES[difficulty].name} · ${TACTICAL_MODS[tacticalMod].name}${riskMod!=='none'?' · '+RISK_MODIFIERS[riskMod].name:''}`);
  $('menu').querySelectorAll('button[data-coop]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.coop===coopMode)));
  const keyTester=$('coop-key-tester');
  if(keyTester)keyTester.hidden=coopMode==='solo';
  if(coopMode==='solo')paintTarget='p1';
  view?.setHangarCoopPreview?.(coopMode!=='solo',pilot==='niko'?'kyrie':'niko',progress.p2Livery||'stock');
  if($('coop-autofire'))$('coop-autofire').checked=Boolean(coopAutoFire);
  setText('dispatch-level', `${daily ? 'DAILY SORTIE' : stormSurge ? 'STORM SURGE' : locked ? 'PREVIEW' : 'MISSION'} ${String(selectedMission + 1).padStart(2, '0')} / ${String(MISSIONS.length).padStart(2, '0')}`);
  const sector = $('sector-sites');
  if (sector.dataset.chartMission !== String(selectedMission)) {
    const { x, z } = mission.base;
    const beacons = (mission.shelterGroups || mission.sites).map(site => `<circle cx="${site.x}" cy="${site.z}" r="7" fill="#a7f2cd"/>`);
    sector.innerHTML = `<rect x="${x - 7}" y="${z - 7}" width="14" height="14" fill="#96d9ff"/>${beacons.join('')}`;
    sector.dataset.chartMission = String(selectedMission);
  }
  $('menu').querySelectorAll('button[data-pilot]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pilot===pilot)));
  $('menu').querySelectorAll('button[data-difficulty]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.difficulty===difficulty)));
  $('menu').querySelectorAll('button[data-mod]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mod===tacticalMod)));
  $('menu').querySelectorAll('button[data-risk]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.risk===riskMod)));
  $('menu').querySelectorAll('button[data-aircraft]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.aircraft===aircraft)));
  $('menu').querySelectorAll('button[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===patrolMode)));
  if($('difficulty-help'))$('difficulty-help').textContent=DIFFICULTY_PROFILES[difficulty]?.summary||'';
  if($('mod-help'))$('mod-help').textContent=TACTICAL_MODS[tacticalMod]?.summary||'';
  if($('risk-help'))$('risk-help').textContent=RISK_MODIFIERS[riskMod]?.summary||'';
  if($('mode-help')){
    const dailyCleared=progress.daily?.lastDate===dailyInfo.dateKey;
    const stormClears=progress.stormSurge?.clears||0;
    $('mode-help').textContent=daily
      ? `${dailyInfo.mutator.name} (${dailyInfo.dateKey}) · ${dailyInfo.mutator.description}${dailyCleared?' · CLEARED TODAY':''}`
      : endless
      ? 'Continuous waves with 1-of-3 tactical perk drafts after Wave 3+.'
      : stormSurge
      ? `${STORM_SURGE_CONFIG.tag} · ${STORM_SURGE_CONFIG.description}${stormClears>0?` · ${stormClears} clears (Best S${progress.stormSurge.bestStage})`:stormUnlocked?' · ALL 10 SECTORS UNLOCKED':' · Clear Campaign to unlock all 10 sectors'}`
      : 'Ten-district campaign with persistent Rank-3 upgrades, Specialist Keystones and medals.';
  }
  [0,1,2].forEach(i=>{
    const b=$(`preset-${i}`);
    if(!b)return;
    const preset=progress.presets?.[i];
    b.setAttribute('aria-pressed',String(selectedPreset===i));
    b.textContent=preset?`${PILOTS[preset.pilot].name.slice(0,1)}·${preset.aircraft==='airplane'?'Plane':'Heli'}`:`Slot ${i+1}`;
    b.title=preset?`${PILOTS[preset.pilot].callsign} · ${AIRCRAFT[preset.aircraft].name} · ${TACTICAL_MODS[preset.tacticalMod]?.name||'Standard'}`:`Empty preset slot ${i+1}`;
  });
  const liveryRow=$('livery-row');
  if(liveryRow){
    liveryRow.hidden=false;
    const pBtn=$('paint-target-btn');
    if(pBtn){
      pBtn.hidden=coopMode==='solo';
      const p2Call=PILOTS[pilot==='niko'?'kyrie':'niko']?.callsign||'BLUEJAY';
      pBtn.dataset.target=paintTarget;
      pBtn.textContent=paintTarget==='p2'?`P2 ${p2Call}`:`P1 ${PILOTS[pilot].callsign}`;
    }
    const activeLiveryVal=paintTarget==='p2'?(progress.p2Livery||'stock'):(progress.livery||'stock');
    liveryRow.querySelectorAll('button[data-livery]').forEach(b=>{
      const id=b.dataset.livery;
      const lockedAce=id==='ace'&&!progress.aceUnlocked;
      b.hidden=lockedAce;
      b.disabled=lockedAce;
      b.setAttribute('aria-pressed',String(id===activeLiveryVal));
    });
  }
  const activeLoadout=loadoutForStage(saved,selectedMission);
  renderSpecializationMenu(activeLoadout);
  $('menu').querySelectorAll('button[data-mission]').forEach(b=>{
    const i=Number(b.dataset.mission),isLocked=daily?false:stormSurge?(i>saved.unlocked&&!stormUnlocked):i>saved.unlocked,m=MISSIONS[i],record=saved.records[i];
    b.disabled=false;b.classList.toggle('locked',isLocked);b.classList.toggle('selected',i===selectedMission);b.setAttribute('aria-pressed',String(i===selectedMission));
    b.setAttribute('aria-label','Level '+(i+1)+': '+m.name+'. '+missionEvacCount(m)+' rescues. Boss: '+missionBoss(m)+'. '+(isLocked?'Preview only; complete the previous level to unlock.':record?'Completed; ready to replay.':'Ready to fly.'));
    b.querySelector('.mission-state').textContent=isLocked?'Preview':record?'Cleared '+ '★'.repeat(record.medal||1):'Ready to fly';
  });
  const continuing=!endless&&!daily&&!stormSurge&&saved.started&&saved.inProgress&&selectedMission===resumeStage;
  $('launch').disabled=locked;
  $('launch-title').textContent=locked?'CLEAR LEVEL '+selectedMission+' FIRST':daily?'DAILY SORTIE · LEVEL '+(selectedMission+1):stormSurge?'STORM SURGE · LEVEL '+(selectedMission+1):endless?'NIGHT-SHIFT · LEVEL '+(selectedMission+1):(continuing?'CONTINUE LEVEL ':saved.records[selectedMission]?'REPLAY LEVEL ':'FLY LEVEL ')+(selectedMission+1);
  $('launch-kicker').textContent=cleanUi(locked?'LOCKED MAP':(coopMode==='dual'?'2P CO-OP · ':coopMode==='gunner'?'2P GUNNER · ':'')+(daily?`${dailyInfo.mutator.tag} · `:stormSurge?'STORM SURGE (+35%) · ':endless?'ENDLESS PATROL · ':'')+PILOTS[pilot].callsign+' / '+AIRCRAFT[aircraft].model);
  const next=$('campaign-continue');next.hidden=endless||daily||stormSurge||!saved.started||selectedMission===resumeStage;
  $('continue-kicker').textContent=saved.inProgress?'CONTINUE YOUR CAMPAIGN':'RETURN TO YOUR LATEST MAP';
  $('continue-title').textContent='Level '+(resumeStage+1)+' · '+MISSIONS[resumeStage].name;
  next.title='Restart this level with saved upgrades. Completed maps stay cleared.';
  $('selected-map-title').textContent=mission.name;
  $('selected-map-detail').textContent=mission.terrain+' · '+missionEvacCount(mission)+' RESCUES · '+mission.threat+' THREAT';
  const twist=stageTwistFor(selectedMission);
  $('selected-map-warning').textContent='WATCH FOR '+fieldGuide(mission).label+(twist?` · ${twist.short.toUpperCase()}`:'');
  $('selected-map-boss').textContent='FINAL RESCUE / DEFEAT '+missionBoss(mission).toUpperCase();
  const record=saved.records[selectedMission];
  $('selected-map-record').textContent=record?'YOUR RECORD · '+'★'.repeat(record.medal)+' · '+scoreText(record.score)+(record.bestTime?' · '+formatTime(record.bestTime):''):'GOLD WINGS · UNDER 3:10 · LESS THAN 45 DAMAGE';
  const ribbonsBox=$('selected-map-ribbons');
  if(ribbonsBox){
    const stageRibbons=ribbonsForStage(progress,aircraft,difficulty,selectedMission);
    const earned=CHALLENGE_RIBBONS.filter(r=>stageRibbons.includes(r.id));
    ribbonsBox.hidden=!earned.length;
    ribbonsBox.innerHTML=earned.map(r=>`<span class="ribbon-tag" title="${r.description}">${r.label}</span>`).join('');
  }
  const records=Object.values(saved.records),wings=records.reduce((total,r)=>total+r.medal,0);
  $('campaign-map-count').textContent=records.length+' / '+MISSIONS.length+' CLEARED · '+wings+' / '+(MISSIONS.length*3)+' WINGS';
  $('craft-model').textContent=cleanUi(AIRCRAFT[aircraft].model);$('craft-type').textContent=cleanUi(AIRCRAFT[aircraft].tag);
  const endlessBadge=$('endless-best');
  if(endlessBadge){
    const bw=progress.endless?.bestWave||0,sc=progress.stormSurge?.clears||0;
    endlessBadge.hidden=bw<=0&&sc<=0;
    const parts=[];
    if(bw>0)parts.push('NIGHT-SHIFT W'+bw+' · '+scoreText(progress.endless.bestScore));
    if(sc>0)parts.push('STORM-SURGE S'+progress.stormSurge.bestStage+' ('+sc+') · '+scoreText(progress.stormSurge.bestScore));
    if(parts.length)endlessBadge.textContent=parts.join(' · ');
  }
  $('best-flight').textContent='BEST '+scoreText(progress.best);$('craft-callsign').textContent=PILOTS[pilot].callsign;
  view?.setUpgrades?.(activeLoadout,progress.livery,progress.p2Livery||'stock');
  syncControlHints();updateSoundButtons();syncStorageNote();
}
function resumeAudio(){recoveryAudioHold=false;audio.setPaused(false);}
function relayBriefing(flight){
  return flight.relay ? `<div class="brief-intel"><b>Optional wingmate rescue</b><span>${flight.relay.briefing}</span></div>` : '';
}
function contractOffer(flight){
  const alternative=flight.signalOffer||flight.evacuationOffer;
  const contract=alternative||flight.contract;
  const selector=`<label class="contract-choice">Offered contract
    <select id="contract-choice">${alternative?`<option value="${alternative.type}">${alternative.title}</option>`:''}<option value="standard">${flight.contract.title}</option><option value="rescue-approach">Rescue approach · ${flight.approachOffer.title}</option></select></label>`;

  const cable=flight.mission.mapKind==='snow'?`<label class="contract-offer">
    <input id="cable-route" type="checkbox"><span><strong>Cable car rescue · Rescue 03</strong>
    <small>Fly east from base to the red cabin. Its roof climbs from 13 to 36 m and waits six seconds at each stop. Match its height to winch or cross its ring.</small></span></label>`:'';
  return `${cable}${selector}<label class="contract-offer">
    <input id="accept-contract" type="checkbox" aria-labelledby="contract-offer-title" aria-describedby="contract-terms">
    <span><strong id="contract-offer-title">Accept optional contract · ${contract.title}</strong>
    <small id="contract-terms">${contract.description} Earn +${contract.reward} once this flight.</small></span>
  </label>`;
}
function bindContractChoice(flight, holdCountdown){
  if(holdCountdown){
    $('cable-route')?.addEventListener('focus',holdCountdown);
    $('cable-route')?.addEventListener('change',holdCountdown);
  }
  const select=$('contract-choice');
  if(!select)return;
  if(holdCountdown)select.addEventListener('focus',holdCountdown);
  select.addEventListener('change',()=>{
    holdCountdown?.();
    const offer=select.value==='rescue-approach'?flight.approachOffer:select.value==='standard'?flight.contract:flight.signalOffer||flight.evacuationOffer;
    setText('contract-offer-title','Accept optional contract · '+offer.title);
    setText('contract-terms',`${offer.description} Earn +${offer.reward} once this flight.`);
  });
}
function applyContractChoice(flight){
  if($('cable-route')?.checked)flight.enableCableRescue();
  if(flight.signalOffer&&$('contract-choice')?.value==='signal-sweep')flight.chooseSignalContract();
  if($('contract-choice')?.value==='critical-evacuation')flight.chooseEvacuationContract();
  if($('contract-choice')?.value==='rescue-approach')flight.chooseApproachContract();
  if($('accept-contract').checked)flight.acceptContract();
}
function contractResult(contract){
  const earned=contract.status==='complete';
  const status=earned?'Complete':contract.status==='skipped'?'Skipped':'Incomplete';
  const result=contract.type==='critical-evacuation'
    ? earned?`${contract.passenger} delivered to base`:`${contract.passenger} · Base return ${status.toLowerCase()}`
    : contract.title;
  return `<p id="contract-result" class="sortie-record" data-earned="${earned}">
    <span>Contract · ${status}</span><b>${result} · +${earned?contract.reward:0} points</b>
  </p>`;
}
function beginFlying(){
  if(graphicsRecovery!=='ready'||game?.state!=='briefing')return;
  if(coopMode!=='solo'&&!game.coop?.enabled){
    const targetGame=game;
    (coopAttachPromise||ensureCoopAttached(targetGame,coopMode,false)).then(ok=>{
      if(ok&&targetGame===game&&game.state==='briefing')beginFlying();
    });
    return;
  }
  closeDialog();screen='playing';game.start();input.reset();input.setEnabled(true);accumulator=0;lastFrame=performance.now();$('game-canvas').focus({preventScroll:true});document.body.classList.add('playing');resumeAudio();audio.setWeather(game.mission.weather,true);audio.triggerStartupSpool?.();audio.play('boost');
  const hint=`${missionBoss(game.mission).toUpperCase()} GUARDS THE FINAL RESCUE`;
  toast(`LEVEL ${game.stage+1} · ${game.mission.name.toUpperCase()} : ${hint}`,4800,'neutral','missionIntro');
}
function updateDeckReadiness(state='preparing'){
  const el=$('deck-readiness');
  if(!el)return;
  el.dataset.ready=state;
  el.textContent=state==='ready'?'3D DECK READY':state==='loading'?'SPINNING UP 3D DECK...':'HANGAR READY · PREPARING 3D';
}
function showFlightViewFailure(error){
  console.error('Flight deck 3D initialization failed',error);
  pendingLaunch=null;
  $('loading').hidden=true;
  $('fatal-message').textContent='The flight deck could not start. Reload to try again. Your saved campaign is kept on this browser.';
  $('fatal').hidden=false;
  $('fatal').focus({preventScroll:true});
  return null;
}
function finalizeFlightViewInit(created){
  if(view&&view!==created){created.dispose?.();return view;}
  if(graphicsRecovery!=='ready'){created.dispose?.();return null;}
  rebindGraphicsRestored?.();
  view=created;
  viewReady=true;
  qualityController=new AdaptiveQuality(settings.quality,{touch:touchMode(),coarsePointer:touchMode(),hover:Boolean(globalThis.matchMedia?.('(hover:hover)')?.matches),compatibility:created.compatibility,softwareGl:Boolean(created.isSoftwareGl),gpuRenderer:created.gpuRenderer||''});
  chooseQuality(settings.quality);
  if(highEffectsRequested){
    chooseQuality('high');
    created.setHighEffectsReviewMode?.(true);
  }
  const menuStage=patrolMode==='daily'?dailyMutatorForDate().stage:selectedMission;
  created.setMenu(pilot,menuStage,aircraft);
  created.setHangarCoopPreview?.(coopMode!=='solo',pilot==='niko'?'kyrie':'niko',progress.p2Livery||'stock');
  created.warmMissionShaders?.({stage:menuStage,mission:MISSIONS[menuStage]});
  updateDeckReadiness('ready');
  const queued=pendingLaunch;
  pendingLaunch=null;
  if(queued)queued();
  return view;
}
function completeFlightViewInit(FlightViewCtor){
  if(view)return view;
  updateDeckReadiness('loading');
  const created=new FlightViewCtor($('game-canvas'),settings);
  if(created.compatibility&&created.readyPromise){
    return created.readyPromise
      .then(()=>finalizeFlightViewInit(created))
      .catch(error=>{created.dispose?.();return showFlightViewFailure(error);});
  }
  return finalizeFlightViewInit(created);
}
function initFlightView(){
  if(view)return view;
  if(viewInitPromise)return viewInitPromise;
  if(typeof FlightView==='function'){
    try{
      const res=completeFlightViewInit(FlightView);
      if(res&&typeof res.then==='function'){
        viewInitPromise=res.finally(()=>{viewInitPromise=null;});
        return viewInitPromise;
      }
      return res;
    }catch(error){return showFlightViewFailure(error);}
  }
  updateDeckReadiness('loading');
  viewInitPromise=import('./view.js')
    .then(mod=>{
      if(view)return view;
      if(graphicsRecovery!=='ready')return null;
      return completeFlightViewInit(mod.FlightView);
    })
    .catch(error=>showFlightViewFailure(error))
    .finally(()=>{viewInitPromise=null;});
  return viewInitPromise;
}
function enterMission(next,autoStart=false){
  if(graphicsRecovery!=='ready')return;
  if(!view){
    pendingLaunch=()=>enterMission(next,autoStart);
    initFlightView();
    return;
  }
  transition=null;game=next;selectedMission=next.stage;recentPickup=null;hitstopElapsed=0;activeFlightInputSec=0;
  renderInterpolator?.reset();
  hudNotifications?.clear(nowMs(),$('toast'));flightSchoolSeq?.reset(nowMs());toastUntil=0;
  game.reduceMotion=Boolean(settings.reduceMotion);
  game.smartAltitude=settings.smartAltitude!==false;
  game.assistMode={...(settings.assistMode||{})};
  game.assist=toGameAssist(settings.assistMode);
  if(!next.endless&&!next.dailyChallenge&&!next.stormSurge){markMissionStarted(progress,next.aircraft,next.difficulty,next.stage);persist();}
  entrySnapshot={score:next.score,totalRescued:next.totalRescued,totalKills:next.totalKills,perfectRescues:next.perfectRescues||0};
  damageArcTimers.top=damageArcTimers.right=damageArcTimers.bottom=damageArcTimers.left=0;
  hitConfirmTimer=0;killConfirmTimer=0;
  screen='briefing';$('menu').hidden=true;$('hud').hidden=false;view.setVisor?.(false);view.setGame(game);view.setUpgrades?.(next.upgrades,progress.livery,progress.p2Livery||'stock');view.warmMissionShaders?.(game);qualityController?.notifyShaderCompile?.(2.2);audio.setAircraft(game.aircraft);audio.setBiome?.(game.mission.mapKind);audio.setMissionAudioProfile?.({stage:game.stage,biome:game.mission.mapKind,mode:'mission',musicFamily:game.mission?.audioProfile?.musicFamily});audio.setBossActive?.(false);audio.setHotExfil?.(false);audio.setThreat?.();resumeAudio();audio.setWeather(game.mission.weather,false);audio.setIntensity(.15);audio.setRotor({speed:.3,active:true,boost:false,hpRatio:1});
  if(input)input.coopActive=false;
  audio?.setCoopActive?.(false);
  const coopReq=coopMode!=='solo'?ensureCoopAttached(game,coopMode,false):null;
  $('hud').dataset.mapKind=game.mission.mapKind;
  document.body.classList.toggle('airplane-mode',game.aircraft==='airplane');syncControlHints();
  const m=game.mission,plane=game.aircraft==='airplane',guide=fieldGuide(m),record=campaign().records[m.index];
  if(autoStart){
    if(coopReq&&!game.coop?.enabled){
      coopReq.then(ok=>{if(ok&&game===next){beginFlying();updateHUD();}});
      return;
    }
    beginFlying();updateHUD();return;
  }
  const mutInfo=next.mutator&&next.mutator!=='none'?DAILY_MUTATORS[next.mutator]:null;
  const activeSpecs=Object.entries(next.loadoutEffects?.activeKeystones||{}).filter(([,id])=>Boolean(id)).map(([track,id])=>getSpecialistKeystone(track,id)?.name).filter(Boolean);
  const kicker=next.dailyChallenge?`Daily Sortie · ${mutInfo?.name||''}`:next.stormSurge?`Storm Surge · Level ${String(m.index+1).padStart(2,'0')} / ${MISSIONS.length}`:next.endless?`Night-Shift Endless · Wave ${String(next.wave||1).padStart(2,'0')}`:`Level ${String(m.index+1).padStart(2,'0')} / ${MISSIONS.length} · Mission briefing`;
  dialog(kicker,m.name,next.dailyChallenge?`${m.description} Daily mutator: ${mutInfo?.description||''}`:next.stormSurge?`${m.description} ${STORM_SURGE_CONFIG.description}`:next.endless?`${m.description} Endless waves escalate threat and patrol density after every clear.`:m.description);
  const control=plane
    ? pairedHint('A / D to bank. W / S to change speed.','Move the stick sideways to bank, up or down to change speed.')
    : pairedHint('Fly with WASD or the arrow keys.','Fly with the left stick.');
  const height=pairedHint('R climbs. F descends.','Hold UP to climb or DOWN to descend.');
  const rescue=plane?'Fly through the green rings, including moving targets.':'Release movement above a green ring to lower the winch.';
  const personalBest=record
    ? '★'.repeat(record.medal)+' · '+scoreText(record.score)+(record.bestTime?' · '+formatTime(record.bestTime):'')
    : 'Under 3:10 with less than 45 damage';
  const exfilStep=next.hotExtractionEnabled?' After the last pickup, sprint back to the blue H for hot extraction.':'';
  $('dialog-content').innerHTML=`
    <ol class="brief-route">
      <li><b>Rescue ${game.totalRescues} survivors</b><span>${control} ${height} ${rescue}</span></li>
      <li><b>Defeat ${missionBoss(m)}</b><span>The boss guards the last survivor. Once the ring opens, return for the final pickup.${exfilStep}</span></li>
    </ol>
    ${relayBriefing(game)}
    ${contractOffer(game)}
    ${game.stageTwist?`<div class="brief-intel"><b>${game.stageTwist.title}</b><span>${game.stageTwist.brief}</span></div>`:''}
    <div class="brief-intel"><b>${guide.label}</b><span>${guide.hint}</span></div>
    <div class="brief-intel"><b>Mod · ${TACTICAL_MODS[game.tacticalMod]?.name||'Standard Issue'}</b><span>${TACTICAL_MODS[game.tacticalMod]?.summary||''}</span></div>
    ${activeSpecs.length?`<div class="brief-intel"><b>Specialist Keystones Active</b><span>${activeSpecs.join(' · ')}</span></div>`:''}
    ${next.stormSurge?`<div class="brief-intel"><b>${STORM_SURGE_CONFIG.tag}</b><span>${STORM_SURGE_CONFIG.description}</span></div>`:''}
    ${game.riskMod&&game.riskMod!=='none'?`<div class="brief-intel"><b>Risk · ${RISK_MODIFIERS[game.riskMod]?.name||''}</b><span>${RISK_MODIFIERS[game.riskMod]?.summary||''}</span></div>`:''}
    ${mutInfo?`<div class="brief-intel"><b>Daily Mutator · ${mutInfo.name}</b><span>${mutInfo.description}</span></div>`:''}
    <p class="sortie-hint">${pairedHint('Space assists your aim. E fires a rocket. Q raises your shield. N toggles NVG visor. B cycles wingmate doctrine.','Hold FIRE to aim and shoot. Tap ROCKET or SHIELD.')} Cabin holds ${game.cabinCapacity} crew; hover or pass over the blue H to offload and repair.</p>
    <div class="sortie-record"><span>${record?'Personal best':'Gold wings'}</span><b>${personalBest}</b></div>`;
  bindContractChoice(game);
  action('LET’S FLY ↗',()=>{
    applyContractChoice(game);
    beginFlying();
  },true);action('BACK TO HANGAR',goMenu);focusDialog();updateHUD();
}
function startMission(){
  if(graphicsRecovery!=='ready')return;
  let nextGame=null;
  const specs=cleanSpecializations(progress.specializations);
  const assistCfg=toGameAssist(settings.assistMode);
  if(patrolMode==='daily'){
    const dailyInfo=dailyMutatorForDate();
    audioUnlock();
    const stageUpgrades=loadoutForStage(campaign(),dailyInfo.stage);
    nextGame=attachProgressionState(new FlightGame({pilot,difficulty,aircraft,tacticalMod,riskMod,mutator:dailyInfo.mutatorId,dailyChallenge:true,dailyDateKey:dailyInfo.dateKey,hotExtraction:true,urgentRescues:true,missionOverhaul:true,stage:dailyInfo.stage,endless:false,reduceMotion:settings.reduceMotion,smartAltitude:settings.smartAltitude,upgrades:stageUpgrades,specializations:specs,assist:assistCfg}),stageUpgrades);
  }else if(patrolMode==='storm_surge'){
    if(!isStormSurgeUnlocked(progress))return;
    audioUnlock();
    const stageUpgrades=loadoutForStage(campaign(),selectedMission);
    nextGame=attachProgressionState(new FlightGame({pilot,difficulty,aircraft,tacticalMod,riskMod,mutator:'dense_blizzard',hotExtraction:true,urgentRescues:true,missionOverhaul:true,stage:selectedMission,endless:false,reduceMotion:settings.reduceMotion,smartAltitude:settings.smartAltitude,upgrades:stageUpgrades,specializations:specs,stormSurge:true,assist:assistCfg}),stageUpgrades,{stormSurge:true});
  }else{
    if(selectedMission>campaign().unlocked)return;
    audioUnlock();
    const stageUpgrades=loadoutForStage(campaign(),selectedMission);
    nextGame=attachProgressionState(new FlightGame({pilot,difficulty,aircraft,tacticalMod,riskMod,hotExtraction:patrolMode==='campaign',urgentRescues:true,missionOverhaul:patrolMode!=='endless',stage:selectedMission,endless:patrolMode==='endless',reduceMotion:settings.reduceMotion,smartAltitude:settings.smartAltitude,upgrades:stageUpgrades,specializations:specs,assist:assistCfg}),stageUpgrades);
  }
  const hotLaunch=Boolean(typeof shouldHotLaunchFirstSortie==='function'&&shouldHotLaunchFirstSortie({progress,selectedMission,patrolMode,hangarSynced:hangarMenuSynced}));
  if(!view){
    pendingLaunch=()=>enterMission(nextGame,hotLaunch);
    updateDeckReadiness('loading');
    if(typeof setTimeout==='function')setTimeout(()=>{if(!view&&graphicsRecovery==='ready')initFlightView();},0);
    else initFlightView();
    return;
  }
  enterMission(nextGame,hotLaunch);
}
function goMenu(){transition=null;pendingLaunch=null;hitstopElapsed=0;prevDropInDown=false;renderInterpolator?.reset();hudNotifications?.clear(nowMs(),$('toast'));toastUntil=0;saveScore();clearInputs();if(input)input.coopActive=false;audio?.setCoopActive?.(false);screen='menu';game=null;selectedMission=resumeStageFor(campaign());closeDialog();$('hud').hidden=true;$('menu').hidden=false;view?.setVisor?.(false);view?.setMenu?.(pilot,selectedMission,aircraft);audio.setAircraft(aircraft);audio.setMissionAudioProfile?.({mode:'hangar'});audio.setBossActive?.(false);audio.setHotExfil?.(false);audio.setThreat?.();resumeAudio();audio.setWeather(null,false);audio.setRotor({active:false,speed:0,boost:false});audio.setIntensity(.05);syncMenu();updateDeckReadiness(view?'ready':'preparing');$('launch').focus({preventScroll:true});}
function resume(){if(graphicsRecovery!=='ready'||!game||game.state!=='paused')return;closeDialog();screen='playing';game.resume();input.reset();input.setEnabled(true);audioUnlock();resumeAudio();audio.setWeather(game.mission.weather,true);document.body.classList.add('playing');$('game-canvas').focus({preventScroll:true});}
function pause(){if(!game||game.state!=='playing')return;game.pause();screen='paused';audio.setPaused(true);showPause();}
function showEndlessDraft(){
  const options=Array.isArray(game?.pendingDraft)?game.pendingDraft:game?.pendingDraft?.options;
  if(!game?.endless||!options?.length)return;
  const draft=[...options];
  game.pause();screen='draft';clearInputs();audio.setPaused(true);playUiCue('endlessDraft');
  dialog(`Night-Shift Endless · Wave ${game.wave}`,'Choose a tactical perk','Install 1 of 3 combat systems for this Endless deployment.');
  $('dialog-content').innerHTML=`<div class="draft-grid">${draft.map(p=>`
    <button class="draft-card" data-perk="${p.id}">
      <span>${p.tag}</span>
      <strong>${p.name}</strong>
      <small>${p.description}</small>
    </button>`).join('')}</div>`;
  $('dialog-content').querySelectorAll('[data-perk]').forEach(btn=>btn.addEventListener('click',()=>{
    const id=btn.dataset.perk;
    const picked=draft.find(p=>p.id===id);
    game.applyEndlessPerk(id);
    if(audioStarted)playUiCue('perkPicked');
    if(picked)toast(`PERK ACTIVE · ${picked.name.toUpperCase()}`,2400,'perfect','perkPicked');
    resume();
    updateHUD();
  }));
  focusDialog($('dialog-content').querySelector('[data-perk]'));
}
function showPause(){
  const remaining=game.totalRescues-game.rescuedCount;
  const instruction=game.target===game.mission.base&&game.contract.type==='critical-evacuation'&&game.contract.status==='active'
    ? `${game.contract.passenger} is aboard. Return to the blue H at 22 m or lower for ${game.aircraft==='airplane'?'a supply pass':'a steady hover'}.`
    : game.finalRescueLocked
    ? `Defeat ${missionBoss(game.mission)} to open the final rescue ring.`
    : game.target.type==='approach-gate'?`Cross the amber gate at ${game.target.label}, ${game.target.y} m. You can circle back for another pass.`
    : game.bossDefeated&&remaining===1?'The final rescue ring is open. Bring the last survivor home.'
    : `Follow the green rescue beacon. ${remaining} ${remaining===1?'survivor remains':'survivors remain'}.`;
  dialog(`Level ${game.stage+1} / ${MISSIONS.length} · Flight paused`,game.mission.name,instruction);
  $('dialog-content').innerHTML=flightStats([
    [game.rescuedCount+' / '+game.totalRescues,'Rescued'],
    [formatTime(game.time),'Flight time'],[scoreText(game.score),'Score'],[game.lives,'Lives left']
  ]);
  action('BACK TO THE SKY ↗',resume,true);action('FLIGHT SCHOOL',()=>showManual(true));action('SETTINGS',()=>showSettings(true));action('HANGAR',confirmMenu);focusDialog();
}
function confirmMenu(){dialog('RETURN TO HANGAR','End this flight?','Completed districts and your best score stay saved. Your current district will restart on your next flight.');action('KEEP FLYING',resume,true);action('RETURN TO HANGAR',goMenu);focusDialog();}
function showManual(paused=false){
  const plane=(paused?game.aircraft:aircraft)==='airplane';
  screen=paused?'manual':'manual-menu';
  dialog('A LITTLE COURAGE. A WHOLE SKY.','Flight school',plane?'Your airplane keeps moving. Bank through green skyhook rings, even on moving boats, trains, and convoys.':'Fly above a green rescue ring and let go of movement. Match the moving deck and lower the winch.');
  const keyboard=plane?[['A / D · ← / →','Bank left or right'],['W / S · ↑ / ↓','Speed up or slow down'],['MOUSE + CLICK','Fire in the forward arc'],['SPACE','Assisted fire at a drone ahead']]:[['WASD / ARROWS','Fly in any direction'],['RELEASE MOVEMENT','Match the rescue and lower the winch'],['MOUSE + CLICK','Aim and hold to fire'],['SPACE','Assisted fire at a nearby drone']];
  keyboard.push(['R / F','Climb / descend. Release to level out.'],['E / RIGHT CLICK','Launch a guided rocket'],['SHIFT','Boost (tap near shots to Evade)'],['Q','Shield for 3 seconds'],['X','Countermeasure flares (decoy incoming fire)'],['V','Coolant purge (cool heat bursts & boost winch)'],['G','Command active wingmate strike or drop'],['B','Cycle wingmate doctrine (Escort / Breaker / Pathfinder)'],['N','Toggle Thermal / Night-Vision visor'],['C','Cycle camera view'],['ESC / P','Pause the flight'],['M','Toggle sound']);
  const touch=plane?[['LEFT / RIGHT','Bank with the left stick'],['STICK UP / DOWN','Change speed with the left stick']]:[['LEFT STICK','Fly in any direction'],['LET GO','Match a rescue and lower the winch']];
  touch.push(['▲ UP / ▼ DOWN','Hold to climb or descend. Release to level out.'],['HOLD FIRE',plane?'Assisted shots in front of your plane':'Assisted shots toward nearby drones'],['TAP ROCKET','Launch a guided rocket'],['HOLD BOOST','Speed up; recharges when released'],['TAP SHIELD','3 seconds of protection'],['TAP FLARE','Decoy incoming missiles and break spotlight lock'],['TAP COOLANT','Purge icing/heat stress and boost winch speed'],['TAP RELAY','Command active wingmate strike or supply drop'],['Ⅱ BUTTON','Pause and open settings']);
  const rows=items=>items.map(([key,label])=>'<div><kbd>'+key+'</kbd><span>'+label+'</span></div>').join('');
  $('dialog-content').innerHTML='<div class="manual-grid keyboard-specific">'+rows(keyboard)+'</div><div class="manual-grid touch-specific">'+rows(touch)+'</div><p class="caption-note keyboard-specific">Controller: Left Stick flies · Right Stick aims · RB / D-Pad Up climb · LB / D-Pad Down descend · RT/A fire · LT/X rocket salvo · B shield · Y flare · R3 coolant · D-Pad Right wingmate relay · D-Pad Left / View doctrine (hold View visor, View+Y camera) · L3 boost · Menu pause.</p><p class="perfect-tip"><strong>✦ PERFECT RESCUE · +250</strong><span>'+(plane?'Avoid hits and fly through the center of a moving skyhook ring.':'Stay centered above a moving deck. Finish the winch without taking a hit.')+'</span></p><section class="patrol-school" aria-label="Enemy patrol guide"><h3>Know your patrols</h3><div class="patrol-guide"><article data-role="chaser"><span>KEEP MOVING</span><strong>Chaser &amp; Jammer</strong><p>Jammers scramble radar and harden nearby foes: drop them early.</p></article><article data-role="escort"><span>FLY AROUND IT</span><strong>Shield &amp; Flak AA</strong><p>Flak shells punish altitude &gt;24 m. Fly low under cover.</p></article><article data-role="bomber"><span>LEAVE THE RING</span><strong>Bomber &amp; Pylons</strong><p>Clear orange rings before blast. Break boss Relay Pylons first!</p></article></div></section><section class="boss-school"><span>CABIN CAPACITY &amp; BOSS PHASES</span><strong>Bring squads home. Break the boss relays.</strong><p>Your cabin holds 4-6 survivors at once: offload at the blue H to repair hull. Named bosses deploy Shield Relay Pylons at 60% and 30% HP; shatter the cyan crystals, then '+(plane?'fly through the final ring':'lower the winch')+' to finish.</p></section><div class="flight-record"><span>CHASE YOUR PERSONAL BEST</span><strong>Gold: under 3:10 and less than 45 damage.</strong><small>Silver: less than 160 damage. Every completed rescue mission earns wings. Your best time, score, and medal stay on the map card.</small></div><p class="manual-note"><strong>'+MISSIONS.length+' maps. '+CAMPAIGN_RESCUES+' people to save.</strong> Snow, rain, fire and ash make each route different. Leave marked hazard rings before the warning ends. Boss defeated + everyone rescued = level complete.<br><br>Choose an upgrade between levels. After level '+MISSIONS.length+', the campaign ends until you choose to replay. '+(plane?'Fly over the blue base to repair and reload.':'Hover above the blue H to repair and reload.')+'<br><br>Continue returns you to your current level with saved upgrades. It starts that mission fresh. Back up or restore progress in Settings.</p>';
  action(paused?'BACK TO FLIGHT':'READY FOR TAKEOFF',()=>{if(paused)resume();else{screen='menu';closeDialog();$('launch').focus();}},true);focusDialog();
}
function showSettings(paused=false){
  screen=paused?'settings':'settings-menu';
  dialog('YOUR FLIGHT DECK','Make it your own.','Tune the flight, keep your progress, and make the controls comfortable.');
  const checked=value=>value?'checked':'',selected=value=>settings.quality===value?'selected':'';
  const selAudio=v=>(settings.audioPreset||'theater')===v?'selected':'';
  const selSpatial=v=>(settings.spatialAudio||'hrtf')===v?'selected':'';
  const selRadio=v=>(settings.radioVoice||'on')===v?'selected':'';
  const volRows=AUDIO_BUSES.map(bus=>{
    const pct=Math.round((settings.volumes?.[bus]??1)*100);
    const label={master:'Master volume',music:'Music bus',sfx:'Effects bus',ambience:'Ambience bus'}[bus];
    const hint={master:'Overall mix ceiling',music:'Synth score intensity',sfx:'Weapons, engines and alerts',ambience:'Wind, weather and environment'}[bus];
    return `<label class="setting-row"><span>${label}<small>${hint} (<b id="setting-vol-${bus}-val">${pct}%</b>)</small></span><input id="setting-vol-${bus}" type="range" min="0" max="100" step="1" value="${pct}"></label>`;
  }).join('');
  const assist=normalizeAssistSafe(settings.assistMode);
  const keyDefs=typeof DEFAULT_KEY_BINDINGS==='object'?DEFAULT_KEY_BINDINGS:{};
  const gpDefs=typeof DEFAULT_GAMEPAD_BINDINGS==='object'?DEFAULT_GAMEPAD_BINDINGS:{};
  const actionsList=typeof REBINDABLE_ACTIONS!=='undefined'?REBINDABLE_ACTIONS:[];
  const keyLabel=(id)=>typeof formatKeyCodeLabel==='function'?formatKeyCodeLabel(settings.keyMap?.[id]||keyDefs[id]):(settings.keyMap?.[id]||'KEY');
  const gpLabel=(id)=>typeof formatGamepadButtonLabel==='function'?formatGamepadButtonLabel(settings.gamepadMap?.[id]!==undefined?settings.gamepadMap[id]:gpDefs[id]):'PAD';
  const assistHtml='<section class="assist-tools" aria-label="Co-Pilot Assist"><span class="field-label">CO-PILOT ASSIST &amp; ACCESSIBILITY</span><p>Modular flight assists so every pilot can enjoy all 10 campaign sectors at their own pace.</p><label class="setting-row"><span>Extra hull reserve (Infinite lives)<small>Replenishes spare airframes on hull loss without restarting the mission</small></span><input id="setting-assist-lives" type="checkbox" '+checked(assist.infiniteLives)+'></label><label class="setting-row"><span>Calm hazards (-30% threat pressure)<small>Softens incoming enemy fire cadence and hazard damage</small></span><input id="setting-assist-calm" type="checkbox" '+checked(assist.calmHazards)+'></label><label class="setting-row"><span>Auto-flare &amp; shield guard<small>Automatically deploys ready flares on high SAM lock and shield on critical hits</small></span><input id="setting-assist-counter" type="checkbox" '+checked(assist.autoCountermeasures)+'></label><label class="setting-row"><span>Assisted aim &amp; hover station-keeping<small>Widens cannon assist arc and steadies helicopter drift over rescue beacons</small></span><input id="setting-assist-aim" type="checkbox" '+checked(assist.aimBankAssist)+'></label><label class="setting-row"><span>Steady Frostline cableway<small>Stabilizes Stage 5 alpine gondola sway during pickups</small></span><input id="setting-assist-gondola" type="checkbox" '+checked(assist.steadyGondola)+'></label><label class="setting-row"><span>High-contrast telegraphs &amp; HUD<small>Solid high-luminance borders and enlarged shape markers for low-vision clarity</small></span><input id="setting-high-contrast" type="checkbox" '+checked(settings.highContrast)+'></label></section>';
  const remapHtml=actionsList.length?`<details id="remap-drawer" class="remap-tools"><summary><span>Customize keyboard &amp; controller</span><b>+</b></summary><div class="remap-grid">${actionsList.map(a=>`<div class="remap-row"><span>${a.label}</span><button type="button" data-rebind-key="${a.id}" aria-label="Rebind ${a.label} key">KEY: ${keyLabel(a.id)}</button><button type="button" data-rebind-gp="${a.id}" aria-label="Rebind ${a.label} controller button">PAD: ${gpLabel(a.id)}</button></div>`).join('')}</div><button id="reset-bindings" type="button" class="secondary">RESET DEFAULT CONTROLS</button></details>`:'';
  $('dialog-content').innerHTML='<label class="setting-row"><span>Sound effects<small>Engines, weather, rescue signals and warnings</small></span><input id="setting-sound" type="checkbox" '+checked(!settings.muted)+'></label><label class="setting-row"><span>Original soundtrack<small>A quiet synth score that builds with the action</small></span><input id="setting-music" type="checkbox" '+checked(settings.music)+'></label>'+volRows+'<label class="setting-row"><span>Dynamic range<small>Full Theater dynamics or warmer Night / Laptop mix</small></span><select id="setting-audio-preset"><option value="theater" '+selAudio('theater')+'>Full Theater</option><option value="night" '+selAudio('night')+'>Night / Laptop</option></select></label><label class="setting-row"><span>Spatial audio<small>3D HRTF for headphones or Clean Stereo for speakers</small></span><select id="setting-spatial-audio"><option value="hrtf" '+selSpatial('hrtf')+'>3D HRTF Headphones</option><option value="stereo" '+selSpatial('stereo')+'>Clean Stereo Speakers</option></select></label><label class="setting-row"><span>Radio dispatch &amp; captions<small>1:1 VHF tactical captions and cockpit callout verbosity</small></span><select id="setting-radio-voice"><option value="on" '+selRadio('on')+'>Full Radio + Captions</option><option value="brief" '+selRadio('brief')+'>Tactical Brief</option><option value="off" '+selRadio('off')+'>Critical Alerts Only</option></select></label><label class="setting-row"><span>Visual quality<small>5-tier graphics scaling with hover-aware Auto adaptation</small></span><select id="setting-quality"><option value="auto" '+selected('auto')+'>Auto (Adaptive)</option><option value="ultra" '+selected('ultra')+'>Ultra</option><option value="high" '+selected('high')+'>High</option><option value="balanced" '+selected('balanced')+'>Balanced</option><option value="performance" '+selected('performance')+'>Performance</option><option value="low" '+selected('low')+'>Low-Power</option></select></label><label class="setting-row"><span>Flight camera<small>Ember Ridge opens with a close valley view</small></span><select id="setting-camera"><option value="mission">Mission default</option><option value="close">Close chase</option><option value="overview">Overhead</option></select></label><label class="setting-row"><span>Flight guidance<small>Helpful cues for controls, repairs and the last rescue</small></span><input id="setting-coach" type="checkbox" '+checked(settings.coach)+'></label><label class="setting-row"><span>Smart Altitude Assist<small>Gently guides cruise altitude above terrain and rescue rings</small></span><input id="setting-smart-altitude" type="checkbox" '+checked(settings.smartAltitude!==false)+'></label><label class="setting-row"><span>Holiday base lights<small>String festive twinkling lights around Home Base hangar and pad</small></span><input id="setting-holiday" type="checkbox" '+checked(settings.holidayLights)+'></label><label class="setting-row"><span>Reduce motion<small>Steady camera and quieter flight effects</small></span><input id="setting-motion" type="checkbox" '+checked(settings.reduceMotion)+'></label>'+assistHtml+remapHtml+'<section class="save-tools"><span class="field-label">YOUR CAMPAIGN</span><p>Keep a copy of all aircraft, difficulty, upgrade and medal progress.</p><div><button id="save-backup" class="secondary">BACK UP PROGRESS ↓</button><button id="load-backup" class="secondary" '+(paused?'disabled':'')+'>RESTORE A BACKUP ↑</button><input id="restore-file" type="file" accept=".json,application/json" hidden></div><small id="backup-status" role="status">'+(saveStatus==='unavailable'?'Browser saving is unavailable. Download a backup before leaving.':paused?'Return to the hangar to restore a backup.':'Progress is saved on this browser. A downloaded backup can move it to another one.')+'</small></section><p class="caption-note">Headphones bring out the engines and weather. If sound is silent, check the device volume and the game sound button.</p>';
  $('setting-sound').onchange=e=>{settings.muted=!e.target.checked;audioUnlock();audio.setMuted(settings.muted);updateSoundButtons();persist();};
  $('setting-music').onchange=e=>{settings.music=e.target.checked;audioUnlock();audio.setMusicEnabled(settings.music);persist();};
  for(const bus of AUDIO_BUSES){
    const slider=$(`setting-vol-${bus}`);
    if(!slider)continue;
    const onVolumeChange=preview=>{
      const next=clamp(Number(slider.value)/100,0,1);
      attachSettingProp(settings,'volumes',{...settings.volumes,[bus]:next},true);
      const valEl=$(`setting-vol-${bus}-val`);
      if(valEl)valEl.textContent=`${Math.round(next*100)}%`;
      audioUnlock();applyBusVolumes();
      if(preview){if(typeof audio?.playSliderPreview==='function')audio.playSliderPreview(bus);else playUiCue('uiSelect');}
      persist();
    };
    slider.oninput=()=>onVolumeChange(false);
    slider.onchange=()=>onVolumeChange(true);
  }
  const audioPresetEl=$('setting-audio-preset');
  if(audioPresetEl)audioPresetEl.onchange=e=>{attachSettingProp(settings,'audioPreset',e.target.value==='night'?'night':'theater',true);audioUnlock();applyAudioPreferences();playUiCue('uiSelect');persist();};
  const spatialEl=$('setting-spatial-audio');
  if(spatialEl)spatialEl.onchange=e=>{attachSettingProp(settings,'spatialAudio',e.target.value==='stereo'?'stereo':'hrtf',true);audioUnlock();applyAudioPreferences();playUiCue('uiSelect');persist();};
  const radioEl=$('setting-radio-voice');
  if(radioEl)radioEl.onchange=e=>{attachSettingProp(settings,'radioVoice',['on','brief','off'].includes(e.target.value)?e.target.value:'on',true);applyAudioPreferences();playUiCue('uiSelect');persist();};
  $('setting-quality').onchange=e=>{chooseQuality(e.target.value);persist();};
  $('setting-camera').value=settings.camera;
  $('setting-camera').onchange=e=>{settings.camera=e.target.value;persist();};
  const smartBox=$('setting-smart-altitude');
  if(smartBox)smartBox.onchange=e=>{attachSettingProp(settings,'smartAltitude',e.target.checked,true);if(game)game.smartAltitude=settings.smartAltitude;persist();};
  const holidayBox=$('setting-holiday');
  if(holidayBox)holidayBox.onchange=e=>{attachSettingProp(settings,'holidayLights',Boolean(e.target.checked),true);playUiCue('uiSelect');persist();};
  $('setting-motion').onchange=e=>{settings.reduceMotion=e.target.checked;if(game)game.reduceMotion=settings.reduceMotion;persist();};
  $('setting-coach').onchange=e=>{settings.coach=e.target.checked;persist();};
  const hcBox=$('setting-high-contrast');
  if(hcBox)hcBox.onchange=e=>{attachSettingProp(settings,'highContrast',Boolean(e.target.checked),true);applyAccessibilityAndBindings();playUiCue('uiSelect');persist();};
  for(const [boxId,field] of [['setting-assist-lives','infiniteLives'],['setting-assist-calm','calmHazards'],['setting-assist-counter','autoCountermeasures'],['setting-assist-aim','aimBankAssist'],['setting-assist-gondola','steadyGondola']]){
    const box=$(boxId);
    if(!box)continue;
    box.onchange=e=>{
      const nextAssist={...normalizeAssistSafe(settings.assistMode),[field]:Boolean(e.target.checked)};
      attachSettingProp(settings,'assistMode',nextAssist,true);
      if(game)game.assistMode={...nextAssist};
      playUiCue('uiSelect');
      persist();
    };
  }
  const refreshRemapLabels=()=>{
    $('dialog-content').querySelectorAll?.('[data-rebind-key]')?.forEach?.(btn=>{
      const id=btn.dataset.rebindKey;
      btn.dataset.listening='false';
      btn.textContent='KEY: '+keyLabel(id);
    });
    $('dialog-content').querySelectorAll?.('[data-rebind-gp]')?.forEach?.(btn=>{
      const id=btn.dataset.rebindGp;
      btn.dataset.listening='false';
      btn.textContent='PAD: '+gpLabel(id);
    });
  };
  $('dialog-content').querySelectorAll?.('[data-rebind-key]')?.forEach?.(btn=>btn.addEventListener('click',()=>{
    cancelPendingRebind();
    refreshRemapLabels();
    const actId=btn.dataset.rebindKey;
    btn.dataset.listening='true';
    btn.textContent='PRESS KEY...';
    const onKey=ev=>{
      ev.preventDefault?.();
      ev.stopImmediatePropagation?.();
      cancelPendingRebind();
      if(ev.code!=='Escape'&&typeof assignKeyBinding==='function'){
        const updated=assignKeyBinding(settings.keyMap,actId,ev.code,keyDefs);
        attachSettingProp(settings,'keyMap',updated,true);
        applyAccessibilityAndBindings();
        syncControlHints();
        playUiCue('uiSelect');
        persist();
      }
      refreshRemapLabels();
    };
    globalThis.window?.addEventListener?.('keydown',onKey,true);
    activeRebindCleanup=()=>{globalThis.window?.removeEventListener?.('keydown',onKey,true);};
  }));
  $('dialog-content').querySelectorAll?.('[data-rebind-gp]')?.forEach?.(btn=>btn.addEventListener('click',()=>{
    cancelPendingRebind();
    refreshRemapLabels();
    const actId=btn.dataset.rebindGp;
    btn.dataset.listening='true';
    btn.textContent='PRESS PAD...';
    let rafId=0,stopped=false;
    const onEsc=ev=>{if(ev.code==='Escape'){ev.preventDefault?.();cancelPendingRebind();refreshRemapLabels();}};
    const poll=()=>{
      if(stopped)return;
      const pads=globalThis.navigator?.getGamepads?.()||[];
      for(const pad of pads){
        if(!pad?.connected)continue;
        const len=Math.min(16,pad.buttons?.length||0);
        for(let i=0;i<len;i++){
          if(i===9)continue;
          if(pad.buttons[i]?.pressed||(pad.buttons[i]?.value??0)>0.5){
            cancelPendingRebind();
            if(typeof assignGamepadBinding==='function'){
              const updated=assignGamepadBinding(settings.gamepadMap,actId,i,gpDefs);
              attachSettingProp(settings,'gamepadMap',updated,true);
              applyAccessibilityAndBindings();
              playUiCue('uiSelect');
              persist();
            }
            refreshRemapLabels();
            return;
          }
        }
      }
      if(typeof requestAnimationFrame==='function')rafId=requestAnimationFrame(poll);
    };
    globalThis.window?.addEventListener?.('keydown',onEsc,true);
    if(typeof requestAnimationFrame==='function')rafId=requestAnimationFrame(poll);
    activeRebindCleanup=()=>{
      stopped=true;
      if(rafId&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(rafId);
      globalThis.window?.removeEventListener?.('keydown',onEsc,true);
    };
  }));
  const resetBindBtn=$('reset-bindings');
  if(resetBindBtn)resetBindBtn.onclick=()=>{
    cancelPendingRebind();
    attachSettingProp(settings,'keyMap',{},false);
    attachSettingProp(settings,'gamepadMap',{},false);
    applyAccessibilityAndBindings();
    syncControlHints();
    refreshRemapLabels();
    playUiCue('uiSelect');
    persist();
  };
  $('save-backup').onclick=exportProgress;
  $('load-backup').onclick=()=>{if(!paused)$('restore-file').click();};
  $('restore-file').onchange=e=>importProgress(e.target.files?.[0]);
  action(paused?'BACK TO FLIGHT':'BACK TO HANGAR',()=>{if(paused)resume();else{screen='menu';closeDialog();$('launch').focus();}},true);focusDialog();
}
function flightStats(entries,tactical=false){
  return `<dl class="sortie-stats${tactical?' tactical':''}">${entries.map(([value,label])=>
    `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}
function rankBanner(rank,stats){
  const notes={S:'ACE SORTIE · SURGICAL PRECISION',A:'EXCELLENT PATROL · CLEAN EXTRACTIONS',B:'SOLID SORTIE · DISTRICT SECURED',C:'MISSION CLEARED · RETURN TO BASE'};
  const extras=[];
  if(stats.hotZoneRescues)extras.push(`${stats.hotZoneRescues} HOT-ZONE`);
  if(stats.evades)extras.push(`${stats.evades} EVADES`);
  const detail=[notes[rank]||notes.B,...extras].join(' · ');
  return `<div class="sortie-rank" data-rank="${rank}"><span class="sortie-rank-badge">${rank}</span><div class="sortie-rank-copy"><strong>SORTIE RANK ${rank}</strong><small>${detail}</small></div></div>`;
}
function tacticalDebrief(stats,rescuedText){
  return flightStats([
    [scoreText(stats.score),'Score'],
    [`${stats.accuracy??100}%`,'Accuracy'],
    [rescuedText,'Rescued'],
    [String((stats.samIntercepts||0)+(stats.ambushKills||0)),'SAM / Ambushes'],
    [String(stats.kills),'Drones down'],
    [formatTime(stats.time),'Flight time']
  ],true);
}

function renderTransitionKeystones(selectedUpgrade,holdCountdown){
  const host=$('transition-keystone-picker');
  if(!host)return;
  const projected={...game.upgrades};
  if(selectedUpgrade&&Object.hasOwn(projected,selectedUpgrade)){
    projected[selectedUpgrade]=Math.min(TRACK_MAX_RANK,(projected[selectedUpgrade]||0)+1);
  }
  const rank3Tracks=UPGRADE_TRACK_IDS.filter(t=>(projected[t]||0)>=TRACK_MAX_RANK);
  if(!rank3Tracks.length){host.hidden=true;host.innerHTML='';return;}
  progress.specializations=cleanSpecializations(progress.specializations);
  host.hidden=false;
  host.innerHTML=`<fieldset class="loadout-select keystone-select"><legend>Rank-3 Specialist Keystones (swappable)</legend>${rank3Tracks.map(track=>{
    const meta=UPGRADES.find(u=>u.id===track),current=progress.specializations[track],choices=getSpecialistChoices(track);
    return `<div class="keystone-track-block"><span class="keystone-track-label">${meta?.name||track} · Rank 3</span><div class="upgrade-grid keystone-grid">${choices.map(choice=>`<button type="button" class="upgrade-card keystone-card" data-transition-track="${track}" data-transition-keystone="${choice.id}" aria-pressed="${current===choice.id}"><span>${choice.tag}</span><i aria-hidden="true">${current===choice.id?'✓':'+'}</i><strong>${choice.name}</strong><small>${choice.summary}</small></button>`).join('')}</div></div>`;
  }).join('')}</fieldset>`;
  host.querySelectorAll?.('[data-transition-keystone]')?.forEach?.(btn=>btn.addEventListener('click',()=>{
    const track=btn.dataset.transitionTrack,id=btn.dataset.transitionKeystone;
    if(!getSpecialistKeystone(track,id))return;
    holdCountdown?.();
    progress.specializations=cleanSpecializations({...progress.specializations,[track]:id});
    if(transition?.next)transition.next.specializations={...progress.specializations};
    persist();
    renderTransitionKeystones(transition?.upgrade,holdCountdown);
    audio.play('ui');
  }));
}
function missionComplete(){
  if(!game||handledResults.has(game))return;handledResults.add(game);
  const stats=game.stats,previousRecord=campaign().records[game.stage],hadAce=progress.aceUnlocked;
  const recordMessage=!previousRecord?'FIRST CLEAR':!previousRecord.bestTime?'FLIGHT TIME RECORDED':stats.time<previousRecord.bestTime?'NEW PERSONAL BEST · '+formatTime(stats.time):'';
  recordMission(progress,game);persist();audio.setIntensity(.1);audio.setBossActive?.(false);audio.setHotExfil?.(false);audio.setThreat?.();audio.triggerShutdownCoastdown?.();audio.setRotor({active:false,speed:0,boost:false});audio.setWeather(null,false);audio.play('win');clearInputs();screen='complete';
  const aceNotice=!hadAce&&progress.aceUnlocked?' · ACE GOLD FINISH UNLOCKED':'';
  if(game.state==='victory'||game.stage===MISSIONS.length-1){showVictory(recordMessage+aceNotice);return;}
  const available=UPGRADES.filter(u=>game.upgrades[u.id]<u.max),nextMap=MISSIONS[game.stage+1];
  const upgradeChoices=available.length?`
    <fieldset class="loadout-select"><legend>Fit one free upgrade</legend><div class="upgrade-grid">
      ${available.map((upgrade,index)=>{const nextRank=game.upgrades[upgrade.id]+1;return `<button class="upgrade-card" data-upgrade="${upgrade.id}" aria-pressed="${index===0}">
        <span>Rank ${nextRank} / ${upgrade.max}${nextRank===TRACK_MAX_RANK?' · KEYSTONE':''}</span>
        <i aria-hidden="true">${index===0?'✓':'+'}</i><strong>${upgrade.name}</strong>
        <small>${upgrade.description}</small></button>`;}).join('')}
    </div></fieldset>`:'<div class="loadout-complete"><strong>Loadout complete</strong><p>All four systems are at maximum Rank 3.</p></div>';
  transition={source:game,upgrade:available[0]?.id,remaining:7000,deadline:performance.now()+7000,held:false};
  prepareNextFlight(transition.upgrade);
  dialog(`${game.stormSurge?'Storm Surge · ':''}Level ${game.stage+1} / ${MISSIONS.length} · Mission complete`,game.mission.name,
    `${missionBoss(game.mission)} is down. All ${game.totalRescues} survivors are home.`);
  const earnedRibbons=ribbonsForStage(progress,game.aircraft,game.difficulty,game.stage);
  const currentTotalRanks=UPGRADE_TRACK_IDS.reduce((s,k)=>s+(game.upgrades?.[k]||0),0);
  const medalBreakdownHtml=typeof renderMedalTargetBreakdown==='function'?renderMedalTargetBreakdown(stats,game,{totalRanks:currentTotalRanks,maxRanks:UPGRADE_TRACK_IDS.length*TRACK_MAX_RANK}):'';
  $('dialog-content').innerHTML=`
    <div class="medals"><span aria-hidden="true">${'★'.repeat(stats.medal)}${'☆'.repeat(3-stats.medal)}</span><small>${stats.medal===3?'GOLD WINGS':stats.medal===2?'SILVER WINGS':'BRONZE WINGS'}</small></div>
    ${rankBanner(stats.rank||'B',stats)}
    ${renderCoopMvpCards(game)}
    ${renderRibbonList(earnedRibbons)}
    ${medalBreakdownHtml}
    ${tacticalDebrief(stats,`${game.totalRescues} / ${game.totalRescues}`)}
    ${contractResult(game.contract)}
    <div class="next-flight"><div><span id="takeoff-label">AUTO TAKEOFF · LEVEL ${game.stage+2}</span><strong>${nextMap.name}</strong>
    <small>${missionEvacCount(nextMap)} survivors · ${nextMap.terrain.toLowerCase()}</small></div>
    <div class="takeoff-clock"><b id="next-countdown" aria-live="off">7</b><small>SEC</small></div></div>
    ${relayBriefing(transition.next)}
    ${contractOffer(transition.next)}${upgradeChoices}<div id="transition-keystone-picker" hidden></div>`;
  $('dialog-content').querySelector('.medals small').textContent+=perfectResult(stats.perfectRescues)+aceNotice;
  if(recordMessage)$('dialog-content').querySelector('.medals small').textContent+=' · '+recordMessage;
  action(`FLY LEVEL ${game.stage+2} NOW ↗`,beginNextMission,true);
  const hold=action('HOLD COUNTDOWN',()=>{
    if(!transition)return;
    transition.held=!transition.held;
    if(transition.held){
      if(transition.deadline!==null)transition.remaining=Math.max(0,transition.deadline-performance.now());
      transition.deadline=null;
    }else{
      transition.deadline=performance.now()+transition.remaining;
      transition.suspended=false;
    }
    syncTakeoffState();
  });
  hold.id='hold-countdown';
  // Give the player time to read and change the next contract on either input device.
  const holdForContract=()=>{if(transition&&!transition.held)hold.click();};
  renderTransitionKeystones(transition.upgrade,holdForContract);
  $('dialog-content').querySelectorAll('[data-upgrade]').forEach(b=>b.addEventListener('click',()=>{if(!prepareNextFlight(b.dataset.upgrade))return;$('dialog-content').querySelectorAll('[data-upgrade]').forEach(card=>{const chosen=card===b;card.setAttribute('aria-pressed',String(chosen));card.querySelector('i').textContent=chosen?'✓':'+';});renderTransitionKeystones(b.dataset.upgrade,holdForContract);audio.play('ui');}));
  bindContractChoice(transition.next,holdForContract);
  $('accept-contract').addEventListener('focus',holdForContract);
  $('accept-contract').addEventListener('change',holdForContract);
  action('HANGAR',goMenu);focusDialog(hold);updateHUD();
}
function syncTakeoffState(){
  $('hold-countdown').textContent=transition.held?'RESUME COUNTDOWN':'HOLD COUNTDOWN';
  $('takeoff-label').textContent=(transition.held?'TAKEOFF ON HOLD':'AUTO TAKEOFF')+' · LEVEL '+(game.stage+2);
}
function prepareNextFlight(upgrade){
  if(!transition)return false;
  const next=transition.source.nextMission(upgrade);if(!next)return false;
  attachProgressionState(next,next.upgrades,{stormSurge:Boolean(transition.source.stormSurge)});
  transition.upgrade=upgrade;transition.next=next;
  campaignFor(progress,next.aircraft,next.difficulty).loadouts[next.stage]={...next.upgrades};persist();return true;
}
function beginNextMission(){
  if(graphicsRecovery!=='ready'||!transition||game!==transition.source)return;
  const next=transition.next;if(!next)return;
  applyContractChoice(next);
  selectedMission=next.stage;persist();audio.play('levelUp');enterMission(next,true);
}
function updateTransition(now){
  if(!transition||screen!=='complete')return;
  const remaining=transition.deadline===null?transition.remaining:Math.max(0,transition.deadline-now);
  const count=$('next-countdown');if(count){count.textContent=String(Math.ceil(remaining/1000));count.title=transition.held?'Countdown paused':'Next level starts automatically';}
  if(!transition.held&&transition.deadline!==null&&remaining<=0)beginNextMission();
}
function showVictory(recordMessage=''){
  transition=null;screen='victory';audio.setWeather(null,false);audio.play?.('campaignVictory');
  const stats=game.stats,saved=campaign(),recordList=Object.values(saved.records||{});
  const totalWings=recordList.reduce((sum,r)=>sum+(r.medal||0),0),goldClears=recordList.filter(r=>r.medal===3).length;
  const savedLoadout=loadoutForStage(saved,MISSIONS.length-1);
  const peakUpgrades=Object.fromEntries(UPGRADE_TRACK_IDS.map(k=>[k,Math.max(savedLoadout[k]||0,game.upgrades?.[k]||0)]));
  const effects=resolveLoadoutEffects({upgrades:peakUpgrades,specializations:progress.specializations,tacticalMod:game.tacticalMod,aircraft:game.aircraft});
  const activeSpecs=UPGRADE_TRACK_IDS.map(track=>effects.activeKeystones[track]?getSpecialistKeystone(track,effects.activeKeystones[track])?.name:null).filter(Boolean);
  const stormClears=progress.stormSurge?.clears||0;
  dialog(`${game.stormSurge?'Storm Surge Finale':'Campaign complete'} · ${DIFFICULTIES[game.difficulty].name}`,'Everyone home.',
    `${missionBoss(game.mission)} is down. All ${MISSIONS.length} sectors and ${CAMPAIGN_RESCUES} campaign evacuations are secured.`);
  $('dialog-content').innerHTML=`
    <div class="campaign-finish"><svg class="rescue-wings" viewBox="0 0 100 64" aria-hidden="true">
      <g fill="none" stroke="currentColor" stroke-width="2"><path d="M32 19 3 11l8 12 19 6m-1 4-16-5 7 9 14 4m34-22 29-8-8 12-19 6m1 4 16-5-7 9-14 4"/>
      <path d="m50 6 18 11v22L50 53 32 39V17z"/><path d="m50 15 4 10 11 2-9 6 2 11-8-6-8 6 2-11-9-6 11-2z"/></g></svg>
      <div><span>${game.stormSurge?'STORM SURGE VICTORY':'CAMPAIGN RESCUES'}</span><strong>${CAMPAIGN_RESCUES}<small> / ${CAMPAIGN_RESCUES} HOME SAFE</small></strong><p>${MISSIONS.length} missions · ${MISSIONS.length} bosses defeated · ${totalWings} / ${MISSIONS.length*3} Wings</p></div>
    </div>
    ${rankBanner(stats.rank||'S',stats)}
    ${renderCoopMvpCards(game)}
    ${renderRibbonList(ribbonsForStage(progress,game.aircraft,game.difficulty,game.stage))}
    <section class="victory-celebration" aria-label="Campaign celebration stats">
      <dl class="sortie-stats victory-finale-grid">
        <div><dt>Wings Earned</dt><dd>${totalWings} / ${MISSIONS.length*3}</dd></div>
        <div><dt>Gold Medals</dt><dd>${goldClears} / ${MISSIONS.length}</dd></div>
        <div><dt>Build Ranks</dt><dd>${effects.totalRanks} / ${UPGRADE_TRACK_IDS.length*TRACK_MAX_RANK}</dd></div>
        <div><dt>Storm Surge</dt><dd>${stormClears>0?`${stormClears} CLEAR${stormClears>1?'S':''}`:'UNLOCKED'}</dd></div>
      </dl>
      <p class="victory-keystone-summary">${activeSpecs.length?`Active Keystones: ${activeSpecs.join(' · ')}`:'Upgrade any track to Rank 3 in Hangar to equip swappable Specialist Keystones.'} · Storm Surge Elite Remix (+35% score) unlocked across all ${MISSIONS.length} sectors.</p>
    </section>
    ${tacticalDebrief({...stats,score:game.score,kills:game.totalKills},`${game.totalRescued}`)}
    ${typeof renderMedalTargetBreakdown==='function'?renderMedalTargetBreakdown(stats,game,{totalRanks:effects.totalRanks,maxRanks:UPGRADE_TRACK_IDS.length*TRACK_MAX_RANK}):''}
    ${contractResult(game.contract)}
    <div class="medals"><small>${PILOTS[game.pilot].callsign} / MISSION ACCOMPLISHED</small></div>
    <p class="sortie-dedication">For Niko &amp; Kyrie. Keep a little courage in the cockpit.</p>`;
  if(recordMessage)$('dialog-content').querySelector('.medals small').textContent+=' · '+recordMessage;
  if(game.perfectRescues)$('dialog-content').querySelector('.medals small').textContent+=` · ${game.perfectRescues} PERFECT RESCUES THIS RUN`;
  action('BACK TO HANGAR ↗',goMenu,true);
  action('FLY STORM SURGE ↗',()=>{patrolMode='storm_surge';selectedMission=0;startMission();});
  action('REPLAY FROM LEVEL 1',()=>{patrolMode='campaign';selectedMission=0;startMission();});
  focusDialog();
}
function showDefeat(){
  if(screen==='defeat')return;
  const stats=game.stats;
  const hadAce=progress.aceUnlocked;
  if(game.endless)recordEndless(progress,game);
  if(game.stormSurge)recordStormSurge(progress,game);
  saveScore();clearInputs();screen='defeat';audio.play('lose');audio.setBossActive?.(false);audio.setHotExfil?.(false);audio.setThreat?.();audio.triggerShutdownCoastdown?.();audio.setRotor({active:false,speed:0,boost:false});audio.setWeather(null,false);
  const endlessNote=game.endless?`Night-Shift Patrol reached Wave ${game.wave} · Best Wave ${progress.endless.bestWave}.${!hadAce&&progress.aceUnlocked?' Ace Gold Finish unlocked in Hangar!':''}`:game.stormSurge?`Storm Surge failed on ${game.mission.name}. Best Surge score ${scoreText(progress.stormSurge?.bestScore||0)}.`:`Restart ${game.mission.name} with a fresh aircraft and the upgrades you brought into this level.`;
  dialog(game.endless?`Night-Shift Endless · Wave ${game.wave}`:game.stormSurge?`Storm Surge · Level ${game.stage+1} / ${MISSIONS.length}`:`Level ${game.stage+1} / ${MISSIONS.length} · Flight ended`,game.endless?'Patrol complete':'One more flight?',endlessNote);
  const defeatRanks=UPGRADE_TRACK_IDS.reduce((s,k)=>s+(game.upgrades?.[k]||0),0);
  const defeatMedalHtml=!game.endless&&typeof renderMedalTargetBreakdown==='function'?renderMedalTargetBreakdown(stats,game,{totalRanks:defeatRanks,maxRanks:UPGRADE_TRACK_IDS.length*TRACK_MAX_RANK}):'';
  $('dialog-content').innerHTML=defeatMedalHtml+tacticalDebrief(stats,`${game.rescuedCount} / ${game.totalRescues}`)+contractResult(game.contract);
  action(game.endless?'FLY NIGHT-SHIFT AGAIN ↗':game.stormSurge?'RETRY STORM SURGE ↗':'TRY AGAIN ↗',()=>{
    const retryUpgrades=game.endless?loadoutForStage(campaign(),selectedMission):{...game.upgrades};
    const retryGame=attachProgressionState(new FlightGame({pilot:game.pilot,difficulty:game.difficulty,aircraft:game.aircraft,tacticalMod:game.tacticalMod,riskMod:game.riskMod||'none',hotExtraction:game.hotExtractionEnabled,urgentRescues:game.urgentRescuesEnabled,missionOverhaul:game.missionOverhaul,stage:game.endless?selectedMission:game.stage,endless:!!game.endless,mutator:game.mutator||'none',reduceMotion:settings.reduceMotion,smartAltitude:settings.smartAltitude,assist:toGameAssist(settings.assistMode),upgrades:retryUpgrades,...(game.endless?{}:entrySnapshot)}),retryUpgrades,{stormSurge:Boolean(game.stormSurge)});
    enterMission(retryGame);
  },true);action('HANGAR',goMenu);focusDialog();
}
function updateWarningHUD(){
  let warning=game?.state==='playing'?game.activeWarning:null;
  if(game?.state==='playing'){
    const airBomb=game.hazards.filter(h=>(h.kind==='bomb'||h.kind==='flak')&&!h.hit&&h.age<h.delay&&dist(game.player,h)<h.r+35).sort((a,b)=>(a.delay-a.age)-(b.delay-b.age))[0];
    if(airBomb&&(!warning||(warning.phase!=='active'&&airBomb.delay-airBomb.age<warning.remaining))){
      warning={
        kind:airBomb.kind,
        phase:'warning',
        remaining:airBomb.delay-airBomb.age,
        text:airBomb.kind==='flak'?'HIGH-ALT FLAK · DIVE BELOW 24 M OR EVADE':'BOMBER RUN · LEAVE THE ORANGE CIRCLE'
      };
    }
    if((game.samLock??0)>.25&&(!warning||warning.phase!=='active')){
      const rem=Math.max(.2,(1-game.samLock)*2.2);
      warning={kind:'sam',phase:game.samLock>.72?'active':'warning',remaining:rem,text:'SAM RADAR LOCK · POP FLARES [X] OR DROP LOW'};
    }
    if(!warning&&game.weatherFront&&game.weatherFront.phase!=='calm'){
      const wf=game.weatherFront;
      warning={
        kind:'weather',
        effect:wf.kind,
        phase:wf.phase,
        remaining:wf.remaining,
        text:wf.phase==='active'
          ? `${wf.label} · ${wf.kind==='ember'?'HOT UPDRAFTS + CROSSWIND':'BRACE FOR CROSSWINDS'}`
          : `${wf.label} · INBOUND CROSSWINDS`
      };
    }
  }
  const visible=!!warning?.text;
  const fwEl=$('flight-warning');
  fwEl.hidden=!visible;$('hud').classList.toggle('has-flight-warning',visible);
  if(!visible)return;
  const urgentAria=warning.phase==='active'||warning.kind==='sam'||warning.kind==='flak'?'assertive':'polite';
  if(fwEl.getAttribute?.('aria-live')!==urgentAria)fwEl.setAttribute?.('aria-live',urgentAria);
  fwEl.dataset.kind=warning.kind||'danger';
  fwEl.dataset.effect=warning.effect||'';
  fwEl.dataset.phase=warning.phase||'warning';
  setText('warning-label',warning.effect==='snow'?'BLIZZARD GUST':WARNING_LABELS[warning.kind]||'FLIGHT WARNING');
  const divider=WARNING_LABELS[warning.kind]?warning.text.indexOf(' · '):-1;
  setText('warning-text',divider>=0?warning.text.slice(divider+3):warning.text);
  const active=warning.phase==='active',timed=Number.isFinite(warning.remaining);$('warning-time').hidden=!active&&!timed;
  if(active||timed)setText('warning-time',active||warning.remaining<=0?'NOW':`${Math.ceil(warning.remaining)}s`);
}
function renderRescueCue(cue) {
  const panel = $('rescue-progress');
  panel.hidden = !cue;
  if (!cue) return;
  if (panel.dataset.kind !== cue.kind) panel.dataset.kind = cue.kind;
  setText('winch-text', cue.title);
  setText('rescue-detail', cue.detail);
  const percent = cue.value === undefined ? null : Math.round(clamp(cue.value, 0, 1) * 100);
  setText('rescue-value', percent === null ? (cue.readout || '') : percent + '%');
  const meter = $('winch-meter');
  meter.hidden = percent === null;
  if (percent !== null && meter.getAttribute('aria-valuenow') !== String(percent)) {
    meter.setAttribute('aria-valuenow', String(percent));
    $('winch-fill').style.width = percent + '%';
  }
}
// The boss card stays visible when the boss or the end of its lane is off-screen.
function updateBossCue(boss, player, locked, phaseLabel) {
  const encounter = boss?.encounter;
  if (encounter && !boss.bossTelegraph && typeof syncBossEncounterTelegraph === 'function') {
    syncBossEncounterTelegraph(boss, game);
  }
  const ring = boss?.blackoutRing && blackoutBossCue(boss, player);
  const bioCue = !ring && !encounter && biomeBossCue(boss);
  let instruction = locked ? 'Final pickup locked' : 'Defeat to open the final pickup';
  let label = phaseLabel;
  let cue = '';
  const activePylons = boss ? (game?.enemies?.filter(e => !e.dead && e.type === 'pylon' && e.bossId === boss.id).length || 0) : 0;
  if (activePylons > 0 && !ring && !bioCue) {
    label = `${phaseLabel} · ${activePylons} PYLON${activePylons > 1 ? 'S' : ''}`;
    instruction = 'Break cyan Relay Pylons to strip boss shield';
    cue = 'tell';
  } else if (ring) {
    ({ instruction, label, cue } = ring);
  } else if (bioCue) {
    ({ instruction, label, cue } = bioCue);
  } else if (encounter?.lane && (encounter.phase === 'tell' || encounter.phase === 'strike')) {
    const lane = encounter.lane;
    const rising = lane.escape === 'up';
    const action = rising ? 'Climb' : 'Dive';
    const safeHeight = rising ? Math.floor(lane.y + lane.halfHeight) + 1 : Math.ceil(lane.y - lane.halfHeight) - 1;
    const escaped = !laneContains(lane, player);
    const beat = encounter.beat === 'shift' ? 'Height shift' : 'Sweep';
    label = encounter.phase === 'strike' ? 'Pulse' : `${beat} · ${encounter.remaining.toFixed(1)}s`;
    instruction = escaped ? 'Clear · stay outside the lane' : `${action} to ${safeHeight} m or turn out`;
    cue = encounter.phase;
  } else if (encounter?.coreOpen) {
    label = `Core open · ${encounter.remaining.toFixed(1)}s`;
    instruction = 'Fire for bonus damage';
    cue = 'open';
  }
  $('boss-hud').dataset.cue = cue;
  setText('boss-instruction', instruction);
  setText('boss-phase', label);
}

function updateHUD(){if(!game)return;const p=game.player,target=game.target,boss=game.boss;
  const plane=game.aircraft==='airplane',finished=game.rescuedCount===game.totalRescues,remaining=game.totalRescues-game.rescuedCount,locked=!!game.finalRescueLocked,bossName=game.bossName||missionBoss(game.mission);
  const lockSource=game.rescues.find(r=>r.status==='waiting'&&game.isRescueLocked(r));
  const zoneLock=lockSource?game.getRescueLock?.(lockSource):null;
  const isZoneLockTarget=Boolean(zoneLock&&target&&target!==boss&&target!==game.mission.base&&!game.rescues.includes(target)&&target.type!=='approach-gate');
  const moving=platformName(target);
  const pickupAction=plane?(moving?`Fly through the ${moving} ring`:'Fly through the rescue ring'):(moving?`Match the ${moving} and hover`:'Hover above the rescue beacon');
  const bossCountdown=Math.max(0,Math.ceil(game.bossWarning||0));
  const gate=target.type==='approach-gate'?target:null;
  const finalOpen=remaining===1&&game.bossDefeated;
  const scanning=game.contract.type==='signal-sweep'&&game.contract.status==='active'&&!game.contract.progress;
  const evacuation=game.contract.type==='critical-evacuation'&&game.contract.status==='active';
  const returning=evacuation&&target===game.mission.base;
  let missionObjective=scanning?'Fly through the amber signal at 44 m':pickupAction;
  if(moving==='gondola'&&!locked&&!scanning){
    const h=plane?Math.round(game.pickupAltitude(target)):Math.round(target.y);
    missionObjective=`Cable car · ${target.phase} · ${plane?'ring':'roof'} ${h} m`;
  }
  if(game.hotExtractionActive)missionObjective=`HOT EXTRACTION · FLY TO BLUE H (${Math.ceil(game.hotExtractionTimer)}s)`;
  else if(finished)missionObjective='Everyone secured';
  else if(game.cabinFull&&remaining>0)missionObjective=plane?'Cabin full · Supply pass at blue H':'Cabin full · Hover over blue H';
  else if(returning)missionObjective=plane?'Supply pass at the blue H':'Hover over the blue H';
  else if(isZoneLockTarget)missionObjective=`Zone locked · ${zoneLock.label}`;
  else if(locked)missionObjective=boss?`Intercept ${bossName}`:`Watch for ${bossName}`;
  else if(gate)missionObjective=`Gate ${game.contract.progress+1} · ${gate.label} · ${gate.y} m`;
  else if(evacuation)missionObjective=`${plane?'Skyhook':'Winch'} ${game.contract.passenger}`;
  else if(finalOpen&&!scanning)missionObjective=plane?'Final pickup open · Fly through the ring':'Final pickup open · Hover over the beacon';

  const exfilBanner=$('exfil-banner');
  if(exfilBanner){
    exfilBanner.hidden=!game.hotExtractionActive;
    if(game.hotExtractionActive)setText('exfil-timer',`${Math.max(0,Math.ceil(game.hotExtractionTimer))}s`);
  }

  const crew=PILOTS[game.pilot],hud=$('hud');
  if(hud.dataset.pilot!==game.pilot)hud.dataset.pilot=game.pilot;
  setText('hud-model',`${crew.name} / ${AIRCRAFT[game.aircraft].model}`);
  setText('hud-callsign',crew.callsign);
  setText('compact-callsign',crew.callsign);
  setText('district-label',game.endless?`NIGHT-SHIFT W${String(game.wave||1).padStart(2,'0')} · ${game.mission.name.toUpperCase()}`:`LEVEL ${String(game.stage+1).padStart(2,'0')} / ${game.mission.name.toUpperCase()}`);
  setText('objective',missionObjective);
  $('objective').classList.toggle('rescue-locked',(locked&&!returning)||isZoneLockTarget||!!(game.cabinFull&&remaining>0));
  hud.classList.toggle('final-open',finalOpen);
  hud.classList.toggle('reduced-motion',settings.reduceMotion);

  // Radar north points toward negative world Z for both aircraft.
  const dx=target.x-p.x,dz=target.z-p.z,range=Math.round(Math.hypot(dx,dz));
  const bearing=['N','NE','E','SE','S','SW','W','NW'][(Math.round(Math.atan2(dx,-dz)/(Math.PI/4))+8)%8];
  // The projected label and the edge pointer have different visibility
  // margins. Show only the pointer for its target where those margins meet.
  const labelId=target===game.mission.base?'home':String(game.rescues.indexOf(target));
  const labels=$('world-labels');
  const oldLabel=labels.querySelector('[data-waypoint]');
  const nextLabel=labels.querySelector(`[data-label="${labelId}"]`);
  if(nextLabel!==oldLabel){
    oldLabel?.removeAttribute('data-waypoint');
    nextLabel?.setAttribute('data-waypoint','');
  }
  setText('altitude-value',Math.round(p.y)+' m');
  setText('bearing-kind',finished||returning||(game.cabinFull&&remaining>0)?'Home':isZoneLockTarget?'Guard':locked?(boss?'Boss':'Final pickup'):gate?'Gate '+(game.contract.progress+1):(plane?'Skyhook':'Beacon'));
  setText('bearing-value',locked&&!boss&&!returning?'LOCKED':range>0?`${bearing} · ${range} m`:'HERE');
  const bearingShape=finished||returning||(game.cabinFull&&remaining>0)?'square':isZoneLockTarget||(locked&&boss)?'diamond':(game.samLock??0)>0.35?'triangle':'circle';
  const bearingWrap=$('bearing-kind')?.parentElement;
  if(bearingWrap)bearingWrap.dataset.shape=bearingShape;
  const pointerEl=$('target-pointer');
  if(pointerEl)pointerEl.dataset.shape=bearingShape;
  const cabinWrap=$('cabin-status');
  if(cabinWrap){
    cabinWrap.hidden=Boolean(game.endless);
    if(!cabinWrap.hidden){
      setText('cabin-value',`${game.cargo}/${game.cabinCapacity}`);
      cabinWrap.dataset.full=String(!!game.cabinFull);
      const chain=Number.isFinite(game.chainMultiplier)?game.chainMultiplier:1;
      setText('chain-badge',`${chain.toFixed(1)}x`);
      const chainBadge=$('chain-badge');
      if(chainBadge)chainBadge.dataset.chainHigh=String(chain>=2);
    }
  }
  $('score').textContent=scoreText(game.score);$('crew-count').textContent=`${game.rescuedCount} / ${game.totalRescues}`;$('flight-timer').textContent=formatTime(game.time);$('aircraft-status').textContent=plane?`AIRPLANE · ${Math.round(Math.hypot(p.vx,p.vz)*3.6)} KM/H`:'HELICOPTER · HOVER RESCUE';$('health').textContent=String(Math.ceil(p.hp/p.maxHp*100));$('hull-fill').style.width=`${p.hp/p.maxHp*100}%`;$('hull-fill').style.background=p.hp<p.maxHp*.3?'#ff885f':'#aff0cc';$('boost-fill').style.width=`${p.energy}%`;$('lives').textContent='◆ '.repeat(game.lives).trim();$('rockets').textContent=String(p.rockets).padStart(2,'0');$('shield-status').textContent=p.shield>0?'ACTIVE':p.shieldCd>0?`${Math.ceil(p.shieldCd)}s`:'READY';$('shield-status').style.color=p.shieldCd>0&&p.shield<=0?'#88a5b8':'#aff0cc';
  $('flare-status').textContent=p.flareActive>0?'ACTIVE':p.flareCd>0?`${Math.ceil(p.flareCd)}s`:'READY';$('flare-status').style.color=p.flareCd>0&&p.flareActive<=0?'#88a5b8':'#ffd596';
  if($('coolant-status')){$('coolant-status').textContent=p.winchBoost>0?'ACTIVE':p.suppressCd>0?`${Math.ceil(p.suppressCd)}s`:'READY';$('coolant-status').style.color=p.suppressCd>0&&p.winchBoost<=0?'#88a5b8':'#8ef5ff';}
  const splitEl=$('split-delta');
  if(splitEl){
    const pb=!game.endless?campaign().records[game.stage]?.bestTime:null;
    splitEl.hidden=!pb;
    if(pb){
      const diff=game.time-pb;
      const ahead=diff<=0;
      splitEl.dataset.ahead=String(ahead);
      splitEl.textContent=`${ahead?'-':'+'}${formatTime(Math.abs(diff))} PB`;
    }
  }
  const visorBtn=$('visor-toggle');
  if(visorBtn){
    const active=Boolean(view?.visor);
    visorBtn.setAttribute('aria-pressed',String(active));
    visorBtn.textContent=active?'NVG ON [N]':'NVG [N]';
  }
  const relayReady=!!(game.relay?.pose&&game.relay.phase!=='complete');$('wingmate-readout').hidden=!relayReady;
  if(relayReady){$('wingmate-status').textContent=p.wingmateCmdCd>0?`${Math.ceil(p.wingmateCmdCd)}s`:'READY';$('wingmate-status').style.color=p.wingmateCmdCd>0?'#88a5b8':'#a6ebff';}
  const p2Hud=$('p2-hud');
  if(p2Hud){
    const hasCoop=Boolean(game.coop?.enabled&&game.player2);
    p2Hud.hidden=!hasCoop;
    if(hasCoop){
      const p2=game.player2,pct=Math.ceil(clamp((p2.hp||0)/Math.max(1,p2.maxHp||100),0,1)*100);
      p2Hud.dataset.linked=String(Boolean(game.coopLink?.active));
      p2Hud.dataset.downed=String(Boolean(p2.downed));
      setText('p2-callsign',p2.callsign||'BLUEJAY');
      setText('p2-badge',game.coop.mode==='gunner'?'GUNNER':p2.aiEscort?'AI':'P2');
      setText('p2-health',String(pct));
      setText('p2-rockets',String(game.coop.mode==='gunner'?(p.rockets??0):(p2.rockets??0)).padStart(2,'0'));
      if($('p2-hull-fill')){$('p2-hull-fill').style.width=`${pct}%`;$('p2-hull-fill').style.background=p2.downed?'#ffcf6b':pct<30?'#ff885f':'#6ee8ff';}
      const syncReady=Boolean(game.coopLink?.active&&(game.coopLink.syncCharge||0)>=1);
      const p2Note=p2.downed?`REVIVE ${Math.round((p2.reviveProgress||0)*100)}%`:game.coop.mode==='gunner'?'ARROWS AIM · ENT':syncReady?'TWIN SALVO READY!':game.coopLink?.active?`LINKED ${Math.round((game.coopLink.syncCharge||0)*100)}%`:p2.aiEscort?'AI ESCORT':'ARROWS · ENT';
      setText('p2-status',p2Note);
    }
  }
  const docBtn=$('doctrine-status');
  if(docBtn){
    docBtn.hidden=!game.relay;
    if(game.relay){
      const doc=WINGMATE_DOCTRINES[game.wingmateDoctrine||'escort'];
      docBtn.textContent=`DOC: ${doc?.short||'ESCORT'} [B]`;
      docBtn.title=doc?.description||'Cycle wingmate doctrine (B)';
    }
  }
  const perksEl=$('perks-strip');
  if(perksEl){
    const count=game.endless?(game.perks?.size||0):0;
    perksEl.hidden=!count;
    if(count){
      perksEl.textContent=`PERKS ×${count}`;
      perksEl.title=[...game.perks].map(id=>ENDLESS_PERKS.find(pk=>pk.id===id)?.name||id).join(' · ');
    }
  }
  $('stealth-status').hidden=!p.lowCover;
  const aeroEl=$('aero-status');
  if(aeroEl){
    let aeroLabel='',regime='normal';
    if((p.vrs??0)>0.28){aeroLabel='VRS SINK · MOVE CYCLIC';regime='vrs';}
    else if(p.venturiShear){aeroLabel='CANYON VENTURI SHEAR';regime='shear';}
    else if(game.hoverTarget&&(p.cableSway??0)>0.18){aeroLabel=`CABLE SWAY ${Math.round((p.cableSway||0)*57.3)}°`;regime='sway';}
    else if(p.groundEffect){aeroLabel='GROUND CUSHION';regime='ge';}
    else if((p.etl??0)>0.42){aeroLabel=`TRANSLATIONAL LIFT +${Math.round((p.etl||0)*14)}%`;regime='etl';}
    aeroEl.hidden=!aeroLabel;
    if(aeroLabel){aeroEl.textContent=aeroLabel;aeroEl.dataset.regime=regime;}
  }
  const subEl=$('subsystem-status');
  if(subEl){
    let subLabel='',subKind='';
    if((p.icing??0)>0.12){subLabel=`ICING ${Math.round(p.icing*100)}%`;subKind='icing';}
    else if((p.winchStrain??0)>0)subLabel=`WINCH STRAIN ${Math.ceil(p.winchStrain)}s`;
    else if((p.rotorStress??0)>0)subLabel=`ROTOR TRIM ${Math.ceil(p.rotorStress)}s`;
    else if((p.avionicsGlitch??0)>0)subLabel=`HUD GLITCH ${Math.ceil(p.avionicsGlitch)}s`;
    subEl.hidden=!subLabel;
    subEl.dataset.kind=subKind;
    if(subLabel)subEl.textContent=subLabel;
  }
  if($('spotted-status'))$('spotted-status').hidden=!((p.spotted??0)>0);
  if($('jammed-status'))$('jammed-status').hidden=!(p.jammedByDrone||(game.radarJammed??0)>0);
  const urgentEl=$('urgent-status');
  if(urgentEl){
    const urgent=activeUrgentRescue(game);
    const fb=!urgent?(game.firebreakStates||[]).find(f=>!f.resolved&&game.time>(f.cooledUntil||0)&&f.timer<35):null;
    urgentEl.hidden=!urgent&&!fb;
    if(urgent)urgentEl.textContent=`GOLDEN HOUR R${String(urgent.index+1).padStart(2,'0')} · ${Math.max(1,Math.ceil(urgent.urgentUntil-game.time))}s`;
    else if(fb)urgentEl.textContent=`FIREBREAK R${String(fb.siteIndex+1).padStart(2,'0')} · ${Math.max(1,Math.ceil(fb.timer))}s`;
  }
  const alertEl=$('alert-status');
  if(alertEl){
    const showAlert=game.missionOverhaul&&!game.endless&&((game.alertLevel??0)>0||(game.alertTier??0)>0);
    alertEl.hidden=!showAlert;
    if(showAlert){
      alertEl.dataset.tier=String(game.alertTier||0);
      alertEl.textContent=`ALERT T${game.alertTier||0} · ${Math.round(game.alertLevel||0)}%`;
    }
  }
  const streakEl=$('streak-status');
  if(streakEl){
    const showStreak=game.missionOverhaul&&!game.endless&&(game.highStakesStreak??0)>0;
    streakEl.hidden=!showStreak;
    if(showStreak)streakEl.textContent=`CARRY STREAK ×${game.highStakesStreak}`;
  }
  const expEl=$('expansion-status');
  if(expEl){
    let label='',kind='farp';
    const aws=game.altWeatherShift;
    const ed=game.escortDefense;
    const sm=game.slingMission;
    const bs=game.bonusSpotter;
    const farp=game.farpPad;
    if(aws?.mode==='active'&&aws.hazard){
      kind='weather';
      label=aws.hazard==='high_lightning'?`ALT <22M · ${Math.ceil(aws.remaining)}s`:`ALT >18M · ${Math.ceil(aws.remaining)}s`;
    }else if(ed?.active){
      kind='escort';
      label=`ESCORT R${String((ed.siteIndex??0)+1).padStart(2,'0')} · ${Math.round(ed.hp)} HP`;
    }else if(sm&&sm.active&&!sm.completed){
      kind='sling';
      label=sm.carrying?`SLING → R${String(sm.targetSiteIndex+1).padStart(2,'0')}`:`PICK SLING @ H`;
    }else if(bs?.status==='waiting'){
      kind='spotter';
      label=`SPOTTER · ${Math.max(1,Math.ceil((bs.urgentUntil??0)-game.time))}s`;
    }else if(farp){
      label=farp.captured?'FARP READY':`FARP GUARD (${Math.max(0,(farp.guardIds?.length||2)-(farp.guardKills||0))})`;
    }
    expEl.hidden=!label;
    if(label){expEl.dataset.kind=kind;expEl.textContent=label;}
  }
  const perfect=Number.isFinite(game.perfectRescues)?game.perfectRescues:0;$('perfect-count').hidden=perfect<=0;setText('perfect-value',String(perfect));
  if(typeof condenseRescueStrip==='function')condenseRescueStrip($('rescue-strip'),touchMode()?4:6);
  const shortcutsEl=$('flight-shortcuts');
  if(shortcutsEl?.classList?.toggle){
    const fadeNow=typeof shouldFadeFlightShortcuts==='function'&&shouldFadeFlightShortcuts({gameTime:game.time,activeInputSeconds:activeFlightInputSec,touch:touchMode()});
    shortcutsEl.classList.toggle('faded',Boolean(fadeNow));
  }
  const contract=game.contract;
  $('contract-progress').hidden=contract.status==='skipped';
  if(contract.status!=='skipped'){
    let progress=contract.status==='complete'?`Complete · +${contract.reward}`:`${contract.progress}/${contract.target}`;
    if(contract.type==='signal-sweep'&&contract.status!=='complete'){
      const site=game.rescues[contract.siteIndex];
      const band=game.rescueAltitudeRange(site);
      if(contract.status==='incomplete')progress='Signal missed · +0';
      else if(!contract.progress)progress=`Rescue ${contract.number} · Amber ring 40-48 m`;
      else progress=`Rescue ${contract.number} · ${plane?'Skyhook':'Winch'} ${Math.ceil(band.min)}-${Math.floor(band.max)} m`;
    }
    if(contract.type==='rescue-approach'&&contract.status!=='complete'){
      progress=contract.status==='incomplete'?'Gate missed · +0':gate?`Gate ${contract.progress+1}/2 · ${gate.y-contract.tolerance}-${gate.y+contract.tolerance} m`:`${plane?'Skyhook':'Winch'} Rescue ${contract.number}`;
    }
    if(contract.type==='critical-evacuation'){
      if(contract.status==='complete')progress=`Home safe · +${contract.reward}`;
      else if(contract.status==='incomplete')progress='Base return missed · +0';
      else progress=returning?'Aboard · Base at ≤22 m':contract.site;
      setText('contract-progress',`${contract.passenger} · ${progress}`);
    }else{
      setText('contract-progress',contract.type==='signal-sweep'?`${contract.title} · ${progress}`:`Contract · ${contract.title} · ${progress}`);
    }
  }
  const radioEl=$('radio-order');
  if(radioEl){
    const choice=game.radioChoice&&!game.radioChoice.resolved?game.radioChoice:null;
    const order=game.radioOrder;
    radioEl.hidden=!choice&&!order;
    if(choice){
      const key=choice.options.map(o=>o.kind).join('|');
      radioEl.dataset.status='choice';
      if(radioEl.dataset.choiceId!==key){
        radioEl.dataset.choiceId=key;
        radioEl.innerHTML=`<span class="radio-branch-head">RADIO DISPATCH · SELECT [1] OR [2]</span><div class="radio-branch-list">${choice.options.map((opt,i)=>`<button type="button" class="radio-branch" data-radio-choice="${i}"><span>[${i+1}] ${opt.title}</span><b>+${opt.reward}</b></button>`).join('')}</div>`;
        radioEl.querySelectorAll('[data-radio-choice]').forEach(btn=>btn.addEventListener('click',()=>{
          if(!game||game.state!=='playing')return;
          const idx=Number(btn.dataset.radioChoice);
          if(chooseRadioOrder(game,idx)){
            if(audioStarted)audio.play('ui');
            handleEvents();
            updateHUD();
          }
        }));
      }
    }else if(order){
      delete radioEl.dataset.choiceId;
      radioEl.dataset.status=order.status||'active';
      radioEl.textContent=order.status==='complete'?`${order.title} · COMPLETE (+${order.reward})`:`${order.title} · +${order.reward} +1 RKT +15 HP`;
    }else{
      delete radioEl.dataset.choiceId;
    }
  }
  if(game?.state==='playing'&&typeof computeStageAltitudeEnvelope==='function'){
    const altPhase=game.lateMissionSlice?.empCycle&&game.lateMissionSlice.empCycle!=='idle'?'emp_wave':game.lateMissionSlice?.floodPhase==='crest'?'flood_crest':'patrol';
    const altEnv=computeStageAltitudeEnvelope(game.stage,{phase:altPhase,radarSuppressed:(game.samSuppressedTimer??0)>0,floodgateCleared:Boolean(game.lateMissionSlice?.floodgateCleared)});
    if($('hud')?.dataset){$('hud').dataset.safeAltMin=String(altEnv.safeMinY);$('hud').dataset.safeAltMax=String(altEnv.safeMaxY);}
  }
  updateWarningHUD();
  if(typeof renderMissionSliceHud==='function'){
    const earlyHud=typeof getEarlyMissionHudState==='function'?getEarlyMissionHudState(game):null;
    const lateHud=typeof getLateMissionHudState==='function'?getLateMissionHudState(game):null;
    renderMissionSliceHud(game,{card:$('mission-mechanic-card'),badge:$('mechanic-badge'),label:$('mechanic-label'),detail:$('mechanic-detail'),meter:$('mechanic-meter'),fill:$('mechanic-fill')},{earlyHud,lateHud});
  }
  flightSchoolSeq?.step(game,nowMs(),prompt=>toast(prompt.title?`${prompt.title} · ${prompt.text}`:prompt.text,3200,'neutral','earlyFlightPrompt'));
  const bossVisible=!!boss||bossCountdown>0;$('boss-hud').hidden=!bossVisible;$('hud').classList.toggle('has-boss',bossVisible);
  if(bossVisible){
    $('boss-hud').dataset.state=boss?'active':'inbound';
    setText('boss-name',bossName);
    updateBossCue(boss, p, locked, boss ? `Phase ${boss.phase + 1}` : `Inbound · ${bossCountdown}s`);
    $('boss-meter').hidden=!boss;
    $('boss-health').hidden=!boss;
    if(boss){
      const health=Math.ceil(clamp(boss.hp/boss.maxHp,0,1)*100);
      setText('boss-health',`${health}%`);
      $('boss-fill').style.width=health+'%';
      $('boss-meter').setAttribute('aria-valuenow',String(health));
    }
  }
  let cue=rescueCue(game,recentPickup,touchMode(),target);
  // An intervening pickup must not direct the pilot down before the survey pass.
  if(scanning&&!locked&&cue?.kind==='approach')cue=null;
  if(scanning&&!locked&&target.index===game.contract.siteIndex&&dist(p,target)<60&&!cue){
    const low=game.contract.height-game.contract.tolerance,high=game.contract.height+game.contract.tolerance;
    const title=p.y<low?'Climb to the signal':p.y>high?'Descend to the signal':'Cross the amber ring';
    cue={kind:'approach',title,detail:`Rescue ${game.contract.number} · ${low}-${high} m on the altimeter`};
  }
  if(gate&&!locked&&(!cue||cue.kind==='approach')&&dist(p,gate)<45){
    const delta=gate.y-p.y, action=Math.abs(delta)<=game.contract.tolerance?'Cross the amber ring':delta>0?'Climb to the gate':'Descend to the gate';
    cue={kind:'approach',title:action,detail:`${gate.label} · ${gate.y} m`};
  }
  renderRescueCue(cue);
  const guide=flightGuide(game,{touch:touchMode(),enabled:settings.coach,warning:!$('flight-warning').hidden||(!!boss && !!$('boss-hud').dataset.cue)||!!cue});
  $('flight-objective').hidden=!guide;
  if(guide){$('flight-objective').dataset.kind=guide.kind;setGuideIcon(guide.kind);setText('guide-title',guide.title);setText('guide-text',guide.text);}
  $('touch-rocket').dataset.ready=String(p.rockets>0);
  $('touch-shield').dataset.ready=String(p.shieldCd<=0||p.shield>0);
  $('touch-shield').textContent=p.shield>0?'ACTIVE':p.shieldCd>0?Math.ceil(p.shieldCd)+'s':'SHIELD';
  $('touch-shield').setAttribute('aria-label',p.shield>0?'Shield active':p.shieldCd>0?'Shield recharges in '+Math.ceil(p.shieldCd)+' seconds':'Activate shield');
  const touchFlare=$('touch-flare');
  if(touchFlare){
    touchFlare.dataset.ready=String((p.flareCd??0)<=0||(p.flareActive??0)>0);
    touchFlare.textContent=(p.flareActive??0)>0?'ACTIVE':(p.flareCd??0)>0?Math.ceil(p.flareCd)+'s':'FLARE';
  }
  const touchSuppress=$('touch-suppress');
  if(touchSuppress){
    const suppressReady=(p.suppressCd??0)<=0||(p.winchBoost??0)>0;
    touchSuppress.dataset.ready=String(suppressReady);
    touchSuppress.textContent=(p.winchBoost??0)>0?'ACTIVE':(p.suppressCd??0)>0?Math.ceil(p.suppressCd)+'s':'COOLANT';
    touchSuppress.setAttribute('aria-label',(p.winchBoost??0)>0?'Coolant active':(p.suppressCd??0)>0?'Coolant recharges in '+Math.ceil(p.suppressCd)+' seconds':'Deploy coolant purge');
  }
  const touchRelay=$('touch-wingmateCmd');
  if(touchRelay){
    const hasRelay=Boolean(game.relay?.pose&&game.relay.phase!=='complete');
    touchRelay.dataset.ready=String(hasRelay&&(p.wingmateCmdCd??0)<=0);
    touchRelay.textContent=!hasRelay?'RELAY':(p.wingmateCmdCd??0)>0?Math.ceil(p.wingmateCmdCd)+'s':'RELAY';
  }
  $('touch-boost').style.setProperty('--boost-charge',clamp(p.energy,0,100)+'%');
  $('combo').hidden=game.combo<3;
  if(game.combo>=3){
    const mult=Math.min(4,1+Math.floor(game.combo/3));
    $('combo').innerHTML=game.combo>=6?`×${mult} <span>OVERDRIVE</span>`:`×${mult} <span>STREAK</span>`;
  }
}
function spatialPan(e){
  if(!Number.isFinite(e?.x)||!Number.isFinite(e?.z))return 0;
  const elements=view?.camera?.matrixWorld?.elements;
  const origin=view?.camera?.position||game?.player;
  if(elements&&origin){
    const dx=e.x-origin.x,dy=(e.y??18)-(origin.y??18),dz=e.z-origin.z;
    const len=Math.hypot(dx,dy,dz);
    if(len>.001){
      const rightDot=(elements[0]*dx+elements[1]*dy+elements[2]*dz)/len;
      return clamp(rightDot*1.15,-.9,.9);
    }
  }
  if(!view?.width)return 0;
  const pt=view.project(e.x,e.y??18,e.z);
  return clamp(((pt.x/Math.max(1,view.width))-.5)*1.6,-.85,.85);
}
function spatialAngle(e){
  if(!game?.player||!Number.isFinite(e?.x)||!Number.isFinite(e?.z))return 0;
  const p=game.player,dx=e.x-p.x,dz=e.z-p.z;
  if(Math.hypot(dx,dz)<0.25)return 0;
  const el=view?.camera?.matrixWorld?.elements;
  if(el){
    const right=el[0]*dx+el[2]*dz;
    const fwd=-el[8]*dx-el[10]*dz;
    return Math.atan2(right,fwd);
  }
  return Math.atan2(dx,-dz)-(p.angle||0);
}
function spatialDoppler(e){
  if(!game?.player||!Number.isFinite(e?.x)||!Number.isFinite(e?.z))return 1;
  const p=game.player,dx=e.x-p.x,dz=e.z-p.z,d=Math.hypot(dx,dz);
  if(d<0.5)return 1;
  const rvx=(p.vx||0)-(e.vx||0),rvz=(p.vz||0)-(e.vz||0);
  const closing=(rvx*dx+rvz*dz)/d;
  return clamp(1+closing/92,0.74,1.34);
}
function flashDamageArc(e){
  if(!game?.player||!Number.isFinite(e?.sourceX)||!Number.isFinite(e?.sourceZ))return;
  const p=game.player,dx=e.sourceX-p.x,dz=e.sourceZ-p.z;
  if(Math.hypot(dx,dz)<0.5)return;
  const el=view?.camera?.matrixWorld?.elements;
  const sx=el?(el[0]*dx+el[2]*dz):dx;
  const sy=el?(-el[8]*dx-el[10]*dz):(-dz);
  const side=Math.abs(sx)>Math.abs(sy)?(sx>0?'right':'left'):(sy>0?'top':'bottom');
  damageArcTimers[side]=0.28;
}
function distanceVolume(e){
  if(!game?.player||!Number.isFinite(e?.x)||!Number.isFinite(e?.z))return 1;
  return clamp(1-dist(game.player,e)/120,0.14,1);
}
function spatialCue(e,extra={}){
  const hasPos=game?.player&&Number.isFinite(e?.x)&&Number.isFinite(e?.z);
  return {
    pan:spatialPan(e),
    angle:spatialAngle(e),
    distance:hasPos?dist(game.player,e):12,
    doppler:spatialDoppler(e),
    ...extra
  };
}
let beaconSonarTimer=0,samSonarTimer=0;
function drawAcousticHud(){
  const telemetry=audio?.getTelemetry?.();
  const spectrum=audio?.getSpectrum?.();
  const impulses=audio?.getDirectionalImpulses?.()||[];
  const eqWrap=$('acoustic-eq');
  if(eqWrap&&telemetry){
    eqWrap.dataset.bvi=telemetry.bviIntensity>0.38?'high':'normal';
    eqWrap.dataset.threat=telemetry.samDoppler>0.35?'high':'normal';
  }
  const eqCanvas=$('acoustic-eq-canvas');
  const eqCtx=eqCanvas?.getContext?.('2d');
  if(eqCtx&&spectrum){
    const w=eqCanvas.width,h=eqCanvas.height;
    eqCtx.clearRect(0,0,w,h);
    const bars=12,step=w/bars,barW=Math.max(2,step-1.5);
    for(let i=0;i<bars;i++){
      const idx=Math.min(spectrum.length-1,Math.floor(i*spectrum.length/bars));
      const val=clamp(spectrum[idx]||0,0.08,1);
      const bh=Math.max(2,Math.round(val*(h-2)));
      const isThreat=(telemetry?.samDoppler??0)>0.38&&i>=7;
      const isBvi=(telemetry?.bviIntensity??0)>0.32&&i>=2&&i<=6;
      eqCtx.fillStyle=isThreat?'#ff6b72':isBvi?'#ffc178':i<4?'#7be0d6':'#a6f7d8';
      eqCtx.fillRect(Math.round(i*step),h-bh,Math.round(barW),bh);
    }
  }
  const ringCanvas=$('acoustic-ring');
  const rCtx=ringCanvas?.getContext?.('2d');
  if(!rCtx)return;
  const w=ringCanvas.width,h=ringCanvas.height,cx=w*0.5,cy=h*0.5,baseR=108;
  rCtx.clearRect(0,0,w,h);
  if(screen!=='playing'||!game||game.state!=='playing')return;
  const bvi=telemetry?.bviIntensity??0;
  const slap=telemetry?.bladeSlapPulse??0;
  // Subtle polar avionics ring + 4-blade BVI pressure ticks
  rCtx.save();
  rCtx.translate(cx,cy);
  rCtx.strokeStyle=bvi>0.3?'rgba(255,196,126,0.22)':'rgba(156,236,218,0.14)';
  rCtx.lineWidth=1;
  rCtx.beginPath();
  rCtx.arc(0,0,baseR,0,Math.PI*2);
  rCtx.stroke();
  if(bvi>0.08&&!settings.reduceMotion){
    const rot=(game.time||0)*(game.aircraft==='airplane'?5.5:3.8);
    const tickLen=3+bvi*7+slap*4;
    rCtx.strokeStyle=`rgba(255,196,122,${(0.18+bvi*0.42).toFixed(3)})`;
    rCtx.lineWidth=1.6;
    for(let b=0;b<4;b++){
      const a=rot+b*(Math.PI*0.5);
      const ca=Math.cos(a),sa=Math.sin(a);
      rCtx.beginPath();
      rCtx.moveTo(sa*(baseR-tickLen),-ca*(baseR-tickLen));
      rCtx.lineTo(sa*(baseR+tickLen),-ca*(baseR+tickLen));
      rCtx.stroke();
    }
  }
  // Directional visual-sound waveform lobes for active 3D cues
  for(const imp of impulses){
    const life=1-clamp(imp.age/Math.max(0.05,imp.ttl),0,1);
    if(life<=0.02)continue;
    const alpha=clamp(life*(0.35+0.55*imp.energy),0.06,0.88);
    const color=imp.kind==='threat'?`rgba(255,96,104,${alpha.toFixed(3)})`
      :imp.kind==='blast'?`rgba(255,184,106,${alpha.toFixed(3)})`
      :`rgba(138,248,208,${alpha.toFixed(3)})`;
    const span=imp.kind==='blast'?0.46:imp.kind==='threat'?0.34:0.38;
    const freq=imp.kind==='threat'?18:imp.kind==='blast'?9:13;
    const amp=(imp.kind==='blast'?12:imp.kind==='threat'?10:8)*imp.energy*life*(settings.reduceMotion?0.35:1);
    const waveR=baseR+(1-life)*(imp.kind==='sonar'?14:9);
    rCtx.strokeStyle=color;
    rCtx.lineWidth=imp.kind==='blast'?2.2:1.75;
    rCtx.beginPath();
    const steps=22;
    for(let i=0;i<=steps;i++){
      const u=(i/steps)*2-1;
      const env=Math.cos(u*Math.PI*0.5);
      const osc=Math.sin(u*freq+(imp.age*24)*(imp.doppler||1));
      const r=waveR+env*osc*amp;
      const a=imp.angle+u*span;
      const px=Math.sin(a)*r,py=-Math.cos(a)*r;
      if(i===0)rCtx.moveTo(px,py);
      else rCtx.lineTo(px,py);
    }
    rCtx.stroke();
  }
  rCtx.restore();
}
const SILENT_HUD_EVENTS=new Set(['start','hitstop','complete']);
const VM_EVENT_AUDIO_CUES=Object.freeze({
  actShift:'actShift',afterlightLifeboat:'afterlightLifeboat',afterlightPhase:'afterlightPhase',afterlightPowerRestored:'afterlightPowerRestored',
  afterlightSubstationDestroyed:'chainBlast',alertLockdown:'alertLockdown',altWeatherShift:'altWeatherShift',ambushKill:'ambushKill',
  approachGate:'approachGate',barricadeCleared:'barricadeCleared',beaconHacked:'beaconHacked',blackoutRing:'blackoutRing',
  blackoutSurge:'blackoutSurge',blackout_surge:'blackoutSurge',bombWarning:'hazardWarning',bossDown:'bossDown',
  bossIncoming:'bossIncoming',bossPhaseShift:'bossPhaseShift',bossSignature:'bossSignature',bossSpawn:'bossSpawn',
  bossTell:'bossTell',cabinFull:'cabinFull',canyonRadarLock:'canyonRadarLock',canyonSamFired:'samLaunch',
  chainArc:'chainArc',chainBlast:'chainBlast',contractComplete:'contractComplete',contractReset:'contractReset',
  crashImpact:'crashImpact',crit:'crit',delivery:'delivery',dropshipDeployed:'dropshipDeployed',
  dropshipInbound:'dropshipInbound',dropshipIntercepted:'dropshipIntercepted',dryFire:'dryFire',earlyBossPhaseChanged:'bossPhaseShift',
  earlyFlightPrompt:'earlyFlightPrompt',earlyHotLaunchReady:'earlyHotLaunchReady',earlyRadarSuppressed:'earlyRadarSuppressed',earlyShortcutUnlocked:'earlyShortcutUnlocked',
  endlessDraft:'endlessDraft',endlessWave:'endlessWave',enemyFire:'enemyFire',enemyHit:'enemyHit',
  escortCleared:'escortCleared',escortStalled:'escortStalled',escortStarted:'escortStarted',evade:'evade',
  explosion:'explosion',farpCaptured:'farpCaptured',fire:'fire',firebreakBurned:'firebreakBurned',
  firebreakSaved:'firebreakSaved',firebreakWarn:'firebreakWarn',flakCleared:'flakCleared',flakWarning:'flakWarning',
  flare:'flare',frostlineWhiteout:'frostlineWhiteout',gpwsPullUp:'gpws',hardpointBreak:'hardpointBreak',
  hit:'hit',hotExfil:'hotExfil',hotExfilComplete:'hotExfilComplete',icingAlert:'icingAlert',
  interceptorNearMiss:'interceptorNearMiss',jammerDown:'jammerDown',lateMissionBreach:'lateMissionBreach',lateMissionCalderaPhase:'lateMissionCalderaPhase',
  lateMissionConvoyLost:'lateMissionConvoyLost',lateMissionEmpCountered:'lateMissionEmpCountered',lateMissionEmpDisrupted:'lateMissionEmpDisrupted',lateMissionEmpPulse:'lateMissionEmpPulse',
  lateMissionEmpTelegraph:'lateMissionEmpTelegraph',lateMissionFloodCleared:'lateMissionFloodCleared',lateMissionFloodCrest:'lateMissionFloodCrest',lateMissionFloodReceding:'lateMissionFloodReceding',
  lateMissionFloodWarning:'lateMissionFloodWarning',lateMissionHotExfilUnlocked:'lateMissionHotExfilUnlocked',lateMissionPylonsRestored:'lateMissionPylonsRestored',lateMissionSmokeCleared:'lateMissionSmokeCleared',
  lose:'lose',mapActive:'mapActive',mapImpact:'mapImpact',mapWarning:'hazardWarning',
  missileIntercept:'missileIntercept',overdrive:'ui',perkApplied:'perkPicked',pickup:'pickup',
  pickupDrop:'pickupDrop',pylonsCleared:'pylonsCleared',radarDestroyed:'radarDestroyed',radarJam:'radarJam',
  radioChoice:'radioChoice',radioDrop:'radioDrop',radioOrder:'radioOrder',radioOrderComplete:'radioOrderComplete',
  rescue:'rescue',respawn:'respawn',rocket:'rocket',rookieGuard:'rookieGuard',
  runawayTrainWarning:'runawayTrainWarning',salvoFire:'salvoFire',salvoLock:'salvoLock',samLaunch:'samLaunch',
  samLock:'samLock',scrape:'scrape',seekerPod:'seekerPod',shield:'shield',
  shieldBlock:'shieldBlock',shieldHit:'shieldHit',signalAcquired:'signalAcquired',slingDelivered:'slingDelivered',
  slingLoaded:'slingLoaded',spotted:'spotted',spotterSaved:'spotterSaved',streakBonus:'streakBonus',
  supplyCrate:'supplyCrate',suppress:'suppress',tenderCrossing:'tenderCrossing',urgentCall:'urgentCall',
  weatherFront:'weatherFront',whiteoutPulse:'whiteoutPulse',winchTick:'winchTick',wingmateActive:'wingmateActive',
  wingmateDoctrine:'wingmateDoctrine',wingmateJoined:'wingmateJoined',wingmateOrder:'wingmateOrder',wingmateRelay:'wingmateRelay',
  zoneUnlocked:'zoneUnlocked',
  armorBreak:'hardpointBreak',assistRecovery:'shield',blackoutGridCleared:'afterlightPowerRestored',bulkheadGuard:'rookieGuard',
  convoyTruckLost:'lateMissionConvoyLost',generatorDestroyed:'radarDestroyed',reactiveShockwave:'chainBlast',rescueCelebration:'campaignVictory',
  shieldDeflect:'shieldBlock',siblingCallout:'wingmateOrder',skyhookSnatch:'skyhookSnatch',speedChain:'streakBonus',
  tenderBridgeSaved:'firebreakSaved',thermobaricBlast:'chainBlast',trainBarricadeImpact:'mapImpact',wingmatePrompt:'wingmateJoined',
  wingmanHighFive:'rescueCelebration',playerDowned:'hit',playerRevived:'rescue'
});
function playVmFallbackEventAudio(e,cue,vol){
  if(!audio||SILENT_HUD_EVENTS.has(e.type))return;
  if(e.type==='rescue'){
    audio.play(e.perfect?'perfectRescue':(game?.aircraft==='airplane'?'skyhookSnatch':'rescue'),cue);
    if(e.hotZone)audio.play('hotZone',cue);
    return;
  }
  if(e.type==='crashImpact'&&e.waterImpact){
    audio.play('waterSplash',{...cue,volume:vol});
    return;
  }
  if(e.type==='weatherFront'){
    audio.play(e.phase==='active'&&e.lightning?'thunder':'weatherFront');
    return;
  }
  if(e.type==='mapActive'&&e.kind==='storm'&&e.effect!=='snow'){
    audio.play('thunder',{...cue,volume:vol});
    return;
  }
  const mapped=VM_EVENT_AUDIO_CUES[e.type];
  if(!mapped)return;
  const hitSource=e.type==='hit'&&Number.isFinite(e.sourceX)?spatialCue({x:e.sourceX,z:e.sourceZ,y:game?.player?.y??18}):cue;
  audio.play(mapped,{...hitSource,volume:vol,intensity:e.big?1:.8,progress:e.progress,overdrive:!!e.overdrive,urgency:game?.samLock??0.5,slot:e.slot??1,phase:e.phase});
}
function handleEvents(){for(const e of game.drainEvents()){
  view?.event?.(e);
  const vol=distanceVolume(e),cue=spatialCue(e);
  if(typeof dispatchGameAudioEvent==='function'){
    dispatchGameAudioEvent(audio,e,{game,mission:game?.mission});
  }else{
    playVmFallbackEventAudio(e,cue,vol);
  }
  const hazardWarning=e.type==='mapWarning'||e.type==='bombWarning';
  if(e.type==='rescue'){
    recentPickup=pickupNotice(game,e);
    input?.rumble?.(0.2,0.35,90);
    if(e.hotZone&&!e.perfect)toast('HOT-ZONE MEDEVAC · +150',2000,'perfect','hotZone',e);
    else if(e.urgent&&!e.perfect)toast('PRIORITY RESCUE · +300',2000,'perfect','priorityRescue',e);
    else if(e.steadyHoist&&!e.perfect)toast('STEADY HOIST · +100',2000,'perfect','steadyHoist',e);
  }
  else if(e.type==='radarDestroyed'){
    if(e.text)toast(e.text,2600,'perfect','radarDestroyed',e);
    input?.rumble?.(0.55,0.35,160);
  }
  else if(e.type==='enemyHit'){
    hitConfirmTimer=Math.max(hitConfirmTimer,0.11);
  }
  else if(e.type==='salvoLock'){
    input?.rumble?.(0.14,0.22,55);
  }
  else if(e.type==='salvoFire'){
    if(!settings.reduceMotion)input?.rumble?.(e.twin?0.72:0.42,e.twin?0.55:0.32,e.twin?220:140,e.twin?'all':1);
    if(e.text)toast(e.text,1800,'perfect','salvoFire',e);
  }
  else if(e.type==='wingmanHighFive'||e.type==='playerRevived'){
    if(!settings.reduceMotion)input?.rumble?.(0.55,0.45,180,'all');
  }
  else if(e.type==='playerDowned'){
    if(!settings.reduceMotion)input?.rumble?.(0.70,0.40,240,e.player||2);
  }
  else if(e.type==='rescueCelebration'&&(e.count||0)>=3){
    if(!settings.reduceMotion)input?.rumble?.(0.42,0.38,160,'all');
  }
  else if(e.type==='gpwsPullUp'){
    input?.rumble?.(0.28,0.18,90);
  }
  else if(e.type==='hit'){
    flashDamageArc(e);input?.rumble?.(0.55,0.35,160,e.player||1);
  }
  else if(e.type==='crit'){
    hitConfirmTimer=Math.max(hitConfirmTimer,0.14);
    if(e.text)toast(e.text,1400,'perfect','crit',e);
  }
  else if(e.type==='explosion'||e.type==='chainBlast'||e.type==='hardpointBreak'){
    killConfirmTimer=Math.max(killConfirmTimer,0.2);
    if((e.type==='explosion'&&e.big)||e.type==='chainBlast')input?.rumble?.(0.65,0.4,180);
    if((e.type==='chainBlast'||e.type==='hardpointBreak')&&e.text)toast(e.text,2000,'perfect',e.type,e);
  }
  if(e.type==='bossIncoming'){
    toast(`${(e.bossName||game.bossName||missionBoss(game.mission)).toUpperCase()} INBOUND · DEFEAT TO UNLOCK THE FINAL RESCUE`,5000,'boss','bossIncoming',e);
  }else if(e.type==='bossSpawn'){
    if (!game.boss?.encounter) toast(`${(e.bossName||game.bossName||missionBoss(game.mission)).toUpperCase()} HAS ARRIVED · FOLLOW THE BOSS MARKER`,3500,'boss','bossSpawn',e);
    else if (hudNotifications) hudNotifications.dismissCategory('bossIncoming',nowMs(),$('toast'));
    else $('toast').classList.remove('visible');
  }else if(e.type==='bossDown'){
    killConfirmTimer=Math.max(killConfirmTimer,0.28);
    input?.rumble?.(0.75,0.5,240);
    toast(`${(e.bossName||game.bossName||missionBoss(game.mission)).toUpperCase()} DOWN · ${e.unlocked?'FINAL RESCUE UNLOCKED. GO BRING THEM HOME!':'KEEP RESCUING. THE LAST PICKUP IS CLEAR.'}`,4500,'perfect','bossDown',e);
  }else if(e.type==='hotExfil'){
    audio.setHotExfil?.(true);
    toast(e.text||'HOT EXTRACTION · RETURN TO BASE!',4200,'boss','hotExfil',e);
  }else if(e.type==='hotExfilComplete'){
    audio.setHotExfil?.(false);
    toast(e.text||'HOT EXTRACTION COMPLETE!',3400,'perfect','hotExfilComplete',e);
  }else if(e.type==='rookieGuard'||e.type==='overdrive'){
    toast(e.text,2600,'perfect',e.type,e);
  }else if(e.type==='spotted'){
    toast(e.text||'SEARCHLIGHT LOCK · POP FLARES [X] TO BREAK',2400,'boss','spotted',e);
  }else if(e.type==='radarJam'||e.type==='bossSignature'){
    if(e.text)toast(e.text,2600,'boss',e.type,e);
  }else if(e.type==='endlessWave'){
    view?.setUpgrades?.(game.upgrades,progress.livery);
    if(e.text)toast(e.text,3400,'perfect','endlessWave',e);
  }else if(e.type==='blackoutSurge'||e.type==='blackout_surge'){
    input?.rumble?.(0.5,0.35,160);
    if(e.text)toast(e.text,3400,'boss','blackoutSurge',e);
  }else if(e.type==='afterlightPowerRestored'||e.type==='afterlightLifeboat'){
    if(e.text)toast(e.text,3000,'perfect',e.type,e);
  }else if(e.type==='afterlightSubstationDestroyed'||e.type==='afterlightPhase'){
    if(e.text)toast(e.text,2800,'boss',e.type,e);
  }else if(e.type==='evade'||e.type==='suppress'||e.type==='missileIntercept'||e.type==='ambushKill'||(e.type==='flare'&&e.text)){
    toast(e.text,2000,'perfect',e.type,e);
  }else if((e.type==='samLaunch'||e.type==='canyonSamFired')&&e.text){
    toast(e.text,2200,'boss',e.type,e);
  }else if(e.type==='wingmateOrder'&&e.text){
    toast(e.text,2200,'neutral','wingmateOrder',e);
  }else if(e.type==='weatherFront'&&e.text){
    toast(e.text,2600,'neutral','weatherFront',e);
  }else if(e.type==='earlyFlightPrompt'){
    if(flightSchoolSeq)flightSchoolSeq.ingest(e,game,nowMs());
    else if(e.text)toast(e.text,3200,'neutral','earlyFlightPrompt',e);
  }else if(['cabinFull','zoneUnlocked','jammerDown','pylonsCleared','radioOrder','radioChoice','radioOrderComplete','urgentCall','firebreakSaved','farpCaptured','beaconHacked','dropshipIntercepted','wingmateActive','slingLoaded','slingDelivered','escortCleared','supplyCrate','streakBonus','spotterSaved','barricadeCleared','earlyRadarSuppressed','earlyShortcutUnlocked','flakCleared','lateMissionEmpCountered','lateMissionFloodCleared','lateMissionHotExfilUnlocked','lateMissionSmokeCleared','signalAcquired','tenderCrossing','blackoutGridCleared','tenderBridgeSaved','speedChain','assistRecovery','bulkheadGuard','shieldDeflect','generatorDestroyed','perkApplied','rescueCelebration','siblingCallout','wingmatePrompt','wingmanHighFive','playerRevived'].includes(e.type)){
    if(e.text)toast(e.text,e.type==='radioChoice'?4200:3000,e.type==='cabinFull'||e.type==='radioOrder'?'boss':e.type==='radioChoice'?'neutral':'perfect',e.type,e);
  }else if(['bossPhaseShift','flakWarning','icingAlert','firebreakWarn','firebreakBurned','whiteoutPulse','seekerPod','actShift','dropshipInbound','alertLockdown','escortStarted','escortStalled','altWeatherShift','blackoutRing','canyonRadarLock','earlyBossPhaseChanged','frostlineWhiteout','lateMissionBreach','lateMissionCalderaPhase','lateMissionConvoyLost','lateMissionEmpDisrupted','lateMissionEmpPulse','lateMissionEmpTelegraph','lateMissionFloodCrest','lateMissionFloodWarning','lateMissionPylonsRestored','runawayTrainWarning','convoyTruckLost','trainBarricadeImpact','armorBreak','reactiveShockwave','thermobaricBlast','playerDowned'].includes(e.type)){
    if(e.text)toast(e.text,3000,'boss',e.type,e);
  }else if(e.text&&!hazardWarning&&e.type!=='mapActive'&&e.type!=='contractComplete'&&e.type!=='rescue'&&e.type!=='radarDestroyed'&&e.type!=='salvoFire'&&e.type!=='crit'&&e.type!=='chainBlast'&&e.type!=='hardpointBreak')toast(e.text,3500,'neutral',e.type,e);
  if(e.type==='complete')missionComplete();if(e.type==='lose')showDefeat();
}}
let frameTimer=0;
function afterSoftwareDraw(cb){
  const gl=view?.renderer?.getContext?.();
  if(!gl?.fenceSync||!gl?.getSyncParameter||gl.isContextLost?.()){frameTimer=setTimeout(()=>cb(performance.now()),80);return;}
  const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  if(!sync){frameTimer=setTimeout(()=>cb(performance.now()),80);return;}
  gl.flush();
  const poll=()=>{
    if(gl.isContextLost?.()){gl.deleteSync(sync);requestAnimationFrame(cb);return;}
    const state=gl.getSyncParameter(sync,gl.SYNC_STATUS);
    if(state===gl.UNSIGNALED)frameTimer=setTimeout(poll,5);
    else{gl.deleteSync(sync);frameTimer=setTimeout(()=>cb(performance.now()),80);}
  };
  frameTimer=setTimeout(poll,5);
}
function scheduleNextFrame(drawn){
  if(drawn&&view?.isSoftwareGl)afterSoftwareDraw(frame);
  else requestAnimationFrame(frame);
}
function frame(now){
  if(!view||graphicsRecovery!=='ready'||document.hidden){scheduleNextFrame(false);return;}const frameStarted=performance.now(),rawFrameMs=now-lastFrame;const dt=rawFrameMs>0?Math.min(rawFrameMs/1000,.06):0;lastFrame=Math.max(lastFrame,now);
  let frameAim=null,hitstopActive=false;
  if(game?.state==='playing'){
    if(!settings.reduceMotion&&(game.hitstopTimer??0)>0&&hitstopElapsed<0.042){
      const holdStep=Math.min(dt,0.042-hitstopElapsed);
      hitstopElapsed+=holdStep;
      game.hitstopTimer=Math.max(0,game.hitstopTimer-holdStep);
      accumulator=0;
      hitstopActive=true;
      if(view?.camera?.position){
        const phase=(now||0)*0.18;
        view.camera.position.x+=Math.sin(phase)*0.08;
        view.camera.position.y+=Math.cos(phase*1.3)*0.05;
      }
    }else{
      if(settings.reduceMotion&&(game.hitstopTimer??0)>0)game.hitstopTimer=0;
      hitstopElapsed=0;
      accumulator=Math.max(0,Math.min(accumulator+dt,.12));
      frameAim=view.aimAt(input.mouse.x,input.mouse.y);
      const ks=input.keys;
      if(!game.coop?.enabled&&!coopLoading&&ks){
        const p1Bound=input.getActiveP1KeySet?input.getActiveP1KeySet():new Set(Object.values(input.keyBindings||{}).flat());
        const hasUnbound=code=>ks.has(code)&&!p1Bound.has(code);
        const explicitP2=hasUnbound('Enter')||hasUnbound('Slash')||hasUnbound('Numpad0')||hasUnbound('NumpadEnter');
        const p1WasdHeld=ks.has('KeyW')||ks.has('KeyA')||ks.has('KeyS')||ks.has('KeyD');
        const simultaneousWasdArrows=p1WasdHeld&&(hasUnbound('ArrowUp')||hasUnbound('ArrowDown')||hasUnbound('ArrowLeft')||hasUnbound('ArrowRight'));
        const dropInNow=explicitP2||simultaneousWasdArrows;
        if(dropInNow&&!prevDropInDown){coopMode='dual';ensureCoopAttached(game,'dual',true);}
        prevDropInDown=dropInNow;
      }else{prevDropInDown=false;}
      let controls=accumulator>=1/60?{...input.sample(frameAim),closeCamera:settings.camera!=='overview'}:{};
      if(game.coop?.enabled&&coopMod&&accumulator>=1/60){
        const pair=coopMod.sampleCoopInputs(input,game.coop,dt);
        controls=coopMod.mergeCoopFrameControls
          ?coopMod.mergeCoopFrameControls(controls,pair,settings.camera!=='overview')
          :{...controls,p1:{...controls},p2:pair.p2,closeCamera:settings.camera!=='overview'};
      }
      if(Math.hypot(controls.moveX||0,controls.moveZ||0)>0.08||Math.abs(controls.vertical||0)>0.05||controls.firing||controls.rocket||controls.boost){
        activeFlightInputSec+=dt;
      }
      if(controls.wingmateDoctrine)controls.wingmateDoctrine=false;
      if(controls.gpAimActive&&!controls.aimActive&&game.player){
        controls.aimX=game.player.x+controls.gpAimX*28;
        controls.aimZ=game.player.z+controls.gpAimZ*28;
        controls.aimY=game.player.y;
        controls.aimActive=true;
      }
      const prevAngle=game.player.angle;
      if(typeof applyCoPilotAssistTick==='function')applyCoPilotAssistTick(game,controls,settings.assistMode);
      while(accumulator>=1/60&&game.state==='playing'){
        renderInterpolator?.captureBeforeStep(game);
        game.tick(1/60,controls);
        accumulator-=1/60;
        if(typeof consumeEdgeControls==='function')consumeEdgeControls(controls);
        if(typeof consumeOneShotControls==='function')consumeOneShotControls(controls);
        else if(controls){controls.rocket=false;controls.shield=false;controls.flare=false;controls.suppress=false;controls.coolant=false;controls.wingmateCmd=false;controls.wingmateDoctrine=false;controls.radioChoice=null;controls.wheelTrimDelta=0;}
        if(controls?.p1){controls.p1.rocket=false;controls.p1.shield=false;controls.p1.flare=false;}
        if(controls?.p2){controls.p2.rocket=false;controls.p2.shield=false;controls.p2.flare=false;}
      }handleEvents();
      if(game.pendingDraft&&game.state==='playing')showEndlessDraft();
      const threat=game.boss?1:game.enemies.filter(e=>dist(e,game.player)<48).length*.14;
      const surfaceKind=view?.flightEffects?.userData?.getSurfaceKind?.()||'dust';
      const angleDelta=Math.atan2(Math.sin(game.player.angle-prevAngle),Math.cos(game.player.angle-prevAngle));
      const bankRate=dt>0.001?clamp(angleDelta/dt,-10,10):0;
      let missileDist=Infinity,nearestMissile=null;
      for(const s of game.shots){if(s.enemy&&s.sam&&!s.dead){const d=dist(s,game.player);if(d<missileDist){missileDist=d;nearestMissile=s;}}}
      audio.setBossActive?.(!!game.boss);
      audio.setBossPhase?.(game.boss?((game.boss.phase??0)+1):0);
      audio.setOverdrive?.((game.combo??0)>=6);
      audio.setHotExfil?.(!!game.hotExtractionActive);
      audio.setThreat?.({boss:!!game.boss,samLock:game.samLock??0,criticalHull:game.player.hp<game.player.maxHp*.3,spotted:(game.player.spotted??0)>0,missileDist});
      audio.setIntensity(clamp(threat+.15,0,1));audio.setRotor({speed:Math.min(1,Math.hypot(game.player.vx,game.player.vz)/game.speed),boost:game.player.boosting,active:game.state==='playing',altitude:game.player.y,climb:game.player.vy,bankRate,lowCover:game.player.lowCover,surface:surfaceKind,winching:Boolean(game.hoverTarget),winchLoad:clamp(Math.max(game.hoverTarget?.progress??0,game.player.cableTension??0),0,1),hpRatio:clamp(game.player.hp/Math.max(1,game.player.maxHp),0,1)});
      audio.setWeatherFront?.(game.weatherFront?.intensity??0);
      if(typeof audio.updateAmbientVehicles==='function'){
        const veh=[];
        const fv=game.mission?.forwardVessel;
        if(fv&&Number.isFinite(fv.x))veh.push({id:'forward-vessel',kind:'cutter',x:fv.x,y:fv.y??2,z:fv.z,vx:0,vz:0});
        for(const r of game.rescues){
          if(!r?.platform||r.status==='rescued')continue;
          const vk=r.platform==='boat'?'cutter':r.platform;
          veh.push({id:`rescue-${r.index}`,kind:vk,x:r.x,y:r.y,z:r.z,vx:r.vx||0,vz:r.vz||0});
        }
        if(game.escortDefense?.active&&Number.isFinite(game.escortDefense.x)){
          const ed=game.escortDefense;
          veh.push({id:'escort-convoy',kind:'convoy',x:ed.x,y:ed.y??2,z:ed.z,vx:ed.vx||0,vz:ed.vz||0});
        }
        if(game.foamTender&&Number.isFinite(game.foamTender.x)){
          const ft=game.foamTender;
          veh.push({id:'foam-tender',kind:'tender',x:ft.x,y:ft.y??2,z:ft.z,vx:ft.vx||0,vz:ft.vz||0});
        }
        audio.updateAmbientVehicles(game.player,veh);
      }
      beaconSonarTimer-=dt;
      if(beaconSonarTimer<=0&&game.target){
        beaconSonarTimer=1.15;
        const td=dist(game.player,game.target);
        if(td<145){
          const isThreatTarget=game.target.type==='boss';
          audio.recordImpulse?.(isThreatTarget?'warning':'beaconPing',spatialCue(game.target,{
            volume:clamp(1-td/155,0.22,0.82),
            intensity:isThreatTarget?0.75:0.58
          }));
        }
      }
      samSonarTimer-=dt;
      if(samSonarTimer<=0&&nearestMissile&&missileDist<72){
        samSonarTimer=0.26;
        audio.recordImpulse?.('samLock',spatialCue(nearestMissile,{
          volume:clamp(1-missileDist/75,0.35,1),
          intensity:clamp(1-missileDist/65,0.45,1),
          force:true
        }));
      }
      if(game.hoverTarget?.progress>=0.12&&!game.hoverTarget._latched){
        game.hoverTarget._latched=true;
        audio.play('winchLatch',spatialCue(game.hoverTarget));
      }else if(game.hoverTarget?.progress<0.05){
        game.hoverTarget._latched=false;
      }
      for(const s of game.shots){
        if(s.enemy&&s.sam&&!s.dead&&!s._flyby&&dist(s,game.player)<15){
          s._flyby=true;audio.play('flyby',spatialCue(s));
        }
      }
      for(const e of game.enemies){
        if(!e.dead&&e.type==='interceptor'&&e.pass?.phase==='commit'&&!e._flybyCommit&&dist(e,game.player)<16){
          e._flybyCommit=true;audio.play('flyby',spatialCue(e));
        }else if(e.pass?.phase!=='commit')e._flybyCommit=false;
      }
    }
  }else{hitstopElapsed=0;accumulator=0;audio.setBossActive?.(false);audio.setBossPhase?.(0);audio.setOverdrive?.(false);audio.setHotExfil?.(false);audio.setThreat?.();audio.setWeatherFront?.(0);audio.updateAmbientVehicles?.(null,[]);if(screen==='menu')audio.setRotor({active:false,speed:0,boost:false});}
  // Terminal screens follow simulation state as well as events: a drained event can never hide the result.
  if(game&&['complete','victory'].includes(game.state)&&!handledResults.has(game))missionComplete();
  if(game?.state==='defeat'&&screen!=='defeat')showDefeat();
  updateTransition(now);
  audio.update(dt);
  view.setGridBlackout?.(game?.state==='playing'?(game.blackoutLevel??0):0);
  view.setAcousticTelemetry?.(audio.getTelemetry?.());
  if(hitstopActive&&typeof view.render==='function'){
    view.render(dt,now/1000);
  }else{
    const renderAlpha=typeof computeRenderAlpha==='function'?computeRenderAlpha(accumulator,1/60,hitstopActive||game?.state!=='playing'):1;
    const renderPose=(!hitstopActive&&game?.state==='playing'&&renderInterpolator)?renderInterpolator.samplePlayer(game,accumulator,1/60,sampledPlayerPose):null;
    view.update(hitstopActive?0:dt,now/1000,renderAlpha,renderPose);
  }
  drawAcousticHud();
  const blackout = game?.stage === 2 && game.state === 'playing' ? game.boss : null;
  if (blackout?.blackoutRing) {
    blackoutMarker = drawBlackoutCue(blackoutMarker, view, blackout, game.time, settings.reduceMotion);
  } else if (blackoutMarker) {
    blackoutMarker.remove();
    blackoutMarker = null;
  }
  const renderCpuMs=performance.now()-frameStarted;
  const fallback=view.isSoftwareGl?null:qualityController.observe(Math.max(0,rawFrameMs),game?.state==='playing',renderCpuMs);if(fallback)view.setQuality(fallback);
  if(import.meta.env.DEV){$('game-canvas').dataset.renderMs=renderCpuMs.toFixed(1);$('game-canvas').dataset.frameDt=dt.toFixed(3);$('game-canvas').dataset.renderer=view.compatibility?'software':'webgl';}uiClock+=dt;if(uiClock>.075){uiClock=0;updateHUD();}
  $('damage-vignette').style.opacity=game?.player.hitFlash>0?String(game.player.hitFlash*(settings.reduceMotion ? .35 : 1.4)):'0';
  syncActiveGameNotification(now);
  if(hudNotifications)hudNotifications.tick(now,$('toast'));
  else if(toastUntil&&now>toastUntil){$('toast').classList.remove('visible');toastUntil=0;}
  for(const side of ['top','right','bottom','left']){
    damageArcTimers[side]=Math.max(0,damageArcTimers[side]-dt);
    const el=$('damage-arcs')?.querySelector(`[data-arc="${side}"]`);
    if(el?.dataset)el.dataset.active=String(damageArcTimers[side]>0);
  }
  hitConfirmTimer=Math.max(0,hitConfirmTimer-dt);
  killConfirmTimer=Math.max(0,killConfirmTimer-dt);
  if(input.mouse.active&&!input.coarse){
    const ch=$('crosshair');
    ch.style.left=`${input.mouse.x}px`;ch.style.top=`${input.mouse.y}px`;
    const aim=frameAim??view.aimAt(input.mouse.x,input.mouse.y);
    let outside=false;
    if(game?.aircraft==='airplane'&&aim){
      const angle=Math.atan2(aim.x-game.player.x,-(aim.z-game.player.z))-game.player.angle;
      outside=Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))>.55;
    }
    ch.classList.toggle('out-of-arc',outside);
    ch.classList.toggle('locked',Boolean(game?.state==='playing'&&aim?.id!=null&&!outside));
    ch.classList.toggle('overdrive',Boolean(game?.state==='playing'&&(game.combo??0)>=6));
    ch.classList.toggle('hit-confirm',hitConfirmTimer>0);
    ch.classList.toggle('kill-confirm',killConfirmTimer>0);
    view.updateTargetLock?.(outside?null:aim);
  }else{
    view.updateTargetLock?.(null);
  }
  const gpwsEl=$('gpws-alert');
  if(gpwsEl)gpwsEl.hidden=!(game?.state==='playing'&&(game.player?.gpwsAlert??0)>0);
  view.updateSalvoLocks?.();
  scheduleNextFrame(true);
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
  // Reload is the only keyboard action in the recovery dialog.
  recoveryDialog.addEventListener('keydown',event=>{
    if(event.key!=='Tab')return;
    event.preventDefault();
    reload.focus({preventScroll:true});
  });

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
      syncTakeoffState();
    }
    for(const control of controls)control.inert=true;
    $('fatal-title').textContent='Graphics paused.';
    $('fatal-message').textContent='Your flight is paused while graphics recover. If it does not return, reload to restart this mission. Completed maps and upgrades stay saved.';
    reload.textContent='Reload this mission';
    recoveryDialog.hidden=false;
    recoveryDialog.focus({preventScroll:true});
    try{
      if(!view?.prepareGraphicsRecovery?.())throw new Error('Could not prepare the lost graphics context');
    }catch(error){failRecovery(error);}
  });
  function onContextRestored(){
    if(graphicsRecovery!=='lost')return;
    graphicsRecovery='drawing';
    try{
      if(!view?.restoreGraphics?.())throw new Error('The retained scene did not draw');
    }catch(error){failRecovery(error);return;}
    // A key held on the reload control must also be released before it can
    // activate whichever game action receives focus next.
    for(const key of activationKeys)heldKeys.add(key);
    graphicsRecovery='ready';
    lastFrame=performance.now();accumulator=0;
    for(const control of controls)control.inert=false;
    recoveryDialog.hidden=true;
    if(!$('overlay').hidden)focusDialog(transition ? $('hold-countdown') : undefined);
    else{
      const launch=$('launch');
      (launch.disabled?$('mission-list').querySelector('.selected'):launch)?.focus({preventScroll:true});
    }
  }
  canvas.addEventListener('webglcontextrestored',onContextRestored);
  rebindGraphicsRestored=()=>{
    canvas.removeEventListener?.('webglcontextrestored',onContextRestored);
    canvas.addEventListener('webglcontextrestored',onContextRestored);
  };
}
function init(){
  try{
    buildMissionMenu();selectedMission=resumeStageFor(campaign());
    audio=new AudioEngine();audio.setMuted(settings.muted);audio.setMusicEnabled(settings.music);applyBusVolumes();applyAudioPreferences();
    audio.onRadioCaption?.(c=>{
      if((settings.radioVoice||'on')==='off'||!hudNotifications)return;
      const line=typeof c==='string'?c:(c?.speaker?`${c.speaker}: ${c.text||''}`:(c?.text||''));
      if(line)hudNotifications.showRadioCaption(line,$('toast'),{priority:c?.priority,duration:c?.durationMs,now:nowMs()});
    });
    qualityController=new AdaptiveQuality(settings.quality,{touch:matchMedia('(pointer:coarse)').matches,coarsePointer:matchMedia('(pointer:coarse)').matches,hover:Boolean(matchMedia('(hover:hover)')?.matches),compatibility:false});
    input=new FlightInput($('game-canvas'),{
      onPause:()=>{
        if(graphicsRecovery!=='ready')return;
        if(game?.state==='playing')pause();
        else if(game?.state==='paused')resume();
        else if(transition)$('hold-countdown')?.click();
        else if(screen.endsWith('-menu')){screen='menu';closeDialog();(lastMenuTrigger||$('launch'))?.focus?.({preventScroll:true});lastMenuTrigger=null;}
      },
      onSound:toggleSound,onCamera:cycleCamera,onVisor:toggleVisor,onDoctrine:cycleDoctrine,onInteraction:audioUnlock,
      keyBindings:settings.keyMap,
      gamepadBindings:settings.gamepadMap,
      onModeChange:touch=>{
        if(graphicsRecovery!=='ready')return;
        syncControlHints();
        if(touch&&settings.quality==='auto'&&qualityController.level==='high'){
          qualityController.touch=true;view?.setQuality?.(qualityController.reset('auto'));
        }
      }
    });
    $('menu').querySelectorAll('button[data-coop]').forEach(b=>b.addEventListener('click',()=>{
      coopMode=['solo','dual','gunner'].includes(b.dataset.coop)?b.dataset.coop:'solo';
      syncMenu();if(audioStarted)audio.play('ui');
    }));
    if($('coop-autofire'))$('coop-autofire').addEventListener('change',e=>{
      coopAutoFire=Boolean(e.target.checked);
      if(game?.coop)game.coop.autoFire=coopAutoFire;
      if(audioStarted)audio.play('ui');
    });
    const setTestKey=(code,pressed)=>{
      if(screen!=='menu'||coopMode==='solo')return;
      const pill=$('coop-key-tester')?.querySelector?.(`kbd[data-test-key="${code}"]`);
      if(pill)pill.dataset.pressed=String(Boolean(pressed));
    };
    window.addEventListener?.('keydown',e=>setTestKey(e.code,true));
    window.addEventListener?.('keyup',e=>setTestKey(e.code,false));
    $('menu').querySelectorAll('button[data-pilot]').forEach(b=>b.addEventListener('click',()=>{pilot=b.dataset.pilot;view?.setPilot?.(pilot);persist();syncMenu();if(audioStarted)audio.play('ui');}));
    $('menu').querySelectorAll('button[data-aircraft]').forEach(b=>b.addEventListener('click',()=>{aircraft=b.dataset.aircraft;selectedMission=resumeStageFor(campaign());view?.setMenu?.(pilot,selectedMission,aircraft);audio.setAircraft(aircraft);persist();syncMenu();if(audioStarted)audio.play('ui');}));
    $('menu').querySelectorAll('button[data-difficulty]').forEach(b=>b.addEventListener('click',()=>{difficulty=b.dataset.difficulty;selectedMission=resumeStageFor(campaign());view?.setMenu?.(pilot,selectedMission,aircraft);persist();syncMenu();if(audioStarted)audio.play('ui');}));
    $('menu').querySelectorAll('button[data-mod]').forEach(b=>b.addEventListener('click',()=>{tacticalMod=savedChoice(TACTICAL_MODS,b.dataset.mod,'standard');persist();syncMenu();if(audioStarted)audio.play('ui');}));
    $('menu').querySelectorAll('button[data-risk]').forEach(b=>b.addEventListener('click',()=>{riskMod=savedChoice(RISK_MODIFIERS,b.dataset.risk,'none');persist();syncMenu();if(audioStarted)audio.play('ui');}));
    $('menu').querySelectorAll('button[data-mode]').forEach(b=>b.addEventListener('click',()=>{patrolMode=['campaign','endless','daily','storm_surge'].includes(b.dataset.mode)?b.dataset.mode:'campaign';view?.setMenu?.(pilot,patrolMode==='daily'?dailyMutatorForDate().stage:selectedMission,aircraft);syncMenu();if(audioStarted)audio.play('ui');}));
    const specOptions=$('specialization-options');
    if(specOptions&&typeof specOptions.addEventListener==='function'){
      specOptions.addEventListener('click',e=>{
        const btn=e.target?.closest?.('button[data-keystone-track][data-keystone-id]');
        if(!btn)return;
        const track=btn.dataset.keystoneTrack,id=btn.dataset.keystoneId;
        if(!getSpecialistKeystone(track,id))return;
        progress.specializations=cleanSpecializations({...progress.specializations,[track]:id});
        persist();syncMenu();if(audioStarted)audio.play('ui');
      });
    }
    $('menu').querySelectorAll('button[data-preset]').forEach(b=>b.addEventListener('click',()=>{
      const idx=Number(b.dataset.preset);
      if(!Number.isInteger(idx)||idx<0||idx>2)return;
      selectedPreset=idx;
      const preset=progress.presets?.[idx];
      if(preset){
        pilot=preset.pilot;aircraft=preset.aircraft;tacticalMod=preset.tacticalMod;
        progress.livery=normalizeLivery(preset.livery,progress.aceUnlocked);
        selectedMission=resumeStageFor(campaign());
        view?.setMenu?.(pilot,selectedMission,aircraft);audio.setAircraft(aircraft);persist();
      }
      syncMenu();if(audioStarted)audio.play('ui');
    }));
    if($('toggle-advanced-loadout'))$('toggle-advanced-loadout').onclick=()=>{
      advancedHangarExpanded=!advancedHangarExpanded;
      syncMenu();
      if(audioStarted)audio.play('ui');
    };
    if($('preset-save'))$('preset-save').onclick=()=>{
      savePreset(progress,selectedPreset,{pilot,aircraft,tacticalMod,livery:progress.livery||'stock'});
      persist();syncMenu();if(audioStarted)audio.play('ui');
    };
    if($('visor-toggle'))$('visor-toggle').onclick=toggleVisor;
    if($('doctrine-status'))$('doctrine-status').onclick=cycleDoctrine;
    if($('paint-target-btn'))$('paint-target-btn').onclick=()=>{
      paintTarget=paintTarget==='p1'?'p2':'p1';
      syncMenu();if(audioStarted)audio.play('ui');
    };
    $('menu').querySelectorAll('button[data-livery]').forEach(b=>b.addEventListener('click',()=>{
      const nextLivery=normalizeLivery(b.dataset.livery,progress.aceUnlocked);
      if(b.dataset.livery==='ace'&&!progress.aceUnlocked)return;
      if(paintTarget==='p2'&&coopMode!=='solo')progress.p2Livery=nextLivery;
      else progress.livery=nextLivery;
      persist();syncMenu();if(audioStarted)audio.play('ui');
    }));
    // Hangar 360-degree turntable pointer drag so players can spin their painted aircraft live.
    const menuEl=$('menu');
    if(menuEl&&menuEl.addEventListener){
      let dragStartX=null,dragStartYaw=0;
      menuEl.addEventListener('pointerdown',e=>{
        if(screen!=='menu'||e.target?.closest?.('button,summary,details,section,header,footer'))return;
        dragStartX=e.clientX;dragStartYaw=view?.hangarYawOffset||0;
      });
      window.addEventListener?.('pointermove',e=>{
        if(dragStartX===null||screen!=='menu'||!view)return;
        view.hangarYawOffset=dragStartYaw+(e.clientX-dragStartX)*0.012;
      });
      window.addEventListener?.('pointerup',()=>{dragStartX=null;});
    }
    $('menu').querySelectorAll('button[data-mission]').forEach(b=>{b.addEventListener('click',()=>{selectedMission=Number(b.dataset.mission);view?.setMenu?.(pilot,selectedMission,aircraft);syncMenu();if(audioStarted)audio.play('ui');});});
    $('launch').onclick=()=>{if(graphicsRecovery!=='ready')return;if(audioStarted)playUiCue('uiLaunch');startMission();};
    $('campaign-continue').onclick=()=>{if(graphicsRecovery!=='ready')return;if(audioStarted)playUiCue('uiLaunch');selectedMission=resumeStageFor(campaign());startMission();};
    $('menu').addEventListener?.('pointerover',e=>{
      if(graphicsRecovery!=='ready')return;
      const btn=e.target?.closest?.('button,summary');
      if(!btn||btn.disabled||!audioStarted)return;
      const t=nowMs();
      if(t-lastHoverCueMs>=95){lastHoverCueMs=t;playUiCue('uiHover');}
    });
    $('manual').onclick=()=>{lastMenuTrigger=$('manual');showManual();};$('settings').onclick=()=>{lastMenuTrigger=$('settings');showSettings();};$('pause').onclick=pause;
    $('menu-sound').onclick=toggleSound;$('game-sound').onclick=toggleSound;
    $('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{$('fullscreen').title='Use the browser fullscreen or landscape mode on this device.';}};
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){pause();suspendTransition();input.reset();audio.setPaused(true);persist();}
      else{lastFrame=performance.now();accumulator=0;resumeTransition();audio.setPaused(graphicsRecovery!=='ready'||recoveryAudioHold||game?.state==='paused');}
    });
    window.addEventListener('blur',()=>{if(game?.state==='playing')pause();suspendTransition();});
    window.addEventListener('focus',()=>{if(!document.hidden)resumeTransition();});
    window.addEventListener('pagehide',()=>{pause();suspendTransition();input.reset();audio.setPaused(true);persist();});
    window.addEventListener('pageshow',()=>{lastFrame=performance.now();accumulator=0;});
    $('overlay').addEventListener('keydown',e=>{if(typeof trapDialogFocus==='function'){trapDialogFocus($('overlay'),e);return;}if(e.key!=='Tab')return;const focusable=[...$('overlay').querySelectorAll('#sortie-scroll[tabindex="0"],button:not(:disabled),input:not([hidden]),select')],first=focusable[0],last=focusable[focusable.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}});
    installGraphicsRecovery();
    $('edition-version').textContent='V'+VERSION;
    const rawSearch=globalThis.location?.search||'';
    const params=typeof URLSearchParams==='function'?new URLSearchParams(rawSearch):new Map();
    const stageParam=params.has('stage')?Number(params.get('stage')):NaN;
    if(Number.isInteger(stageParam)&&stageParam>=0&&stageParam<MISSIONS.length)selectedMission=stageParam;
    if(params.has('aircraft')&&Object.hasOwn(AIRCRAFT,params.get('aircraft')))aircraft=params.get('aircraft');
    if(params.has('pilot')&&Object.hasOwn(PILOTS,params.get('pilot')))pilot=params.get('pilot');
    if(['dual','gunner'].includes(params.get('coop')))coopMode=params.get('coop');
    if(params.has('holiday'))attachSettingProp(settings,'holidayLights',params.get('holiday')==='1',true);
    highEffectsRequested=params.get('highEffects')==='1';
    syncMenu();applyAccessibilityAndBindings();audio.setAircraft(aircraft);audio.setMissionAudioProfile?.({mode:'hangar'});
    updateDeckReadiness('preparing');
    $('loading').hidden=true;$('menu').hidden=false;
    const autostart=params.get('autostart')==='1';
    const shouldDefer=!autostart&&typeof setTimeout==='function'&&typeof requestAnimationFrame==='function';
    if(shouldDefer){
      requestAnimationFrame(()=>{
        setTimeout(()=>{
          if(!view&&graphicsRecovery==='ready')initFlightView();
        },typeof HANGAR_BOOT_DEFER_MS==='number'?HANGAR_BOOT_DEFER_MS:60);
      });
    }else{
      initFlightView();
    }
    if(autostart){
      const autoUpgrades=loadoutForStage(campaign(),selectedMission);
      enterMission(attachProgressionState(new FlightGame({pilot,difficulty,aircraft,tacticalMod,riskMod,hotExtraction:params.get('hotExtraction')==='1',missionOverhaul:params.get('overhaul')!=='0',stage:selectedMission,reduceMotion:settings.reduceMotion,smartAltitude:settings.smartAltitude,upgrades:autoUpgrades}),autoUpgrades),true);
    }
    requestAnimationFrame(frame);
  }catch(error){
    console.error('Flight deck initialization failed',error);$('loading').hidden=true;
    $('fatal-message').textContent='The flight deck could not start. Reload to try again. Your saved campaign is kept on this browser.';$('fatal').hidden=false;
    $('fatal').focus({preventScroll:true});
  }
}
init();
