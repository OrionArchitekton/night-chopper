import { MISSIONS, PILOTS, DIFFICULTIES, TACTICAL_MODS, UPGRADES, WINGMATE_DOCTRINES, ENDLESS_PERKS, DAILY_MUTATORS, RISK_MODIFIERS, WORLD, clamp, dist, rng } from './config.js';
import { getMissionDefinition } from './missions/registry.js';
import { createSarMissionState, stepShelterBoarding, offloadAtExtractionZone, stepSkyhookRelay, serializeSarSummary } from './gameplay-state.js';
import { FROSTLINE_CAR, CABLE_PYLONS, cablePose } from './frostline-cable.js';
import { samplePlatform, createMapHazards, sampleMapHazard, distanceToHazardPath } from './mission-dynamics.js';
import { updateTenderCrossing } from './wildfire-tender-crossing.js';
import { createRescueContract, createSignalContract, createEvacuationContract, recordSignalPass, breakRescueStreak, scoreContractPickup, scoreContractDelivery, finishContract } from './rescue-contract.js';

import { createRescueApproach, nextApproachGate, flyApproachGate } from './rescue-approach.js';
import { createWingmateRelay, updateWingmateRelay } from './wingmate-relay.js';
import { getMapLayout } from './map-layouts.js';
import { CRUISE_ALTITUDE, terrainHeight, altitudeLimits, isBlocked, updateAltitude, skyhookAltitude, rescueAltitudeRange, crossesRescueWindow, hazardAtAltitude, computeSafeAltitudeBand } from './altitude.js';

import { airDistance, elevationTo, setShotVelocity, sphereEntry, worldEntry, flyEnemyHeight } from './air-combat.js';
import { deployHarborInterceptor, moveInterceptor, resolveInterceptorPass } from './interceptor-pass.js';
import { advanceBlackoutRing, interruptBlackoutRing } from './blackout-ring.js';
import { createBossEncounter, moveEncounterHeight, updateBossEncounter } from './nc27-boss-encounters.js';
import { updateBiomeBossTelegraph, openBossCoreWindow, getBossSignatureConfig } from './boss-signatures.js';
import { cabinCapacityFor, initStageOverhaul, lzLockInfo, clearExpiredZoneLocks, updateStageOverhaul, handleBossPhaseShift, bossDamageMultiplier, bossDefenseModeForStage, advanceRadioOrder, spawnSeekerPod, chooseRadioOrder, onRescueCompletedOverhaul } from './mission-overhaul.js';
import { initStageExpansion, closestServicePad, resolveServiceZoneForCraft, getSeatCargoCounts, addAlert, handleDropshipBehavior, handleEscortRaiderBehavior, onEnemyKilledExpansion, updateExpansion, bossEnvDamageMult, applyCoolantExpansion, triggerWingmateActive, onRescueExpansion, onCleanOffloadExpansion, onDamageExpansion } from './mission-expansion.js';
import { stepSalvoSystem, getOrdnanceProfile } from './salvo-lock.js';
import { computeSmartAltitudeCommand, computeArenaSoftBank } from './smart-flight.js';
import { createCrashSpiralPool, spawnEnemyCrashSpiral, stepCrashSpirals, getHitstopDurationMs } from './enemy-crash.js';
import { initAfterlightSlice, updateAfterlightSlice, onAfterlightCapacitorDestroyed, restoreAfterlightCapacitor, getAfterlightHudState } from './missions/afterlight-slice.js';
import { initEarlyMissionSlice, updateEarlyMissionSlice, onEarlyMissionSubsystemDestroyed, getEarlyMissionHudState } from './missions/missions-early.js';
import { initLateMissionSlice, updateLateMissionSlice, onLateMissionSubsystemDestroyed, isBorealisEmpClimbWindow, getLateMissionHudState } from './missions/missions-late.js';
import { cleanSpecializations, getTrackMaxRank, resolveLoadoutEffects, getUpgradeVisualProfile, STORM_SURGE_CONFIG } from './progression-tree.js';
import { createSortieDirector, routeEventThroughDirector, updateSortieDirector } from './sortie-director.js';
import { buildObstacleSpatialGrid } from './engine/spatial-hash.js';
import { compactInPlace } from './engine/object-pool.js';

const angleTo = (a,b) => Math.atan2(b.x-a.x, -(b.z-a.z));
const angleDelta = (a,b) => Math.atan2(Math.sin(b-a),Math.cos(b-a));
const turn = (a,b,t) => a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*Math.min(1,t);
const PLANE_AIM_ARC = .55;
const segmentDistance = (px,pz,ax,az,bx,bz) => {
  const dx=bx-ax,dz=bz-az,d=dx*dx+dz*dz;
  const t=d?clamp(((px-ax)*dx+(pz-az)*dz)/d,0,1):0;
  return Math.hypot(px-(ax+dx*t),pz-(az+dz*t));
};

