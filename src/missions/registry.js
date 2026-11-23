import { MISSIONS } from '../config.js';

const MISSION_SPECS = [
  {
    id: 'harbor-lights',
    shelters: [
      { siteIndex: 0, evacuees: 1, shelterLabel: 'South Quay Clinic' },
      { siteIndex: 1, evacuees: 1, shelterLabel: 'Signal House Roof' },
      { siteIndex: 2, evacuees: 1, shelterLabel: 'Harbor Rescue Tugboat' },
    ],
    farp: { id: 'farp', label: 'East Pier FARP', x: 30, y: 1.5, z: -60, radius: 10 },
    forwardVessel: { id: 'forward-vessel', label: 'Coast Guard Cutter', kind: 'cutter', x: 92, y: 2.0, z: 54, radius: 11 },
    setPiece: {
      id: 'hot-launch',
      title: 'Hot Launch & Cutter Exfil',
      trigger: 'mission_start',
      phases: ['hover_check', 'quay_jammer_clear', 'cutter_exfil'],
    },
    tacticalLinks: {
      radarDisablesSam: false,
      capacitorWeakensBossPylons: false,
      barricadeBlocksRoute: false,
      flakCeilingMeters: null,
      samSuppressSeconds: 45,
      pylonWeakenRatio: 0.35,
    },
    bossProfile: {
      name: 'Harbor Warden',
      health: 320,
      phases: 3,
      signatureKind: 'spotlight_sweep',
      weakpoints: ['port_emitter', 'starboard_emitter', 'searchlight_turret'],
    },
    lightingProfile: {
      tierBudget: 'tactical-diorama-3tier',
      sky: '#10243b',
      haze: '#526c80',
      key: '#ece9e0',
      keyPower: 1.82,
      ambient: 0.64,
      rim: '#b3c2cf',
      rimPower: 0.12,
      exposure: 0.98,
      bloom: 0.25,
    },
    audioProfile: {
      musicFamily: 'base',
      tempoBpm: 94,
      weatherKind: 'none',
      reverbScale: 0.9,
      stemLayers: ['patrol', 'combat', 'boss'],
    },
    progressionReward: {
      wingsPossible: 3,
      upgradeSlots: 1,
      trackCap: 3,
      unlockLabel: 'Stage 01 Harbor Sortie Credit',
      keystoneEligible: false,
    },
  },
  {
    id: 'neon-crossing',
    shelters: [
      { siteIndex: 0, evacuees: 1, shelterLabel: 'West Lockhouse Roof' },
      { siteIndex: 1, evacuees: 1, shelterLabel: 'Elevated Skytrain' },
      { siteIndex: 2, evacuees: 1, shelterLabel: 'North Viaduct Tower' },
      { siteIndex: 3, evacuees: 1, shelterLabel: 'East Canal Terminal' },
    ],
    farp: { id: 'farp', label: 'East Canal FARP', x: 30, y: 1.5, z: 35, radius: 10 },
    forwardVessel: { id: 'forward-vessel', label: 'Canal Command Launch', kind: 'cutter', x: 52, y: 1.8, z: 0, radius: 10 },
    setPiece: {
      id: 'runaway-express',
      title: 'Runaway Express Barricade',
      trigger: 'first_rescue_or_20s',
      phases: ['rail_barricade_breach', 'train_intercept', 'viaduct_exfil'],
    },
    tacticalLinks: {
      radarDisablesSam: true,
      capacitorWeakensBossPylons: true,
      barricadeBlocksRoute: true,
      flakCeilingMeters: 24,
      samSuppressSeconds: 45,
      pylonWeakenRatio: 0.35,
    },
    bossProfile: {
      name: 'Crosswind',
      health: 400,
      phases: 3,
      signatureKind: 'corridor',
      weakpoints: ['port_emitter', 'starboard_emitter', 'turbine_duct'],
    },
    lightingProfile: {
      tierBudget: 'tactical-diorama-3tier',
      sky: '#101b38',
      haze: '#465e80',
      key: '#d3ddeb',
      keyPower: 1.88,
      ambient: 0.69,
      rim: '#a0b5cc',
      rimPower: 0.18,
      exposure: 0.98,
      bloom: 0.31,
    },
    audioProfile: {
      musicFamily: 'base',
      tempoBpm: 94,
      weatherKind: 'none',
      reverbScale: 1.0,
      stemLayers: ['patrol', 'combat', 'boss'],
    },
    progressionReward: {
      wingsPossible: 3,
      upgradeSlots: 1,
      trackCap: 3,
      unlockLabel: 'Stage 02 Canal Sortie Credit',
      keystoneEligible: false,
    },
  },
  {
    id: 'afterlight',
    shelters: [
      { siteIndex: 0, evacuees: 1, shelterLabel: 'North Shore Convoy' },
      { siteIndex: 1, evacuees: 1, shelterLabel: 'Substation Watchtower' },
      { siteIndex: 2, evacuees: 1, shelterLabel: 'East Island Beacon' },
      { siteIndex: 3, evacuees: 1, shelterLabel: 'Generating Station Deck' },
      { siteIndex: 4, evacuees: 1, shelterLabel: 'Lifeboat Station Pier' },
    ],
    farp: { id: 'farp', label: 'West Island FARP', x: -54, y: 1.5, z: -44, radius: 10 },
    forwardVessel: { id: 'forward-vessel', label: 'Afterlight Lifeboat Cutter', kind: 'lifeboat', x: 32, y: 1.8, z: -8, radius: 11 },
    setPiece: {
      id: 'grid-blackout',
      title: 'Grid Blackout & Lifeboat Choice',
      trigger: 'blackout_arrival_or_half_rescued',
      phases: ['power_on', 'grid_blackout', 'capacitor_restore_or_stealth_exfil'],
    },
    tacticalLinks: {
      radarDisablesSam: true,
      capacitorWeakensBossPylons: true,
      barricadeBlocksRoute: false,
      flakCeilingMeters: 24,
      samSuppressSeconds: 45,
      pylonWeakenRatio: 0.35,
    },
    bossProfile: {
      name: 'Blackout',
      health: 480,
      phases: 3,
      signatureKind: 'emp',
      weakpoints: ['port_emitter', 'starboard_emitter', 'emp_capacitor_ring'],
    },
    lightingProfile: {
      tierBudget: 'tactical-diorama-3tier',
      sky: '#081225',
      haze: '#30435e',
      key: '#d4e1f1',
      keyPower: 2.2,
      ambient: 0.66,
      rim: '#c4ccd4',
      rimPower: 0.18,
      exposure: 1.0,
      bloom: 0.31,
    },
    audioProfile: {
      musicFamily: 'base',
      tempoBpm: 94,
      weatherKind: 'none',
      reverbScale: 1.05,
      stemLayers: ['patrol', 'combat', 'boss'],
    },
    progressionReward: {
      wingsPossible: 3,
      upgradeSlots: 1,
      trackCap: 3,
      unlockLabel: 'Stage 03 Afterlight Slice Credit',
      keystoneEligible: false,
    },
  },
  {
    id: 'ember-ridge',
    shelters: [
      { siteIndex: 0, evacuees: 1, shelterLabel: 'Canyon Ore Convoy' },
      { siteIndex: 1, evacuees: 1, shelterLabel: 'West Basin Outpost' },
      { siteIndex: 2, evacuees: 2, shelterLabel: 'Copper Ridge Shelter' },
      { siteIndex: 3, evacuees: 1, shelterLabel: 'East Quarry Terrace' },
      { siteIndex: 5, evacuees: 1, shelterLabel: 'South Ravine Camp' },
    ],
    farp: { id: 'farp', label: 'East Terrace FARP', x: 67, y: 1.5, z: -2, radius: 10 },
    forwardVessel: null,
    setPiece: {
      id: 'canyon-sam-lock',
      title: 'High-Altitude SAM Ceiling',
      trigger: 'altitude_above_22m',
      phases: ['low_canyon_mask', 'radar_dome_strike', 'ridgekeeper_ambush'],
    },
    tacticalLinks: {
      radarDisablesSam: true,
      capacitorWeakensBossPylons: true,
      barricadeBlocksRoute: false,
      flakCeilingMeters: 24,
      samSuppressSeconds: 45,
      pylonWeakenRatio: 0.35,
    },
    bossProfile: {
      name: 'Ridgekeeper',
      health: 560,
      phases: 3,
      signatureKind: 'mortar',
      weakpoints: ['port_emitter', 'starboard_emitter', 'mortar_rack'],
    },
    lightingProfile: {
      tierBudget: 'tactical-diorama-3tier',
      sky: '#5189a2',
      haze: '#a6bdc6',
      key: '#fff0d9',
      keyPower: 3.15,
      ambient: 0.69,
      rim: '#bdcbd4',
      rimPower: 0.12,
      exposure: 1.0,
      bloom: 0.25,
    },
    audioProfile: {
      musicFamily: 'canyon',
      tempoBpm: 94,
      weatherKind: 'none',
      reverbScale: 1.15,
      stemLayers: ['patrol', 'combat', 'boss'],
    },
    progressionReward: {
      wingsPossible: 3,
      upgradeSlots: 1,
      trackCap: 3,
      unlockLabel: 'Stage 04 Canyon Sortie Credit',
      keystoneEligible: false,
    },
  },
  {
    id: 'frostline',
    shelters: [
      { siteIndex: 0, evacuees: 1, shelterLabel: 'Glacier West Station' },
      { siteIndex: 1, evacuees: 1, shelterLabel: 'Fjord Research Train' },
      { siteIndex: 2, evacuees: 1, shelterLabel: 'Cableway Overlook' },
      { siteIndex: 3, evacuees: 2, shelterLabel: 'North Ridge Shelter' },
      { siteIndex: 4, evacuees: 1, shelterLabel: 'East Ice Terminal' },
      { siteIndex: 5, evacuees: 1, shelterLabel: 'South Glacier Annex' },
    ],
    farp: { id: 'farp', label: 'Glacier Outpost FARP', x: 65, y: 1.5, z: 65, radius: 10 },
    forwardVessel: { id: 'forward-vessel', label: 'Fjord Support Cutter', kind: 'cutter', x: -20, y: 1.8, z: -10, radius: 10 },
    setPiece: {
      id: 'frostline-gondola',
      title: 'Stranded Gondola & Whiteout Front',
      trigger: 'gondola_approach',
      phases: ['thermal_icing_warn', 'gondola_winch', 'whiteout_squall'],
    },
    tacticalLinks: {
      radarDisablesSam: true,
      capacitorWeakensBossPylons: true,
      barricadeBlocksRoute: false,
      flakCeilingMeters: 24,
      samSuppressSeconds: 45,
      pylonWeakenRatio: 0.35,
    },
    bossProfile: {
      name: 'Whiteout',
      health: 640,
      phases: 3,
      signatureKind: 'frost',
      weakpoints: ['port_emitter', 'starboard_emitter', 'cryo_core'],
    },
    lightingProfile: {
      tierBudget: 'tactical-diorama-3tier',
      sky: '#273b56',
      haze: '#90a4b2',
      key: '#e0e9f0',
      keyPower: 1.78,
      ambient: 0.91,
      rim: '#b6c6d2',
      rimPower: 0.1,
      exposure: 0.98,
      bloom: 0.25,
    },
    audioProfile: {
      musicFamily: 'cold',
      tempoBpm: 94,
      weatherKind: 'snow',
      reverbScale: 0.95,
      stemLayers: ['patrol', 'combat', 'boss'],
    },
    progressionReward: {
      wingsPossible: 3,
      upgradeSlots: 1,
      trackCap: 3,
      unlockLabel: 'Stage 05 Alpine Sortie Credit',
      keystoneEligible: false,
    },
  },
  {
    id: 'dawn-citadel',
    shelters: [
      { siteIndex: 0, evacuees: 1, shelterLabel: 'West Gatehouse' },
      { siteIndex: 2, evacuees: 2, shelterLabel: 'North Crown Bastion' },
      { siteIndex: 4, evacuees: 2, shelterLabel: 'East Rampart Shelter' },
      { siteIndex: 5, evacuees: 1, shelterLabel: 'South Watch Terrace' },
      { siteIndex: 6, evacuees: 1, shelterLabel: 'Citadel Supply Convoy' },
      { siteIndex: 7, evacuees: 1, shelterLabel: 'Inner Keep Heliport' },
    ],
    farp: { id: 'farp', label: 'Bastion Gate FARP', x: -20, y: 1.5, z: -52, radius: 10 },
    forwardVessel: null,
    setPiece: {
      id: 'citadel-breach',
      title: 'Citadel Siege Perimeter',
      trigger: 'outer_ring_entry',
      phases: ['outer_flak_ring', 'capacitor_breach', 'terrace_assault'],
    },
    tacticalLinks: {
      radarDisablesSam: true,
      capacitorWeakensBossPylons: true,
      barricadeBlocksRoute: true,
      flakCeilingMeters: 24,
      samSuppressSeconds: 45,
      pylonWeakenRatio: 0.35,
    },
    bossProfile: {
      name: 'Daybreak',
      health: 720,
      phases: 3,
      signatureKind: 'armor_shift',
      weakpoints: ['port_emitter', 'starboard_emitter', 'dorsal_armor_core'],
    },
    lightingProfile: {
      tierBudget: 'tactical-diorama-3tier',
      sky: '#566986',
      haze: '#a5a5a3',
      key: '#ffe1bd',
      keyPower: 2.85,
      ambient: 0.65,
      rim: '#b5becb',
      rimPower: 0.12,
      exposure: 0.98,
      bloom: 0.25,
    },
    audioProfile: {
      musicFamily: 'canyon',
      tempoBpm: 94,
      weatherKind: 'none',
      reverbScale: 1.1,
      stemLayers: ['patrol', 'combat', 'boss'],
    },
    progressionReward: {
      wingsPossible: 3,
      upgradeSlots: 1,
      trackCap: 3,
      unlockLabel: 'Stage 06 Citadel Sortie Credit',
      keystoneEligible: false,
    },
  },
  {
    id: 'rainfall-basin',
    shelters: [
      { siteIndex: 0, evacuees: 2, shelterLabel: 'Northwest Floodgate' },
      { siteIndex: 2, evacuees: 2, shelterLabel: 'North Spillway Control' },
      { siteIndex: 3, evacuees: 1, shelterLabel: 'Northeast Hydro Plant' },
      { siteIndex: 5, evacuees: 1, shelterLabel: 'Central Lockhouse' },
      { siteIndex: 7, evacuees: 2, shelterLabel: 'Southeast Delta Works' },
      { siteIndex: 8, evacuees: 1, shelterLabel: 'Delta Rescue Boat' },
    ],
    farp: { id: 'farp', label: 'Northeast Floodbank FARP', x: 58, y: 1.5, z: -34, radius: 10 },
    forwardVessel: { id: 'forward-vessel', label: 'Delta Response Barge', kind: 'cutter', x: -33, y: 1.8, z: -40, radius: 10 },
    setPiece: {
      id: 'spillway-surge',
      title: 'Spillway Flood Surge',
      trigger: 'half_evacuated',
      phases: ['sluice_alarm', 'urgent_low_pad_evac', 'downpour_storm'],
    },
    tacticalLinks: {
      radarDisablesSam: true,
      capacitorWeakensBossPylons: true,
      barricadeBlocksRoute: false,
      flakCeilingMeters: 24,
      samSuppressSeconds: 45,
      pylonWeakenRatio: 0.35,
    },
    bossProfile: {
      name: 'Downpour',
      health: 800,
      phases: 3,
      signatureKind: 'lightning',
      weakpoints: ['port_emitter', 'starboard_emitter', 'arc_capacitor'],
    },
    lightingProfile: {
      tierBudget: 'tactical-diorama-3tier',
      sky: '#283c4a',
      haze: '#657a86',
      key: '#d8e2e6',
      keyPower: 1.32,
      ambient: 1.0,
      rim: '#a7bbc8',
      rimPower: 0.1,
      exposure: 1.0,
      bloom: 0.24,
    },
    audioProfile: {
      musicFamily: 'base',
      tempoBpm: 94,
      weatherKind: 'rain',
      reverbScale: 0.95,
      stemLayers: ['patrol', 'combat', 'boss'],
    },
    progressionReward: {
      wingsPossible: 3,
      upgradeSlots: 1,
      trackCap: 3,
      unlockLabel: 'Stage 07 Spillway Sortie Credit',
      keystoneEligible: false,
    },
  },
  {
    id: 'wildfire-reach',
    shelters: [
      { siteIndex: 0, evacuees: 2, shelterLabel: 'West Fire Tower' },
      { siteIndex: 2, evacuees: 2, shelterLabel: 'North Ridge Lookout' },
      { siteIndex: 3, evacuees: 2, shelterLabel: 'Northeast Ranger Cabin' },
      { siteIndex: 5, evacuees: 1, shelterLabel: 'West Timber Depot' },
      { siteIndex: 8, evacuees: 2, shelterLabel: 'East Fireline Shelter' },
      { siteIndex: 9, evacuees: 1, shelterLabel: 'East-Road Tender' },
    ],
    farp: { id: 'farp', label: 'North Timber FARP', x: -8, y: 1.5, z: -64, radius: 10 },
    forwardVessel: null,
    setPiece: {
      id: 'wildfire-tender-escort',
      title: 'Moving Fireline & Tender Escort',
      trigger: 'tender_dispatch',
      phases: ['east_road_linkup', 'bridge_fireline_cool', 'firebrand_pursuit'],
    },
    tacticalLinks: {
      radarDisablesSam: true,
      capacitorWeakensBossPylons: true,
      barricadeBlocksRoute: true,
      flakCeilingMeters: 24,
      samSuppressSeconds: 45,
      pylonWeakenRatio: 0.35,
    },
    bossProfile: {
      name: 'Firebrand',
      health: 880,
      phases: 3,
      signatureKind: 'thermal',
      weakpoints: ['port_emitter', 'starboard_emitter', 'thermal_intake'],
    },
    lightingProfile: {
      tierBudget: 'tactical-diorama-3tier',
      sky: '#453945',
      haze: '#91786c',
      key: '#f4c8a4',
      keyPower: 2.35,
      ambient: 0.74,
      rim: '#b1bac4',
      rimPower: 0.12,
      exposure: 0.98,
      bloom: 0.32,
    },
    audioProfile: {
      musicFamily: 'hot',
      tempoBpm: 94,
      weatherKind: 'embers',
      reverbScale: 0.85,
      stemLayers: ['patrol', 'combat', 'boss'],
    },
    progressionReward: {
      wingsPossible: 3,
      upgradeSlots: 1,
      trackCap: 3,
      unlockLabel: 'Stage 08 Fireline Sortie Credit',
      keystoneEligible: false,
    },
  },
  {
    id: 'polar-crown',
    shelters: [
      { siteIndex: 0, evacuees: 2, shelterLabel: 'Northwest Ice Camp' },
      { siteIndex: 3, evacuees: 2, shelterLabel: 'North Polar Observatory' },
      { siteIndex: 4, evacuees: 2, shelterLabel: 'Northeast Shelf Relay' },
      { siteIndex: 6, evacuees: 2, shelterLabel: 'Southeast Ice Berth' },
      { siteIndex: 9, evacuees: 2, shelterLabel: 'Lagoon Spire Shelter' },
      { siteIndex: 10, evacuees: 1, shelterLabel: 'Arctic Research Train' },
    ],
    farp: { id: 'farp', label: 'North Shelf FARP', x: -2, y: 1.5, z: -70, radius: 10 },
    forwardVessel: null,
    setPiece: {
      id: 'polar-icebreaker',
      title: 'Icebreaker Trench & Borealis EMP',
      trigger: 'convoy_entry',
      phases: ['calving_trench_escort', 'whiteout_beacon_nav', 'borealis_emp_pulse'],
    },
    tacticalLinks: {
      radarDisablesSam: true,
      capacitorWeakensBossPylons: true,
      barricadeBlocksRoute: false,
      flakCeilingMeters: 24,
      samSuppressSeconds: 45,
      pylonWeakenRatio: 0.35,
    },
    bossProfile: {
      name: 'Borealis',
      health: 960,
      phases: 3,
      signatureKind: 'aurora',
      weakpoints: ['port_emitter', 'starboard_emitter', 'aurora_prism_array'],
    },
    lightingProfile: {
      tierBudget: 'tactical-diorama-3tier',
      sky: '#42647c',
      haze: '#b1c5cd',
      key: '#eef3f6',
      keyPower: 2.35,
      ambient: 0.86,
      rim: '#b8cad5',
      rimPower: 0.12,
      exposure: 0.98,
      bloom: 0.22,
    },
    audioProfile: {
      musicFamily: 'cold',
      tempoBpm: 94,
      weatherKind: 'snow',
      reverbScale: 1.0,
      stemLayers: ['patrol', 'combat', 'boss'],
    },
    progressionReward: {
      wingsPossible: 3,
      upgradeSlots: 1,
      trackCap: 3,
      unlockLabel: 'Tier-3 Specialist Keystone Slot I',
      keystoneEligible: true,
    },
  },
  {
    id: 'stormbreak-caldera',
    shelters: [
      { siteIndex: 0, evacuees: 2, shelterLabel: 'West Transfer Hall' },
      { siteIndex: 2, evacuees: 2, shelterLabel: 'West Flank Shelter' },
      { siteIndex: 5, evacuees: 2, shelterLabel: 'North Rim Telemetry' },
      { siteIndex: 6, evacuees: 3, shelterLabel: 'Caldera Intake Core' },
      { siteIndex: 8, evacuees: 1, shelterLabel: 'South Basalt Rig' },
      { siteIndex: 10, evacuees: 1, shelterLabel: 'Southwest Thermal Bunker' },
      { siteIndex: 11, evacuees: 1, shelterLabel: 'Caldera Evacuation Convoy' },
    ],
    farp: { id: 'farp', label: 'North Basalt FARP', x: -14, y: 1.5, z: -52, radius: 10 },
    forwardVessel: null,
    setPiece: {
      id: 'caldera-finale',
      title: '3-Phase Caldera Evacuation Finale',
      trigger: 'outer_stations_engaged',
      phases: ['outer_station_evac', 'intake_hall_eruption', 'tempest_core_hot_exfil'],
    },
    tacticalLinks: {
      radarDisablesSam: true,
      capacitorWeakensBossPylons: true,
      barricadeBlocksRoute: true,
      flakCeilingMeters: 24,
      samSuppressSeconds: 45,
      pylonWeakenRatio: 0.35,
    },
    bossProfile: {
      name: 'Tempest',
      health: 1040,
      phases: 3,
      signatureKind: 'caldera_multi',
      weakpoints: ['port_emitter', 'starboard_emitter', 'caldera_shield_pylons'],
    },
    lightingProfile: {
      tierBudget: 'tactical-diorama-3tier',
      sky: '#322e43',
      haze: '#82777c',
      key: '#edc5b1',
      keyPower: 2.15,
      ambient: 0.7,
      rim: '#aeb7c5',
      rimPower: 0.14,
      exposure: 0.98,
      bloom: 0.34,
    },
    audioProfile: {
      musicFamily: 'hot',
      tempoBpm: 94,
      weatherKind: 'ash',
      reverbScale: 1.05,
      stemLayers: ['patrol', 'combat', 'boss'],
    },
    progressionReward: {
      wingsPossible: 3,
      upgradeSlots: 1,
      trackCap: 3,
      unlockLabel: 'Tier-3 Specialist Keystone Slot II & Storm Surge',
      keystoneEligible: true,
    },
  },
];

