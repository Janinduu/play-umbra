// What a player has chosen in the settings. Only a few fixed choices, never free text.

export type Prefs = {
  /** 'less' calms every motion; 'full' allows it even if the phone asks for less. Not set: follow the phone. */
  motion?: 'less' | 'full';
  /** False switches the gentle nudges off. */
  nudges?: boolean;
  /** Which gallery: follow the phone ('auto'), or always 'day' or 'night'. */
  gallery?: 'auto' | 'day' | 'night';
  /** True switches the sounds on. They are off until the player asks for them. */
  sound?: boolean;
  /** True once the player has chipped their first cube ever: no more first-time help. */
  met?: boolean;
  /** True once the player has opened the community from the board's join line: it is not offered again. */
  joined?: boolean;
};

/** Reads stored or received settings. Anything that is not one of the known choices is dropped. */
export function readPrefs(raw: unknown): Prefs {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (typeof data !== 'object' || data === null) return {};
  const d = data as Record<string, unknown>;
  const out: Prefs = {};
  if (d.motion === 'less' || d.motion === 'full') out.motion = d.motion;
  if (typeof d.nudges === 'boolean') out.nudges = d.nudges;
  if (d.gallery === 'auto' || d.gallery === 'day' || d.gallery === 'night') out.gallery = d.gallery;
  if (typeof d.sound === 'boolean') out.sound = d.sound;
  if (d.met === true) out.met = true;
  if (d.joined === true) out.joined = true;
  return out;
}

/** The old settings with a change laid over them. */
export function mergePrefs(old: Prefs, change: Prefs): Prefs {
  return readPrefs({ ...old, ...readPrefs(change) });
}
