import {
  UPGRADE_TRACK_IDS,
  TRACK_MAX_RANK,
  SAVE_SCHEMA_VERSION,
  SPECIALIST_KEYSTONES,
  STORM_SURGE_CONFIG,
  getTrackMaxRank,
  normalizeTrackId,
  getSpecialistChoices,
  getSpecialistKeystone,
  cleanSpecializations,
  resolveLoadoutEffects,
  isStormSurgeUnlocked,
  getUpgradeVisualProfile
} from './progression-tree.js';
export const VERSION = '9.0.0-rc';
export const BUILD_COMMIT = typeof __NC_BUILD_COMMIT__ !== 'undefined' ? __NC_BUILD_COMMIT__ : 'local';
export const BUILD_ID = `${VERSION}+${BUILD_COMMIT}`;
export {
  UPGRADE_TRACK_IDS,
  TRACK_MAX_RANK,
  SAVE_SCHEMA_VERSION,
  SPECIALIST_KEYSTONES,
  STORM_SURGE_CONFIG,
  getTrackMaxRank,
  normalizeTrackId,
  getSpecialistChoices,
  getSpecialistKeystone,
  cleanSpecializations,
  resolveLoadoutEffects,
  isStormSurgeUnlocked,
  getUpgradeVisualProfile
};
export const WORLD = { minX: -107, maxX: 107, minZ: -91, maxZ: 83 };
export const BASE = { x: -68, z: 52, y: 1.5 };
export const PILOTS = {
  niko: {
    name: 'Niko',
    callsign: 'SUNBIRD',
    color: '#ff8856',
    number: '01',
    traits: {
      winchSpeedMult: 1.1,
      hoverGraceBonus: 0.45,
      cableDampingBonus: 0.45,
      energyRechargeMult: 1.0,
      salvoPaintMult: 1.0,
      summary: '+10% winch hoist speed, steadier cable damping, and wider coolant radius.',
    },
  },
  kyrie: {
    name: 'Kyrie',
    callsign: 'BLUEJAY',
    color: '#7cd9e9',
    number: '02',
    traits: {
      winchSpeedMult: 1.0,
      hoverGraceBonus: 0,
      cableDampingBonus: 0,
      energyRechargeMult: 1.1,
      salvoPaintMult: 0.88,
      summary: '+10% boost energy recharge, +12% faster salvo lock painting, and high-velocity rail rounds.',
    },
  },
};
export const AIRCRAFT = {
  helicopter: { name: 'Helicopter', model: 'NC-07', tag: 'HOVER + WINCH', description: 'Fly in any direction. Hold steady over a beacon to rescue.' },
  airplane: { name: 'Airplane', model: 'SF-12', tag: 'BANK + SKYHOOK', description: 'Keep flying. Bank into a green skyhook ring to rescue.' }
};
export const MISSIONS = [
  {
    index: 0, name: 'Harbor Lights', mapKind: 'harbor', tag: 'THE FIRST RESPONSE',
    location: 'SOUTH QUAY / 22:14', accent: '#ffad78', seed: 47, base: BASE,
    sites: [
      {x:-44,z:8,y:7}, {x:36,z:-28,y:10},
      {x:67,z:26,y:2.3,platform:{type:'boat',speed:4.6,loop:true,path:[{x:67,z:26},{x:84,z:38},{x:72,z:61},{x:57,z:48}]}}
    ],
    mapHazards: [
      {id:'cargo-0',kind:'cargo',label:'SWINGING CARGO',anchor:{x:76,z:-4},arm:16,fromAngle:-.9,toAngle:1.05,r:4.4,delay:4,warning:3,active:5.6,rest:7.5,damage:22}
    ],
    description: 'Rescue two rooftop survivors and a passenger on a moving boat. Watch for swinging cargo above the docks.',
    terrain: 'DOCKS + RESCUE BOAT', threat: 'LIGHT', enemies: 4, boss: true, bossName: 'Harbor Warden', bossHealth: 320
  },
  {
    index: 1, name: 'Neon Crossing', mapKind: 'canal', tag: 'ACROSS THE WATER',
    location: 'CANAL DISTRICT / 23:06', accent: '#86dcf3', seed: 73, base: {x:-72,z:56,y:1.5},
    sites: [
      {x:-58,z:-47,y:10},
      {x:-76,z:-21,y:11.2,platform:{type:'train',speed:6,loop:false,path:[{x:-76,z:-21},{x:76,z:-21}]}},
      {x:39,z:-48,y:11}, {x:69,z:28,y:9}
    ],
    mapHazards: [
      {id:'traffic-0',kind:'traffic',label:'AIR TRAFFIC',path:[{x:-98,z:-34},{x:98,z:-34}],r:4.3,delay:5,warning:2.8,active:7.6,rest:12,damage:24},
      {id:'traffic-1',kind:'traffic',label:'AIR TRAFFIC',path:[{x:98,z:4},{x:-98,z:4}],r:4.3,delay:12,warning:2.8,active:7.6,rest:12,damage:24}
    ],
    description: 'Reach three rooftop survivors and a passenger on the elevated train. Crossing air traffic and bomber patrols keep you moving.',
    terrain: 'CANALS + RESCUE TRAIN', threat: 'ELEVATED', enemies: 5, boss: true, bossName: 'Crosswind', bossHealth: 400
  },
  {
    index: 2, name: 'Afterlight', mapKind: 'islands', tag: 'BEYOND THE COAST',
    location: 'OFFSHORE ISLANDS / 00:42', accent: '#c9adff', seed: 92, base: {x:-76,z:56,y:1.5},
    sites: [
      {x:-76,z:-54,y:3.3,platform:{type:'convoy',speed:3.6,loop:false,path:[{x:-76,z:-54},{x:-58,z:-54}]}},
      {x:-15,z:-52,y:10}, {x:49,z:-48,y:9}, {x:66,z:12,y:11}, {x:13,z:44,y:8}
    ],
    mapHazards: [
      {id:'storm-0',kind:'storm',label:'STORM CELL',center:{x:-30,z:8},drift:{x:10,z:6},driftRate:.08,r:14,delay:5,warning:2.8,active:2.2,rest:9,damage:24,wind:3.5},
      {id:'storm-1',kind:'storm',label:'STORM CELL',center:{x:55,z:34},drift:{x:8,z:6},driftRate:.065,r:13,delay:9,warning:2.8,active:2.2,rest:9,damage:24,wind:3.5}
    ],
    description: 'Find four island survivors and intercept a truck convoy. Moving storms, lightning, and enemy squadrons test your flying.',
    terrain: 'STORMS + RESCUE CONVOY', threat: 'HIGH', enemies: 6, boss: true, bossName: 'Blackout', bossHealth: 480
  },
  {
    index:3,name:'Ember Ridge',mapKind:'canyon',tag:'THROUGH THE RAVINE',location:'COPPER BASIN / 16:48',accent:'#f1ad77',seed:137,base:{x:-75,z:59,y:1.5},
    sites:[{x:-78,z:-33,y:3.3,platform:{type:'convoy',speed:4.2,loop:false,path:[{x:-78,z:-33},{x:-51,z:-33}]}},{x:-66,z:-66,y:8.5},{x:0,z:-61,y:10},{x:64,z:-56,y:11.5},{x:75,z:12,y:9},{x:12,z:54,y:8}],
    mapHazards:[
      {id:'ridge-cargo',kind:'cargo',label:'QUARRY CARGO',anchor:{x:46,z:-24},arm:14,fromAngle:-.55,toAngle:1.25,r:4.5,delay:6,warning:3.2,active:5.8,rest:10,damage:24},
      {id:'ridge-traffic',kind:'traffic',label:'RAVINE AIR TRAFFIC',path:[{x:-94,z:26},{x:94,z:26}],r:4.4,delay:13,warning:3.2,active:7.8,rest:11,damage:24}
    ],
    description:'Cross copper terraces and dry ravines to reach five crisis shelters and a moving convoy totaling 6 survivors. Clear the quarry sweep, then defeat Ridgekeeper to complete the rescue.',
    terrain:'CANYON + INDUSTRIAL CONVOY',threat:'HEAVY',enemies:7,boss:true,bossName:'Ridgekeeper',bossHealth:560
  },
  {
    index:4,name:'Frostline',mapKind:'snow',weather:{kind:'snow',intensity:.45},tag:'OVER THE ICE',location:'GLACIER RESEARCH LINE / 04:27',accent:'#b5e6f2',seed:181,base:{x:-75,z:59,y:1.5},
    sites:[{x:-69,z:-49,y:9},{x:6,z:58,y:11.2,platform:{type:'train',speed:6.2,loop:false,path:[{x:6,z:58},{x:6,z:-58}]}},{x:-54,z:8,y:8},{x:48,z:-62,y:11},{x:85,z:-15,y:9},{x:72,z:42,y:10},{x:38,z:62,y:8}],
    mapHazards:[
      {id:'frost-storm',kind:'storm',effect:'snow',label:'WHITEOUT CELL',activeLabel:'BLIZZARD GUST',center:{x:-7,z:10},drift:{x:7,z:5},driftRate:.06,r:12.5,delay:5,warning:3.4,active:2.2,rest:10,damage:24,wind:3.5},
      {id:'frost-traffic',kind:'traffic',label:'RESEARCH AIR TRAFFIC',path:[{x:-19,z:-78},{x:-19,z:70}],r:4.5,delay:14,warning:3.2,active:8,rest:11,damage:24}
    ],
    description:'Follow the north-south research railway across an ice fjord. Recover 7 survivors across six grouped shelters, then bring down Whiteout.',
    terrain:'ICE FJORD + RESEARCH TRAIN',threat:'INTENSE',enemies:8,boss:true,bossName:'Whiteout',bossHealth:640
  },
  {
    index:5,name:'Dawn Citadel',mapKind:'citadel',tag:'THE CROWN PASSAGE',location:'CROWN ISLAND / 05:46',accent:'#f4d69c',seed:227,base:{x:-74,z:58,y:1.5},
    sites:[{x:-56,z:17,y:9},{x:-48,z:-49,y:10.5},{x:0,z:-67,y:12},{x:52,z:-46,y:11},{x:72,z:0,y:10},{x:47,z:45,y:10},{x:-45,z:0,y:3.3,platform:{type:'convoy',speed:4.4,loop:false,path:[{x:-45,z:0},{x:43,z:0}]}},{x:5,z:31,y:12}],
    mapHazards:[
      {id:'citadel-cargo',kind:'cargo',label:'GATE CARGO',anchor:{x:33,z:22},arm:14,fromAngle:-.45,toAngle:1.15,r:4.5,delay:8,warning:3.2,active:5.8,rest:11,damage:24},
      {id:'citadel-traffic',kind:'traffic',label:'CITADEL AIR TRAFFIC',path:[{x:-24,z:-79},{x:-24,z:72}],r:4.6,delay:14,warning:3.2,active:8,rest:12,damage:24},
      {id:'citadel-storm',kind:'storm',label:'DAWN STORM CELL',center:{x:-24,z:34},drift:{x:6,z:4},driftRate:.06,r:11.5,delay:6,warning:3.2,active:2.4,rest:11,damage:24,wind:3.5}
    ],
    description:'Navigate radial avenues, fortress walls, and stepped rooftops as dawn breaks. Six crisis shelters hold 8 evacuees. Defeat Daybreak to secure the citadel extraction.',
    terrain:'FORTIFIED ISLAND + CONVOY',threat:'ELITE',enemies:9,boss:true,bossName:'Daybreak',bossHealth:720
  },
  {
    index:6,name:'Rainfall Basin',mapKind:'rain',tag:'INTO THE DOWNPOUR',location:'DELTA WORKS / 07:12',accent:'#86d9d5',seed:271,base:{x:-75,z:59,y:1.5},weather:{kind:'rain',intensity:.65},
    sites:[
      {x:-72,z:-61,y:9},{x:-67,z:-11,y:10},{x:3,z:-64,y:11},{x:73,z:-65,y:9},{x:73,z:-19,y:12},{x:5,z:-4,y:8},{x:4,z:56,y:9},{x:76,z:55,y:10},
      {x:-31,z:25,y:2.3,platform:{type:'boat',speed:4.8,loop:true,path:[{x:-31,z:25},{x:-31,z:-31},{x:39,z:-31},{x:39,z:25}]}}
    ],
    mapHazards:[
      {id:'rain-storm',kind:'storm',label:'DELTA STORM CELL',center:{x:5,z:24},drift:{x:4,z:3},driftRate:.055,r:11,delay:6,warning:3.4,active:2.4,rest:10.5,damage:24,wind:3.5},
      {id:'rain-traffic',kind:'traffic',label:'BASIN AIR TRAFFIC',path:[{x:-96,z:-40},{x:96,z:-40}],r:4.5,delay:15,warning:3.2,active:8,rest:13,damage:24}
    ],
    description:'Follow flood channels between rain-soaked factories. Six crisis shelters and a rescue boat hold 9 evacuees. Time the storm warnings and bring down Downpour.',
    terrain:'FLOODED DELTA + RESCUE BOAT',threat:'SEVERE',enemies:10,boss:true,bossName:'Downpour',bossHealth:800
  },
  {
    index:7,name:'Wildfire Reach',mapKind:'wildfire',tag:'THROUGH THE EMBERS',location:'CINDER FOREST / 09:08',accent:'#ffc285',seed:313,base:{x:-75,z:59,y:1.5},weather:{kind:'embers',intensity:.55},
    sites:[
      {x:-78,z:-64,y:8.5},{x:-28,z:-64,y:9},{x:22,z:-65,y:10},{x:83,z:-66,y:8.5},{x:-70,z:-14,y:10},{x:-70,z:27,y:9},{x:-25,z:58,y:8},{x:27,z:-8,y:11},{x:31,z:49,y:10},
      {x:67,z:52,y:3.3,platform:{type:'convoy',speed:4.6,loop:false,path:[{x:67,z:52},{x:67,z:-52}]}}
    ],
    mapHazards:[
      {id:'forest-fire-west',kind:'fire',label:'FOREST HEAT BUILDUP',activeLabel:'THERMAL BURST',center:{x:-50,z:-40},drift:{x:2,z:2},driftRate:.045,r:11,delay:6,warning:3.6,active:3,rest:11,damage:24,wind:3.2},
      {id:'forest-fire-east',kind:'fire',label:'FOREST HEAT BUILDUP',activeLabel:'THERMAL BURST',center:{x:40,z:23},drift:{x:3,z:3},driftRate:.05,r:10.5,delay:15,warning:3.6,active:3,rest:11,damage:24,wind:3.2}
    ],
    description:'Pick up the east-road tender early and its crew can cool one crossing. Extract 10 evacuees from six grouped shelters and take on Firebrand.',
    terrain:'BURNED FOREST + CONVOY',threat:'CRITICAL',enemies:11,boss:true,bossName:'Firebrand',bossHealth:880
  },
  {
    index:8,name:'Polar Crown',mapKind:'glacier',tag:'ABOVE THE WHITEOUT',location:'ARCTIC RING / 12:36',accent:'#d2f1fb',seed:359,base:{x:-75,z:59,y:1.5},weather:{kind:'snow',intensity:.75},
    sites:[
      {x:-72,z:-66,y:10},{x:-69,z:-4,y:9},{x:-23,z:-66,y:10},{x:22,z:-65,y:12},{x:72,z:-65,y:9},{x:73,z:-3,y:10},{x:72,z:48,y:11},{x:23,z:56,y:10},{x:-21,z:56,y:9},{x:0,z:1,y:12},
      {x:-74,z:-30,y:11.2,platform:{type:'train',speed:6.4,loop:false,path:[{x:-74,z:-30},{x:74,z:-30}]}}
    ],
    mapHazards:[
      {id:'polar-gust-west',kind:'storm',effect:'snow',label:'BLIZZARD BUILDUP',activeLabel:'BLIZZARD GUST',center:{x:-22,z:-27},drift:{x:5,z:3},driftRate:.055,r:11,delay:6,warning:3.6,active:2.6,rest:10.5,damage:24,wind:3.5},
      {id:'polar-gust-east',kind:'storm',effect:'snow',label:'BLIZZARD BUILDUP',activeLabel:'BLIZZARD GUST',center:{x:31,z:24},drift:{x:4,z:3},driftRate:.05,r:12,delay:15,warning:3.6,active:2.6,rest:11,damage:24,wind:3.5}
    ],
    description:'Cross deep ice shelves and a frozen lagoon in heavy snowfall. Save 11 evacuees across six grouped shelters and the arctic train, then defeat Borealis.',
    terrain:'ICE SHELVES + RESCUE TRAIN',threat:'EXTREME',enemies:12,boss:true,bossName:'Borealis',bossHealth:960
  },
  {
    index:9,name:'Stormbreak Caldera',mapKind:'volcano',tag:'THE FINAL RESPONSE',location:'BASALT CALDERA / 17:58',accent:'#ffb47f',seed:401,base:{x:-75,z:59,y:1.5},weather:{kind:'ash',intensity:.65},
    sites:[
      {x:-72,z:-74,y:9},{x:-73,z:-26,y:10},{x:-72,z:14,y:11},{x:-22,z:-74,y:10},{x:21,z:-74,y:11},{x:72,z:-74,y:9},{x:75,z:-25,y:12},{x:76,z:14,y:10},{x:74,z:55,y:11},{x:23,z:55,y:9},{x:-24,z:55,y:10},
      {x:-71,z:-56,y:3.3,platform:{type:'convoy',speed:4.8,loop:false,path:[{x:-71,z:-56},{x:75,z:-56}]}}
    ],
    mapHazards:[
      {id:'caldera-fire',kind:'fire',label:'CALDERA HEAT BUILDUP',activeLabel:'VOLCANIC THERMAL',center:{x:0,z:-8},drift:{x:2,z:2},driftRate:.045,r:13,delay:6,warning:3.8,active:3.2,rest:10.5,damage:24,wind:3.5},
      {id:'caldera-vent',kind:'fire',label:'LAVA VENT BUILDUP',activeLabel:'VOLCANIC THERMAL',center:{x:56,z:39},drift:{x:2,z:3},driftRate:.05,r:10,delay:15,warning:3.8,active:3,rest:11,damage:24,wind:3.5},
      {id:'caldera-storm',kind:'storm',label:'ASH STORM CELL',center:{x:-31,z:-19},drift:{x:3,z:4},driftRate:.045,r:11,delay:21,warning:3.6,active:2.4,rest:13,damage:24,wind:3.5}
    ],
    description:'The final mission crosses black basalt, glowing lava channels, and a volcanic crater. Recover 12 survivors across seven grouped shelters and defeat Tempest to finish the ten-level campaign.',
    terrain:'LAVA CALDERA + CONVOY',threat:'FINAL',enemies:13,boss:true,bossName:'Tempest',bossHealth:1040
  }
];
const SHELTER_GROUP_SPECS = [
  { id: 'harbor-lights', shelters: [[0,1,'South Quay Clinic'],[1,1,'Signal House Roof'],[2,1,'Harbor Rescue Tugboat']] },
  { id: 'neon-crossing', shelters: [[0,1,'West Lockhouse Roof'],[1,1,'Elevated Skytrain'],[2,1,'North Viaduct Tower'],[3,1,'East Canal Terminal']] },
  { id: 'afterlight', shelters: [[0,1,'North Shore Convoy'],[1,1,'Substation Watchtower'],[2,1,'East Island Beacon'],[3,1,'Generating Station Deck'],[4,1,'Lifeboat Station Pier']] },
  { id: 'ember-ridge', shelters: [[0,1,'Canyon Ore Convoy'],[1,1,'West Basin Outpost'],[2,2,'Copper Ridge Shelter'],[3,1,'East Quarry Terrace'],[5,1,'South Ravine Camp']] },
  { id: 'frostline', shelters: [[0,1,'Glacier West Station'],[1,1,'Fjord Research Train'],[2,1,'Cableway Overlook'],[3,2,'North Ridge Shelter'],[4,1,'East Ice Terminal'],[5,1,'South Glacier Annex']] },
  { id: 'dawn-citadel', shelters: [[0,1,'West Gatehouse'],[2,2,'North Crown Bastion'],[4,2,'East Rampart Shelter'],[5,1,'South Watch Terrace'],[6,1,'Citadel Supply Convoy'],[7,1,'Inner Keep Heliport']] },
  { id: 'rainfall-basin', shelters: [[0,2,'Northwest Floodgate'],[2,2,'North Spillway Control'],[3,1,'Northeast Hydro Plant'],[5,1,'Central Lockhouse'],[7,2,'Southeast Delta Works'],[8,1,'Delta Rescue Boat']] },
  { id: 'wildfire-reach', shelters: [[0,2,'West Fire Tower'],[2,2,'North Ridge Lookout'],[3,2,'Northeast Ranger Cabin'],[5,1,'West Timber Depot'],[8,2,'East Fireline Shelter'],[9,1,'East-Road Tender']] },
  { id: 'polar-crown', shelters: [[0,2,'Northwest Ice Camp'],[3,2,'North Polar Observatory'],[4,2,'Northeast Shelf Relay'],[6,2,'Southeast Ice Berth'],[9,2,'Lagoon Spire Shelter'],[10,1,'Arctic Research Train']] },
  { id: 'stormbreak-caldera', shelters: [[0,2,'West Transfer Hall'],[2,2,'West Flank Shelter'],[5,2,'North Rim Telemetry'],[6,3,'Caldera Intake Core'],[8,1,'South Basalt Rig'],[10,1,'Southwest Thermal Bunker'],[11,1,'Caldera Evacuation Convoy']] }
];
for (let i = 0; i < MISSIONS.length; i++) {
  const spec = SHELTER_GROUP_SPECS[i];
  MISSIONS[i].id = spec.id;
  MISSIONS[i].shelterGroups = spec.shelters.map(([siteIndex, evacuees, shelterLabel]) => ({
    ...MISSIONS[i].sites[siteIndex],
    evacuees,
    shelterLabel
  }));
  MISSIONS[i].evacueeTotal = MISSIONS[i].shelterGroups.reduce((sum, s) => sum + s.evacuees, 0);
}
export const DIFFICULTIES = {
  rookie: { name: 'Rookie', damage: .58, enemyHealth: .8, enemyFire: 1.4, lives: 3, aimAssist: .24 },
  pilot: { name: 'Pilot', damage: 1, enemyHealth: 1, enemyFire: 1, lives: 2, aimAssist: .14 },
  ace: { name: 'Ace', damage: 1.35, enemyHealth: 1.3, enemyFire: .8, lives: 2, aimAssist: .07 }
};
export const DIFFICULTY_PROFILES = {
  rookie: { tag: 'FORGIVING + AUTO-GUARD', summary: '3 lives, wider pickup rings, emergency auto-flare shield once per life.' },
  pilot: { tag: 'TACTICAL STANDARD', summary: '2 lives, balanced patrol pressure and full manual maneuvers.' },
  ace: { tag: 'SMART AI + CLUTCH REWARDS', summary: 'Flanking interceptors, dual SAM ripples, +25% precision hits & evade rocket refunds.' }
};
export const TACTICAL_MODS = {
  standard: { id: 'standard', name: 'Standard Issue', short: 'Standard', summary: 'Balanced sortie loadout with reserve thruster cells (+10% energy recovery).' },
  cluster: { id: 'cluster', name: 'Cluster Warheads', short: 'Cluster', summary: 'Rockets deal +40% splash radius and crack enemy shields.' },
  emp_flares: { id: 'emp_flares', name: 'EMP Flares', short: 'EMP Flare', summary: 'Faster 7.5s flares that shock nearby drones & break shields.' },
  stealth_rotor: { id: 'stealth_rotor', name: 'Acoustic Stealth', short: 'Stealth', summary: 'Wider low-cover stealth envelope and +25% faster boost recharge.' },
  heavy_winch: { id: 'heavy_winch', name: 'Twin-Reel Winch', short: 'Twin Winch', summary: '+35% winch lift speed, wider skyhook ring, zero cargo inertia.' }
};
export const UPGRADES = [
  { id: 'armor', name: 'Guardian armor', icon: 'shield', tag: 'STAY IN THE FIGHT', description: '+40 maximum hull. A full repair at every extraction. Rank 3 unlocks a Specialist Keystone.', max: TRACK_MAX_RANK },
  { id: 'guns', name: 'Twin pulse cannons', icon: 'crosshair', tag: 'MAKE EVERY SHOT COUNT', description: 'Two-barrel fire. 35% more damage with every hit. Rank 3 unlocks a Specialist Keystone.', max: TRACK_MAX_RANK },
  { id: 'rotor', name: 'Afterburn engine', icon: 'bolt', tag: 'OWN THE SKY', description: '+20% flight speed. Faster boost recharge. Rank 3 unlocks a Specialist Keystone.', max: TRACK_MAX_RANK },
  { id: 'rockets', name: 'Rocket rack', icon: 'rocket', tag: 'A LITTLE EXTRA FIREPOWER', description: 'Carry 4 more guided rockets. Faster reloads. Rank 3 unlocks a Specialist Keystone.', max: TRACK_MAX_RANK }
];
export const WINGMATE_DOCTRINES = {
  escort: { id: 'escort', name: 'Escort', short: 'ESCORT', description: 'Tight wing cover. Intercepts incoming SAMs and flanking chasers.' },
  breaker: { id: 'breaker', name: 'Breaker', short: 'BREAKER', description: 'Prioritizes shield drones, bombers, and boss emitters.' },
  pathfinder: { id: 'pathfinder', name: 'Pathfinder', short: 'PATHFIND', description: 'Disrupts searchlights, flares threats, and boosts extraction pace.' }
};
export const ENDLESS_PERKS = [
  { id: 'chain_cannons', name: 'Chain-Arc Cannons', tag: 'OFFENSE', description: 'Cannon rounds arc lightning to 1 enemy within 22 m for 55% damage.' },
  { id: 'cryo_rockets', name: 'Cryo Warheads', tag: 'ORDNANCE', description: 'Rockets chill foes (-50% speed for 5s) and tighten reload cycle.' },
  { id: 'overclock_winch', name: 'Overclocked Winch', tag: 'RESCUE', description: '+45% winch speed, +2 m pickup ring, +250 score per pickup.' },
  { id: 'capacitor_hull', name: 'Capacitor Plating', tag: 'DEFENSE', description: '+30 max hull, instant +40 repair, and -25% shield/flare cooldowns.' },
  { id: 'wingman_escort', name: 'Orbital Wing Drone', tag: 'SUPPORT', description: 'Autonomous escort drone fires pulsed bursts at nearby enemies.' },
  { id: 'afterburn_core', name: 'Afterburn Core', tag: 'MOBILITY', description: '+16% top speed, +35% energy recharge, and faster Evade recovery.' }
];
export const DAILY_MUTATORS = {
  none: { id: 'none', name: 'Standard Patrol', tag: 'STANDARD', scoreMult: 1, description: 'Classic district rules and balanced patrol pressure.' },
  blackout_grid: { id: 'blackout_grid', name: 'Blackout Grid', tag: 'STEALTH · +20%', scoreMult: 1.2, description: 'Extra sweep searchlights and dense radar sites across the map.' },
  dense_blizzard: { id: 'dense_blizzard', name: 'Squall Surge', tag: 'STORM · +20%', scoreMult: 1.2, description: 'Stronger crosswinds and rapid weather fronts test every approach.' },
  glass_cannon: { id: 'glass_cannon', name: 'Glass Cannon', tag: 'LETHAL · +25%', scoreMult: 1.25, description: '0.65× enemy armor and 1.65× firepower on all airframes.' },
  twin_boss: { id: 'twin_boss', name: 'Winged Escort', tag: 'BOSS · +30%', scoreMult: 1.3, description: 'Boss arrives with two shielded interceptor escorts.' }
};
export const RISK_MODIFIERS = {
  none: { id: 'none', name: 'Standard', short: 'Standard', scoreMult: 1, description: 'Standard rules, normal cabin drag, and regular patrol pacing.' },
  heavy_cabin: { id: 'heavy_cabin', name: 'Heavy Cabin', short: 'Heavy', scoreMult: 1.15, description: '+15% score. Carrying survivors adds noticeable cargo inertia.' },
  blackout_comms: { id: 'blackout_comms', name: 'Blackout Grid', short: 'Blackout', scoreMult: 1.2, description: '+20% score. Wider EW jammer domes and extra sweep searchlights.' },
  hot_skies: { id: 'hot_skies', name: 'Hot Skies', short: 'Hot Skies', scoreMult: 1.25, description: '+25% score. Faster reinforcements and aggressive Seeker interceptor pods.' }
};
export function dailyMutatorForDate(date = new Date()) {
  const iso = date.toISOString().slice(0, 10);
  let hash = 2166136261;
  for (let i = 0; i < iso.length; i++) {
    hash ^= iso.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const activeIds = ['blackout_grid', 'dense_blizzard', 'glass_cannon', 'twin_boss'];
  const mutatorId = activeIds[(hash >>> 0) % activeIds.length];
  const stage = ((hash >>> 8) % MISSIONS.length + MISSIONS.length) % MISSIONS.length;
  return { dateKey: iso, stage, mutatorId, mutator: DAILY_MUTATORS[mutatorId] };
}
export const CHALLENGE_RIBBONS = [
  { id: 'no_damage', label: 'UNTOUCHED', title: 'No-Damage Clear', description: 'Zero hull damage taken.' },
  { id: 'speed_run', label: 'LIGHTNING', title: 'Speed Clear', description: 'Cleared in under 2:15.' },
  { id: 'perfect_winches', label: 'SURGICAL', title: 'Ace Precision', description: 'Rank S or Perfect Winch.' }
];
export const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
export const dist = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
export const lerp = (a,b,t) => a+(b-a)*t;
export function rng(seed) { return () => { seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