function clonePlatform(platform) {
  if (!platform) return null;
  return {
    ...platform,
    path: Array.isArray(platform.path) ? platform.path.map(pt => ({ ...pt })) : undefined,
  };
}

function buildMissionDefinition(mission, spec) {
  const base = { ...mission.base };
  const shelterGroups = spec.shelters.map(({ siteIndex, evacuees, shelterLabel }) => {
    const src = mission.sites[siteIndex];
    if (!src) {
      throw new Error(`Invalid shelter siteIndex ${siteIndex} for mission ${spec.id}`);
    }
    return {
      x: src.x,
      z: src.z,
      y: src.y,
      evacuees,
      shelterLabel,
      platform: clonePlatform(src.platform),
    };
  });

  return {
    index: mission.index,
    id: spec.id,
    name: mission.name,
    mapKind: mission.mapKind,
    seed: mission.seed,
    base,
    shelterGroups,
    extractionZones: {
      home: {
        id: 'home',
        label: 'Home Base Helipad',
        x: base.x,
        y: base.y,
        z: base.z,
        radius: 10,
      },
      farp: spec.farp ? { ...spec.farp } : null,
      forwardVessel: spec.forwardVessel ? { ...spec.forwardVessel } : null,
    },
    setPiece: {
      ...spec.setPiece,
      phases: [...spec.setPiece.phases],
    },
    tacticalLinks: { ...spec.tacticalLinks },
    bossProfile: {
      ...spec.bossProfile,
      weakpoints: [...spec.bossProfile.weakpoints],
    },
    lightingProfile: { ...spec.lightingProfile },
    audioProfile: {
      ...spec.audioProfile,
      stemLayers: [...spec.audioProfile.stemLayers],
    },
    progressionReward: { ...spec.progressionReward },
  };
}