/** Rendering-independent simulation. Distances are world metres; time is seconds. */
export class FlightGame {
  constructor({pilot='niko',aircraft='helicopter',difficulty='rookie',tacticalMod='standard',riskMod='none',hotExtraction=true,urgentRescues=false,missionOverhaul=false,stage=0,upgrades={},specializations={},stormSurge=false,assist={},cabinCapacity,score=0,totalRescued=0,totalKills=0,perfectRescues=0,lives,endless=false,wave=1,mutator='none',dailyChallenge=false,dailyDateKey='',wingmateDoctrine='escort',endlessPerks=[],reduceMotion=false,smartAltitude=true}={}) {
    this.pilot=Object.hasOwn(PILOTS,pilot)?pilot:'niko'; this.difficulty=Object.hasOwn(DIFFICULTIES,difficulty)?difficulty:'rookie';
    this.pilotTraits={...(PILOTS[this.pilot]?.traits||{winchSpeedMult:1,hoverGraceBonus:0,cableDampingBonus:0,energyRechargeMult:1,salvoPaintMult:1})};
    this.aircraft=aircraft==='airplane'?'airplane':'helicopter';
    this.assist={infiniteLives:assist?.infiniteLives===true,calmHazards:assist?.calmHazards===true,autoGuard:assist?.autoGuard===true,steadyCable:assist?.steadyCable===true,winchAssist:assist?.winchAssist===true};
    this.wingmatePrompt=null;
    this.wingmateAction=null;
    this.tacticalMod=Object.hasOwn(TACTICAL_MODS,tacticalMod)?tacticalMod:'standard';
    this.riskMod=Object.hasOwn(RISK_MODIFIERS,riskMod)?riskMod:'none';
    this.mutator=Object.hasOwn(DAILY_MUTATORS,mutator)?mutator:'none';
    this._baseScoreMult=(DAILY_MUTATORS[this.mutator]?.scoreMult||1)*(RISK_MODIFIERS[this.riskMod]?.scoreMult||1);
    this._scoreMult=this._baseScoreMult;
    this._stormSurgeAutoScored=false;
    this.dailyChallenge=!!dailyChallenge;
    this.dailyDateKey=String(dailyDateKey||'');
    this.wingmateDoctrine=Object.hasOwn(WINGMATE_DOCTRINES,wingmateDoctrine)?wingmateDoctrine:'escort';
    this.perks=new Set(Array.isArray(endlessPerks)?endlessPerks.filter(id=>ENDLESS_PERKS.some(p=>p.id===id)):[]);
    this.pendingDraft=null;
    this.radarSuppressedTimer=0;
    this.samSuppressedTimer=0;
    this.orbitalDroneCd=0;
    this.missionOverhaul=!!missionOverhaul;
    this.endless=!!endless;
    this.hotExtractionEnabled=!this.endless&&(hotExtraction!==false||this.missionOverhaul);
    this.urgentRescuesEnabled=!!urgentRescues||this.missionOverhaul;
    this.hotExtractionActive=false;
    this.hotExtractionTimer=0;
    this.hotExtractionBonusAwarded=false;
    this.rookieGraceReady=this.difficulty==='rookie';
    this.reduceMotion=!!reduceMotion;
    this.smartAltitude=smartAltitude!==false;
    this.smartAltitudeMode='manual';
    this.smartAltitudeTargetY=18;
    this.hitstopTimer=0;
    this.crashPool=createCrashSpiralPool(16);
    this.capacitorWeakenedBoss=false;
    this.barricadeCleared=false;
    this.flakCeilingCleared=false;
    this.tookDamageWithCargo=false;
    this._lastBoardedAt=-Infinity;
    this._lastBoardedSiteIndex=-1;
    this.stage=clamp(Number.isFinite(stage)?Math.floor(stage):0,0,MISSIONS.length-1); this.mission=MISSIONS[this.stage];
    this.missionDef=getMissionDefinition(this.stage);
    this.wave=Number.isFinite(wave)?Math.max(1,Math.floor(wave)):1;
    this.layout=getMapLayout(this.mission.mapKind,this.mission.base);
    this.contract=createRescueContract(this.mission,this.aircraft);
    this.approachOffer=createRescueApproach(this.mission,this.aircraft);
    this.signalOffer=createSignalContract(this.mission,this.aircraft);
    this.evacuationOffer=createEvacuationContract(this.mission,this.aircraft);
    this.relay=createWingmateRelay(this.mission,this.pilot,this.aircraft);
    const difficultyRules=DIFFICULTIES[this.difficulty];
    const waveMult=this.endless?1+(this.wave-1)*.12:1;
    const mutatorHpScale=this.mutator==='glass_cannon'?.65:1;
    const stageDamageRamp=this.difficulty==='rookie'?this.stage*0.04:this.stage*0.1;
    this.rules={...difficultyRules,enemyHealth:difficultyRules.enemyHealth*(1+this.stage*.12)*waveMult*mutatorHpScale,
      damage:difficultyRules.damage*(1+stageDamageRamp)*(this.endless?1+(this.wave-1)*.06:1),
      enemyFire:difficultyRules.enemyFire/((1+this.stage*.1)*(this.endless?1+(this.wave-1)*.08:1)),
      windForceMult:1};
    this._explicitCabinCapacity=cabinCapacity;
    this.upgrades={armor:0,guns:0,rotor:0,rockets:0};
    for(const key of Object.keys(this.upgrades)){const value=Number(upgrades?.[key]);this.upgrades[key]=Number.isFinite(value)?clamp(Math.floor(value),0,getTrackMaxRank(key)):0;}
    this._specializations=cleanSpecializations(specializations);
    this._stormSurge=false;
    this._loadoutEffects=resolveLoadoutEffects({upgrades:this.upgrades,specializations:this._specializations,tacticalMod:this.tacticalMod,aircraft:this.aircraft});
    this.upgradeVisuals=getUpgradeVisualProfile(this.upgrades,this._specializations,this.aircraft);
    this.speedChainCount=0;
    this.speedChainBonus=0;
    this.zeroCasualtyBonus=0;
    this.extractionZones=this.missionDef?.extractionZones
      ? structuredClone(this.missionDef.extractionZones)
      : { home: { id: 'home', label: 'Home Base Helipad', ...this.mission.base, radius: this.aircraft === 'airplane' ? 12 : 9 }, farp: null, forwardVessel: null };
    this.tacticalLinks=this.missionDef?.tacticalLinks
      ? { ...this.missionDef.tacticalLinks }
      : { radarDisablesSam: false, capacitorWeakensBossPylons: false, barricadeBlocksRoute: false, flakCeilingMeters: null, samSuppressSeconds: 45, pylonWeakenRatio: 0.35 };
    this.farpState={ captured: false, zone: this.extractionZones.farp || null, forwardVessel: this.extractionZones.forwardVessel || null };
    this.sarState=createSarMissionState(this.missionDef||this.mission,{
      aircraft:this.aircraft,
      cabinCapacity:cabinCapacity??this.loadoutEffects.cabinCapacity,
      upgrades:this.upgrades,
      tacticalMod:this.tacticalMod,
      instantBoarding:this.difficulty==='rookie'
    });
    this.cabinCapacity=this.sarState.cabinCapacity;
    this.state='briefing'; this.time=0; this.score=Number.isFinite(score)?Math.max(0,score):0; this.totalRescued=Number.isFinite(totalRescued)?Math.max(0,totalRescued):0; this.totalKills=Number.isFinite(totalKills)?Math.max(0,totalKills):0;
    this.perfectRescues=Number.isFinite(perfectRescues)?Math.max(0,Math.floor(perfectRescues)):0;this.missionPerfectRescues=0;this.lastDamageTime=-Infinity;this.cleanPickupStreak=0;
    this.lives=Number.isFinite(lives)?clamp(Math.floor(lives),1,3):this.rules.lives; this.kills=0; this.delivered=0; this.cargo=0; this.damageTaken=0;
    this.samIntercepts=0;this.ambushKills=0;this.flankCrits=0;this.hotZoneRescues=0;this.evades=0;this.shotsFired=0;this.shotsHit=0;this.radarJammed=0;
    const activeSites=this.missionDef?.shelterGroups||this.mission.shelterGroups||this.mission.sites;
    this.rescues=activeSites.map((s,i)=>{
      const shelter=this.sarState.shelters[i];
      const evacuees=shelter?.evacueesTotal??(Number.isFinite(s.evacuees)?Math.max(1,Math.floor(s.evacuees)):1);
      return {...s,id:shelter?.id??`rescue-${i}`,index:i,evacuees,remainingEvacuees:evacuees,visibleSurvivors:evacuees,boardingProgress:0,
        shelterLabel:shelter?.label??s.shelterLabel??`Rescue ${i+1}`,status:'waiting',progress:0,vx:0,vz:0,angle:0,attemptDamage:null,urgentUntil:0,
        ...(s.platform?samplePlatform(s.platform,0):{platform:undefined}),previousX:s.platform?.path?.[0]?.x??s.x,previousZ:s.platform?.path?.[0]?.z??s.z};
    });
    this.hoistState={active:false,siteIndex:-1,progress:0,x:0,y:0,z:0,cableTopX:0,cableTopY:0,cableTopZ:0,cableBottomX:0,cableBottomY:0,cableBottomZ:0,visibleSurvivors:0,renderer2dReady:true};
    this.windTelemetry={windX:0,windZ:0,windSpeed:0,windDirection:0,gustWarningSeconds:0,gustActive:false,inUpdraft:false,inDowndraft:false,updraftLift:0,downdraftSink:0,venturiShear:false};
    if(this.approachOffer&&this.approachOffer.siteIndex>=this.rescues.length){
      const platformIdx=this.rescues.findIndex(r=>r.platform);
      if(platformIdx>=0)this.approachOffer.siteIndex=platformIdx;
    }
    for(const r of this.rescues)r.previousX=r.platform?.path?.[0]?.x??r.x;
    this.urgentSiteIndex=(this.urgentRescuesEnabled&&!this.endless&&this.stage>=1&&this.rescues.length>2)?0:-1;
    if(this.urgentSiteIndex>=0)this.rescues[this.urgentSiteIndex].urgentUntil=55;
    this.mapHazards=createMapHazards(this.mission.mapHazards,this.difficulty,this.stage);this.activeWarning=null;this.wind={x:0,z:0};
    this.events=[];this.enemies=[];this.shots=[];this.pickups=[];this.hazards=[];this.nextId=1;
    this.sortieDirector=createSortieDirector(this);
    this.activeNotification=null;
    this.notificationQueue=[];
    this.obstacles=this.rescues.filter(site=>!site.platform).map(site=>({x:site.x,z:site.z,w:13.3,d:13.3,h:site.y}));
    this.random=rng(210+this.stage*73);this.spawnClock=this.riskMod==='hot_skies'?6:10;this.refillClock=0;this.baseProgress=0;this.baseVisit=false;
    this.bossSpawned=false;this.bossDefeated=false;this.bossWarning=0;this.combo=0;this.comboTime=0;
    this.samLock=0;this.samLockSource=null;this._cabinFullWarnAt=-Infinity;
    const capHullBonus=this.perks.has('capacitor_hull')?30:0;
    const baseMaxHp=this.loadoutEffects.maxHp+capHullBonus;
    this.player={...this.mission.base,y:CRUISE_ALTITUDE,vy:0,pitch:0,vx:0,vz:this.aircraft==='airplane'?-this.speed:0,windX:0,windZ:0,angle:0,bank:0,throttle:1,hp:baseMaxHp,maxHp:baseMaxHp,
      energy:100,rockets:this.loadoutEffects.maxRockets,fireCd:0,rocketCd:0,shieldCd:0,shield:0,flareCd:0,flareActive:0,suppressCd:0,winchBoost:0,wingmateCmdCd:0,invulnerable:3,hitFlash:0,
      evadeTimer:0,evadeCd:0,wasBoosting:false,scrapeCd:0,shotSeq:0,lowCover:false,groundEffect:false,groundEffectFactor:0,etl:0,vrs:0,venturiShear:false,
      cableAngleX:0,cableAngleZ:0,cableVelX:0,cableVelZ:0,cableSway:0,cableTension:0,
      rotorStress:0,avionicsGlitch:0,winchStrain:0,spotted:0,icing:0,jammedByDrone:false};
    this.deployEnemies();
    this.destructibles=this.spawnDestructibles();
    this.searchlights=this.spawnSearchlights();
    initStageOverhaul(this);
    initStageExpansion(this);
    this.afterlightSlice=initAfterlightSlice(this);
    this.earlySlice=initEarlyMissionSlice(this);
    this.earlyMissionSlice=this.earlySlice;
    this.lateSlice=initLateMissionSlice(this);
    this.lateMissionSlice=this.lateSlice;
    if(this.missionOverhaul&&this.mission.mapKind==='snow'&&!this.cableRescue){
      this.enableCableRescue();
    }
    this._platformClocks=new Map();
    if(stormSurge)this.stormSurge=true;
    this.updateWeatherFront();
  }
  get scoreMult(){return this._scoreMult;}
  set scoreMult(val){
    const num=Number(val);
    if(!Number.isFinite(num))return;
    if(this._stormSurge&&this._stormSurgeAutoScored){
      const baseDailyMult=DAILY_MUTATORS[this.mutator]?.scoreMult||1;
      const redundantMult=Number((this._scoreMult*(STORM_SURGE_CONFIG.scoreMult/baseDailyMult)).toFixed(4));
      this._stormSurgeAutoScored=false;
      if(Math.abs(num-redundantMult)<0.002)return;
    }
    this._scoreMult=num;
  }
  get specializations(){return this._specializations;}
  set specializations(val){
    this._specializations=cleanSpecializations(val);
    if(this.upgrades){
      this.loadoutEffects=resolveLoadoutEffects({
        upgrades:this.upgrades,
        specializations:this._specializations,
        tacticalMod:this.tacticalMod,
        aircraft:this.aircraft
      });
    }
  }
  get loadoutEffects(){return this._loadoutEffects;}
  set loadoutEffects(val){
    if(!val||typeof val!=='object')return;
    this._loadoutEffects=val;
    this._syncLoadoutToRuntime();
  }
  get stormSurge(){return this._stormSurge;}
  set stormSurge(val){
    const next=Boolean(val);
    if(next===this._stormSurge)return;
    const prev=this._stormSurge;
    this._stormSurge=next;
    this._syncStormSurgeMultipliers(prev,next);
  }
  _syncLoadoutToRuntime(){
    const fx=this._loadoutEffects;
    if(!fx)return;
    this.upgradeVisuals=getUpgradeVisualProfile(this.upgrades,this._specializations,this.aircraft);
    if(this.player){
      const capHullBonus=this.perks?.has('capacitor_hull')?30:0;
      const nextMaxHp=(fx.maxHp??this.player.maxHp)+capHullBonus;
      const wasFull=this.state==='briefing'||this.player.hp>=this.player.maxHp;
      const hpDelta=nextMaxHp-this.player.maxHp;
      this.player.maxHp=nextMaxHp;
      if(wasFull)this.player.hp=nextMaxHp;
      else if(hpDelta>0)this.player.hp=Math.min(nextMaxHp,this.player.hp+hpDelta);
      else this.player.hp=Math.min(nextMaxHp,this.player.hp);
      if(this.state==='briefing'&&Number.isFinite(fx.maxRockets)){
        this.player.rockets=fx.maxRockets;
      }
    }
    if(this._explicitCabinCapacity==null&&this.sarState){
      const baseCap=Number.isFinite(fx.cabinCapacity)
        ? fx.cabinCapacity
        : Math.min(6,4+((this.upgrades?.armor??0)>=2?1:0)+(this.tacticalMod==='heavy_winch'?1:0)+(fx.cabinCapacityBonus??0));
      const nextCap=baseCap+(this._coopCabinExpanded?2:0);
      this.sarState.cabinCapacity=nextCap;
      this.cabinCapacity=nextCap;
    }
  }
  _syncStormSurgeMultipliers(prev,next){
    if(!this.rules)return;
    const hpMult=STORM_SURGE_CONFIG.enemyHealthMult||1.25;
    const bossHpMult=STORM_SURGE_CONFIG.bossHealthMult||1.25;
    const fireRateMult=STORM_SURGE_CONFIG.enemyFireRateMult||1.2;
    const windMult=STORM_SURGE_CONFIG.windForceMult||1.4;
    const baseDailyMult=DAILY_MUTATORS[this.mutator]?.scoreMult||1;
    const surgeScoreScale=STORM_SURGE_CONFIG.scoreMult/baseDailyMult;
    const dir=next&&!prev?1:(!next&&prev?-1:0);
    if(!dir)return;
    if(dir>0){
      this.rules.enemyHealth*=hpMult;
      this.rules.enemyFire/=fireRateMult;
      this.rules.windForceMult=(this.rules.windForceMult??1)*windMult;
      this._scoreMult=Number((this._scoreMult*surgeScoreScale).toFixed(4));
      this._stormSurgeAutoScored=true;
      for(const e of this.enemies||[]){
        const m=e.type==='boss'?bossHpMult:hpMult;
        e.maxHp=Number((e.maxHp*m).toFixed(2));
        if(this.state==='briefing'||e.hp>=e.maxHp/m-0.01)e.hp=e.maxHp;
        if(e.hardpoints){
          for(const hp of e.hardpoints){hp.maxHp=Math.round(hp.maxHp*m);hp.hp=hp.maxHp;}
        }
      }
    }else{
      this.rules.enemyHealth/=hpMult;
      this.rules.enemyFire*=fireRateMult;
      this.rules.windForceMult=(this.rules.windForceMult??windMult)/windMult;
      this._scoreMult=Number((this._scoreMult/surgeScoreScale).toFixed(4));
      this._stormSurgeAutoScored=false;
    }
  }
  applyProgressionState({upgrades=this.upgrades,specializations=this.specializations,tacticalMod=this.tacticalMod,stormSurge}={}){
    if(Object.hasOwn(TACTICAL_MODS,tacticalMod))this.tacticalMod=tacticalMod;
    if(upgrades&&typeof upgrades==='object'){
      for(const key of Object.keys(this.upgrades)){
        const value=Number(upgrades[key]);
        if(Number.isFinite(value))this.upgrades[key]=clamp(Math.floor(value),0,getTrackMaxRank(key));
      }
    }
    this._specializations=cleanSpecializations(specializations);
    this.loadoutEffects=resolveLoadoutEffects({
      upgrades:this.upgrades,
      specializations:this._specializations,
      tacticalMod:this.tacticalMod,
      aircraft:this.aircraft
    });
    if(stormSurge!==undefined)this.stormSurge=Boolean(stormSurge);
    return this;
  }
  _addScore(pts){const n=Math.round(pts*this.scoreMult);this.score+=n;return n;}
  get maxRockets(){return this.loadoutEffects.maxRockets;}
  get speed(){return (this.aircraft==='airplane'?31:26)*this.loadoutEffects.speedMult*(this.perks?.has('afterburn_core')?1.16:1);}
  get totalRescues(){return this.rescues.reduce((sum,r)=>sum+(Number.isFinite(r.evacuees)?Math.max(1,Math.floor(r.evacuees)):1),0);}
  get rescueRadius(){
    const base=this.aircraft==='airplane'?10:7.4;
    const modBonus=this.tacticalMod==='heavy_winch'?(this.aircraft==='airplane'?2.0:1.6):0;
    const perkBonus=this.perks?.has('overclock_winch')?2:0;
    return base+modBonus+perkBonus+(this.loadoutEffects.pickupRadiusBonus??0);
  }
  get rescuedCount(){
    let picked=0;
    for(const r of this.rescues){
      const total=Number.isFinite(r.evacuees)?Math.max(1,Math.floor(r.evacuees)):1;
      const rem=r.status==='waiting'?Math.min(total,Math.max(0,Math.floor(r.remainingEvacuees??total))):0;
      picked+=total-rem;
    }
    return picked;
  }
  get cabinFull(){return !this.endless&&this.cargo>=this.cabinCapacity;}
  getSafeAltitudeBand(){return computeSafeAltitudeBand(this);}
  get floodLevelY(){
    if(this.lateMissionSlice?.stage===6&&Number.isFinite(this.lateMissionSlice.floodCrestY)){
      return this.lateMissionSlice.floodCrestY;
    }
    return this.layout?.waterY??-0.75;
  }
  get missionMechanicHud(){
    return getLateMissionHudState(this)||getEarlyMissionHudState(this)||getAfterlightHudState(this);
  }
  get forwardVesselState(){
    const vessel=this.extractionZones?.forwardVessel||this.earlyMissionSlice?.forwardVessel||this.afterlightSlice?.forwardVessel;
    if(!vessel)return null;
    return {
      active:!this.hotExtractionActive,
      id:vessel.id||'forward_vessel',
      label:vessel.label||'Forward Extraction Vessel',
      x:vessel.x,
      y:vessel.y??1.8,
      z:vessel.z,
      radius:vessel.radius??11
    };
  }
  get actionState(){
    const p=this.player||{};
    const band=this.getSafeAltitudeBand();
    const limits=this.altitudeLimits(p.x??0,p.z??0,p.y??CRUISE_ALTITUDE,2.4);
    const thermalStage=Boolean(
      this.stageTwist?.icing||
      (this.firebreakStates?.length>0)||
      ['wildfire','volcano','snow','glacier'].includes(this.mission?.mapKind)||
      (p.icing??0)>0.05||
      (p.rotorStress??0)>0
    );
    return {
      coolantAvailable:thermalStage||this.missionOverhaul,
      coolantReady:(p.suppressCd??0)<=0,
      coolantCooldown:Number(Math.max(0,p.suppressCd??0).toFixed(2)),
      coolantActive:(p.winchBoost??0)>0,
      altitudeMeters:Math.round(p.y??CRUISE_ALTITUDE),
      safeAltitudeMin:Number(band.minY.toFixed(1)),
      safeAltitudeMax:Number(band.maxY.toFixed(1)),
      climbAvailable:(p.y??CRUISE_ALTITUDE)<limits.max-0.5,
      descendAvailable:(p.y??CRUISE_ALTITUDE)>limits.min+0.5
    };
  }
  get chainMultiplier(){return this.sarState?.chainMultiplier??1.0;}
  get sarSummary(){this.syncSarState();return serializeSarSummary(this.sarState);}
  get blackoutLevel(){
    if(this.afterlightSlice?.active)return this.afterlightSlice.blackoutLevel;
    const expansionLevel=this.blackoutRadarDim?0.85:0;
    const mutatorLevel=this.mutator==='blackout_grid'?0.55:0;
    return Math.max(expansionLevel,mutatorLevel);
  }
  get gridBlackout(){return this.blackoutLevel;}
  restorePowerCapacitor(source='manual'){return restoreAfterlightCapacitor(this,source);}
  syncSarState(){
    const sar=this.sarState;
    if(!sar)return;
    let waitingSum=0;
    for(let i=0;i<this.rescues.length;i++){
      const r=this.rescues[i],s=sar.shelters[i];
      const total=Number.isFinite(r.evacuees)?Math.max(1,Math.floor(r.evacuees)):1;
      if(r.status!=='waiting')r.remainingEvacuees=0;
      else if(r.remainingEvacuees==null)r.remainingEvacuees=total;
      const rem=Math.min(total,Math.max(0,Math.floor(r.remainingEvacuees)));
      r.remainingEvacuees=rem;
      r.visibleSurvivors=r.status==='waiting'?rem:0;
      waitingSum+=rem;
      if(s){
        s.remainingEvacuees=rem;
        s.boardingProgress=r.boardingProgress??0;
        s.status=rem===0?'cleared':'waiting';
      }
    }
    sar.cabinCapacity=Math.max(1,Math.floor(this.cabinCapacity||sar.cabinCapacity||4));
    sar.onboard=Math.max(0,Math.floor(this.cargo||0));
    const relayed=Math.max(0,Math.floor(sar.relayed||0));
    sar.extracted=Math.max(0,sar.totalEvacuees-waitingSum-sar.onboard-relayed);
  }
  activeServiceZoneKind(){
    const z=resolveServiceZoneForCraft(this,this.player,this.aircraft);
    return z.eligible&&z.kind?z.kind:'home';
  }
  triggerHitstop(sec=0.06){
    if(this.reduceMotion||!Number.isFinite(sec)||sec<=0)return 0;
    this.hitstopTimer=Math.max(this.hitstopTimer||0,sec);
    this.emit('hitstop',{durationMs:Math.round(sec*1000)});
    return this.hitstopTimer;
  }
  get boss(){return this.enemies.find(e=>e.type==='boss'&&!e.dead);}
  get bossName(){return this.mission.bossName||'Blackout';}
  get finalRescueLocked(){return !!this.mission.boss&&!this.bossDefeated&&this.totalRescues-this.rescuedCount===1;}
  getRescueLock(rescue){return lzLockInfo(this,rescue);}
  isRescueLocked(rescue){return !!this.getRescueLock(rescue);}
  get target(){
    if(this.hotExtractionActive)return this.mission.base;
    let nearestAny=null,nearestAnyDist=Infinity,nearestUnlocked=null,nearestUnlockedDist=Infinity;
    for(let i=0;i<this.rescues.length;i++){
      const r=this.rescues[i];
      if(r.status!=='waiting')continue;
      const d=dist(this.player,r);
      if(d<nearestAnyDist){nearestAnyDist=d;nearestAny=r;}
      if(!this.isRescueLocked(r)&&d<nearestUnlockedDist){nearestUnlockedDist=d;nearestUnlocked=r;}
    }
    if((this.cabinFull||(this.cargo>0&&this.inBaseServiceZone))&&nearestAny)return closestServicePad(this);
    const evacuation=this.contract.type==='critical-evacuation'&&this.contract.status==='active';
    if(evacuation&&this.contract.progress===1)return this.mission.base;
    if(this.finalRescueLocked&&this.boss)return this.boss;
    if(this.contract.type==='rescue-approach'&&this.contract.status==='active'&&!this.finalRescueLocked){
      return nextApproachGate(this.contract)||this.rescues[this.contract.siteIndex];
    }
    if(evacuation)return this.rescues[this.contract.siteIndex];
    if(this.contract.type==='signal-sweep'&&this.contract.status==='active')return this.rescues[this.contract.siteIndex];
    if(!this.finalRescueLocked&&this.cableRescue?.status==='waiting'&&!this.isRescueLocked(this.cableRescue))return this.cableRescue;
    if(nearestUnlocked)return nearestUnlocked;
    const firstLock=nearestAny?this.getRescueLock(nearestAny):null;
    if(firstLock?.target)return firstLock.target;
    return nearestAny||this.mission.base;
  }
  pickupAltitude(rescue){return skyhookAltitude(rescue);}
  rescueAltitudeRange(rescue,aircraft=this.aircraft){return rescueAltitudeRange(rescue,aircraft==='airplane');}
  inRescueAltitudeRange(rescue,y=this.player.y,aircraft=this.aircraft){
    const {min,max}=this.rescueAltitudeRange(rescue,aircraft);return y>=min&&y<=max;
  }
  inBaseAltitudeRange(y=this.player.y){return y>=this.mission.base.y&&y<=22;}
  get baseRadius(){return this.aircraft==='airplane'?12:9;}
  get inBaseServiceZone(){return resolveServiceZoneForCraft(this,this.player,this.aircraft).eligible;}
  get hoverTarget(){return this.aircraft==='airplane'||this.cabinFull?undefined:this.rescues.find(r=>r.status==='waiting'&&!this.isRescueLocked(r)&&this.inRescueAltitudeRange(r)&&dist(this.player,r)<this.rescueRadius);}
  get stats(){
    const medal=this.damageTaken<45&&this.time<190?3:this.damageTaken<160?2:1;
    const accuracy=this.shotsFired>0?Math.min(100,Math.round(this.shotsHit/this.shotsFired*100)):100;
    const tactical=this.hotZoneRescues+this.samIntercepts+this.ambushKills+this.flankCrits+this.evades;
    const rankScore=medal*10+this.missionPerfectRescues*4+Math.min(14,tactical*2)+(accuracy>=45?6:accuracy>=30?3:0)+(this.damageTaken<35?8:0);
    const rank=rankScore>=42?'S':rankScore>=30?'A':rankScore>=18?'B':'C';
    const masteryMedal=medal===3?'gold':medal===2?'silver':'bronze';
    const p=this.player||{};
    const aeroFlags={
      etl:Boolean((p.etl??0)>0.35),
      vrs:Boolean((p.vrs??0)>0.2),
      groundEffect:Boolean(p.groundEffect),
      lowCover:Boolean(p.lowCover),
      venturiShear:Boolean(p.venturiShear),
      icing:Number((p.icing??0).toFixed(2)),
    };
    return {time:this.time,score:this.score,kills:this.kills,delivered:this.delivered,perfectRescues:this.missionPerfectRescues,damage:this.damageTaken,medal,masteryMedal,
      speedChainBonus:this.speedChainBonus||0,zeroCasualtyBonus:this.zeroCasualtyBonus||0,aeroFlags,
      samIntercepts:this.samIntercepts,ambushKills:this.ambushKills,flankCrits:this.flankCrits,hotZoneRescues:this.hotZoneRescues,evades:this.evades,
      shotsFired:this.shotsFired,shotsHit:this.shotsHit,accuracy,rank,wave:this.wave,endless:this.endless};
  }
  emit(type,data={}){
    const ev=routeEventThroughDirector(this,type,data);
    this.events.push(ev);
  }
  drainEvents(){const e=this.events;this.events=[];return e;}
  chooseApproachContract(){
    if(this.state==='briefing')this.contract=this.approachOffer;
  }
  chooseSignalContract(){
    if(this.state==='briefing'&&this.signalOffer)this.contract=this.signalOffer;
  }
  chooseEvacuationContract(){
    if(this.state==='briefing'&&this.evacuationOffer)this.contract=this.evacuationOffer;
  }
  enableCableRescue(){
    if(this.state!=='briefing'||this.mission.mapKind!=='snow'||this.cableRescue)return;
    const site=this.rescues[FROSTLINE_CAR.siteIndex], pose=cablePose(0);
    this.cableRescue=site;
    Object.assign(site,pose,{platform:FROSTLINE_CAR,previousY:pose.y,previousX:pose.x,previousZ:pose.z});
    this.setObstacles(this.obstacles);
  }
  acceptContract(){
    if(this.state==='briefing')this.contract.status='active';
  }
  start(){if(this.state==='briefing'){this.state='playing';this.emit('start');}}
  pause(){if(this.state==='playing')this.state='paused';}
  resume(){if(this.state==='paused')this.state='playing';}
  setWingmateDoctrine(mode){
    if(!Object.hasOwn(WINGMATE_DOCTRINES,mode))return false;
    this.wingmateDoctrine=mode;
    const info=WINGMATE_DOCTRINES[mode];
    this.emit('wingmateDoctrine',{doctrine:mode,name:info.name,text:`WINGMATE DOCTRINE · ${info.short}`});
    return true;
  }
  cycleWingmateDoctrine(){
    const keys=Object.keys(WINGMATE_DOCTRINES);
    const next=keys[(keys.indexOf(this.wingmateDoctrine)+1)%keys.length];
    this.setWingmateDoctrine(next);
    return {doctrine:this.wingmateDoctrine,name:WINGMATE_DOCTRINES[this.wingmateDoctrine].name};
  }
  applyEndlessPerk(perkId){
    const perk=ENDLESS_PERKS.find(p=>p.id===perkId);
    if(!perk)return false;
    this.perks.add(perkId);
    this.pendingDraft=null;
    if(perkId==='capacitor_hull'){
      this.player.maxHp+=30;
      this.player.hp=Math.min(this.player.maxHp,this.player.hp+40);
    }
    this.emit('perkApplied',{perkId,name:perk.name,text:`PERK INSTALLED · ${perk.name.toUpperCase()}`});
    return true;
  }
  updateMovingRescues(dt=0){
    this._platformClocks??=new Map();
    const stepDt=Number.isFinite(dt)&&dt>0?dt:0;
    for(const r of this.rescues){
      if((r.escortStalledUntil??0)>this.time){r.vx=0;r.vz=0;continue;}
      r.previousX=r.x;r.previousZ=r.z;
      if(r===this.cableRescue){
        r.previousY=r.y;
        const basePose=cablePose(this.time);
        Object.assign(r,basePose);
        if(this.missionOverhaul&&!this.assist?.steadyCable&&this.earlyMissionSlice?.pendulumOffset){
          const ox=this.earlyMissionSlice.pendulumOffset.x||0;
          const oz=this.earlyMissionSlice.pendulumOffset.z||0;
          r.x=clamp(basePose.x+ox,WORLD.minX+6,WORLD.maxX-6);
          r.z=clamp(basePose.z+oz,WORLD.minZ+6,WORLD.maxZ-6);
          r.pendulumOffsetX=ox;
          r.pendulumOffsetZ=oz;
        }else{
          r.pendulumOffsetX=0;
          r.pendulumOffsetZ=0;
        }
      }else if(r.platform){
        let sampleTime=this.time;
        if(stepDt>0){
          const prev=this._platformClocks.get(r.index)??Math.max(0,this.time-stepDt);
          const speedMult=this.stage===1&&r.platform.type==='train'?(this.earlyMissionSlice?.trainSpeedMult??1):1;
          sampleTime=prev+stepDt*speedMult;
          this._platformClocks.set(r.index,sampleTime);
        }else if(this._platformClocks.has(r.index)){
          sampleTime=this._platformClocks.get(r.index);
        }
        Object.assign(r,samplePlatform(r.platform,sampleTime));
      }
    }
  }
  sheltered(point=this.player){
    const y=point.y??this.player.y,ac=point===this.player2?(point.aircraft||'helicopter'):this.aircraft;
    return (this.inBaseAltitudeRange(y)&&dist(point,this.mission.base)<=20)||this.rescues.some(r=>r.status==='waiting'&&this.inRescueAltitudeRange(r,y,ac)&&dist(point,r)<=12);
  }
  updateMapHazards(){
    this.activeWarning=null;let nearest=Infinity;
    const calmBonus=this.assist?.calmHazards?1.2:0;
    const protectedHere=this.sheltered(),grace=(this.difficulty==='rookie'?1.6:this.difficulty==='ace'?1.05:1.25)+calmBonus;
    for(const h of this.mapHazards){
      h.previousX=h.x;h.previousZ=h.z;Object.assign(h,sampleMapHazard(h,this.time));
      if(this.mission.mapKind==='wildfire'&&h.id==='forest-fire-east'){
        const tender=this.rescues.find(r=>r.platform?.type==='convoy');
        const notice=updateTenderCrossing(h,tender,this.time);
        if(notice){
          this.emit('tenderCrossing',notice);
          if(this.tenderEscort&&!this.tenderEscort.bridgeCrossed&&(notice.phase==='spray'||notice.phase==='open')){
            this.tenderEscort.bridgeCrossed=true;
            this.tenderEscort.phase=notice.phase;
            const pts=this._addScore(350);
            for(const fb of this.firebreakStates??[]){
              if(!fb.resolved)fb.cooledUntil=Math.max(fb.cooledUntil||0,this.time+18);
            }
            this.emit('tenderBridgeSaved',{x:tender?.x??67,y:tender?.y??3,z:tender?.z??4,points:pts,text:`FOAM TENDER CROSSED EAST BRIDGE · +${pts} SALVAGE`});
          }
        }
      }
      const distance=distanceToHazardPath(h,this.player);
      if(h.phase==='idle'||protectedHere||!hazardAtAltitude(h,this.player.y)||distance>h.r+35)continue;
      const rekindling=h.tenderCrossing?.phase==='spent'&&h.cycle===h.tenderCrossing.cycle+1;
      const instruction=rekindling?'EAST FIRE RETURNS · CLEAR THE RING':h.kind==='cargo'?'CLEAR THE CARGO SWEEP':h.kind==='traffic'?'WATCH THE CROSSING ROUTE':h.kind==='fire'?'CLEAR THE HEAT RING':h.effect==='snow'?'LEAVE THE WHITEOUT RING':'LEAVE THE STORM RING';
      const text=`${h.label||h.kind.toUpperCase()} · ${instruction}`;
      if(h._noticeCycle!==h.cycle){
        h._noticeCycle=h.cycle;h._safeUntil=this.time+grace;
        this.emit('mapWarning',{kind:h.kind,effect:h.effect,id:h.id,text,remaining:Math.max(h.warningRemaining,grace),x:h.x,z:h.z});
      }
      if(h.phase==='active'&&this.time>=h._safeUntil&&h._activeEventCycle!==h.cycle){
        h._activeEventCycle=h.cycle;this.emit('mapActive',{kind:h.kind,effect:h.effect,id:h.id,x:h.x,z:h.z});
      }
      if(distance<nearest){
        const preparing=h.phase==='warning'||this.time<h._safeUntil;
        const currentText=!preparing&&h.activeLabel?`${h.activeLabel} · ${instruction}`:text;
        nearest=distance;this.activeWarning={kind:h.kind,effect:h.effect,text:currentText,phase:preparing?'warning':'active',
          remaining:preparing?Math.max(h.warningRemaining,h._safeUntil-this.time,0):h.activeRemaining};
      }
    }
    this.wind=this.windAt(this.player);
  }
  updateWeatherFront(){
    const kind=this.mission.mapKind;
    const profiles={
      harbor:{label:'COASTAL SQUALL',kind:'squall',wind:5.2,angle:.65,lightning:true,text:'COASTAL SQUALL · CROSSWIND RISING'},
      canal:{label:'STORM FRONT',kind:'squall',wind:5.6,angle:-.8,lightning:true,text:'STORM FRONT · HEAVY RAIN & GUSTS'},
      islands:{label:'SEA SQUALL',kind:'squall',wind:6.2,angle:.95,lightning:true,text:'SEA SQUALL · STEER INTO THE CROSSWIND'},
      canyon:{label:'CANYON GUST',kind:'dust',wind:5.4,angle:1.25,lightning:false,text:'CANYON GUST · DUST FRONT SWEEPING THROUGH'},
      snow:{label:'WHITEOUT SQUALL',kind:'whiteout',wind:6.0,angle:-.7,lightning:false,text:'WHITEOUT SQUALL · REDUCED VISIBILITY'},
      citadel:{label:'DESERT GALE',kind:'dust',wind:5.8,angle:1.1,lightning:false,text:'DESERT GALE · HIGH CROSSWIND'},
      rain:{label:'MONSOON SURGE',kind:'squall',wind:6.4,angle:-.9,lightning:true,text:'MONSOON SURGE · LIGHTNING & HEAVY RAIN'},
      wildfire:{label:'EMBER FRONT',kind:'ember',wind:5.5,angle:.85,lightning:false,text:'EMBER FRONT · THERMAL UPDRAFTS BOOST ENERGY'},
      glacier:{label:'ARCTIC SQUALL',kind:'whiteout',wind:6.5,angle:-1.1,lightning:false,text:'ARCTIC SQUALL · BLIZZARD GUSTS'},
      volcano:{label:'PYROCLASTIC SURGE',kind:'ember',wind:6.0,angle:.75,lightning:true,text:'PYROCLASTIC SURGE · ASH CLOUD & LIGHTNING'}
    };
    const cfg=profiles[kind]||profiles.harbor;
    const dense=this.mutator==='dense_blizzard';
    const startDelay=26,warnDur=dense?3.5:4.5,activeDur=dense?15:14,restDur=dense?13:24,period=warnDur+activeDur+restDur;
    if(!this.weatherFront)this.weatherFront={phase:'calm',intensity:0,cycle:-1,remaining:0,kind:cfg.kind,label:cfg.label,lightning:cfg.lightning,windX:0,windZ:0};
    const wf=this.weatherFront;
    if(this.time<startDelay){
      wf.phase='calm';wf.intensity=0;wf.remaining=0;wf.windX=0;wf.windZ=0;return;
    }
    const elapsed=this.time-startDelay,cycle=Math.floor(elapsed/period),inCycle=elapsed%period;
    const windMult=(this.rules?.windForceMult??1)*(this.assist?.calmHazards?.5:1);
    const scale=(this.difficulty==='rookie'?.65:this.difficulty==='ace'?1.15:1)*(dense?1.35:1)*windMult;
    if(inCycle<warnDur){
      wf.phase='warning';wf.remaining=warnDur-inCycle;wf.intensity=(inCycle/warnDur)*.32;wf.windX=0;wf.windZ=0;
      if(wf.cycle!==cycle){
        wf.cycle=cycle;
        this.emit('weatherFront',{phase:'warning',kind:cfg.kind,label:cfg.label,lightning:cfg.lightning,text:`${cfg.label} INBOUND · ${Math.ceil(wf.remaining)}s`});
      }
    }else if(inCycle<warnDur+activeDur){
      const tActive=(inCycle-warnDur)/activeDur;
      const envelope=Math.sin(clamp(tActive,0,1)*Math.PI);
      const wave=.55+.45*envelope;
      wf.phase='active';wf.remaining=warnDur+activeDur-inCycle;wf.intensity=wave;
      const gustAngle=cfg.angle+Math.sin(this.time*.35)*.22;
      const spd=cfg.wind*scale*wave;
      wf.windX=Math.sin(gustAngle)*spd;wf.windZ=-Math.cos(gustAngle)*spd;
      if(wf._activeCycle!==cycle){
        wf._activeCycle=cycle;
        this.emit('weatherFront',{phase:'active',kind:cfg.kind,label:cfg.label,lightning:cfg.lightning,text:cfg.text});
      }
      if(cfg.kind==='ember')this.player.energy=Math.min(100,this.player.energy+.08);
    }else{
      const cool=Math.max(0,1-(inCycle-warnDur-activeDur)/3.5);
      wf.phase='calm';wf.remaining=0;wf.intensity=cool*.25;wf.windX=0;wf.windZ=0;
    }
  }
  windAt(point){
    const wind={x:0,z:0};
    if(point===this.player)this.player.venturiShear=false;
    if(this.sheltered(point))return wind;
    const scale=(this.difficulty==='rookie'?.6:this.difficulty==='ace'?1.15:1)*(this.rules?.windForceMult??1)*(this.assist?.calmHazards?.5:1);
    for(const h of this.mapHazards){
      if((h.kind!=='storm'&&h.kind!=='fire')||!hazardAtAltitude(h,point.y??this.player.y)||h.phase!=='active'||h._noticeCycle!==h.cycle||this.time<h._safeUntil)continue;
      const distance=dist(point,h);if(distance>h.r)continue;
      const strength=Math.max(0,Number.isFinite(h.wind)?h.wind:0)*scale;
      if(h.kind==='fire'){
        // Thermal outflow is a bounded velocity, not an accumulating impulse.
        // At the exact center there is no arbitrary push direction.
        const outward=distance>1e-6?strength/distance:0;
        wind.x+=(point.x-h.x)*outward;wind.z+=(point.z-h.z)*outward;
      }else{wind.x+=Math.sin(h.angle)*strength;wind.z-=Math.cos(h.angle)*strength;}
    }
    if(this.weatherFront?.phase==='active'){
      wind.x+=this.weatherFront.windX||0;
      wind.z+=this.weatherFront.windZ||0;
    }
    // Urban canyon Venturi wind-shear acceleration when flying low between flanking tall structures during active gusts
    const py=point.y??this.player.y;
    if((wind.x!==0||wind.z!==0)&&py<19&&this.obstacles?.length>=2){
      let flankWalls=0;
      for(const o of this.obstacles){
        if(o.h<py+2.5)continue;
        const reach=Math.max(o.w||12,o.d||12)*0.5+16;
        if(Math.hypot(o.x-point.x,o.z-point.z)<reach){
          flankWalls++;
          if(flankWalls>=2)break;
        }
      }
      if(flankWalls>=2){
        wind.x*=1.28;
        wind.z*=1.28;
        if(point===this.player)this.player.venturiShear=true;
      }
    }
    return wind;
  }
  applyMapHazardImpacts(previousPosition){
    const p2Live=this.coop?.enabled&&this.coop.mode==='dual'&&this.player2&&!this.player2.downed?this.player2:null;
    const targets=[];
    if(!this.player.downed&&!this.sheltered(this.player))targets.push({craft:this.player,prev:previousPosition,key:'_hitCycle',playerNum:1});
    if(p2Live&&!this.sheltered(p2Live))targets.push({craft:p2Live,prev:p2Live._prevPos||p2Live,key:'_hitCycleP2',playerNum:2});
    if(!targets.length)return;
    for(const h of this.mapHazards){
      if(h.phase!=='active'||h._noticeCycle!==h.cycle||this.time<h._safeUntil)continue;
      for(const t of targets){
        if(h[t.key]===h.cycle||!hazardAtAltitude(h,t.craft.y))continue;
        const swept=t.prev&&dist(t.prev,t.craft)<12?segmentDistance(0,0,
          t.prev.x-h.previousX,t.prev.z-h.previousZ,t.craft.x-h.x,t.craft.z-h.z):dist(t.craft,h);
        if(swept<h.r+1.5){
          h[t.key]=h.cycle;this.damage(Number.isFinite(h.damage)?h.damage:22,{x:h.x,z:h.z,hazard:true},t.craft);
          this.emit('mapImpact',{kind:h.kind,effect:h.effect,x:t.craft.x,z:t.craft.z,y:t.craft.y,...(this.coop?.enabled?{player:t.playerNum}:{})});
          if(this.state!=='playing')return;
        }
      }
    }
  }
  spawnEnemy(x,z,type='drone',{_skipEscort=false}={}){
    if(!['drone','interceptor','boss','chaser','shield','bomber','sam','jammer','flak','pylon','dropship'].includes(type))type='drone';
    const bossHealth=Number.isFinite(this.mission.bossHealth)?Math.max(1,this.mission.bossHealth):750;
    const capRatio=this.tacticalLinks?.pylonWeakenRatio??0.35;
    const capScale=this.capacitorWeakenedBoss?Math.max(0.1,1-capRatio):1;
    const rawHp=({boss:bossHealth,interceptor:64,chaser:40,shield:76,bomber:84,sam:68,jammer:72,flak:78,pylon:55,dropship:115}[type]||44)*this.rules.enemyHealth;
    const hp=type==='pylon'&&this.capacitorWeakenedBoss?Math.max(1,Math.round(rawHp*capScale)):rawHp;
    const grounded=type==='sam'||type==='flak';
    const baseY=grounded?clamp(this.altitudeLimits(x,z,18,2.5).min,6,15):type==='pylon'?clamp(this.altitudeLimits(x,z,20,2.5).min+3,14,24):type==='dropship'?22:18;
    const e={id:this.nextId++,type,x,z,y:baseY,vy:0,hp,maxHp:hp,r:type==='boss'?6:type==='dropship'?3.4:type==='bomber'?2.8:grounded||type==='jammer'?2.6:type==='pylon'?2.4:2.1,angle:0,age:0,cd:((type==='bomber'||grounded?3.5:2)+this.random()*2)*this.rules.enemyFire,
      flash:0,dead:false,phase:0,warning:0,homeX:x,homeZ:z,orbit:this.random()*Math.PI*2};
    if(type==='pylon'&&this.capacitorWeakenedBoss)e._capWeakened=true;
    if(type==='sam')Object.assign(e,{lockProgress:0,lockAlerted:false});
    if(type==='jammer')Object.assign(e,{jamRadius:this.riskMod==='blackout_comms'?46:34});
    if(type==='flak'){this.flakCeilingCleared=false;Object.assign(e,{lockProgress:0,highTrack:false});}
    if(type==='shield')Object.assign(e,{shieldActive:true,shieldAngle:angleTo(e,this.player),shieldRadius:12,shieldCharge:1,shieldCooldown:0,shieldRecharge:3.5*this.rules.enemyFire,shieldFlash:0});
    if(type==='boss'){
      e.name=this.bossName;e.phaseDefenseMode=bossDefenseModeForStage(this.stage);e.encounter=createBossEncounter(e.name);e.signature=getBossSignatureConfig(e.name,{reduceMotion:this.reduceMotion});e.abilityCd=4.2*this.rules.enemyFire;e.abilityTell=false;e.phaseMilestone=0;
      const partHp=Math.max(40,Math.round(hp*.16*capScale));
      e.hardpoints=[
        {id:'port',label:'PORT EMITTER',ox:-4.2,oy:.4,oz:-1.1,hp:partHp,maxHp:partHp,broken:false,_capWeakened:Boolean(this.capacitorWeakenedBoss)},
        {id:'starboard',label:'STBD EMITTER',ox:4.2,oy:.4,oz:-1.1,hp:partHp,maxHp:partHp,broken:false,_capWeakened:Boolean(this.capacitorWeakenedBoss)}
      ];
      this.bossSpawned=true;this.bossWarning=0;
      if(this.mutator==='twin_boss'&&!_skipEscort){
        this.spawnEnemy(clamp(x-14,WORLD.minX+8,WORLD.maxX-8),clamp(z+10,WORLD.minZ+8,WORLD.maxZ-8),'interceptor',{_skipEscort:true});
        this.spawnEnemy(clamp(x+14,WORLD.minX+8,WORLD.maxX-8),clamp(z+10,WORLD.minZ+8,WORLD.maxZ-8),'shield',{_skipEscort:true});
      }
    }
    this.enemies.push(e);return e;
  }
  spawnDestructibles(){
    const list=[],rand=rng(517+this.stage*97),targetCount=3+(this.stage%3);
    const candidates=[[-34,-26],[32,-38],[46,18],[-48,24],[12,-58],[-20,44],[62,-18],[-64,-22],[18,32],[-12,-14]];
    const snowy=['snow','glacier'].includes(this.mission.mapKind);
    for(let i=0;i<candidates.length&&list.length<targetCount;i++){
      const [bx,bz]=candidates[(i+this.stage)%candidates.length];
      const x=clamp(bx+(rand()-.5)*14,WORLD.minX+16,WORLD.maxX-16);
      const z=clamp(bz+(rand()-.5)*14,WORLD.minZ+16,WORLD.maxZ-16);
      if(dist({x,z},this.mission.base)<20)continue;
      if(this.rescues.some(r=>dist({x,z},r)<16))continue;
      if(this.isBlocked(x,z,3.6,17.5))continue;
      const slot=(list.length+this.stage)%3;
      const kind=snowy?(slot===0?'cryo':slot===1?'fuel':'capacitor'):(this.stage>=4&&slot===2?'cryo':(list.length+this.stage)%2===0?'fuel':'capacitor');
      list.push({id:this.nextId++,x,y:17.5,z,r:2.2,kind,dead:false});
    }
    if((this.stage>=1||this.mutator==='blackout_grid')&&list.length){
      list[list.length-1].kind='radar';
    }else if(this.mutator==='blackout_grid'&&!list.length){
      list.push({id:this.nextId++,x:32,y:17.5,z:-38,r:2.2,kind:'radar',dead:false});
    }
    if(this.tacticalLinks?.barricadeBlocksRoute){
      for(const [bx,bz] of candidates){
        const x=clamp(bx,WORLD.minX+16,WORLD.maxX-16),z=clamp(bz,WORLD.minZ+16,WORLD.maxZ-16);
        if(dist({x,z},this.mission.base)<20)continue;
        if(this.rescues.some(r=>dist({x,z},r)<16))continue;
        if(list.some(d=>dist({x,z},d)<14))continue;
        if(this.isBlocked(x,z,3.6,17.5))continue;
        list.push({id:this.nextId++,x,y:17.5,z,r:2.4,kind:'barricade',dead:false});
        break;
      }
    }
    return list;
  }
  spawnSearchlights(){
    const list=[],rand=rng(809+this.stage*61+this.wave*17);
    const targetCount=this.mutator==='blackout_grid'?4:(this.stage>=3||this.endless?3:2);
    const anchors=[[16,-32],[-42,-18],[44,12],[-14,42],[58,-44],[-54,32],[28,48]];
    for(let i=0;i<anchors.length&&list.length<targetCount;i++){
      const [ax,az]=anchors[(i+this.stage)%anchors.length];
      const x=clamp(ax+(rand()-.5)*12,WORLD.minX+18,WORLD.maxX-18);
      const z=clamp(az+(rand()-.5)*12,WORLD.minZ+18,WORLD.maxZ-18);
      if(dist({x,z},this.mission.base)<34)continue;
      if(this.isBlocked(x,z,3.2,8))continue;
      const baseAngle=(rand()-.5)*Math.PI*2;
      list.push({id:this.nextId++,x,y:2,z,range:26,baseAngle,angle:baseAngle,sweepArc:.95,speed:.62+(list.length%2)*.24,phase:list.length*1.9,alert:false});
    }
    return list;
  }
  updateSearchlights(dt){
    const p=this.player;
    let spottedNow=false;
    const hoverStealth=(this.loadoutEffects?.hoverStealthScale??1)<1&&(this.hoverTarget||Math.hypot(p.vx,p.vz)<6.5)?this.loadoutEffects.hoverStealthScale:1;
    const spotRangeScale=(this.tacticalMod==='stealth_rotor'?.72:1)*hoverStealth;
    for(const l of this.searchlights??[]){
      if(l.radarLinked&&l.powered===false){l.alert=false;continue;}
      l.angle=l.baseAngle+Math.sin(this.time*l.speed+l.phase)*l.sweepArc;
      const d=dist(p,l);
      const effectiveRange=l.range*(l.rangeBoost||1)*spotRangeScale;
      const inCone=d<effectiveRange&&p.y<32&&!p.lowCover&&!this.sheltered(p)&&(p.flareActive??0)<=0
        &&Math.abs(angleDelta(l.angle,angleTo(l,p)))<.34&&worldEntry({x:l.x,y:4,z:l.z},p,this)===Infinity;
      l.alert=inCone;
      if(inCone)spottedNow=true;
    }
    if(spottedNow){
      if((p.spotted??0)<=0)this.emit('spotted',{x:p.x,y:p.y,z:p.z,text:'SPOTLIGHT LOCK · DROP LOW OR FLARE [X]'});
      p.spotted=2.4;
    }else if((p.flareActive??0)>0||p.lowCover||this.sheltered(p)){
      p.spotted=0;
      for(const l of this.searchlights??[])l.alert=false;
    }
  }
  deployEnemies(){
    const positions=[[6,-21],[70,-54],[57,48],[-56,-64],[45,-5],[-17,-48],[78,7],[-36,31],[9,53],[-83,-5],[10,14],[80,-25],[-16,65]];
    // Later patrols add spaced lighter aircraft and ground SAM batteries. Two bombers remain the cap.
    const roles=this.stage===0?['drone','chaser','drone','shield']:this.stage===1?['chaser','shield','sam','bomber','interceptor']:['chaser','shield','bomber','sam','interceptor','bomber','sam','interceptor','chaser','drone','interceptor','chaser','drone'];
    for(let i=0;i<this.mission.enemies;i++){
      if(this.stage===0&&i===0){deployHarborInterceptor(this);continue;}
      let [x,z]=positions[i%positions.length];const type=roles[i%roles.length];
      if(type==='shield'&&this.enemies.length){const ally=this.enemies.at(-1);x=ally.x-7;z=ally.z+7;}
      this.spawnEnemy(x,z,type);
    }
  }
  reinforcementType(){
    const roles=this.stage===0?['drone','chaser','shield']:['drone','chaser','shield','bomber','interceptor'];
    let type=roles[Math.floor(this.random()*roles.length)];
    if(type==='shield'&&this.enemies.some(e=>e.type==='shield'&&!e.dead))type='chaser';
    if(type==='bomber'&&this.enemies.filter(e=>e.type==='bomber'&&!e.dead).length>=(this.stage>1?2:1))type='interceptor';
    return type;
  }
  setObstacles(obstacles){
    const stock=obstacles||[];
    this.obstacles=this.cableRescue?[...stock.filter(o=>!CABLE_PYLONS.includes(o)),...CABLE_PYLONS]:stock;
    buildObstacleSpatialGrid(this.obstacles);
  }
  altitudeLimits(x,z,y=this.player.y,r=2.4){return altitudeLimits(this,x,z,y,r);}
  isBlocked(x,z,r=2.4,y=this.player.y){return isBlocked(this,x,z,r,y);}
  shoot(owner,angle,{enemy=false,rocket=false,damage=14,speed=125,homing=null,pitch=0,overdrive=false,rail=false,crit=false,wingmate=false,shooter=null,aiFired=null,twinSalvoToken=null}={}){
    const lead=owner.type==='boss'?7:3.2;
    const shot={id:this.nextId++,x:owner.x,y:owner.y,z:owner.z,angle,pitch,speed,
      life:rocket?3.3:enemy?4:1,enemy,rocket,damage,homing,overdrive,rail,crit,wingmate,shooter,aiFired,twinSalvoToken,dead:false};
    setShotVelocity(shot);
    shot.x+=shot.vx*lead/speed;shot.y+=shot.vy*lead/speed;shot.z+=shot.vz*lead/speed;
    // A muzzle extending into a wall still has to clear that wall.
    if(worldEntry(owner,shot,this)<Infinity)shot.dead=true;
    this.shots.push(shot);return shot;
  }
  nearestEnemy(max=75,forwardOnly=false,aimAngle=null,aimArc=Infinity){
    let target=null,best=max;
    for(const e of this.enemies){
      if(e.dead)continue;
      const d=airDistance(this.player,e);
      if(d>=best)continue;
      const bearing=angleTo(this.player,e);
      if(forwardOnly&&Math.abs(angleDelta(this.player.angle,bearing))>PLANE_AIM_ARC)continue;
      if(aimAngle!==null&&Math.abs(angleDelta(aimAngle,bearing))>aimArc)continue;
      if(Math.abs(elevationTo(this.player,e)-(this.player.pitch||0))>Math.PI/3)continue;
      best=d;target=e;
    }
    return target;
  }
  nearestCombatTarget(max=75,forwardOnly=false,aimAngle=null,aimArc=Infinity){
    const enemyTarget=this.nearestEnemy(max,forwardOnly,aimAngle,aimArc);
    const lockIds=new Set();
    for(const lock of this.zoneLocks??[]){
      for(const id of lock.targetIds??[])lockIds.add(id);
    }
    let bestDest=null,bestScore=enemyTarget?airDistance(this.player,enemyTarget):max;
    for(const d of this.destructibles??[]){
      if(d.dead)continue;
      const isPriority=lockIds.has(d.id)||d.kind==='radar'||d.kind==='barricade';
      if(!isPriority&&enemyTarget)continue;
      const dist3=airDistance(this.player,d);
      if(dist3>=max)continue;
      const bearing=angleTo(this.player,d);
      if(forwardOnly&&Math.abs(angleDelta(this.player.angle,bearing))>PLANE_AIM_ARC)continue;
      if(aimAngle!==null&&Math.abs(angleDelta(aimAngle,bearing))>aimArc)continue;
      if(Math.abs(elevationTo(this.player,d)-(this.player.pitch||0))>Math.PI/3)continue;
      const score=lockIds.has(d.id)?dist3*0.72:dist3;
      if(score<bestScore){bestScore=score;bestDest=d;}
    }
    return bestDest||enemyTarget;
  }
  weapons(dt,input){
    const p=this.player,plane=this.aircraft==='airplane';
    let angle=Number.isFinite(input.aimX)&&Number.isFinite(input.aimZ)?angleTo(p,{x:input.aimX,z:input.aimZ}):p.angle;
    const fallback=input.autoAim||!(Number.isFinite(input.aimX)&&Number.isFinite(input.aimZ));
    const cursor=!fallback&&Number.isFinite(input.aimY)?{x:input.aimX,y:input.aimY,z:input.aimZ}:null;
    const forwardPitch=p.pitch||0;
    let pitch=cursor?elevationTo(p,cursor):forwardPitch;
    if(plane)pitch=clamp(pitch,forwardPitch-Math.PI/3,forwardPitch+Math.PI/3);
    const findUnderCursor=()=>{
      if(!cursor)return null;
      if(input.aimId!=null){
        return this.enemies.find(e=>!e.dead&&e.id===input.aimId)
          ||(this.destructibles??[]).find(d=>!d.dead&&d.id===input.aimId)||null;
      }
      let bestObj=null,bestScore=Infinity;
      const groundCursor=cursor.y<=4.5;
      const checkObj=(obj,pad3d,padHoriz)=>{
        if(!obj||obj.dead)return;
        const d3=airDistance(cursor,obj);
        const r=obj.r||2.2;
        if(d3<r+pad3d&&d3<bestScore){bestScore=d3;bestObj=obj;return;}
        if(!groundCursor)return;
        const dh=Math.hypot(cursor.x-obj.x,cursor.z-obj.z);
        const objY=obj.y??18;
        if(dh<r+padHoriz&&objY>=4&&objY<=36&&dh+1.5<bestScore){
          bestScore=dh+1.5;bestObj=obj;
        }
      };
      for(const e of this.enemies)checkObj(e,0.8,3.6);
      for(const d of this.destructibles??[])checkObj(d,1.0,3.2);
      return bestObj;
    };
    const underCursor=findUnderCursor();
    const directTarget=underCursor&&airDistance(p,underCursor)<85&&
      (!plane||(Math.abs(angleDelta(p.angle,angleTo(p,underCursor)))<=PLANE_AIM_ARC&&
      Math.abs(elevationTo(p,underCursor)-forwardPitch)<=Math.PI/3))?underCursor:null;
    const target=cursor?directTarget:this.nearestCombatTarget(72,plane,fallback?null:angle,this.rules.aimAssist);
    if(plane&&fallback)angle=p.angle;
    if(target){angle=angleTo(p,target);pitch=elevationTo(p,target);}
    if(plane)angle=p.angle+clamp(angleDelta(p.angle,angle),-PLANE_AIM_ARC,PLANE_AIM_ARC);
    else if(input.closeCamera&&!(this.coop?.enabled&&this.coop.mode==='dual'))p.aimAngle=angle;
    else if(this.coop?.enabled&&this.coop.mode==='dual'){
      p.aimAngle=angle;
      if(Math.hypot(p.vx,p.vz)>1.5)p.angle=turn(p.angle,Math.atan2(p.vx,-p.vz),dt*11);
    }
    else if(input.firing||input.rocket||input.aimActive)p.angle=turn(p.angle,angle,dt*12);
    else if(Math.hypot(p.vx,p.vz)>2)p.angle=turn(p.angle,Math.atan2(p.vx,-p.vz),dt*7);
    const overdrive=this.combo>=6,isKyrie=this.pilot==='kyrie',glassScale=this.mutator==='glass_cannon'?1.65:1;
    const strafeBonus=plane&&(p.boosting||Math.hypot(p.vx,p.vz)>=this.speed*.92)?1.15:1;
    const precisionDirect=Boolean(this.difficulty==='ace'&&directTarget);
    if(input.firing&&p.fireCd<=0){
      p.shotSeq=(p.shotSeq||0)+1;
      const hyperEvery=this.loadoutEffects?.hyperCycleCritEvery||0;
      const hyperCrit=hyperEvery>0&&p.shotSeq%hyperEvery===0;
      const effOverdrive=overdrive||hyperCrit;
      const critRound=hyperCrit||(!isKyrie&&p.shotSeq%4===0)||precisionDirect;
      const fireRateScale=this.loadoutEffects.cannonFireRateMult??1;
      const projSpeedScale=this.loadoutEffects.projectileSpeedMult??1;
      p.fireCd=(isKyrie?(effOverdrive?.11:.13):(effOverdrive?.095:.115))/fireRateScale;
      const speed=(isKyrie?(effOverdrive?175:162):(critRound?138:125))*projSpeedScale;
      const baseDamage=14*this.loadoutEffects.cannonDamageMult*(effOverdrive?1.2:1)*(isKyrie?1.16:(critRound&&!precisionDirect)?1.45:1)*(precisionDirect?1.25:1)*strafeBonus*glassScale;
      const shot=this.shoot(p,angle,{pitch,damage:baseDamage,speed,overdrive:effOverdrive,rail:isKyrie,crit:critRound});
      this.shotsFired++;
      if(this.upgrades.guns){shot.x+=Math.cos(angle)*.65;shot.z+=Math.sin(angle)*.65;const other=this.shoot(p,angle,{pitch,damage:8*(this.loadoutEffects.cannonDamageMult/(1+.35*this.upgrades.guns))*(effOverdrive?1.2:1)*(precisionDirect?1.25:1)*strafeBonus*glassScale,speed,overdrive:effOverdrive,rail:isKyrie});other.x-=Math.cos(angle)*.65;other.z-=Math.sin(angle)*.65;this.shotsFired++;}
      this.emit('fire',{x:p.x,y:p.y,z:p.z,overdrive:effOverdrive,rail:isKyrie});
    }
    const rocketCdDuration=Math.max(.28,(.8-this.upgrades.rockets*.14)*(this.loadoutEffects.rocketCooldownMult??1)*(this.perks?.has('cryo_rockets')?.75:1));
    const twinHandled=Boolean(this.coop?.enabled&&this.coopEngine?.tryConsumeTwinSalvo?.(this,input));
    const salvoHandled=twinHandled||stepSalvoSystem(this,dt,input,{angle,pitch,cursor,target,plane,glassScale,rocketCdDuration});
    if(!salvoHandled&&input.rocket&&p.rocketCd<=0){
      if(p.rockets>0){
        const ord=getOrdnanceProfile(plane);
        p.rockets--;p.rocketCd=rocketCdDuration;
        const rocketTarget=cursor||fallback?target:(this.nearestCombatTarget?.(ord.maxRange,plane,angle,.62)??this.nearestEnemy(ord.maxRange,plane,angle,.62));
        const s=this.shoot(p,angle,{pitch:rocketTarget?elevationTo(p,rocketTarget):pitch,rocket:true,damage:ord.damage*glassScale*(this.loadoutEffects.rocketDamageMult??1),speed:ord.speed,homing:rocketTarget?.id});
        s.ordnance=ord.name;s.turnRate=ord.turnRate;
        this.shotsFired++;
        this.emit('rocket',{x:p.x,y:p.y,z:p.z,ordnance:ord.name});
      }else if((p.dryFireCd??0)<=0){
        p.dryFireCd=.45;
        this.emit('dryFire',{x:p.x,y:p.y,z:p.z});
      }
    }
    const capCdScale=this.perks?.has('capacitor_hull')?.75:1;
    if(input.shield&&p.shieldCd<=0){
      p.shield=3.4+(this.loadoutEffects.shieldDurationBonus??0);
      p.shieldCd=16*capCdScale*(this.loadoutEffects.shieldCooldownMult??1);
      this.emit('shield');
      const clearRad=this.loadoutEffects?.reactiveShockwave?38:32;
      for(const s of this.shots)if(s.enemy&&airDistance(s,p)<clearRad)s.dead=true;
      if(this.loadoutEffects?.reactiveShockwave){
        for(const e of this.enemies){
          if(e.dead||airDistance(e,p)>=22)continue;
          if(e.type!=='boss')e.cryoSlow=Math.max(e.cryoSlow??0,1.5);
          this.hitEnemy(e,28,{x:p.x,y:p.y,z:p.z,wingmate:true});
        }
        this.emit('reactiveShockwave',{x:p.x,y:p.y,z:p.z,radius:22});
      }
    }
    if(input.flare&&p.flareCd<=0){
      const isEmpMod=this.tacticalMod==='emp_flares';
      p.flareCd=(isEmpMod?7.5:10)*capCdScale;p.flareActive=this.pilot==='kyrie'?.95:.65;
      let cleared=0,samBroken=0,empStunned=0;
      const hadSpot=(p.spotted??0)>0,hadJam=this.radarJammed>0;
      p.spotted=0;this.radarJammed=0;
      for(const l of this.searchlights??[])l.alert=false;
      for(const s of this.shots){
        if(!s.enemy||s.dead)continue;
        if(s.sam)s.homing=null;
        if(airDistance(s,p)<(s.sam?40:28)){s.dead=true;cleared++;if(s.sam)samBroken++;}
      }
      for(const e of this.enemies){
        if(e.dead)continue;
        if(e.pass&&(e.pass.phase==='approach'||e.pass.phase==='commit')&&airDistance(e,p)<42){
          e.pass.phase='recover';e.cd=Math.max(e.cd??0,2.2);cleared++;
        }
        if(e.type==='sam'&&(e.lockProgress??0)>.15&&airDistance(e,p)<82){
          e.lockProgress=0;e.lockAlerted=false;e.cd=Math.max(e.cd??0,2.6);samBroken++;cleared++;
        }
        if(isEmpMod&&airDistance(e,p)<34){
          if(e.shieldActive){
            e.shieldActive=false;e.shieldCharge=0;e.shieldCooldown=e.shieldRecharge;e.shieldFlash=.35;
            this.emit('shieldBlock',{x:e.x,z:e.z,y:e.y,shieldId:e.id,enemyId:e.id,blocked:0,broken:true});
          }
          if(e.type!=='boss'){e.cryoSlow=Math.max(e.cryoSlow??0,2.4);this.hitEnemy(e,18,{x:p.x,y:p.y,z:p.z});empStunned++;}
        }
      }
      if(cleared>0)this._addScore(cleared*50);
      const flareText=empStunned?`EMP FLARE SHOCK · ${empStunned} STUNNED`:samBroken?`SAM LOCK BROKEN · +${cleared*50}`:cleared?`FLARE DECOY · +${cleared*50}`:(hadSpot||hadJam)?'COUNTERMEASURES CLEAR':undefined;
      this.emit('flare',{x:p.x,y:p.y,z:p.z,angle:p.angle,cleared,samBroken,emp:isEmpMod,text:flareText});
    }
    if(input.radioChoice===0||input.radioChoice===1)chooseRadioOrder(this,input.radioChoice);
    if(input.wingmateDoctrine)this.cycleWingmateDoctrine();
    if(input.suppress||input.coolant)this.triggerCoolant();
    if(input.wingmateCmd&&p.wingmateCmdCd<=0&&this.relay?.pose&&this.relay.phase!=='complete'){
      p.wingmateCmdCd=14;
      if(this.missionOverhaul){
        triggerWingmateActive(this);
      }else{
        const pose=this.relay.pose,callsign=PILOTS[this.relay.pilot]?.callsign||'Wingmate';
        let overwatchCleared=0;
        if(this.hoverTarget||this.samLock>.2){
          for(const s of this.shots){
            if(!s.enemy||s.dead)continue;
            if(s.sam&&overwatchCleared<2){s.dead=true;overwatchCleared++;continue;}
            if(this.hoverTarget&&airDistance(s,p)<34){s.dead=true;overwatchCleared++;}
          }
        }
        const samFirst=(a,b)=>((b.type==='sam'&&(b.lockProgress??0)>.2)?1:0)-((a.type==='sam'&&(a.lockProgress??0)>.2)?1:0);
        const targets=this.enemies.filter(e=>!e.dead&&airDistance(pose,e)<92)
          .sort((a,b)=>samFirst(a,b)||airDistance(pose,a)-airDistance(pose,b));
        let ordered='support';
        let targetPt={x:p.x,y:p.y,z:p.z};
        if(targets.length){
          const lead=targets[0];
          targetPt={x:lead.x,y:lead.y??18,z:lead.z};
          for(let i=-1;i<=1;i++){
            this.shoot(pose,angleTo(pose,lead)+i*.08,{pitch:elevationTo(pose,lead),damage:18,speed:155,crit:i===0,wingmate:true});
          }
          ordered='strike';
        }else{
          const dropKind=p.hp<p.maxHp*.7?'repair':'rocket';
          const dropX=clamp(p.x+Math.cos(p.angle)*8,WORLD.minX+12,WORLD.maxX-12);
          const dropZ=clamp(p.z+Math.sin(p.angle)*8,WORLD.minZ+12,WORLD.maxZ-12);
          const dropY=clamp(p.y,14,24);
          targetPt={x:dropX,y:dropY,z:dropZ};
          this.pickups.push({id:this.nextId++,x:dropX,z:dropZ,y:dropY,kind:dropKind,life:24});
          ordered='supply';
        }
        const duration=2.0;
        this.wingmateAction={active:true,mode:ordered,doctrine:this.wingmateDoctrine,duration,remaining:duration,callsign,origin:{x:pose.x,y:pose.y,z:pose.z},target:targetPt};
        const orderText=overwatchCleared?`${callsign}: INTERCEPT + OVERWATCH`:ordered==='strike'?`${callsign}: ENGAGING TARGET`:`${callsign}: TACTICAL DROP INBOUND`;
        this.emit('wingmateOrder',{x:pose.x,y:pose.y,z:pose.z,targetX:targetPt.x,targetY:targetPt.y,targetZ:targetPt.z,duration,mode:ordered,overwatch:overwatchCleared>0,text:orderText});
      }
    }
  }
  triggerCoolant(){
    const p=this.player;
    if(this.state!=='playing'||!p||(p.suppressCd??0)>0)return false;
    const isNiko=this.pilot==='niko';
    p.suppressCd=isNiko?11:13;
    const radius=isNiko?28:23;
    let cooled=0,chilled=0,dousedBoss=false;
    for(const h of this.mapHazards??[]){
      if(h.kind==='fire'&&dist(h,p)<radius+(h.r||10)){
        h._safeUntil=Math.max(h._safeUntil??0,this.time+6.5);cooled++;
      }
    }
    for(const fb of this.firebreakStates??[]){
      const site=this.rescues[fb.siteIndex];
      if(!fb.resolved&&site&&dist(p,site)<45){
        fb.cooledUntil=Math.max(fb.cooledUntil||0,this.time+15);cooled++;
      }
    }
    for(const e of this.enemies){
      if(e.dead||airDistance(e,p)>=radius)continue;
      if(e.type!=='boss'){e.cryoSlow=Math.max(e.cryoSlow??0,4.2);chilled++;}
      else if((e.name==='Firebrand'||e.name==='Whiteout')&&e.bossTelegraph?.phase==='tell'){
        openBossCoreWindow(e,this,2.8,'COOLANT BREACH');
        e.abilityCd=6.4*this.rules.enemyFire;
        dousedBoss=true;
      }
      if(e.type==='sam'){e.lockProgress=0;e.lockAlerted=false;}
    }
    if(applyCoolantExpansion(this,radius))dousedBoss=true;
    for(const s of this.shots)if(s.enemy&&!s.dead&&airDistance(s,p)<16)s.dead=true;
    p.winchBoost=4.5;
    const hadStress=(p.rotorStress??0)>0||(p.avionicsGlitch??0)>0||(p.winchStrain??0)>0||(p.icing??0)>0.2;
    const hadIce=(p.icing??0)>0.2;
    p.rotorStress=0;p.avionicsGlitch=0;p.winchStrain=0;p.vrs=0;p.icing=0;
    if(cooled>0)this._addScore(cooled*150);
    const suppressText=dousedBoss?`${this.bossName.toUpperCase()} STAGGERED · CORE EXPOSED!`:cooled?`FIRE SUPPRESSED · +${cooled*150}`:hadIce?'COOLANT POD · WING ICE THAWED':chilled?'COOLANT POD · ENEMIES CHILLED':hadStress?'COOLANT POD · SUBSYSTEMS PURGED':'COOLANT POD · WINCH BOOSTED';
    this.emit('suppress',{x:p.x,y:p.y,z:p.z,radius,cooled,chilled,dousedBoss,purged:hadStress,text:suppressText});
    return true;
  }
  hitEnemy(e,damage,source){
    if(e.dead)return;
    if(source&&!source.enemy&&!source.wingmate&&!source._countedHit){source._countedHit=true;this.shotsHit++;}
    let rearFlank=false;
    if(source){
      const shield=this.enemies.filter(other=>!other.dead&&other.type==='shield'&&other.shieldActive&&airDistance(other,e)<=other.shieldRadius)
        .sort((a,b)=>airDistance(a,e)-airDistance(b,e)).find(other=>{
          const incoming=Number.isFinite(source.vx)&&Number.isFinite(source.vz)&&Math.hypot(source.vx,source.vz)>0?
            Math.atan2(-source.vx,source.vz):Number.isFinite(source.x)&&Number.isFinite(source.z)?angleTo(other,source):null;
          return incoming!==null&&Math.abs(angleDelta(other.shieldAngle,incoming))<=1.05;
        });
      if(shield){
        const shieldBreaker=source?.enemy||source?.wingmate?1:(this.loadoutEffects?.shieldBreakerMult??1);
        damage*=shieldBreaker;
        const blocked=damage*.65;damage-=blocked;shield.shieldCharge=Math.max(0,shield.shieldCharge-blocked/70);shield.shieldFlash=.18;
        const brokenNow=shield.shieldCharge<=0;
        if(brokenNow){shield.shieldActive=false;shield.shieldCooldown=shield.shieldRecharge;}
        this.emit('shieldBlock',{x:e.x,z:e.z,y:e.y,shieldId:shield.id,enemyId:e.id,blocked,broken:brokenNow});
        this.emit('shieldDeflect',{x:e.x,z:e.z,y:e.y,shieldId:shield.id,enemyId:e.id,blocked,broken:brokenNow});
        if(brokenNow){
          this.emit('armorBreak',{x:shield.x,y:shield.y,z:shield.z,enemyId:shield.id,kind:'shield'});
          if(!this.reduceMotion)this.triggerHitstop(0.035);
        }
      }else if(e.type==='shield'||e.type==='pylon'){
        if(!source?.enemy&&!source?.wingmate)damage*=this.loadoutEffects?.shieldBreakerMult??1;
        if(e.type==='shield'){
          const incoming=Number.isFinite(source.vx)&&Number.isFinite(source.vz)&&Math.hypot(source.vx,source.vz)>0?
            Math.atan2(-source.vx,source.vz):Number.isFinite(source.x)&&Number.isFinite(source.z)?angleTo(e,source):null;
          if(incoming!==null&&Math.abs(angleDelta(e.shieldAngle,incoming))>1.85){damage*=1.75;rearFlank=true;}
          else if(e.shieldActive&&incoming!==null&&Math.abs(angleDelta(e.shieldAngle,incoming))<=1.2){
            const blocked=damage*.45;damage-=blocked;
            e.shieldCharge=Math.max(0,e.shieldCharge-blocked/55);e.shieldFlash=.18;
            const brokenSelf=e.shieldCharge<=0;
            if(brokenSelf){e.shieldActive=false;e.shieldCooldown=e.shieldRecharge;}
            this.emit('shieldDeflect',{x:e.x,y:e.y,z:e.z,shieldId:e.id,enemyId:e.id,blocked,broken:brokenSelf});
            if(brokenSelf){
              this.emit('armorBreak',{x:e.x,y:e.y,z:e.z,enemyId:e.id,kind:'shield'});
              if(!this.reduceMotion)this.triggerHitstop(0.035);
            }
          }
        }
      }
    }
    if(rearFlank)this.flankCrits++;
    if(source?.crit||rearFlank)this.emit('crit',{x:e.x,y:e.y,z:e.z,text:rearFlank?'FLANK CRIT':undefined});
    if(e.encounter?.coreOpen||(e.exposedUntil??0)>this.time)damage*=1.7;
    if(e.type==='boss'){
      damage*=bossDamageMultiplier(this,e)*bossEnvDamageMult(this,e);
    }else if(e.type!=='jammer'&&e.type!=='pylon'){
      const guardedByJammer=this.enemies.some(j=>!j.dead&&j.type==='jammer'&&airDistance(j,e)<(j.jamRadius||34));
      if(guardedByJammer)damage*=.75;
    }
    if(e.type==='boss'&&e.hardpoints?.length){
      const intact=e.hardpoints.filter(part=>!part.broken);
      if(intact.length){
        const part=intact.length===2&&Number.isFinite(source?.x)
          ? (source.x<e.x?intact[0]:intact[1])
          : intact[0];
        part.hp-=damage*(source?.rocket||source?.crit?1.45:.85);
        if(part.hp<=0){
          part.hp=0;part.broken=true;this._addScore(400);this.radarJammed=0;
          const hitstopMs=getHitstopDurationMs({reduceMotion:this.reduceMotion,event:'bossHardpoint'});
          if(hitstopMs>0)this.triggerHitstop(hitstopMs/1000);
          const cos=Math.cos(e.angle),sin=Math.sin(e.angle);
          const hx=e.x+part.ox*cos-part.oz*sin,hz=e.z+part.ox*sin+part.oz*cos;
          this.emit('hardpointBreak',{x:hx,y:e.y+part.oy,z:hz,id:part.id,label:part.label,text:`${part.label} DESTROYED · +400`});
          this.emit('armorBreak',{x:hx,y:e.y+part.oy,z:hz,enemyId:e.id,hardpointId:part.id,kind:'hardpoint'});
        }
      }
    }
    e.hp-=damage;e.flash=.12;
    if(e.hp>0&&(e.type==='interceptor'||e.type==='chaser')&&e.hp<e.maxHp*0.55&&(e.evasiveBreakCd??0)<=0&&source&&!source.enemy){
      e.evasiveBreakUntil=this.time+1.6;
      e.evasiveBreakDir=e.id%2?1:-1;
      e.evasiveBreakCd=5.5;
      e.bank=0.62*e.evasiveBreakDir;
    }
    if(e.hp>0&&source&&!source.enemy&&!source.wingmate)this.emit('enemyHit',{x:e.x,y:e.y,z:e.z,crit:Boolean(source?.crit||rearFlank)});
    if(e.type==='boss'&&e.hp>0)handleBossPhaseShift(this,e);
    if((this.perks?.has('chain_cannons')||this.loadoutEffects?.ionArcChain)&&source&&!source.enemy&&!source.rocket&&!source.wingmate&&!source.chainArc){
      const arcRange=this.perks?.has('chain_cannons')?22:20;
      const arcScale=this.perks?.has('chain_cannons')?0.55:0.45;
      const alt=this.enemies.filter(other=>!other.dead&&other!==e&&airDistance(e,other)<arcRange)
        .sort((a,b)=>airDistance(e,a)-airDistance(e,b))[0];
      if(alt){
        if(this.loadoutEffects?.ionArcChain&&alt.type==='shield'&&alt.shieldActive){
          alt.shieldCharge=Math.max(0,alt.shieldCharge-0.2);
          if(alt.shieldCharge<=0){alt.shieldActive=false;alt.shieldCooldown=alt.shieldRecharge;}
        }
        this.hitEnemy(alt,damage*arcScale,{x:e.x,y:e.y,z:e.z,chainArc:true,wingmate:true});
        this.emit('chainArc',{x1:e.x,y1:e.y,z1:e.z,x2:alt.x,y2:alt.y,z2:alt.z});
      }
    }
    // The barrage pays its bonus once and calls out its first boss hit once, in either order.
    const salvo=source?.twinSalvoToken,bossHit=e.type==='boss';
    if(salvo&&(!salvo.rewarded||bossHit&&!salvo.bossCalloutShown)){
      const bonus=salvo.rewarded?0:this._addScore(salvo.bonus||500);
      salvo.rewarded=true;
      if(bossHit)salvo.bossCalloutShown=true;
      if(bossHit&&this.coop?.enabled){this.coop.bossSalvoHit=true;this.coopEngine?.onBossTwinSalvoHit?.(this,e,bonus);}
      this.emit('salvoFire',{x:e.x,y:e.y,z:e.z,twin:true,impact:true,bossHit,points:bonus});
    }
    if(e.hp>0)return;e.dead=true;this.kills++;this.totalKills++;this.combo++;this.comboTime=5;
    if(this.coopStats){
      if(source?.shooter==='p2'){
        this.coopStats.p2.kills++;
        // Credit follows who flew P2 when the round was fired, not when it lands.
        if(source.aiFired??this.player2?.aiEscort)this.coopStats.p2.aiKills=(this.coopStats.p2.aiKills||0)+1;
      }else this.coopStats.p1.kills++;
    }
    if(this.combo>=6&&this.combo%3===0&&this.player.rockets<this.maxRockets){
      this.player.rockets=Math.min(this.maxRockets,this.player.rockets+1);
      this.player.energy=Math.min(100,this.player.energy+20);
      this.emit('pickupDrop',{text:'OVERDRIVE RELOAD · +1 ROCKET'});
    }
    const points=Math.round(({boss:3500,jammer:280,flak:260,sam:240,bomber:230,shield:220,pylon:180,chaser:175}[e.type]||150)*Math.min(4,1+Math.floor(this.combo/3)));
    this._addScore(points);
    this.emit('explosion',{x:e.x,z:e.z,y:e.y,big:e.type==='boss'||e.type==='jammer',points});
    if(e.type!=='pylon'&&this.crashPool){
      spawnEnemyCrashSpiral(this.crashPool,e,source?{dx:e.x-(source.x??this.player.x),dz:e.z-(source.z??this.player.z),reduceMotion:this.reduceMotion}:{reduceMotion:this.reduceMotion});
    }
    if(e.bossGuardId){
      const guardedBoss=this.enemies.find(b=>!b.dead&&b.id===e.bossGuardId);
      const guardsLeft=this.enemies.some(other=>!other.dead&&other!==e&&other.bossGuardId===e.bossGuardId);
      if(guardedBoss&&!guardsLeft){
        openBossCoreWindow(guardedBoss,this,3.0,'BOSS ESCORT CLEARED');
      }
    }
    if(e.type==='jammer'){
      this.radarJammed=0;
      advanceRadioOrder(this,'kill_jammer');
      this.emit('jammerDown',{x:e.x,y:e.y,z:e.z,text:'EW JAMMER DESTROYED · RADAR CLEAR'});
    }else if(e.type==='flak'){
      advanceRadioOrder(this,'kill_flak');
      if(!this.enemies.some(other=>!other.dead&&other!==e&&other.type==='flak')){
        this.flakCeilingCleared=true;
        this.emit('flakCleared',{x:e.x,y:e.y,z:e.z,ceilingMeters:this.tacticalLinks?.flakCeilingMeters??24,text:'FLAK CEILING CLEARED - HIGH ALTITUDE OPEN'});
      }
    }else if(e.type==='bomber'){
      advanceRadioOrder(this,'kill_bomber');
    }else if(e.type==='pylon'&&e.bossId!=null){
      const left=this.enemies.some(other=>!other.dead&&other.type==='pylon'&&other.bossId===e.bossId);
      const boss=this.enemies.find(other=>!other.dead&&other.id===e.bossId);
      if(!left&&boss){
        boss.exposedUntil=this.time+4.5;
        this.emit('pylonsCleared',{x:boss.x,y:boss.y,z:boss.z,text:`SHIELD RELAYS SHATTERED · ${this.bossName.toUpperCase()} EXPOSED!`});
      }
    }
    if(e.type==='bomber'){
      let collateral=0;
      for(const other of this.enemies){
        if(other.dead||other===e||airDistance(other,e)>=16)continue;
        collateral++;this.hitEnemy(other,55,{x:e.x,y:e.y,z:e.z});
      }
      if(collateral>0){
        this._addScore(200);
        this.emit('chainBlast',{x:e.x,y:e.y,z:e.z,kind:'fuel',text:'BOMBER PAYLOAD DROP · +200'});
      }
    }
    if(!source?.enemy&&this.player.lowCover&&e.type!=='boss'){
      this._addScore(50);this.ambushKills++;
      advanceRadioOrder(this,'low_cover_ambush');
      this.emit('ambushKill',{x:e.x,y:e.y,z:e.z,points:50,text:'LOW-ALTITUDE AMBUSH · +50'});
    }
    if(e.type==='boss'){
      for(const other of this.enemies)if(!other.dead&&other.type==='pylon'&&other.bossId===e.id)other.dead=true;
      const unlocked=!!this.mission.boss&&this.totalRescues-this.rescuedCount===1;
      this.bossDefeated=true;this.bossWarning=0;this.radarJammed=0;this.hazards=[];this.shots=this.shots.filter(s=>!s.enemy);
      this.emit('bossDown',{x:e.x,y:e.y,z:e.z,bossName:this.bossName,unlocked,text:`${this.bossName.toUpperCase()} DOWN. ${unlocked?'Final rescue unlocked.':'Keep rescuing: the route is clear.'}`});
    }
    else if(e.type!=='pylon'&&this.random()<(this.difficulty==='rookie'?.58:.48)){
      const lowHp=this.player.hp<this.player.maxHp*.55;
      const repairBias=this.difficulty==='rookie'&&lowHp?.8:lowHp?.68:.48;
      this.pickups.push({id:this.nextId++,x:e.x,z:e.z,y:e.y,kind:this.random()<repairBias?'repair':'rocket',life:24});
    }
    onEnemyKilledExpansion(this,e);
    clearExpiredZoneLocks(this);
  }
  damage(amount,source=null,target=this.player){
    const p=target||this.player;
    const isP2=Boolean(this.player2&&p===this.player2);
    if(this.state!=='playing'||!p||p.downed||p.invulnerable>0||p.shield>0)return false;
    const calmScale=this.assist?.calmHazards&&source?.hazard?.5:1;
    const value=amount*this.rules.damage*calmScale;
    if(this.assist?.autoGuard&&value>=p.hp&&(p.shieldCd??0)<=0){
      p.shield=3.4+(isP2?0:(this.loadoutEffects?.shieldDurationBonus??0));
      p.shieldCd=16*(isP2?1:(this.loadoutEffects?.shieldCooldownMult??1));
      this.emit('shield',{autoGuard:true,...(this.coop?.enabled?{player:isP2?2:1}:{}),x:p.x,y:p.y,z:p.z,text:'CO-PILOT AUTO-GUARD · SHIELD ENGAGED'});
      return false;
    }
    p.hp=Math.max(0,p.hp-value);if(this.coop?.enabled&&this.coop.mode==='gunner'&&this.player2){this.player2.hp=this.player.hp;this.player2.maxHp=this.player.maxHp;}this.damageTaken+=value;this.lastDamageTime=this.time;if(value>0){this.cleanPickupStreak=0;if(this.cargo>0){this.tookDamageWithCargo=true;if(this.sarState){this.sarState.cleanChainStreak=0;this.sarState.chainMultiplier=1.0;}}}onDamageExpansion(this,value);p.invulnerable=.65;p.hitFlash=.3;this.combo=0;
    if(!isP2&&this.rookieGraceReady&&p.hp>0&&p.hp<p.maxHp*.22){
      this.rookieGraceReady=false;
      p.shield=Math.max(p.shield,2.2);p.invulnerable=Math.max(p.invulnerable,1.2);p.flareActive=Math.max(p.flareActive,.65);
      for(const s of this.shots)if(s.enemy&&airDistance(s,p)<28)s.dead=true;
      this.emit('flare',{x:p.x,y:p.y,z:p.z,angle:p.angle,cleared:1,text:'EMERGENCY AUTO-GUARD ENGAGED'});
    }
    if(!isP2&&p.hp>0&&value>=12){
      if(this.hoverTarget){
        p.winchStrain=Math.max(p.winchStrain??0,3.2);
      }else if(source&&Number.isFinite(source.x)&&Number.isFinite(source.z)){
        const rel=Math.abs(angleDelta(p.angle||0,angleTo(p,source)));
        if(rel<1.05)p.avionicsGlitch=Math.max(p.avionicsGlitch??0,2.8);
        else p.rotorStress=Math.max(p.rotorStress??0,3.0);
      }else{
        p.rotorStress=Math.max(p.rotorStress??0,2.6);
      }
    }
    if(value>0&&breakRescueStreak(this.contract))this.emit('contractReset',{text:'Clean pair reset. Start again at the next pickup.'});
    this.emit('hit',{x:p.x,z:p.z,y:p.y,sourceX:source?.x,sourceZ:source?.z,...(this.coop?.enabled?{player:isP2?2:1}:{})});
    if(p.hp>0)return true;
    if(this.coop?.enabled&&this.coop.mode==='dual'&&this.coopEngine?.handleZeroHull){
      const res=this.coopEngine.handleZeroHull(this,p,source);
      if(this.state==='defeat')finishContract(this.contract);
      return res;
    }
    if(this.assist?.infiniteLives){
      p.hp=p.maxHp;if(this.coop?.enabled&&this.coop.mode==='gunner'&&this.player2)this.player2.hp=p.hp;p.energy=100;p.invulnerable=3.5;p.shield=Math.max(p.shield,1.8);
      p.rotorStress=0;p.avionicsGlitch=0;p.winchStrain=0;p.icing=0;
      for(const s of this.shots)if(s.enemy&&airDistance(s,p)<36)s.dead=true;
      this.emit('assistRecovery',{x:p.x,y:p.y,z:p.z,text:'CO-PILOT ASSIST · HULL RESTORED'});
      return;
    }
    this.lives--;this.emit('explosion',{x:p.x,z:p.z,y:p.y,big:true});
    if(this.lives<=0){finishContract(this.contract);this.state='defeat';this.emit('lose');return;}
    this.rookieGraceReady=this.difficulty==='rookie';
    Object.assign(p,{...this.mission.base,y:18,vy:0,pitch:0,vx:0,vz:this.aircraft==='airplane'?-this.speed:0,windX:0,windZ:0,angle:0,bank:0,throttle:1,hp:p.maxHp,energy:100,rockets:this.maxRockets,flareCd:0,flareActive:0,suppressCd:0,winchBoost:0,wingmateCmdCd:0,invulnerable:5,shield:0,lowCover:false,groundEffect:false,groundEffectFactor:0,etl:0,vrs:0,venturiShear:false,cableAngleX:0,cableAngleZ:0,cableVelX:0,cableVelZ:0,cableSway:0,cableTension:0,rotorStress:0,avionicsGlitch:0,winchStrain:0,icing:0,jammedByDrone:false});
    if(this.coop?.enabled&&this.coop.mode==='gunner'&&this.player2){this.player2.hp=p.hp;this.player2.maxHp=p.maxHp;this.player2.downed=false;}
    // Replacement aircraft appear on the pad with the stock cargo intact.
    // An automatic handoff there is not a flown return.
    if(this.contract.type==='critical-evacuation'&&this.contract.status==='active'&&this.contract.progress===1){
      this.contract.replacementAtBase=true;
    }
    this.shots=this.shots.filter(s=>!s.enemy);this.hazards=[];
    if(['signal-sweep','rescue-approach'].includes(this.contract.type)&&this.contract.status==='active')this.contract.progress=0;
    this.emit('respawn',{text:'Replacement aircraft ready. Your rescued crew is safe.'});
  }
  updateEnemies(dt,previousPlayer=this.player){
    const p=this.player, p2Live=this.coop?.enabled&&this.coop.mode==='dual'&&this.player2&&!this.player2.downed?this.player2:null, lives=this.lives;
    let maxSamLock=0,samLockSource=null;
    for(const e of this.enemies){
      if(e.dead)continue;
      const p=p2Live&&(this.player.downed||dist(e,p2Live)<dist(e,this.player))?p2Live:this.player;
      const aggroScale=p.lowCover?.76:(p.spotted??0)>0?1.25:1;
      e.cryoSlow=Math.max(0,(e.cryoSlow??0)-dt);
      e.evasiveBreakCd=Math.max(0,(e.evasiveBreakCd??0)-dt);
      const slowScale=e.cryoSlow>0&&e.type!=='boss'?.5:1;
      e.age+=dt;e.cd-=dt*slowScale;e.flash=Math.max(0,e.flash-dt);const d=dist(e,p);
      e.previousPosition={x:e.x,y:e.y,z:e.z};
      let escort=null;
      if(e.type==='shield'){
        const allies=this.enemies.filter(other=>other!==e&&!other.dead&&other.type!=='shield'&&other.type!=='boss'&&other.type!=='sam'&&other.type!=='flak'&&other.type!=='pylon');
        escort=allies.filter(o=>o.type==='bomber'||o.type==='jammer').sort((a,b)=>airDistance(e,a)-airDistance(e,b))[0]
          || allies.sort((a,b)=>airDistance(e,a)-airDistance(e,b))[0];
      }
      const limits=this.altitudeLimits(e.x,e.z,e.y,e.r);
      const movingPhase=e.pass?.phase;
      if(e.type==='sam'||e.type==='flak'||e.type==='dropship'||e.escortTargetSite!=null){/* Position managed by dedicated handler. */}
      else if(e.type==='pylon'){/* Hover relay holds position near its boss anchor. */}
      else if(e.pass)moveInterceptor(this,e,dt,limits);
      else if(e.encounter?.targetHeight!=null)moveEncounterHeight(e,limits,dt);
      else flyEnemyHeight(e,p,d,dt*slowScale,limits.min,limits.max,escort);
      const shotPitch=elevationTo(e,p);
      const hoverStealth=(this.loadoutEffects?.hoverStealthScale??1)<1&&(this.hoverTarget||Math.hypot(p.vx,p.vz)<6.5)?this.loadoutEffects.hoverStealthScale:1;
      const stealthScale=(this.tacticalMod==='stealth_rotor'?.82:1)*hoverStealth;
      const activeRadarBoost=this.missionOverhaul&&(this.destructibles||[]).some(d=>!d.dead&&d.kind==='radar')&&(this.radarSuppressedTimer??0)<=0;
      if(e.type==='dropship'){
        handleDropshipBehavior(this,e,dt);
      }else if(e.escortTargetSite!=null&&handleEscortRaiderBehavior(this,e,dt)){
        /* Escort raid active */
      }else if(e.type==='sam'){
        const a=angleTo(e,p);
        e.angle=turn(e.angle,a,dt*2.8*slowScale);
        const radarRangeBonus=activeRadarBoost?14:0;
        const canLock=(this.samSuppressedTimer??0)<=0&&(this.time>6||this.stage>0)&&d<(76+radarRangeBonus)*aggroScale*stealthScale&&!p.lowCover&&!this.sheltered(p)&&(p.flareActive??0)<=0&&worldEntry(e,p,this)===Infinity;
        if(canLock){
          const lockRate=(this.tacticalMod==='stealth_rotor'?.34:.44)*(this.radarSuppressedTimer>0?.45:activeRadarBoost?1.45:1);
          e.lockProgress=Math.min(1,(e.lockProgress??0)+dt*lockRate*slowScale);
          if(!e.lockAlerted&&e.lockProgress>.35){
            e.lockAlerted=true;
            this.emit('samLock',{x:e.x,y:e.y,z:e.z});
          }
          if(e.lockProgress>=1&&e.cd<=0){
            const offsets=this.difficulty==='ace'?[-.1,.1]:[0];
            for(const off of offsets){
              const missile=this.shoot(e,a+off,{pitch:shotPitch,enemy:true,speed:this.difficulty==='ace'?36:34,damage:18,homing:'player'});
              missile.sam=true;missile.life=4.6;
            }
            e.lockProgress=0;e.lockAlerted=false;e.cd=4.8*this.rules.enemyFire;
            this.emit('samLaunch',{x:e.x,y:e.y,z:e.z,text:this.difficulty==='ace'?'DUAL SAM LAUNCH · FLARES [X] OR DROP LOW':'SAM LAUNCH · FLARES [X] OR DROP LOW'});
          }
        }else{
          e.lockProgress=Math.max(0,(e.lockProgress??0)-dt*.95);
          if(e.lockProgress<.15)e.lockAlerted=false;
        }
        if(e.lockProgress>maxSamLock){maxSamLock=e.lockProgress;samLockSource=e;}
      }else if(e.type==='flak'){
        const a=angleTo(e,p);
        e.angle=turn(e.angle,a,dt*2.4*slowScale);
        const baseFlakCeiling=this.tacticalLinks?.flakCeilingMeters??24;
        const localMinY=this.altitudeLimits(p.x,p.z,p.y,2.4).min;
        const flakCeiling=Math.max(baseFlakCeiling,localMinY+6);
        const highAlt=!this.flakCeilingCleared&&!isBorealisEmpClimbWindow(this)&&p.y>flakCeiling&&!p.lowCover&&!this.sheltered(p)&&(p.flareActive??0)<=0;
        e.highTrack=highAlt&&d<82*aggroScale*stealthScale;
        if(e.highTrack){
          e.lockProgress=Math.min(1,(e.lockProgress??0)+dt*0.55*slowScale);
          if(e.cd<=0&&e.lockProgress>=0.7&&this.hazards.filter(h=>h.kind==='flak'&&!h.hit).length<3){
            const tx=clamp(p.x+p.vx*0.42,WORLD.minX+10,WORLD.maxX-10);
            const tz=clamp(p.z+p.vz*0.42,WORLD.minZ+10,WORLD.maxZ-10);
            const delay=this.difficulty==='rookie'?2.15:this.difficulty==='ace'?1.55:1.8;
            this.hazards.push({id:this.nextId++,kind:'flak',sourceId:e.id,x:tx,z:tz,y:p.y,r:8.8,age:0,delay,life:delay+.45,hit:false,damage:p.y>30?28:22});
            e.cd=3.4*this.rules.enemyFire;e.lockProgress=0;
            this.emit('flakWarning',{x:tx,y:p.y,z:tz,r:8.8,remaining:delay,text:'HIGH-ALT FLAK BURST · DROP BELOW 24 M OR EVADE'});
          }
        }else{
          e.lockProgress=Math.max(0,(e.lockProgress??0)-dt*1.1);
        }
      }else if(e.type==='pylon'){
        e.angle=(e.angle+dt*1.4)%6.283;
        if(e.cd<=0&&d<46&&dist(p,this.mission.base)>18){
          this.shoot(e,angleTo(e,p),{pitch:shotPitch,enemy:true,speed:26,damage:12});
          e.cd=3.8*this.rules.enemyFire;
        }
      }else if(e.type==='jammer'){
        const a=angleTo(e,p);
        const active=d<74*aggroScale&&(this.time>5||this.stage>0);
        if(active){
          e.angle=turn(e.angle,a,dt*2.1*slowScale);
          const orbitDir=e.id%2?1:-1;
          const move=(d>38?8:d<22?-6:0)*slowScale;
          e.x+=(Math.sin(a)*move+Math.cos(a)*orbitDir*5.5*slowScale)*dt;
          e.z+=(-Math.cos(a)*move+Math.sin(a)*orbitDir*5.5*slowScale)*dt;
          if(e.cd<=0&&d<58*aggroScale&&dist(p,this.mission.base)>18){
            this.shoot(e,a,{pitch:shotPitch,enemy:true,speed:29,damage:11});
            e.cd=3.2*this.rules.enemyFire;this.emit('enemyFire',{x:e.x,y:e.y,z:e.z});
          }
        }else{
          e.x+=Math.cos(e.age*.3+e.orbit)*dt*3*slowScale;
          e.z+=Math.sin(e.age*.3+e.orbit)*dt*3*slowScale;
          e.angle=turn(e.angle,e.age*.3+e.orbit,dt);
        }
        e.x=clamp(e.x,WORLD.minX+6,WORLD.maxX-6);e.z=clamp(e.z,WORLD.minZ+6,WORLD.maxZ-6);
      }else if(e.type==='boss'){
        const nextMilestone=(this.missionOverhaul&&e.hp<e.maxHp*.30)?2:e.hp<e.maxHp*.5?1:0;
        e.phase=Math.max(e.phase||0,nextMilestone);const a=angleTo(e,p);e.angle=turn(e.angle,a,dt*2);
        // A slow strafing orbit leaves a readable safe path between volleys.
        const desired=42,velocity=(d>desired?5:d<26?-4:0);
        const nextX=clamp(e.x+Math.sin(a)*velocity*dt+Math.cos(a)*Math.sin(e.age*.7)*3*dt,WORLD.minX+8,WORLD.maxX-8);
        const nextZ=clamp(e.z-Math.cos(a)*velocity*dt+Math.sin(a)*Math.sin(e.age*.7)*3*dt,WORLD.minZ+8,WORLD.maxZ-8);
        if(!e.encounter?.coreOpen&&!this.isBlocked(nextX,e.z,6,e.y))e.x=nextX;
        if(!e.encounter?.coreOpen&&!this.isBlocked(e.x,nextZ,6,e.y))e.z=nextZ;
        if(e.encounter){
          updateBossEncounter(this,e,dt);
        }else{
          const brokenPods=(e.hardpoints??[]).filter(h=>h.broken).length;
          if(e.cd<.85&&e.warning===0){e.warning=.85;this.emit('bossTell',{bossName:this.bossName,text:`${this.bossName.toUpperCase()}: ${e.phase?'DODGE THE CROSS-FIRE':'VOLLEY INCOMING'}`});}
          if(e.cd<=0){
            const spread=this.stage===0?[-.2,0,.2]:this.stage===1?[-.28,-.14,0,.14,.28]:e.phase?[-.46,-.3,-.15,0,.15,.3,.46]:[-.28,-.14,0,.14,.28];
            for(const v of spread)this.shoot(e,a+v,{pitch:shotPitch,enemy:true,speed:e.phase?37:31,damage:18});
            if(e.phase&&this.stage>=2){this.hazards.push({id:this.nextId++,kind:'boss',x:p.x+p.vx*.35,z:p.z+p.vz*.35,y:p.y,r:10,age:0,delay:1.7,life:2.2,hit:false,damage:28});}
            e.cd=(e.phase>=2?1.95:e.phase?2.25:2.9)*this.rules.enemyFire*(1+brokenPods*.2);e.warning=0;this.emit('enemyFire',{x:e.x,y:e.y,z:e.z});
          }
          const signatureInRange = d < 78;
          if (this.stage === 2 && e.name === 'Blackout' && e.phase) {
            if (advanceBlackoutRing(this, e, dt, signatureInRange)) this.triggerBossSignature(e, a, shotPitch, p);
          }
          updateBiomeBossTelegraph(this, e, dt, signatureInRange);
        }
        e.x=clamp(e.x,WORLD.minX+8,WORLD.maxX-8);e.z=clamp(e.z,WORLD.minZ+8,WORLD.maxZ-8);
      } else if(e.type==='shield'){
        e.shieldFlash=Math.max(0,e.shieldFlash-dt);
        if(!e.shieldActive){
          const capBoost=this.missionOverhaul&&(this.destructibles||[]).some(d=>!d.dead&&d.kind==='capacitor')?1.38:1;
          e.shieldCooldown=Math.max(0,e.shieldCooldown-dt*capBoost);e.shieldCharge=1-e.shieldCooldown/e.shieldRecharge;
          if(e.shieldCooldown<=0){e.shieldActive=true;e.shieldCharge=1;}
        }else e.shieldCharge=Math.min(1,e.shieldCharge+dt*.04);
        e.shieldAngle+=clamp(angleDelta(e.shieldAngle,angleTo(e,p)),-dt*.65*slowScale,dt*.65*slowScale);e.angle=e.shieldAngle;
        const follow=escort?{x:escort.x-Math.sin(e.shieldAngle)*6,z:escort.z+Math.cos(e.shieldAngle)*6}:p;
        const move=(dist(e,follow)>5?6:0)*slowScale,course=angleTo(e,follow);
        e.x+=Math.sin(course)*move*dt;e.z-=Math.cos(course)*move*dt;
        if((this.time>6||this.stage>0)&&e.cd<=0&&d<58*aggroScale&&dist(p,this.mission.base)>20&&Math.abs(angleDelta(e.shieldAngle,angleTo(e,p)))<.7){
          this.shoot(e,e.shieldAngle,{pitch:shotPitch,enemy:true,speed:25,damage:10});e.cd=4.2*this.rules.enemyFire;this.emit('enemyFire',{x:e.x,y:e.y,z:e.z});
        }
        e.x=clamp(e.x,WORLD.minX+4,WORLD.maxX-4);e.z=clamp(e.z,WORLD.minZ+4,WORLD.maxZ-4);
      } else if(e.type==='chaser'||e.type==='bomber'){
        const active=d<(e.type==='bomber'?78:65)*aggroScale&&(this.time>6||this.stage>0);
        if(active){
          const chaser=e.type==='chaser',flankBias=this.difficulty==='ace'&&chaser?(e.id%2?1:-1)*3.6:0;
          const evading=chaser&&(e.evasiveBreakUntil??0)>this.time;
          const prediction=chaser?{x:p.x+p.vx*(this.difficulty==='ace'?.78:.6),z:p.z+p.vz*(this.difficulty==='ace'?.78:.6)}:p;
          const baseA=angleTo(e,prediction);
          const a=evading?baseA+(e.evasiveBreakDir||1)*1.35:baseA;
          e.angle=turn(e.angle,a,dt*(evading?5.2:chaser?3:1.5)*slowScale);
          if(evading)e.bank=0.62*(e.evasiveBreakDir||1);
          const move=(evading?16.5:chaser?(d>17?14:d<10?-7:0):(d>42?5:d<30?-4:0))*slowScale;
          let sepX=0,sepZ=0;
          if(chaser){
            const peer=this.enemies.find(o=>o!==e&&!o.dead&&o.type==='chaser'&&dist(o,e)<55);
            if(peer){
              const dx=e.x-peer.x,dz=e.z-peer.z,len=Math.hypot(dx,dz)||1;
              sepX=(dx/len)*4.2*slowScale;sepZ=(dz/len)*4.2*slowScale;
            }
          }
          e.x+=(Math.sin(a)*move+Math.cos(a)*(Math.sin(e.age*.8+e.orbit)*(chaser?2:4)+flankBias)*slowScale+sepX)*dt;
          e.z+=(-Math.cos(a)*move-Math.sin(a)*(Math.sin(e.age*.8+e.orbit)*(chaser?2:4)+flankBias)*slowScale+sepZ)*dt;
          if(e.cd<=0&&chaser&&d<58*aggroScale&&dist(p,this.mission.base)>20){
            this.shoot(e,angleTo(e,{x:p.x+p.vx*.2,z:p.z+p.vz*.2}),{pitch:shotPitch,enemy:true,speed:36,damage:12});
            e.cd=2.8*this.rules.enemyFire;this.emit('enemyFire',{x:e.x,y:e.y,z:e.z});
          }else if(e.cd<=0&&!chaser&&d<72*aggroScale&&!this.sheltered(p)){
            const target={x:clamp(p.x+p.vx*.55,WORLD.minX+10,WORLD.maxX-10),z:clamp(p.z+p.vz*.55,WORLD.minZ+10,WORLD.maxZ-10)};
            if(!this.sheltered(target)&&this.hazards.filter(h=>h.kind==='bomb'&&!h.hit).length<4){
              const delay=this.difficulty==='rookie'?2.6:this.difficulty==='ace'?1.9:2.2;
              this.hazards.push({id:this.nextId++,kind:'bomb',sourceId:e.id,...target,y:p.y,r:9,age:0,delay,life:delay+.55,hit:false,damage:22});
              this.emit('bombWarning',{...target,y:p.y,r:9,remaining:delay,text:'BOMBER RUN · LEAVE THE ORANGE CIRCLE'});
              e.cd=6.8*this.rules.enemyFire;
            }else e.cd=.8;
          }
        }else{e.x+=Math.cos(e.age*.25+e.orbit)*dt*2*slowScale;e.z+=Math.sin(e.age*.25+e.orbit)*dt*2*slowScale;e.angle=turn(e.angle,e.age*.25+e.orbit,dt);}
        e.x=clamp(e.x,WORLD.minX+4,WORLD.maxX-4);e.z=clamp(e.z,WORLD.minZ+4,WORLD.maxZ-4);
      } else if(!e.pass){
        const a=angleTo(e,p); const active=d<60*aggroScale&&(this.time>6||this.stage>0);
        if(active){
          const isInterceptor=e.type==='interceptor';
          const leadTime=isInterceptor?clamp(d/35,0.18,0.85):0;
          const leadPt={x:p.x+(p.vx||0)*leadTime,y:p.y+(p.vy||0)*leadTime*0.5,z:p.z+(p.vz||0)*leadTime};
          const leadAngle=isInterceptor?angleTo(e,leadPt):a;
          const leadPitch=isInterceptor?elevationTo(e,leadPt):shotPitch;
          const evading=isInterceptor&&(e.evasiveBreakUntil??0)>this.time;
          const steerAngle=evading?a+(e.evasiveBreakDir||1)*1.35:leadAngle;
          e.angle=turn(e.angle,steerAngle,dt*(evading?5.2:2.8)*slowScale);
          if(evading)e.bank=0.62*(e.evasiveBreakDir||1);
          const s=(evading?15:isInterceptor?11.5:7)*slowScale;
          const move=evading?s:(d>29?s:d<20?-s*.65:0);
          e.x+=Math.sin(steerAngle)*move*dt+Math.cos(steerAngle)*Math.sin(e.age+e.orbit)*3*slowScale*dt;
          e.z-=Math.cos(steerAngle)*move*dt-Math.sin(steerAngle)*Math.sin(e.age+e.orbit)*3*slowScale*dt;
          if(e.cd<=0&&d<62*aggroScale&&dist(p,this.mission.base)>13){
            this.shoot(e,leadAngle,{pitch:leadPitch,enemy:true,speed:isInterceptor?35:28,damage:14});
            e.cd=(isInterceptor?2.2:3.4)*this.rules.enemyFire;
            this.emit('enemyFire',{x:e.x,y:e.y,z:e.z});
          }
        }else{e.x+=Math.cos(e.age*.25+e.orbit)*dt*2*slowScale;e.z+=Math.sin(e.age*.25+e.orbit)*dt*2*slowScale;e.angle=turn(e.angle,e.age*.25+e.orbit,dt);}
        e.x=clamp(e.x,WORLD.minX+4,WORLD.maxX-4);e.z=clamp(e.z,WORLD.minZ+4,WORLD.maxZ-4);
      }
      if(e.type!=='boss'&&e.type!=='sam'&&e.type!=='flak'&&e.type!=='dropship'){
        if(this.isBlocked(e.x,e.z,e.r,e.y)){
          const {x,z}=e.previousPosition;
          if(!this.isBlocked(x,e.z,e.r,e.y))e.x=x;
          else if(!this.isBlocked(e.x,z,e.r,e.y))e.z=z;
          else {e.x=x;e.z=z;}
        }
        // Environmental Takedown: enemies caught inside active cargo/traffic hazards take heavy collateral damage
        for(const h of this.mapHazards??[]){
          if(h.phase==='active'&&(h.kind==='cargo'||h.kind==='traffic')&&hazardAtAltitude(h,e.y)&&dist(e,h)<(h.r||4.5)+e.r){
            this._addScore(200);
            this.hitEnemy(e,120,{x:h.x,y:e.y,z:h.z});
            if(e.dead)this.emit('chainBlast',{x:e.x,y:e.y,z:e.z,kind:'fuel',text:'HAZARD TAKEDOWN · +200'});
            break;
          }
        }
        if(e.dead)continue;
        if(e.pass){
          resolveInterceptorPass(this,e,this.lives===lives?previousPlayer:this.player,movingPhase);
          if(p2Live&&airDistance(e,p2Live)<4)this.damage(10,{x:e.x,z:e.z},p2Live);
        }else if(e.type!=='shield'&&airDistance(e,p)<4)this.damage(10,{x:e.x,z:e.z},p);
      }
    }
    const canyonLock=this.earlyMissionSlice?.stage===3?(this.earlyMissionSlice.radarLockProgress??0):0;
    this.samLock=Math.max(maxSamLock,canyonLock);
    this.samLockSource=maxSamLock>=canyonLock?samLockSource:(canyonLock>0?{id:'canyon-rim-radar',type:'sam',x:clamp(p.x,WORLD.minX+16,WORLD.maxX-16),y:26,z:WORLD.minZ+10}:null);
    if(this.earlyMissionSlice?.stage===3&&this.earlyMissionSlice.radarLocked){
      this._canyonSamCd=Math.max(0,(this._canyonSamCd??0)-dt);
      if(this._canyonSamCd<=0&&(this.samSuppressedTimer??0)<=0&&(this.radarSuppressedTimer??0)<=0&&(p.flareActive??0)<=0){
        const launcher={type:'sam',x:clamp(p.x+(p.vx||0)*.4,WORLD.minX+16,WORLD.maxX-16),y:26,z:p.z<0?WORLD.maxZ-12:WORLD.minZ+12};
        const mAngle=angleTo(launcher,p),mPitch=elevationTo(launcher,p);
        const missile=this.shoot(launcher,mAngle,{pitch:mPitch,enemy:true,speed:this.difficulty==='ace'?36:33,damage:18,homing:'player'});
        missile.sam=true;missile.life=4.6;
        this._canyonSamCd=4.6*this.rules.enemyFire;
        this.emit('canyonSamFired',{x:launcher.x,y:launcher.y,z:launcher.z,text:'CANYON RIM SAM LAUNCH - DROP BELOW 22 M OR FLARE [X]!'});
      }
    }else{
      this._canyonSamCd=0;
    }
    compactInPlace(this.enemies,e=>!e.dead);
    this.spawnClock-=dt;
    // Reinforcements are bounded and never arrive on top of the player.
    const escortCap=this.riskMod==='hot_skies'?3:2;
    const bossEscortReady=this.missionOverhaul&&this.boss&&this.enemies.filter(e=>!e.dead&&e.type!=='boss'&&e.type!=='pylon').length<escortCap;
    const maxNonBoss=this.riskMod==='hot_skies'?Math.max(5,this.mission.enemies+1):Math.max(4,this.mission.enemies);
    if(this.spawnClock<=0&&((!this.boss&&this.enemies.length<maxNonBoss)||bossEscortReady)&&this.time>12){
      const a=this.random()*Math.PI*2,r=70;
      const x=clamp(p.x+Math.cos(a)*r,WORLD.minX+10,WORLD.maxX-10),z=clamp(p.z+Math.sin(a)*r,WORLD.minZ+10,WORLD.maxZ-10);
      if(dist({x,z},p)>42&&dist({x,z},this.mission.base)>25){
        const role=bossEscortReady?(this.riskMod==='hot_skies'?'interceptor':'chaser'):(this.missionOverhaul&&(this.cargo>=2||this.riskMod==='hot_skies'))?'interceptor':this.reinforcementType();
        const spawned=this.spawnEnemy(x,z,role);
        if(spawned?.type==='interceptor'&&this.missionOverhaul){
          spawned.pass={phase:'patrol',bank:0,direction:0,remaining:0,feedbackUntil:0};
          if(this.riskMod==='hot_skies')spawned.seekerPod=true;
        }
      }
      const pace=bossEscortReady?16:Math.max(5,13-this.stage*1.5);
      this.spawnClock=this.riskMod==='hot_skies'?pace*.72:pace;
    }
  }
  updateShots(dt,previousPlayer=this.player,previousPlayer2=this.player2?._prevPos||this.player2){
    const p=this.player, p2Live=this.coop?.enabled&&this.coop.mode==='dual'&&this.player2&&!this.player2.downed?this.player2:null;
    for(const s of this.shots){
      if(s.dead)continue;
      const step=Math.min(dt,s.life);
      s.life-=dt;
      if(s.rocket&&s.homing){
        const target=this.enemies.find(e=>e.id===s.homing&&!e.dead)
          ?? (this.destructibles??[]).find(d=>d.id===s.homing&&!d.dead);
        if((s.salvoArcTime??0)>0){
          s.salvoArcTime=Math.max(0,s.salvoArcTime-step);
          s.angle+=(s.salvoCurve||0)*step*(s.curveScale??2.2);
          s.pitch+=(s.pitchKick??0.36)*step;
          setShotVelocity(s);
        }else if(target){
          const turnRate=p.jammedByDrone&&target.type!=='jammer'?2.1:(s.turnRate??(s.salvoCurve?7.2:5));
          s.angle=turn(s.angle,angleTo(s,target),step*turnRate);
          s.pitch=turn(s.pitch,elevationTo(s,target),step*turnRate);
          setShotVelocity(s);
        }
      }else if(s.enemy&&s.sam&&s.homing==='player'){
        const samTarget=p2Live&&(p.downed||airDistance(s,p2Live)<airDistance(s,p))?p2Live:p;
        if((samTarget.flareActive??0)>0){s.homing=null;}
        else if(!samTarget.lowCover){
          s.angle=turn(s.angle,angleTo(s,samTarget),step*1.9);
          s.pitch=turn(s.pitch,elevationTo(s,samTarget),step*1.9);
          setShotVelocity(s);
        }
      }
      const start={x:s.x,y:s.y,z:s.z};
      s.x+=s.vx*step;s.y+=s.vy*step;s.z+=s.vz*step;
      let first=worldEntry(start,s,this),victim=null;
      if(s.enemy){
        if(!p.downed){
          const t=sphereEntry(start,s,p,previousPlayer,p.shield>0?5:2.5);
          if(t<first){first=t;victim=p;}
        }
        if(p2Live&&!p2Live.downed){
          const t2=sphereEntry(start,s,p2Live,previousPlayer2||p2Live,p2Live.shield>0?5:2.5);
          if(t2<first){first=t2;victim=p2Live;}
        }
      }else {
        for(const e of this.enemies){
          if(e.dead)continue;
          const t=sphereEntry(start,s,e,e.previousPosition||e,e.r+(s.rocket?1.8:.7));
          if(t<first){first=t;victim=e;}
        }
        for(const d of this.destructibles??[]){
          if(d.dead)continue;
          const t=sphereEntry(start,s,d,d,d.r+(s.rocket?1.6:.7));
          if(t<first){first=t;victim=d;}
        }
        for(const m of this.shots){
          if(!m.enemy||!m.sam||m.dead)continue;
          const t=sphereEntry(start,s,m,m,s.rocket?2.6:1.9);
          if(t<first){first=t;victim=m;}
        }
      }
      if(first!==Infinity){
        s.dead=true;
        s.x=start.x+(s.x-start.x)*first;s.y=start.y+(s.y-start.y)*first;s.z=start.z+(s.z-start.z)*first;
        if(victim&&(victim===p||victim===p2Live)){
          const hitPlayer=victim===p2Live?2:1;
          if(victim.shield<=0&&(victim.evadeTimer??0)<=0)this.damage(s.damage,{x:s.x,z:s.z},victim);
          else if(victim.shield>0)this.emit('shieldHit',{x:s.x,y:s.y,z:s.z,...(this.coop?.enabled?{player:hitPlayer}:{})});
        }else if(victim&&['fuel','capacitor','cryo','radar','barricade','generator'].includes(victim.kind)){
          this.detonateDestructible(victim,s);
        }else if(victim&&victim.enemy&&victim.sam){
          victim.dead=true;this._addScore(75);this.samIntercepts++;
          this.emit('missileIntercept',{x:s.x,y:s.y,z:s.z,points:75,text:'SAM INTERCEPTED · +75'});
        }else if(s.rocket){
          const isCluster=(this.tacticalMod==='cluster'||Boolean(this.loadoutEffects?.thermobaricBlast))&&!s.wingmate;
          const isThermobaric=Boolean(this.loadoutEffects?.thermobaricBlast)&&!s.wingmate;
          const isCryoPerk=this.perks?.has('cryo_rockets')&&!s.wingmate;
          const splashRadius=(this.tacticalMod==='cluster'?18.2:13)*(s.wingmate?1:(this.loadoutEffects?.rocketSplashMult??1));
          let empInterruptBoss=null;
          if (victim && !s.wingmate) {
            interruptBlackoutRing(this, victim);
            if(victim.type==='boss'&&victim.bossTelegraph?.kind==='emp'&&victim.bossTelegraph.phase==='tell'&&!(this.stage===2&&victim.name==='Blackout'&&victim.phase===1)){
              empInterruptBoss=victim;
            }
          }
          for(const e of this.enemies){
            if(e.dead)continue;
            if(e===victim){
              if(isCluster&&e.shieldActive){e.shieldActive=false;e.shieldCharge=0;e.shieldCooldown=e.shieldRecharge;}
              if(isCryoPerk&&e.type!=='boss')e.cryoSlow=Math.max(e.cryoSlow??0,5);
              else if(isThermobaric&&e.type!=='boss')e.cryoSlow=Math.max(e.cryoSlow??0,2.2);
              this.hitEnemy(e,s.damage,s);
            }else if(airDistance(e,s)<splashRadius&&worldEntry(s,e,this)===Infinity){
              if(isCluster&&e.shieldActive){e.shieldActive=false;e.shieldCharge=0;e.shieldCooldown=e.shieldRecharge;}
              if(isCryoPerk&&e.type!=='boss')e.cryoSlow=Math.max(e.cryoSlow??0,5);
              else if(isThermobaric&&e.type!=='boss')e.cryoSlow=Math.max(e.cryoSlow??0,2.2);
              this.hitEnemy(e,s.damage*(this.tacticalMod==='cluster'?.72:.65),s);
            }
          }
          if(isThermobaric){
            this.emit('thermobaricBlast',{x:s.x,y:s.y,z:s.z,radius:splashRadius});
          }
          if(empInterruptBoss&&!empInterruptBoss.dead){
            openBossCoreWindow(empInterruptBoss,this,2.5,'PULSE INTERRUPTED');
            empInterruptBoss.abilityCd=5.8*this.rules.enemyFire;
          }
          for(const d of this.destructibles??[]){if(!d.dead&&airDistance(d,s)<11)this.detonateDestructible(d,s);}
          this.emit('explosion',{x:s.x,y:s.y,z:s.z,big:false});
        }else if(victim)this.hitEnemy(victim,s.damage,s);
      }
      if(s.life<=0)s.dead=true;
    }
    compactInPlace(this.shots,s=>!s.dead);
    for(const h of this.hazards){
      h.age+=dt;
      if(h.age>=h.delay&&!h.hit){
        h.hit=true;
        if(!p.downed&&airDistance(p,h)<h.r&&(p.evadeTimer??0)<=0&&(h.kind!=='bomb'||!this.sheltered(p)))this.damage(h.damage??28,{x:h.x,z:h.z,hazard:true},p);
        if(p2Live&&airDistance(p2Live,h)<h.r&&(p2Live.evadeTimer??0)<=0&&(h.kind!=='bomb'||!this.sheltered(p2Live)))this.damage(h.damage??28,{x:h.x,z:h.z,hazard:true},p2Live);
        this.emit('explosion',{x:h.x,y:h.y,z:h.z,big:false,kind:h.kind});
      }
    }
    compactInPlace(this.hazards,h=>h.age<h.life);
  }
  detonateDestructible(canister,source=null){
    if(!canister||canister.dead)return;
    canister.dead=true;
    if(source?.twinSalvoToken&&!source.twinSalvoToken.rewarded){
      source.twinSalvoToken.rewarded=true;
      const bonus=this._addScore(source.twinSalvoToken.bonus||500);
      this.emit('salvoFire',{x:canister.x,y:canister.y,z:canister.z,twin:true,impact:true,points:bonus});
    }
    const isEmp=canister.kind==='capacitor',isCryo=canister.kind==='cryo',isRadar=canister.kind==='radar',isBarricade=canister.kind==='barricade',isGenerator=canister.kind==='generator';
    if(isGenerator){
      const pts=this._addScore(200);
      for(const l of this.searchlights??[]){
        l.rangeBoost=Math.max(0.25,(l.rangeBoost??1)-0.22);
      }
      this.emit('generatorDestroyed',{x:canister.x,y:canister.y,z:canister.z,points:pts,text:`PERIMETER GENERATOR DOWN · SPOTLIGHTS WEAKENED (+${pts})`});
      if(this.blackoutGenerators?.length&&this.blackoutGenerators.every(g=>g.dead)&&!this.blackoutGridCleared){
        this.blackoutGridCleared=true;
        const bonus=this._addScore(300);
        for(const l of this.searchlights??[]){l.powered=false;l.alert=false;}
        if(this.boss&&!this.boss.dead)openBossCoreWindow(this.boss,this,3.0,'BLACKOUT RING SHATTERED');
        this.emit('blackoutGridCleared',{x:canister.x,y:canister.y,z:canister.z,bonus,text:`BLACKOUT GENERATOR RING CLEARED · +${bonus} BONUS!`});
      }
    }else if(isRadar){
      this._addScore(250);
      this.radarSuppressedTimer=28;
      if(this.tacticalLinks?.radarDisablesSam!==false){
        this.samSuppressedTimer=Math.max(this.samSuppressedTimer||0,this.tacticalLinks?.samSuppressSeconds??45);
      }
      this.samLock=0;this.samLockSource=null;this.radarJammed=0;
      for(const l of this.searchlights??[])l.alert=false;
      for(const e of this.enemies){
        if(!e.dead&&e.type==='sam'){
          e.lockProgress=0;e.lockAlerted=false;e.cd=Math.max(e.cd??0,3.5);
        }
      }
      this.emit('radarDestroyed',{x:canister.x,y:canister.y,z:canister.z,duration:28,samDuration:this.samSuppressedTimer});
    }else if(isBarricade){
      this._addScore(200);
      this.barricadeCleared=true;
      for(const r of this.rescues)r.escortStalledUntil=0;
      this.emit('barricadeCleared',{x:canister.x,y:canister.y,z:canister.z,text:'ROUTE BARRICADE CLEARED - PASSAGE OPEN'});
    }else{
      this._addScore(150);
    }
    if(isEmp){
      if(!this.capacitorWeakenedBoss){
        this.capacitorWeakenedBoss=true;
        const ratio=this.tacticalLinks?.pylonWeakenRatio??0.35;
        for(const e of this.enemies){
          if(e.dead)continue;
          if(e.type==='pylon'&&!e._capWeakened){
            e._capWeakened=true;
            e.hp=Math.max(1,Math.round(e.hp*(1-ratio)));
          }
          if(e.type==='boss'&&e.hardpoints?.length){
            for(const part of e.hardpoints){
              if(!part.broken&&!part.dead&&!part._capWeakened){
                part._capWeakened=true;
                part.hp=Math.max(1,Math.round(part.hp*(1-ratio)));
              }
            }
          }
        }
      }
      onAfterlightCapacitorDestroyed(this,canister);
    }
    onEarlyMissionSubsystemDestroyed(this,canister);
    onLateMissionSubsystemDestroyed(this,canister);
    const isFuel=canister.kind==='fuel';
    const radius=isEmp||isCryo||(this.missionOverhaul&&isFuel)?22:16,blastDamage=isEmp?80:isCryo?70:(this.missionOverhaul&&isFuel)?110:95;
    let fuelPursuerKills=0;
    for(const e of this.enemies){
      if(e.dead)continue;
      const d=airDistance(e,canister);
      if(!Number.isFinite(d))continue;
      if(isEmp&&e.type==='sam'&&d<46){
        e.lockProgress=0;e.lockAlerted=false;e.cd=Math.max(e.cd??0,4.5);
      }
      if(isEmp&&e.type==='boss'&&d<46){
        if(e.encounter&&(e.encounter.phase==='idle'||e.encounter.phase==='recovery')){
          e.encounter.phase='vulnerable';
          e.encounter.coreOpen=true;
          e.encounter.timer=Math.max(e.encounter.timer??0,3.2);
        }
        this.hitEnemy(e,45,{x:canister.x,y:canister.y,z:canister.z});
        this.emit('bossTell',{bossName:this.bossName,text:'EMP SHOCK · BOSS STAGGERED'});
      }
      if(d>=radius)continue;
      if(isEmp&&e.shieldActive){
        e.shieldActive=false;e.shieldCharge=0;e.shieldCooldown=e.shieldRecharge;e.shieldFlash=.35;
        this.emit('shieldBlock',{x:e.x,z:e.z,y:e.y,shieldId:e.id,enemyId:e.id,blocked:0,broken:true});
      }
      if(isCryo&&e.type!=='boss')e.cryoSlow=5.5;
      const wasPursuer=['chaser','interceptor','drone'].includes(e.type);
      this.hitEnemy(e,isEmp&&e.type==='shield'?105:blastDamage,{x:canister.x,y:canister.y,z:canister.z});
      if(isFuel&&wasPursuer&&e.dead)fuelPursuerKills++;
    }
    if(fuelPursuerKills>0)this._addScore(200);
    if(isCryo||isFuel){
      const suppressRadius=isCryo?34:28;
      for(const h of this.mapHazards??[]){
        if(h.kind==='fire'&&dist(h,canister)<suppressRadius)h._safeUntil=Math.max(h._safeUntil??0,this.time+(isCryo?7.0:2.2));
      }
    }
    for(const other of this.destructibles??[]){
      if(!other.dead&&airDistance(other,canister)<16)this.detonateDestructible(other,source);
    }
    advanceRadioOrder(this,'detonate_site');
    addAlert(this,14,'destructible');
    clearExpiredZoneLocks(this);
    const text=isRadar?'RADAR TOWER DESTROYED · SAM SUPPRESSED · +250':isBarricade?'BARRICADE BREACHED +200':isEmp?'EMP BLAST +150':isCryo?'CRYO BLAST +150':fuelPursuerKills>0?`FUEL CHAIN-KILL ×${fuelPursuerKills} · +200`:'CHAIN BLAST +150';
    this.emit('chainBlast',{x:canister.x,y:canister.y,z:canister.z,kind:canister.kind,fuelPursuerKills,text});
    this.emit('explosion',{x:canister.x,y:canister.y,z:canister.z,big:true});
  }
  triggerBossSignature(e,angleToPlayer,shotPitch,p){
    const name=e.name||this.bossName;
    let kind='storm';
    if(name==='Blackout'||name==='Whiteout'||name==='Borealis'){
      const bolts=name==='Borealis'?10:8;
      for(let i=0;i<bolts;i++){
        const a=angleToPlayer+i*Math.PI*2/bolts;
        this.shoot(e,a,{pitch:shotPitch*.6,enemy:true,speed:name==='Borealis'?34:29,damage:16});
      }
      if(name==='Blackout'){
        kind='emp';
        this.radarJammed=3.2;
        this.emit('radarJam',{x:e.x,y:e.y,z:e.z,duration:3.2,text:'RADAR JAMMED · FLARE [X] OR BREAK EMITTER'});
      }else{
        kind='cryo';
        if(airDistance(e,p)<46&&p.shield<=0&&(p.evadeTimer??0)<=0)p.energy=Math.max(0,p.energy-18);
      }
    }else if(name==='Ridgekeeper'||name==='Firebrand'){
      kind='fire';
      for(const offset of [[-12,0],[12,0]]){
        const hx=clamp(p.x+p.vx*.3+offset[0],WORLD.minX+10,WORLD.maxX-10);
        const hz=clamp(p.z+p.vz*.3+offset[1],WORLD.minZ+10,WORLD.maxZ-10);
        if(!this.sheltered({x:hx,z:hz,y:p.y})){
          this.hazards.push({id:this.nextId++,kind:'boss',x:hx,z:hz,y:p.y,r:9.5,age:0,delay:1.85,life:2.3,hit:false,damage:24});
        }
      }
    }else{
      for(let i=-2;i<=2;i++)this.shoot(e,angleToPlayer+i*.19,{pitch:shotPitch,enemy:true,speed:38,damage:15});
    }
    this.emit('bossSignature',{bossName:name,kind,x:e.x,y:e.y,z:e.z});
    this.emit('enemyFire');
  }
  awardContract(reward){
    if(!reward)return;
    const pts=this._addScore(reward);
    this.emit('contractComplete',{reward:pts,text:`Contract complete · +${pts}`});
  }
  recordShelterCleared(r,perfectMoving=false){
    if(!r)return;
    this.awardContract(scoreContractPickup(this.contract,perfectMoving,r.index));
    onRescueCompletedOverhaul(this,r);
    onRescueExpansion(this,r);
  }
  recordCoopOffload(count,deliveredSites=[],{zoneKind='home',clean=true}={}){
    if(count<=0)return {offloaded:0,chainMultiplier:this.chainMultiplier||1,bonusPoints:0};
    this.syncSarState();
    const res=offloadAtExtractionZone(this.sarState,zoneKind,{clean,count});
    if(this.cargo-count<=0)this.tookDamageWithCargo=false;
    onCleanOffloadExpansion(this,count);
    for(const r of deliveredSites){
      if(r)this.awardContract(scoreContractDelivery(this.contract,r.index));
    }
    return res;
  }
  deliverCargo(){
    const count=getSeatCargoCounts(this).p1;
    if(this.state!=='playing'||count<=0||!this.inBaseServiceZone)return;
    if(this.aircraft==='airplane'?this.baseVisit:this.baseProgress<1||Math.hypot(this.player.vx,this.player.vz)>=8)return;
    const squadBonus=count>=2?(count-1)*150:0;
    this.syncSarState();
    const zoneKind=this.activeServiceZoneKind();
    const chainBefore=this.chainMultiplier||1;
    const clean=!this.tookDamageWithCargo;
    offloadAtExtractionZone(this.sarState,zoneKind,{clean,count});
    this.cargo=Math.max(0,this.cargo-count);this.baseProgress=0;
    if(this.cargo===0)this.tookDamageWithCargo=false;
    this.delivered+=count;
    this._addScore(Math.round((count*500+squadBonus)*chainBefore));
    onCleanOffloadExpansion(this,count);
    if(count>=2||this.missionOverhaul){
      const repairBase=this.missionOverhaul?Math.min(34,count*12):Math.min(25,count*8);
      const repair=Math.round(repairBase*(1+(this.loadoutEffects?.extractionRepairBonus??0)));
      this.player.hp=Math.min(this.player.maxHp,this.player.hp+repair);
      if(this.missionOverhaul||count>=2)this.player.rockets=Math.min(this.maxRockets,this.player.rockets+(count>=2&&this.missionOverhaul?2:1));
    }
    for(const r of this.rescues){
      if((r.p1Aboard||0)>0)r.p1Aboard=0;
      if(r.status!=='aboard'||(r.p2Aboard||0)>0)continue;
      r.status='safe';
      r.visibleSurvivors=0;
      this.awardContract(scoreContractDelivery(this.contract,r.index));
    }
    this.emit('delivery',{count,squadBonus,zoneKind,chainMultiplier:this.chainMultiplier,clean,text:count>=2?`SQUAD EXTRACTION ×${count} · +${squadBonus} BONUS`:`${count} ${count===1?'PERSON':'PEOPLE'} HOME SAFE.`});
    this.emit('rescueCelebration',{count,zoneKind,clean,x:this.player.x,y:this.player.y,z:this.player.z,text:count>=2?`CREW SAFE ON DECK (+${count})`:undefined});
    if(clean&&count>=2&&this.relay?.pilot){
      const sibCall=PILOTS[this.relay.pilot]?.callsign||'WINGMATE';
      const playerName=PILOTS[this.pilot]?.name||'Lead';
      this.emit('siblingCallout',{speaker:this.relay.pilot,callsign:sibCall,channel:'banter',text:`${sibCall}: Clean deck offload, ${playerName} - pads clear for next run!`});
    }
    if(this.hotExtractionActive&&this.cargo===0&&this.rescuedCount===this.totalRescues&&(!this.mission.boss||this.bossDefeated)){
      if(!this.hotExtractionBonusAwarded&&this.hotExtractionTimer>0){
        this.hotExtractionBonusAwarded=true;
        const bonus=1000+Math.round(this.hotExtractionTimer*15);
        this._addScore(bonus);
        this.emit('hotExfilComplete',{bonus,text:`HOT EXTRACTION COMPLETE · +${bonus}`});
      }
      this.hotExtractionActive=false;
      this.completeMission(true);
    }else if(!this.hotExtractionActive&&this.cargo===0&&this.rescuedCount===this.totalRescues&&(!this.mission.boss||this.bossDefeated)){
      this.completeMission(true);
    }
  }
  startHotExtraction(){
    if(this.hotExtractionActive||this.endless||!this.hotExtractionEnabled)return false;
    this.hotExtractionActive=true;
    this.hotExtractionTimer=50;
    if(this.missionOverhaul){
      spawnSeekerPod(this,'hotExfil');
    }else{
      const p=this.player,base=this.mission.base;
      for(let i=0;i<2;i++){
        const a=angleTo(base,p)+(i===0?.65:-.65);
        const sx=clamp(p.x+Math.sin(a)*58,WORLD.minX+12,WORLD.maxX-12);
        const sz=clamp(p.z-Math.cos(a)*58,WORLD.minZ+12,WORLD.maxZ-12);
        if(dist({x:sx,z:sz},p)>26)this.spawnEnemy(sx,sz,i===0?'interceptor':'chaser');
      }
    }
    this.emit('hotExfil',{timer:this.hotExtractionTimer,text:'ALL ABOARD! RETURN TO HOME BASE UNDER FIRE!'});
    return true;
  }
  advanceEndlessWave(){
    this.wave++;
    const bonus=600+this.wave*150;
    this._addScore(this.cargo*500+bonus);
    this.delivered+=this.cargo;this.cargo=0;if(this.player2)this.player2.cargo=0;this.baseProgress=0;this.bossWarning=0;this.bossDefeated=false;this.bossSpawned=false;
    const p=this.player;
    p.hp=Math.min(p.maxHp,p.hp+35);p.rockets=Math.min(this.maxRockets,p.rockets+3);p.invulnerable=Math.max(p.invulnerable,2.2);
    for(const r of this.rescues){r.status='waiting';r.p1Aboard=0;r.p2Aboard=0;r.progress=0;r.boardingProgress=0;r.remainingEvacuees=r.evacuees??1;r.visibleSurvivors=r.remainingEvacuees;r._shelterBonusAwarded=false;r.attemptDamage=null;r._tickAt=-Infinity;}
    this.sarState=createSarMissionState(this.missionDef||this.mission,{aircraft:this.aircraft,cabinCapacity:this.cabinCapacity,upgrades:this.upgrades,tacticalMod:this.tacticalMod,instantBoarding:this.difficulty==='rookie'});
    this.sarState.cabinCapacity=this.cabinCapacity;
    this.destructibles=this.spawnDestructibles();
    this.radarSuppressedTimer=0;
    this.samSuppressedTimer=0;
    const difficultyRules=DIFFICULTIES[this.difficulty];
    const waveMult=1+(this.wave-1)*.12;
    const mutatorHpScale=this.mutator==='glass_cannon'?.65:1;
    this.rules={...difficultyRules,enemyHealth:difficultyRules.enemyHealth*(1+this.stage*.12)*waveMult*mutatorHpScale,
      damage:difficultyRules.damage*(1+this.stage*.1)*(1+(this.wave-1)*.06),
      enemyFire:difficultyRules.enemyFire/((1+this.stage*.1)*(1+(this.wave-1)*.08))};
    const activeCount=this.enemies.filter(e=>!e.dead).length;
    const needed=Math.max(0,Math.min(10,this.mission.enemies+Math.min(4,this.wave-1))-activeCount);
    for(let i=0;i<needed;i++){
      const a=(i/Math.max(1,needed))*Math.PI*2+this.wave*.7,rad=64;
      const x=clamp(p.x+Math.cos(a)*rad,WORLD.minX+12,WORLD.maxX-12),z=clamp(p.z+Math.sin(a)*rad,WORLD.minZ+12,WORLD.maxZ-12);
      if(dist({x,z},p)>30)this.spawnEnemy(x,z,this.reinforcementType());
    }
    this.emit('endlessWave',{wave:this.wave,bonus,text:`NIGHT-SHIFT WAVE ${this.wave} · +${bonus} CLEAR BONUS`});
    if(this.wave>=3&&this.wave%2===1){
      const unowned=ENDLESS_PERKS.filter(pk=>!this.perks.has(pk.id));
      const pool=[...unowned];
      if(pool.length<3)for(const pk of ENDLESS_PERKS)if(!pool.includes(pk))pool.push(pk);
      for(let i=pool.length-1;i>0;i--){const j=Math.floor(this.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
      const options=pool.slice(0,3);
      this.pendingDraft={wave:this.wave,options};
      this.emit('endlessDraft',{wave:this.wave,options});
    }
  }
  completeMission(forceExfil=false){
    if(this.state!=='playing'||this.totalRescues===0||this.rescuedCount<this.totalRescues||(this.mission.boss&&!this.bossDefeated))return;
    if(this.endless){this.advanceEndlessWave();return;}
    if(!forceExfil&&this.hotExtractionActive&&this.cargo>0)return;
    const p2Carry=this.coop?.enabled&&this.coop.mode==='dual'?(this.player2?.cargo||0):0;
    const p1Away=(this.cargo-p2Carry)>0&&dist(this.player,this.mission.base)>=this.baseRadius;
    const p2Away=p2Carry>0&&this.player2&&dist(this.player2,this.mission.base)>=this.baseRadius;
    if(!forceExfil&&this.hotExtractionEnabled&&this.cargo>0&&!this.hotExtractionActive&&(p1Away||p2Away)){
      this.startHotExtraction();return;
    }
    // Defeat the map's boss, then the final pickup completes the objective
    // wherever the aircraft is when hotExtraction is off, or at base after hot exfil.
    this.hotExtractionActive=false;
    for(const truck of this.convoyVehicles??[]){
      if(truck.intact&&!truck.salvageAwarded){
        truck.salvageAwarded=true;
        this._addScore(250);
      }
    }
    if(this.missionOverhaul&&this.damageTaken===0&&!this.zeroCasualtyBonus){
      this.zeroCasualtyBonus=this._addScore(500);
    }
    this._addScore(this.cargo*500);this.cargo=0;if(this.player2)this.player2.cargo=0;this.delivered=this.totalRescues;this.baseProgress=0;this.bossWarning=0;this.activeWarning=null;
    for(const r of this.rescues){r.status='safe';r.p1Aboard=0;r.p2Aboard=0;r.visibleSurvivors=0;}
    const final=this.stage===MISSIONS.length-1;
    finishContract(this.contract);
    this.state=final?'victory':'complete';
    this._addScore(Math.max(0,Math.floor(220-this.time))*8+this.lives*250);
    this.emit('complete',{final,stats:this.stats});
  }
  updateRescues(dt,previousPosition=null){
    if(this.state!=='playing')return;
    this.prepareBossEncounter();
    const p=this.player,plane=this.aircraft==='airplane';
    if(!this.finalRescueLocked&&flyApproachGate(this.contract,p)){
      const next=nextApproachGate(this.contract);
      this.emit('approachGate',{gate:this.contract.progress,text:next
        ? `First gate cleared · ${next.label} at ${next.y} m`
        : `Approach complete · ${plane?'skyhook':'winch'} Rescue ${this.contract.number}`});
    }
    if(this.contract.type==='signal-sweep'&&recordSignalPass(this.contract,p,this.rescues[this.contract.siteIndex])){
      this.emit('signalAcquired',{text:`Signal acquired · descend to Rescue ${this.contract.number}`});
    }
    this.syncSarState();
    let boardedThisTickSite=-1;
    for(const r of this.rescues){
      if(r.status!=='waiting')continue;
      r._skyhookCooldown=Math.max(0,(r._skyhookCooldown??0)-dt);
      // Recheck after each pickup so overlapping/swept targets cannot bypass the gate.
      if(this.isRescueLocked(r)){r.progress=0;r.boardingProgress=0;r.attemptDamage=null;continue;}
      const speedCap=(r.progress>.12?9.5:8)+(this.pilotTraits?.hoverGraceBonus??0);
      const relativeSpeed=Math.hypot(p.vx-r.vx,p.vz-r.vz),slow=relativeSpeed<speedCap&&Math.abs(p.vy-(r.vy??0))<3.2;
      // A swept pass catches a fast aircraft without treating a respawn across
      // the map as a flight through every intervening rescue beacon.
      const inside=dist(p,r)<this.rescueRadius&&this.inRescueAltitudeRange(r);
      const crossed=plane&&!inside&&previousPosition&&dist(previousPosition,p)<12&&
        crossesRescueWindow(previousPosition,p,r,this.rescueAltitudeRange(r),this.rescueRadius);
      if((inside||crossed)&&(plane||slow)){
        const freeSeats=Math.max(0,this.cabinCapacity-this.cargo);
        const bossAlive=!!this.mission.boss&&!this.bossDefeated;
        const bossHeadroom=bossAlive?Math.max(0,(this.totalRescues-1)-this.rescuedCount):Infinity;
        const maxBoardAllowed=Math.min(freeSeats,bossHeadroom);
        if(freeSeats<=0||this.cabinFull){
          r.progress=0;r.boardingProgress=0;r.attemptDamage=null;
          if(this.time-(this._cabinFullWarnAt??-Infinity)>=3.5){
            this._cabinFullWarnAt=this.time;
            this.emit('cabinFull',{x:r.x,y:r.y,z:r.z,text:'CABIN FULL · RETURN TO BLUE H TO OFFLOAD'});
          }
          continue;
        }
        if(maxBoardAllowed<=0){
          r.progress=0;r.boardingProgress=0;r.attemptDamage=null;
          continue;
        }
        if(plane&&r._skyhookCooldown>0)continue;
        if(r.progress<=0){r.attemptDamage=this.damageTaken;r._peakSway=p.cableSway||0;}
        else r._peakSway=Math.max(r._peakSway||0,p.cableSway||0);
        const pathfinderBoost=this.wingmateDoctrine==='pathfinder'&&this.relay?.pose&&['guide','mark'].includes(this.relay.phase)&&dist(this.relay.pose,r)<36?1.15:1;
        const strainPenalty=this.missionOverhaul&&(p.winchStrain??0)>0?.84:1;
        const swayFactor=this.missionOverhaul&&!plane&&(p.cableSway??0)>0.42?0.9:1;
        const boostBonus=((p.winchBoost??0)>0?1.45:1)*(this.loadoutEffects?.winchSpeedMult??(this.tacticalMod==='heavy_winch'?1.35:1))*(this.pilotTraits?.winchSpeedMult??1)*(this.perks?.has('overclock_winch')?1.45:1)*pathfinderBoost*strainPenalty*swayFactor;

        let stepRes=null;
        const totalEvac=Math.max(1,Math.floor(r.evacuees??1));
        if(!plane&&this.difficulty!=='rookie'){
          const s=this.sarState?.shelters?.[r.index];
          if(r.progress>0.99&&(r.boardingProgress??0)===0){
            r.boardingProgress=r.progress;
            if(s)s.boardingProgress=r.progress;
          }
          const prevCap=this.sarState.cabinCapacity;
          if(bossHeadroom<freeSeats)this.sarState.cabinCapacity=this.sarState.onboard+maxBoardAllowed;
          stepRes=stepShelterBoarding(this.sarState,r,dt,{speedBonus:boostBonus});
          this.sarState.cabinCapacity=prevCap;
          const doneHere=totalEvac-Math.max(0,r.remainingEvacuees??0);
          r.progress=stepRes.shelterCleared?1:clamp((doneHere+(r.boardingProgress||0))/totalEvac,0,0.999);
        }else if(!plane){
          r.progress=Math.min(1,r.progress+(dt/1.8)*boostBonus);
          if(r.progress<1&&(this.time-(r._tickAt??-Infinity))>=.42){
            r._tickAt=this.time;
            this.emit('winchTick',{x:r.x,y:r.y,z:r.z,progress:r.progress});
          }
          if(r.progress>=1){
            const prevCap=this.sarState.cabinCapacity;
            if(bossHeadroom<freeSeats)this.sarState.cabinCapacity=this.sarState.onboard+maxBoardAllowed;
            stepRes=stepShelterBoarding(this.sarState,r,dt,{instant:true});
            this.sarState.cabinCapacity=prevCap;
            if(!stepRes.shelterCleared)r.progress=0;
          }
        }else{
          const prevCap=this.sarState.cabinCapacity;
          const fastSkyhook=this.missionOverhaul&&Math.hypot(p.vx,p.vz)>=24;
          const capLimit=this.difficulty==='rookie'?maxBoardAllowed:Math.min(fastSkyhook?2:1,maxBoardAllowed);
          if(capLimit<freeSeats)this.sarState.cabinCapacity=this.sarState.onboard+capLimit;
          stepRes=stepShelterBoarding(this.sarState,r,dt,{instant:true});
          this.sarState.cabinCapacity=prevCap;
          if(this.difficulty!=='rookie'&&!stepRes.shelterCleared)r._skyhookCooldown=0.35;
          r.progress=stepRes.shelterCleared?1:0;
        }

        if(!plane&&!stepRes?.boardedNow&&r.progress<1&&(this.time-(r._tickAt??-Infinity))>=.42&&this.difficulty!=='rookie'){
          r._tickAt=this.time;
          this.emit('winchTick',{x:r.x,y:r.y,z:r.z,progress:r.progress});
        }

        if(stepRes?.boardedNow>0){
          const prevBoardedAt=this._lastBoardedAt;
          const prevBoardedSite=this._lastBoardedSiteIndex;
          boardedThisTickSite=r.index;
          this._lastBoardedAt=this.time;
          this._lastBoardedSiteIndex=r.index;
          const rvx=p.vx-r.vx,rvz=p.vz-r.vz,relative2=rvx*rvx+rvz*rvz;
          const closestTime=relative2?clamp(-((p.x-r.x)*rvx+(p.z-r.z)*rvz)/relative2,0,.8):0;
          let passDistance=Math.hypot(p.x-r.x+rvx*closestTime,p.z-r.z+rvz*closestTime);
          if(previousPosition&&dist(previousPosition,p)<12)passDistance=Math.min(passDistance,segmentDistance(0,0,previousPosition.x-(r.previousX??r.x),previousPosition.z-(r.previousZ??r.z),p.x-r.x,p.z-r.z));
          const firstBoardHere=!r._shelterBonusAwarded;
          r._shelterBonusAwarded=true;
          if(firstBoardHere&&this.missionOverhaul){
            if(this.time-prevBoardedAt<=18&&prevBoardedSite>=0&&prevBoardedSite!==r.index){
              this.speedChainCount=(this.speedChainCount||0)+1;
              const chainPts=this._addScore(150*this.speedChainCount);
              this.speedChainBonus=(this.speedChainBonus||0)+chainPts;
              this.emit('speedChain',{streak:this.speedChainCount,points:chainPts});
            }else{
              this.speedChainCount=0;
            }
          }
          const perfect=firstBoardHere&&!!r.platform&&(plane?passDistance<=3.2&&this.time-this.lastDamageTime>=1.5:
            dist(p,r)<=2.8&&relativeSpeed<2.2&&this.damageTaken===r.attemptDamage);
          const steadyHoist=firstBoardHere&&!plane&&(r._peakSway||0)>=0.06&&(p.cableSway||0)<=0.16&&this.damageTaken===r.attemptDamage;
          const hotZone=firstBoardHere&&!!(this.boss||(this.samLock??0)>.25||(p.spotted??0)>0||this.activeWarning?.phase==='active'||(this.time>0&&this.enemies.some(e=>!e.dead&&airDistance(e,p)<28)));
          const urgent=firstBoardHere&&r.urgentUntil>0&&this.time<=r.urgentUntil;
          r.status=stepRes.shelterCleared?'aboard':'waiting';
          r.visibleSurvivors=r.status==='waiting'?Math.max(0,r.remainingEvacuees??0):0;
          r.p1Aboard=(r.p1Aboard||0)+stepRes.boardedNow;
          this.cargo+=stepRes.boardedNow;
          if(this.cabinFull&&this.loadoutEffects?.bulkheadCabinGuard){
            p.shield=Math.max(p.shield,1.8);
            this.emit('bulkheadGuard',{x:p.x,y:p.y,z:p.z});
          }
          this._addScore(stepRes.boardedNow*700);this.totalRescued+=stepRes.boardedNow;
          if(this.coopStats)this.coopStats.p1.rescues+=stepRes.boardedNow;
          if(perfect){this._addScore(250);this.perfectRescues++;this.missionPerfectRescues++;}
          if(steadyHoist){this._addScore(100);}
          if(hotZone){this._addScore(150);this.hotZoneRescues++;}
          if(urgent){this._addScore(300);p.energy=100;if(this.missionOverhaul)p.rockets=Math.min(this.maxRockets,p.rockets+1);}
          if(this.perks?.has('overclock_winch'))this._addScore(250*stepRes.boardedNow);
          if(plane){
            p.energy=Math.min(100,p.energy+18*stepRes.boardedNow);
            p.skyhookActiveUntil=this.time+1.1;
            p.skyhookSiteIndex=r.index;
            this.emit('skyhookSnatch',{x:r.x,y:r.y,z:r.z,siteIndex:r.index,boarded:stepRes.boardedNow,speed:Math.hypot(p.vx,p.vz)});
          }
          this.cleanPickupStreak=(this.lastDamageTime<0||this.time-this.lastDamageTime>12)?((this.cleanPickupStreak||0)+1):1;
          const earnedHeal=perfect||steadyHoist||this.cleanPickupStreak>=2;
          const pickupHeal=this.missionOverhaul?(earnedHeal?8:0):15;
          p.hp=Math.min(p.maxHp,p.hp+pickupHeal);p.invulnerable=Math.max(p.invulnerable,this.missionOverhaul&&!earnedHeal?.55:1.2);
          const willHotExfil=this.rescuedCount===this.totalRescues&&!this.endless&&this.hotExtractionEnabled&&dist(p,this.mission.base)>=this.baseRadius;
          const tags=`${urgent?'URGENT +300 · ':''}${perfect?'PERFECT +250 · ':''}${steadyHoist?'STEADY HOIST +100 · ':''}${hotZone?'HOT-ZONE +150 · ':''}`;
          this.emit('rescue',{x:r.x,z:r.z,y:r.y,siteIndex:r.index,boarded:stepRes.boardedNow,shelterCleared:stepRes.shelterCleared,remainingEvacuees:r.remainingEvacuees,perfect,steadyHoist,hotZone,urgent,healed:pickupHeal>0,platform:r.platform?.type,text:this.rescuedCount===this.totalRescues&&!this.endless?
            (willHotExfil?`ALL ${this.totalRescues} ABOARD! DASH TO HOME BASE!`:`ALL ${this.totalRescues} RESCUED. Mission complete.`):`${tags}${this.rescuedCount} OF ${this.totalRescues} RESCUED. ${this.cabinFull?'Cabin full - offload at extraction zone.':'Next beacon marked.'}`});
          if(stepRes.cabinFullNow&&!stepRes.shelterCleared){
            this._cabinFullWarnAt=this.time;
            this.emit('cabinFull',{x:r.x,y:r.y,z:r.z,remainingEvacuees:r.remainingEvacuees,text:'CABIN FULL - RETURN TO EXTRACTION ZONE TO OFFLOAD'});
          }
          if(stepRes.shelterCleared){
            this.recordShelterCleared(r,perfect&&(r.vx!==0||r.vz!==0));
          }
          if(this.rescuedCount===this.totalRescues){this.completeMission();return;}
          this.prepareBossEncounter();
        }
      }else if(!(this.coop?.enabled&&this.coop.mode==='dual'&&this.player2&&!this.player2.downed&&dist(this.player2,r)<=10.5)){
        const totalEvac=Math.max(1,Math.floor(r.evacuees??1));
        const minDoneRatio=(totalEvac-Math.max(0,r.remainingEvacuees??totalEvac))/totalEvac;
        r.progress=Math.max(minDoneRatio,r.progress-dt*.28);
        r.boardingProgress=Math.max(0,(r.boardingProgress??0)-dt*.45);
        if(this.sarState?.shelters?.[r.index])this.sarState.shelters[r.index].boardingProgress=r.boardingProgress;
        if(!r.progress){r.attemptDamage=null;r._tickAt=-Infinity;r._peakSway=0;}
      }
    }
    const bs=this.bonusSpotter;
    if(bs&&bs.status==='waiting'){
      if(this.time>bs.urgentUntil){
        bs.status='missed';
      }else{
        const bInside=dist(p,bs)<this.rescueRadius&&this.inRescueAltitudeRange(bs);
        const bCrossed=plane&&!bInside&&previousPosition&&dist(previousPosition,p)<12&&
          crossesRescueWindow(previousPosition,p,bs,this.rescueAltitudeRange(bs),this.rescueRadius);
        const bRelSpeed=Math.hypot(p.vx,p.vz);
        if((bInside||bCrossed)&&(plane||bRelSpeed<9.5)){
          bs.progress=plane?1:Math.min(1,(bs.progress||0)+dt/1.5);
          if(bs.progress>=1){
            bs.status='safe';
            onRescueExpansion(this,bs);
            advanceRadioOrder(this,'bonus_spotter');
          }
        }else{
          bs.progress=Math.max(0,(bs.progress||0)-dt*.25);
        }
      }
    }
    for(const r of this.rescues){
      if(this.isRescueLocked(r)){r.progress=0;r.boardingProgress=0;r.attemptDamage=null;}
      r.visibleSurvivors=r.status==='waiting'?Math.max(0,r.remainingEvacuees??r.evacuees??1):0;
    }
    const activeHoistSite=!plane?this.rescues.find(r=>r.status==='waiting'&&((r.boardingProgress??0)>0||(r.progress??0)>0)):null;
    if(activeHoistSite){
      const frac=clamp((activeHoistSite.boardingProgress??0)>0?activeHoistSite.boardingProgress:activeHoistSite.progress,0,1);
      const bx=activeHoistSite.x+(p.x-activeHoistSite.x)*frac*0.35;
      const bz=activeHoistSite.z+(p.z-activeHoistSite.z)*frac*0.35;
      const topY=p.y-0.6;
      const startY=(activeHoistSite.y??1.5)+0.8;
      const endY=Math.max(startY+0.4,p.y-1.0);
      const by=startY+(endY-startY)*frac;
      this.hoistState={
        active:true,
        siteIndex:activeHoistSite.index,
        progress:frac,
        x:bx,
        y:by,
        z:bz,
        cableTopX:p.x,
        cableTopY:topY,
        cableTopZ:p.z,
        cableBottomX:bx,
        cableBottomY:by,
        cableBottomZ:bz,
        visibleSurvivors:activeHoistSite.visibleSurvivors,
        renderer2dReady:true,
      };
    }else if(this.hoistState){
      this.hoistState.active=false;
      this.hoistState.siteIndex=-1;
      this.hoistState.progress=0;
      this.hoistState.visibleSurvivors=0;
    }
    if(this.relay?.pose&&['formation','guide','mark'].includes(this.relay.phase)&&this.cargo>0&&!this.endless&&boardedThisTickSite!==this.relay.siteIndex){
      const relayRad=this.relay.relayRadius??14;
      if(dist(p,this.relay.pose)<=relayRad&&Math.abs(p.y-this.relay.pose.y)<=10){
        const evIdx=this.contract?.type==='critical-evacuation'&&this.contract.status==='active'&&this.contract.progress===1?this.contract.siteIndex:-1;
        const p2Cargo=this.player2?.cargo||0;
        const reservedContract=evIdx>=0?this.rescues.reduce((s,r)=>s+(r.index===evIdx?(r.p1Aboard||(r.status==='aboard'&&!(r.p2Aboard>0)?Math.max(1,r.evacuees||1):0)):0),0):0;
        const relayable=Math.max(0,this.cargo-p2Cargo-reservedContract);
        if(relayable>0){
          this.syncSarState();
          const relayRes=stepSkyhookRelay(this.sarState,this.relay,dt,{maxTransfer:Math.min(2,relayable),cooldownSeconds:1.5});
          if(relayRes.relayedNow>0){
            this.cargo=Math.max(0,this.cargo-relayRes.relayedNow);
            let remRelay=relayRes.relayedNow;
            for(const r of this.rescues){
              if(remRelay<=0)break;
              if(r.index===evIdx)continue;
              const take=Math.min(remRelay,r.p1Aboard||0);
              if(take>0){
                r.p1Aboard-=take;
                remRelay-=take;
                if(r.status==='aboard'&&(r.remainingEvacuees??0)<=0&&r.p1Aboard===0&&!(r.p2Aboard>0)){
                  r.status='safe';r.visibleSurvivors=0;
                }
              }
            }
            this.delivered+=relayRes.relayedNow;
            this._addScore(relayRes.relayedNow*500+relayRes.bonusPoints);
            this.emit('wingmateRelay',{count:relayRes.relayedNow,bonus:relayRes.bonusPoints,x:this.relay.pose.x,y:this.relay.pose.y,z:this.relay.pose.z,text:`WINGMATE RELAY - ${relayRes.relayedNow} TRANSFERRED`});
            if(this.rescuedCount===this.totalRescues&&this.cargo===0&&(!this.mission.boss||this.bossDefeated)){
              this.completeMission(true);return;
            }
          }
        }
      }
    }
    const slow=Math.hypot(p.vx,p.vz)<8;
    const nearBase=this.inBaseServiceZone;
    if(this.contract.replacementAtBase&&this.contract.replacementCarrier!=='p2'&&dist(p,this.mission.base)>=this.baseRadius)this.contract.replacementAtBase=false;
    if(plane){
      if(nearBase&&!this.baseVisit){
        p.hp=Math.min(p.maxHp,p.hp+30);p.energy=Math.min(100,p.energy+25);p.rockets=Math.min(this.maxRockets,p.rockets+2);
        p.rotorStress=0;p.avionicsGlitch=0;p.winchStrain=0;
        this.deliverCargo();
      }
      this.baseVisit=nearBase;
    }else if(nearBase&&slow){
      this.refillClock+=dt;p.hp=Math.min(p.maxHp,p.hp+dt*12);p.energy=Math.min(100,p.energy+dt*18);
      p.rotorStress=0;p.avionicsGlitch=0;p.winchStrain=0;
      if(this.refillClock>=2){this.refillClock=0;p.rockets=Math.min(this.maxRockets,p.rockets+1);}
      const p1Cargo=getSeatCargoCounts(this).p1;
      if(p1Cargo>0){this.baseProgress+=dt/(this.hotExtractionActive?(this.missionOverhaul?2.2:.75):1.25);if(this.baseProgress>=1)this.deliverCargo();}
    }else{this.baseProgress=0;this.refillClock=0;}
    this.updateBossCountdown(dt);
  }
  updateBossCountdown(dt){
    if(this.bossWarning>0){this.bossWarning-=dt;if(this.bossWarning<=0){
      const position=this.bossSpawnPosition();
      if(position){this.spawnEnemy(position.x,position.z,'boss');this.emit('bossSpawn',{bossName:this.bossName});}
      else this.bossWarning=.5;
    }}
  }
  prepareBossEncounter(){
    if(!this.mission.boss||this.bossDefeated||this.bossSpawned||!this.totalRescues)return;
    // Tempest's paired attack guards the final extraction on Stormbreak.
    const trigger=this.bossName==='Tempest' ? this.totalRescues-1 :
      Math.min(this.totalRescues-1,Math.max(2,Math.ceil(this.totalRescues/2)));
    if(this.rescuedCount<trigger)return;
    this.bossSpawned=true;this.bossWarning=3;
    this.emit('bossIncoming',{bossName:this.bossName,remaining:3,text:`${this.bossName.toUpperCase()} INBOUND. Defeat the boss to unlock the final rescue.`});
  }
  bossSpawnPosition(){
    const safe=point=>Number.isFinite(point.x)&&Number.isFinite(point.z)&&
      point.x>=WORLD.minX+8&&point.x<=WORLD.maxX-8&&point.z>=WORLD.minZ+8&&point.z<=WORLD.maxZ-8&&
      dist(point,this.player)>=28&&!this.isBlocked(point.x,point.z,6,18);
    for(let i=0;i<16;i++){
      const angle=Math.PI/4+i*Math.PI/8;
      const point={x:clamp(this.player.x+Math.sin(angle)*52,WORLD.minX+8,WORLD.maxX-8),
        z:clamp(this.player.z-Math.cos(angle)*52,WORLD.minZ+8,WORLD.maxZ-8)};
      if(safe(point))return point;
    }
    // Try cleared platforms/base, then a bounded grid instead of spawning in a tower.
    for(const point of [this.mission.base,...this.rescues])if(safe(point))return {x:point.x,z:point.z};
    for(let x=WORLD.minX+8;x<=WORLD.maxX-8;x+=16)for(let z=WORLD.minZ+8;z<=WORLD.maxZ-8;z+=16){
      if(safe({x,z}))return {x,z};
    }
    return null;
  }
  updatePickups(dt){
    for(const item of this.pickups){item.life-=dt;if(airDistance(item,this.player)<7){if(item.kind==='repair'){this.player.hp=Math.min(this.player.maxHp,this.player.hp+30);this.player.rotorStress=0;this.player.avionicsGlitch=0;this.player.winchStrain=0;}else this.player.rockets=Math.min(this.maxRockets,this.player.rockets+2);item.life=0;this._addScore(50);this.emit('pickup',{x:item.x,z:item.z,kind:item.kind});}}
    compactInPlace(this.pickups,p=>p.life>0);
  }
  _resolveManualVertical(input){
    if(!input||typeof input!=='object')return undefined;
    if(Number.isFinite(input.altitude)&&input.altitude!==0)return clamp(input.altitude,-1,1);
    if(Number.isFinite(input.vertical)&&input.vertical!==0)return clamp(input.vertical,-1,1);
    const dir=(input.climb?1:0)-(input.descend?1:0);
    if(dir!==0)return clamp(dir,-1,1);
    return Number.isFinite(input.vertical)?input.vertical:undefined;
  }
  updateFlight(dt,input){
    const p=this.player,plane=this.aircraft==='airplane',kind=this.mission.mapKind;
    p.vx-=p.windX||0;p.vz-=p.windZ||0;
    const prevAirVx=p.vx,prevAirVz=p.vz;
    const smartEnabled=this.smartAltitude&&this.settings?.smartAltitude!==false&&input?.smartAltitude!==false;
    const allowSmartDrive=smartEnabled&&(input?.fromInputController===true||input?.smartAssist===true);
    const manualVert=this._resolveManualVertical(input);
    let verticalCmd=manualVert;
    if(allowSmartDrive){
      const smart=computeSmartAltitudeCommand(this,input,dt);
      this.smartAltitudeMode=smart.mode;
      this.smartAltitudeTargetY=smart.targetY;
      verticalCmd=smart.mode==='manual'?(manualVert??smart.command):smart.command;
    }else{
      this.smartAltitudeMode='manual';
      this.smartAltitudeTargetY=p.y;
    }
    updateAltitude(this,verticalCmd,dt);
    let inUpdraft=false,inDowndraft=false,updraftLift=0,downdraftSink=0;
    // Biome flight dynamics: thermal updrafts on volcanic/fire rims, storm downdrafts, low-altitude stealth in canal/rain
    if(kind==='volcano'||kind==='wildfire'){
      const nearCrater=kind==='volcano'&&Math.hypot(p.x,p.z)>12&&Math.hypot(p.x,p.z)<28;
      const nearFire=this.mapHazards.some(h=>h.kind==='fire'&&h.phase==='active'&&dist(p,h)>h.r&&dist(p,h)<h.r+14);
      if(nearCrater||nearFire){
        inUpdraft=true;
        updraftLift=1.8;
        p.energy=Math.min(100,p.energy+dt*10);
        const limits=this.altitudeLimits(p.x,p.z,p.y);
        const passiveCap=(input.vertical??0)>0?limits.max:Math.min(limits.max,Math.max(p.y,21));
        if((input.vertical??0)>=0)p.y=clamp(p.y+1.8*dt,limits.min,passiveCap);
      }
    }
    if(!this.sheltered(p)){
      const activeStormDowndraft=this.mapHazards.find(
        h=>h.kind==='storm'&&h.phase==='active'&&h._noticeCycle===h.cycle&&this.time>=(h._safeUntil??0)&&dist(p,h)<(h.r||12)*0.85
      );
      if(activeStormDowndraft){
        inDowndraft=true;
        const calmScale=this.assist?.calmHazards?0.5:1;
        downdraftSink=1.6*calmScale;
        const limits=this.altitudeLimits(p.x,p.z,p.y);
        p.y=clamp(p.y-downdraftSink*dt,limits.min+1.2,limits.max);
      }
    }
    const stealthBonus=this.tacticalMod==='stealth_rotor'?2.5:0;
    const nearTallCover=p.y<12+stealthBonus&&this.obstacles.some(o=>o.h>=p.y+2.5&&Math.hypot(o.x-p.x,o.z-p.z)<Math.max(o.w,o.d)*.5+14);
    p.lowCover=((kind==='canal'||kind==='rain')&&p.y<13.5+stealthBonus)||(p.y<11.5+stealthBonus&&(kind==='canyon'||nearTallCover));
    const groundLimits=this.altitudeLimits(p.x,p.z,p.y);
    p.groundEffect=!plane&&p.y<=groundLimits.min+3.2;
    let mx=Number.isFinite(input.moveX)?clamp(input.moveX,-1,1):0,mz=Number.isFinite(input.moveZ)?clamp(input.moveZ,-1,1):0;
    const n=Math.hypot(mx,mz);if(!plane&&n>1){mx/=n;mz/=n;}
    const moving=plane||n>.1,boost=!!input.boost&&p.energy>2&&moving;
    const icingScale=1-(p.icing??0)*.28;
    const rechargeKeystoneScale=(this.loadoutEffects?.energyRechargeRate??18)/((18+this.upgrades.rotor*6)*(this.tacticalMod==='stealth_rotor'?1.25:this.tacticalMod==='standard'?1.1:1));
    const rechargeRate=(18+this.upgrades.rotor*6+(p.groundEffect?6:0)+(p.lowCover?6:0)+(p.etl>0.4?2.5:0))*(this.tacticalMod==='stealth_rotor'?1.25:this.tacticalMod==='standard'?1.1:1)*rechargeKeystoneScale*(this.pilotTraits?.energyRechargeMult??1)*(this.perks?.has('afterburn_core')?1.35:1)*icingScale;
    if(boost)p.energy=Math.max(0,p.energy-dt*32);else p.energy=Math.min(100,p.energy+dt*rechargeRate);
    p.boosting=boost;
    if(boost&&!p.wasBoosting&&(p.evadeCd??0)<=0){
      const threatNear=this.shots.some(s=>s.enemy&&!s.dead&&airDistance(s,p)<22)||
        this.hazards.some(h=>!h.hit&&airDistance(h,p)<(h.r||8)+8)||
        this.enemies.some(e=>!e.dead&&e.pass?.phase==='commit'&&airDistance(e,p)<24);
      if(threatNear){
        const isVectored=Boolean(this.loadoutEffects?.vectoredEvade);
        const evadeDur=isVectored?.46:.28;
        p.evadeTimer=evadeDur;
        p.evadeCd=(this.perks?.has('afterburn_core')?1.8:2.5)*(isVectored?.75:1);
        p.invulnerable=Math.max(p.invulnerable,evadeDur);
        if(isVectored)p.energy=Math.min(100,p.energy+15);
        this._addScore(100);this.evades++;
        for(const s of this.shots)if(s.enemy&&airDistance(s,p)<12)s.dead=true;
        let evadeText='EVADE +100';
        if(this.difficulty==='ace'){
          p.energy=Math.min(100,p.energy+18);
          if(p.rockets<this.maxRockets){p.rockets++;evadeText='ACE EVADE · +100 · +1 ROCKET';}
          else evadeText='ACE EVADE · +100 · +ENERGY';
        }
        this.emit('evade',{x:p.x,y:p.y,z:p.z,vectored:isVectored,text:evadeText});
      }
    }
    p.wasBoosting=boost;
    const slipstream=boost&&['canyon','islands','citadel'].includes(kind)?1.1:1;
    const heavySpeedScale=(this.riskMod==='heavy_cabin'&&this.tacticalMod!=='heavy_winch'&&this.cargo>=1)?Math.max(.76,1-this.cargo*.07):1;
    if(plane){
      const throttle=mz>0?1-.42*mz:1-.28*mz;
      p.throttle+=(throttle-p.throttle)*(1-Math.exp(-4*dt));
      const diveBonus=p.vy<0?-p.vy*.42:-p.vy*.26;
      const desiredSpeed=this.speed*heavySpeedScale*p.throttle*(boost?1.55*slipstream:1)+diveBonus;
      const speed=(Math.hypot(p.vx,p.vz)||this.speed)+(desiredSpeed-(Math.hypot(p.vx,p.vz)||this.speed))*(1-Math.exp(-4*dt));
      const maxTurn=boost?1.62:1.85;
      const softBank=computeArenaSoftBank(this,{moveX:mx},dt,WORLD);
      const yaw=softBank.yawCommand*maxTurn;
      p.angle=angleDelta(0,p.angle+yaw*dt);
      p.bank+=(softBank.targetBank-p.bank)*(1-Math.exp(-7*dt));
      p.vx=Math.sin(p.angle)*speed;p.vz=-Math.cos(p.angle)*speed;
    }else{
      const heavyDrag=this.riskMod==='heavy_cabin'?.14:.08;
      const cargoMass=this.tacticalMod==='heavy_winch'?1:((this.cargo>=2||(this.riskMod==='heavy_cabin'&&this.cargo>=1))?Math.max(.62,1-Math.max(1,this.cargo-(this.riskMod==='heavy_cabin'?0:1))*heavyDrag):1);
      const speed=this.speed*heavySpeedScale*(boost?1.8*slipstream:1),smoothing=1-Math.exp(-9*cargoMass*dt);
      const platform=n<=.1?this.rescues.find(r=>r.status==='waiting'&&!this.isRescueLocked(r)&&r.platform&&this.inRescueAltitudeRange(r)&&dist(p,r)<this.rescueRadius):null;
      let targetX=mx*speed,targetZ=mz*speed;p.winchAssist=!!platform;
      const dualCoopHeli=Boolean(this.coop?.enabled&&this.coop.mode==='dual');
      if(input.closeCamera&&dualCoopHeli){
        const camYaw=Number.isFinite(input.cameraYaw)?input.cameraYaw:(this.coopEngine?.resolveCoopCameraYaw?.(this,dt,input)??(p.angle||0));
        const sinC=Math.sin(camYaw),cosC=Math.cos(camYaw),fwd=-mz;
        targetX=(mx*cosC+fwd*sinC)*speed;
        targetZ=(mx*sinC-fwd*cosC)*speed;
        p.yawRate=0;
      }else if(input.closeCamera){
        const heliTurnRate=boost?2.05:2.35;
        const targetYaw=mx*heliTurnRate;
        p.yawRate=(p.yawRate||0)+(targetYaw-(p.yawRate||0))*(1-Math.exp(-16*dt));
        if(Math.abs(p.yawRate)<1e-3&&mx===0)p.yawRate=0;
        p.angle=angleDelta(0,p.angle+p.yawRate*dt);
        const fwd=-mz,fwdScale=fwd<0?.78:1;
        const carve=(p.bank||0)*speed*.16*Math.abs(fwd);
        targetX=Math.sin(p.angle)*fwd*speed*fwdScale+Math.cos(p.angle)*carve;
        targetZ=-Math.cos(p.angle)*fwd*speed*fwdScale+Math.sin(p.angle)*carve;
      }else{
        p.yawRate=0;
      }
      if(platform){
        const dx=platform.x-p.x,dz=platform.z-p.z,length=Math.hypot(dx,dz),correction=Math.min(4,length*1.6);
        targetX=platform.vx+(length?dx/length*correction:0);targetZ=platform.vz+(length?dz/length*correction:0);
      }
      p.vx+=(targetX-p.vx)*smoothing;p.vz+=(targetZ-p.vz)*smoothing;
      p.bank+=(mx*(input.closeCamera?.34:.18)-p.bank)*smoothing;p.throttle=1;
    }
    const wind=this.windAt(p);p.windX=wind.x;p.windZ=wind.z;p.vx+=wind.x;p.vz+=wind.z;
    const windSpeed=Math.hypot(wind.x,wind.z);
    let gustWarningSeconds=this.weatherFront?.phase==='warning'?Math.max(0,this.weatherFront.remaining||0):0;
    for(const h of this.mapHazards){
      if((h.kind==='storm'||h.kind==='fire')&&h.phase==='warning'&&dist(p,h)<(h.r||12)+24){
        gustWarningSeconds=Math.max(gustWarningSeconds,h.warningRemaining||0);
      }
    }
    this.windTelemetry={
      windX:Number(wind.x.toFixed(3)),
      windZ:Number(wind.z.toFixed(3)),
      windSpeed:Number(windSpeed.toFixed(3)),
      windDirection:windSpeed>0.01?Number(Math.atan2(wind.x,-wind.z).toFixed(3)):0,
      gustWarningSeconds:Number(gustWarningSeconds.toFixed(2)),
      gustActive:Boolean(this.weatherFront?.phase==='active'||windSpeed>1.2),
      inUpdraft,
      inDowndraft,
      updraftLift,
      downdraftSink,
      venturiShear:Boolean(p.venturiShear),
    };
    // 2D Spring-Damper Pendulum Winch Cable Physics
    if(!plane){
      const ax=(p.vx-wind.x-prevAirVx)/Math.max(dt,1e-4);
      const az=(p.vz-wind.z-prevAirVz)/Math.max(dt,1e-4);
      const activeWinch=this.hoverTarget;
      const lineLength=activeWinch?clamp((p.y-activeWinch.y)*(1-activeWinch.progress*0.72),3.2,15):8.5;
      const omega2=15.5/lineLength;
      const damping=(this.tacticalMod==='heavy_winch'?3.6:2.45)+(this.pilotTraits?.cableDampingBonus??0)+((p.winchBoost??0)>0?1.35:0)+(activeWinch?0.65:0);
      const dampFactor=Math.exp(-damping*dt);
      p.cableVelX=((p.cableVelX||0)+(-omega2*(p.cableAngleX||0)-ax*0.026+wind.x*0.09)*dt)*dampFactor;
      p.cableVelZ=((p.cableVelZ||0)+(-omega2*(p.cableAngleZ||0)-az*0.026+wind.z*0.09)*dt)*dampFactor;
      p.cableAngleX=clamp((p.cableAngleX||0)+p.cableVelX*dt,-0.62,0.62);
      p.cableAngleZ=clamp((p.cableAngleZ||0)+p.cableVelZ*dt,-0.62,0.62);
      if(Math.abs(p.cableAngleX)<1e-4&&Math.abs(p.cableVelX)<1e-4){p.cableAngleX=0;p.cableVelX=0;}
      if(Math.abs(p.cableAngleZ)<1e-4&&Math.abs(p.cableVelZ)<1e-4){p.cableAngleZ=0;p.cableVelZ=0;}
      p.cableSway=Math.hypot(p.cableAngleX,p.cableAngleZ);
      p.cableTension=activeWinch?clamp(0.42+activeWinch.progress*0.42+p.cableSway*0.36,0,1):clamp(p.cableSway*0.45,0,0.45);
    }else{
      p.cableAngleX=0;p.cableAngleZ=0;p.cableVelX=0;p.cableVelZ=0;p.cableSway=0;p.cableTension=0;
    }
    const nx=clamp(p.x+p.vx*dt,WORLD.minX,WORLD.maxX),nz=clamp(p.z+p.vz*dt,WORLD.minZ,WORLD.maxZ);
    if(!this.isBlocked(nx,p.z))p.x=nx;
    else{
      const hitSpeed=Math.abs(p.vx);p.vx*=-.18;
      if(hitSpeed<14){
        if((p.scrapeCd??0)<=0){p.scrapeCd=.35;this.emit('scrape',{x:p.x,y:p.y,z:p.z});}
      }else{
        const lives=this.lives,bump=clamp(hitSpeed*.48,8,this.difficulty==='rookie'?12:18);this.damage(bump);
        if(this.lives!==lives)return;
      }
    }
    if(!this.isBlocked(p.x,nz))p.z=nz;
    else{
      const hitSpeed=Math.abs(p.vz);p.vz*=-.18;
      if(hitSpeed<14){
        if((p.scrapeCd??0)<=0){p.scrapeCd=.35;this.emit('scrape',{x:p.x,y:p.y,z:p.z});}
      }else this.damage(clamp(hitSpeed*.48,8,this.difficulty==='rookie'?12:18));
    }
    // Predictive GPWS Terrain Proximity Warning ("PULL UP") on rapid low-clearance descent
    if((p.vy??0)<-2.2&&!this.hoverTarget&&dist(p,this.mission.base)>16){
      const lim=this.altitudeLimits(p.x,p.z,p.y,0);
      const clearance=p.y-(lim?.surface??0);
      if(clearance<5.2&&(p.gpwsCd??0)<=0){
        p.gpwsCd=1.9;
        p.gpwsAlert=0.95;
        this.emit('gpwsPullUp',{x:p.x,y:p.y,z:p.z,clearance});
      }
    }
  }
  updateWingmateSupport(dt){
    const relay=this.relay;
    if(!relay?.pose||!['formation','guide','mark'].includes(relay.phase))return;
    const doctrine=this.wingmateDoctrine||'escort';
    if(doctrine==='pathfinder'){
      for(const l of this.searchlights??[]){
        if(l.alert&&dist(relay.pose,l)<55)l.alert=false;
      }
    }
    relay.interceptCd=Math.max(0,(relay.interceptCd??0)-dt);
    if(doctrine==='escort'&&relay.interceptCd<=0){
      const sam=this.shots.find(s=>s.enemy&&s.sam&&!s.dead&&airDistance(relay.pose,s)<42);
      if(sam){
        sam.dead=true;relay.interceptCd=.9;this._addScore(50);this.samIntercepts++;
        this.emit('missileIntercept',{x:sam.x,y:sam.y,z:sam.z,points:50,text:'ESCORT INTERCEPT · +50'});
      }else{
        const pursuer=this.enemies.find(e=>!e.dead&&e.seekerPod&&airDistance(this.player,e)<45&&airDistance(relay.pose,e)<56);
        if(pursuer){
          relay.interceptCd=1.6;
          if(pursuer.pass&&pursuer.pass.phase!=='recover')pursuer.pass.phase='recover';
          this.hitEnemy(pursuer,20,{x:relay.pose.x,y:relay.pose.y,z:relay.pose.z,wingmate:true});
          this.emit('missileIntercept',{x:pursuer.x,y:pursuer.y,z:pursuer.z,points:0,text:'ESCORT DISRUPTS SEEKER POD'});
        }
      }
    }
    relay.fireCd=(relay.fireCd??.8)-dt;
    if(relay.fireCd<=0){
      if(doctrine==='breaker'){
        const priority=e=>e.type==='pylon'?0:e.type==='jammer'?1:e.type==='shield'?2:e.type==='bomber'?3:e.type==='boss'?4:5;
        const enemy=this.enemies.filter(e=>!e.dead&&airDistance(relay.pose,e)<84)
          .sort((a,b)=>priority(a)-priority(b)||airDistance(relay.pose,a)-airDistance(relay.pose,b))[0];
        if(enemy){
          const dmg=enemy.type==='pylon'||enemy.type==='jammer'?22:14;
          this.shoot(relay.pose,angleTo(relay.pose,enemy),{pitch:elevationTo(relay.pose,enemy),damage:dmg,speed:145,wingmate:true});
          if(enemy.type==='shield'&&enemy.shieldActive)enemy.shieldCharge=Math.max(0,enemy.shieldCharge-.35);
          relay.fireCd=.85;
        }else relay.fireCd=.25;
      }else{
        const enemy=this.enemies.filter(e=>!e.dead&&e.type!=='boss'&&airDistance(relay.pose,e)<(doctrine==='escort'?62:54))
          .sort((a,b)=>airDistance(relay.pose,a)-airDistance(relay.pose,b))[0];
        if(enemy){
          this.shoot(relay.pose,angleTo(relay.pose,enemy),{pitch:elevationTo(relay.pose,enemy),damage:doctrine==='escort'?10:9,speed:135,wingmate:true});
          relay.fireCd=doctrine==='escort'?.7:.75;
        }else relay.fireCd=.25;
      }
    }
    if(relay.phase==='mark'&&!relay.dropSpawned){
      relay.dropSpawned=true;
      const site=this.rescues[relay.siteIndex];
      if(site){
        this.pickups.push({id:this.nextId++,x:clamp(site.x+6,WORLD.minX+12,WORLD.maxX-12),z:clamp(site.z+6,WORLD.minZ+12,WORLD.maxZ-12),y:Math.max(16,site.y+5),kind:this.player.hp<this.player.maxHp*.75?'repair':'rocket',life:28});
        this.emit('pickupDrop',{text:`${PILOTS[relay.pilot].callsign}: Supply drop near Rescue ${relay.siteIndex+1}!`});
      }
    }
  }
  tick(dt,input={}){
    if(this.state!=='playing'||!Number.isFinite(dt)||dt<=0)return;
    dt=Math.min(dt,.05);
    if(this.hitstopTimer>0)this.hitstopTimer=Math.max(0,this.hitstopTimer-dt);
    this.time+=dt;const p=this.player;
    for(const key of ['fireCd','rocketCd','dryFireCd','shieldCd','shield','flareCd','flareActive','suppressCd','winchBoost','wingmateCmdCd','invulnerable','hitFlash','evadeTimer','evadeCd','scrapeCd','gpwsCd','gpwsAlert','spotted','rotorStress','avionicsGlitch','winchStrain'])p[key]=Math.max(0,(p[key]??0)-dt);
    this.radarJammed=Math.max(0,(this.radarJammed??0)-dt);
    this.radarSuppressedTimer=Math.max(0,(this.radarSuppressedTimer??0)-dt);
    this.samSuppressedTimer=Math.max(0,(this.samSuppressedTimer??0)-dt);
    if(this.perks?.has('wingman_escort')){
      this.orbitalDroneCd=(this.orbitalDroneCd??0)-dt;
      if(this.orbitalDroneCd<=0){
        const target=this.nearestEnemy(55);
        if(target){
          this.shoot(p,angleTo(p,target),{pitch:elevationTo(p,target),damage:11,speed:150,wingmate:true});
          this.orbitalDroneCd=.95;
        }else this.orbitalDroneCd=.25;
      }
    }
    if(this.hotExtractionActive&&this.hotExtractionTimer>0)this.hotExtractionTimer=Math.max(0,this.hotExtractionTimer-dt);
    const previousPosition={x:p.x,y:p.y,z:p.z};
    const previousP2Position=this.player2?{x:this.player2.x,y:this.player2.y,z:this.player2.z}:null;
    this.updateMovingRescues(dt);this.updateWeatherFront();this.updateMapHazards();updateAfterlightSlice(this,dt);updateEarlyMissionSlice(this,dt);updateLateMissionSlice(this,dt);this.updateSearchlights(dt);
    updateStageOverhaul(this,dt);
    updateExpansion(this,dt);
    updateSortieDirector(this);
    if(this._supplyCrateCollected){this._supplyCrateCollected=false;advanceRadioOrder(this,'supply_crate');}
    const flightLives=this.lives;
    if(!p.downed){this.updateFlight(dt,input);if(this.state!=='playing')return;this.weapons(dt,input);}
    if(this.coop?.enabled&&this.coopEngine?.stepCoopTick){this.coopEngine.stepCoopTick(this,dt,input,{phase:'pre'});if(this.state!=='playing')return;}
    const prevP1=this.lives===flightLives?previousPosition:p;
    const prevP2=this.lives===flightLives?previousP2Position:this.player2;
    this.updateEnemies(dt,prevP1);if(this.state!=='playing')return;
    this.updateShots(dt,prevP1,prevP2);if(this.state!=='playing')return;
    this.applyMapHazardImpacts(prevP1);if(this.state!=='playing')return;
    if(!p.downed)this.updateRescues(dt,prevP1);
    if(this.coop?.enabled&&this.coopEngine?.stepCoopTick){this.coopEngine.stepCoopTick(this,dt,input,{phase:'post'});if(this.state!=='playing')return;}
    if(p.downed)this.updateBossCountdown(dt);
    if(!this.hoverTarget){this.comboTime=Math.max(0,this.comboTime-dt);if(!this.comboTime)this.combo=0;}
    if(this.wingmateAction?.active){
      this.wingmateAction.remaining=Math.max(0,this.wingmateAction.remaining-dt);
      if(this.wingmateAction.remaining<=0)this.wingmateAction.active=false;
    }
    if(this.relay){
      const cue=updateWingmateRelay(this.relay,this,dt);
      if(cue){
        this.emit('wingmateJoined',{text:cue});
        if(!this.wingmatePrompt?.shown){
          const sibCall=PILOTS[this.relay.pilot]?.callsign||'WINGMATE';
          const playerName=PILOTS[this.pilot]?.name||'Lead';
          this.wingmatePrompt={
            shown:true,
            pilot:this.relay.pilot,
            callsign:sibCall,
            controls:'[G] Tactical Order / [B] Cycle Doctrine',
            text:`${sibCall} ON WING · [G] TACTICAL ORDER · [B] DOCTRINE`,
          };
          this.emit('wingmatePrompt',this.wingmatePrompt);
          this.emit('siblingCallout',{
            speaker:this.relay.pilot,
            callsign:sibCall,
            channel:'banter',
            text:`${sibCall}: Right on your wing, ${playerName} - call [G] when skies heat up!`,
          });
        }
      }
      this.updateWingmateSupport(dt);
    }
    if(this.crashPool){
      const crashImpacts=stepCrashSpirals(this.crashPool,dt,(x,z)=>terrainHeight(this.layout,this.mission.base,x,z));
      for(const impact of crashImpacts)this.emit('crashImpact',impact);
    }
    if(this.state==='playing')this.updatePickups(dt);
  }
  nextMission(upgrade,nextSpecializations=this.specializations){
    if(this.state!=='complete'||this.stage>=MISSIONS.length-1)return null;
    const upgrades={...this.upgrades};
    if(upgrade!=null){
      const choice=UPGRADES.find(u=>u.id===upgrade);
      if(!choice||upgrades[upgrade]>=choice.max)return null;
      upgrades[upgrade]++;
    }
    return new FlightGame({pilot:this.pilot,aircraft:this.aircraft,difficulty:this.difficulty,tacticalMod:this.tacticalMod,riskMod:this.riskMod,hotExtraction:this.hotExtractionEnabled,urgentRescues:this.urgentRescuesEnabled,missionOverhaul:this.missionOverhaul,stage:this.stage+1,upgrades,specializations:nextSpecializations,stormSurge:this.stormSurge,assist:this.assist,
      score:this.score,totalRescued:this.totalRescued,totalKills:this.totalKills,perfectRescues:this.perfectRescues,lives:Math.max(this.lives,this.rules.lives),
      mutator:this.mutator,dailyChallenge:this.dailyChallenge,dailyDateKey:this.dailyDateKey,wingmateDoctrine:this.wingmateDoctrine,reduceMotion:this.reduceMotion,smartAltitude:this.smartAltitude});
  }
}

export function getMissionSliceHudState(game){
  if(!game)return null;
  return getLateMissionHudState(game)||getEarlyMissionHudState(game)||getAfterlightHudState(game);
}
