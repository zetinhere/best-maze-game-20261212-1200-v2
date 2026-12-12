// The eight chapters of Echo Twin. Each one adds exactly one new idea, then the
// last two combine everything, so the run gets harder for a reason you can name.
export const LEVELS = [
  { name: 'Two Doors',        w: 9,  h: 9,  braid: 0.34, shards: false, portals: 0, currents: 0, slick: 0, shutters: 0, charms: 2,
    lesson: 'One set of keys moves both moths. Luna (right) is mirrored left-to-right.' },
  { name: 'Sun & Moon Shards', w: 11, h: 10, braid: 0.34, shards: true,  portals: 0, currents: 0, slick: 0, shutters: 0, charms: 2,
    lesson: 'Both doors stay locked until each moth carries its shard home.' },
  { name: 'Ring Portals',     w: 11, h: 11, braid: 0.28, shards: true,  portals: 1, currents: 0, slick: 0, shutters: 0, charms: 2,
    lesson: 'Step into a ring and its twin spits you out across the maze.' },
  { name: 'River Currents',   w: 12, h: 11, braid: 0.34, shards: true,  portals: 1, currents: 5, slick: 0, shutters: 0, charms: 3,
    lesson: 'Blue arrows are currents: they carry a moth one extra cell.' },
  { name: 'Shutter Gates',    w: 12, h: 12, braid: 0.34, shards: true,  portals: 1, currents: 4, slick: 0, shutters: 4, shutterPeriod: 4, charms: 3,
    lesson: 'Barred gates open and close every few moves. Time your crossing.' },
  { name: 'Frost Slicks',     w: 12, h: 11, braid: 0.28, shards: true,  portals: 1, currents: 4, slick: 6, shutters: 3, shutterPeriod: 5, charms: 3,
    lesson: 'Pale frost will not let a moth stop: it slides until it can.' },
  { name: 'The Long Mirror',  w: 13, h: 12, braid: 0.34, shards: true,  portals: 2, currents: 6, slick: 6, shutters: 4, shutterPeriod: 4, charms: 4,
    lesson: 'Everything you have learned, in a maze wide enough to get lost in.' },
  { name: 'Echo Twin',        w: 14, h: 12, braid: 0.30, shards: true,  portals: 2, currents: 7, slick: 8, shutters: 5, shutterPeriod: 4, charms: 4,
    lesson: 'The final pair of doors. Bring both moths home together.' },
];
export const LEVEL_COUNT = LEVELS.length;