export const MISSION_REGISTRY = MISSIONS.map((mission, index) =>
  buildMissionDefinition(mission, MISSION_SPECS[index])
);

const LOOKUP_BY_ID = new Map();
const LOOKUP_BY_KIND = new Map();
const LOOKUP_BY_NAME = new Map();

for (const def of MISSION_REGISTRY) {
  LOOKUP_BY_ID.set(def.id, def);
  LOOKUP_BY_KIND.set(def.mapKind, def);
  LOOKUP_BY_NAME.set(def.name.toLowerCase(), def);
}

/** Look up a MissionDefinition by 0..9 stage index, numeric string, id, mapKind, or name. */
export function getMissionDefinition(stageOrKind) {
  if (typeof stageOrKind === 'number') {
    if (!Number.isInteger(stageOrKind) || stageOrKind < 0 || stageOrKind >= MISSION_REGISTRY.length) {
      return null;
    }
    return MISSION_REGISTRY[stageOrKind];
  }
  if (typeof stageOrKind === 'string') {
    const trimmed = stageOrKind.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) {
      const idx = Number(trimmed);
      return idx >= 0 && idx < MISSION_REGISTRY.length ? MISSION_REGISTRY[idx] : null;
    }
    const lower = trimmed.toLowerCase();
    return (
      LOOKUP_BY_ID.get(lower) ??
      LOOKUP_BY_KIND.get(lower) ??
      LOOKUP_BY_NAME.get(lower) ??
      null
    );
  }
  return null;
}

