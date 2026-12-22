/** Hangi bisiklette hangi parça var: katalog bisikleti -> paketlerdeki parça adları. */
const DH = { stem: 'stem_dm', grip: 'grip_lock', saddle: 'saddle_dh', tilt: 0.16, crank: 'crank_dh', ring: 'ring_34', guide: 'guide_dh', cass: 'cass_dh7', mech: 'mech_dh', pedal: 'pedal_alloy', hubR: 'hubR_157' };
const TRAIL = { stem: 'stem_trail', grip: 'grip_lock', saddle: 'saddle_trail', tilt: 0.03, crank: 'crank_trail', ring: 'ring_32', guide: 'guide_trail', cass: 'cass_12', mech: 'mech_12', pedal: 'pedal_alloy', hubR: 'hubR_148' };
const DIRT = { stem: 'stem_dj', grip: 'grip_dj', saddle: 'saddle_dj', tilt: 0.24, crank: 'crank_dj', pedal: 'pedal_comp', hubR: 'hubR_135' };
export const KIT = {
  firtina: DH, ida: DH, kartal: { ...DH, tilt: 0.12 },
  sahin: { ...TRAIL, saddle: 'saddle_dh', tilt: 0.10 }, poyraz: TRAIL, kackar: TRAIL, yoruk: { ...TRAIL, pedal: 'pedal_comp' },
  taklaci: { ...DIRT, ring: 'ring_30', cass: 'cog_14', pedal: 'pedal_alloy' }, keci: { ...DIRT, ring: 'ring_28', cass: 'cog_13' }, cakal: { ...DIRT, ring: 'ring_25', cass: 'cog_11' },
  marti: { stem: 'stem_basic', grip: 'grip_basic', saddle: 'saddle_basic', tilt: 0, crank: 'crank_basic', ring: 'ring_32', cass: 'cass_9', mech: 'mech_basic', pedal: 'pedal_basic', hubR: 'hubR_135' },
};
/** Fren türü -> kol, kaliper, disk deseni. */
export const BRAKE = { mech: { lever: 'lever_mech', cal: 'cal_mech', rotor: 160 }, hyd2: { lever: 'lever_h2', cal: 'cal_h2', rotor: 180 }, hyd4: { lever: 'lever_h4', cal: 'cal_h4', rotor: 203 } };
export const NATIVE_ROTOR = 0.203; // kadro ve çatal kulakları bu çapa göre; daha küçük disk bu çapa büyütülür, büyüğünde araya takoz girer