/** Sum evacuees across a MissionDefinition's shelterGroups or legacy sites array. */
export function missionEvacueeCount(missionOrDef) {
  const target =
    typeof missionOrDef === 'number' || typeof missionOrDef === 'string'
      ? getMissionDefinition(missionOrDef)
      : missionOrDef;
  if (!target || typeof target !== 'object') return 0;
  const list = Array.isArray(target.shelterGroups)
    ? target.shelterGroups
    : Array.isArray(target.sites)
      ? target.sites
      : null;
  if (!list) return 0;
  let total = 0;
  for (const site of list) {
    const count = site?.evacuees ?? 1;
    total += Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 1;
  }
  return total;
}

const BIOME_BUILDERS = new Map();

function normalizeMapKind(mapKind) {
  if (typeof mapKind === 'string') return mapKind.trim().toLowerCase();
  if (mapKind && typeof mapKind === 'object' && typeof mapKind.mapKind === 'string') {
    return mapKind.mapKind.trim().toLowerCase();
  }
  return '';
}

/** Register a lazy biome builder callback for a given mapKind. */
export function registerBiomeBuilder(mapKind, fn) {
  const kind = normalizeMapKind(mapKind);
  if (!kind || typeof fn !== 'function') return false;
  BIOME_BUILDERS.set(kind, fn);
  return true;
}

/** Retrieve a previously registered biome builder callback, or null. */
export function getRegisteredBiomeBuilder(mapKind) {
  const kind = normalizeMapKind(mapKind);
  if (!kind) return null;
  return BIOME_BUILDERS.get(kind) ?? null;
}

/** Node-safe async hook returning any registered biome builder for mapKind or null. */
export async function preloadMissionBiomeArt(mapKind) {
  return getRegisteredBiomeBuilder(mapKind);
}
