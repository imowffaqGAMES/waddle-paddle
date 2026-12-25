// The look of each map: its colours, and which animals live there.
export const THEMES = {
  ice: {
    title: 'ICE RIVER', animals: 'Bears and platypuses', big: 'bear', small: 'platypus', bigSays: [],
    ground: 0xe9eef9, shade: 0xc3cde4, halo: 0x9fe6f8, wave: 0xd9f6ff, patch: 0x8fe0f5, slush: 0xe6f8ff, lump: 0xf8fcff,
    bank: [0xcfd8ec, 0xf8fcff, 0xa5dcf2], water: [0x63cbe8, 0x3fb0d9, 0x2f9bca],
    bridge: [0xc98b52, 0xe0a96d, 0xf8fcff], float: [0xf6fbff, 0xb5dcec],
  },
  jungle: {
    title: 'JUNGLE RIVER', animals: 'Hippos and monkeys', big: 'hippo', small: 'monkey',
    bigSays: ['Belly flop!', 'I am NOT a rock!', 'Mud is nice'],
    ground: 0x9bd46f, shade: 0x74b04f, halo: 0xa5ecc8, wave: 0xd6ffe6, patch: 0x86dcb4, slush: 0x6b8f3a, lump: 0x6cc04a,
    bank: [0x7cba57, 0xb07b4a, 0x8a5a35], water: [0x5fc9a2, 0x3dae8c, 0x2c957b],
    bridge: [0x9a6b3c, 0xb98a55, 0xb07b4a], float: [0xd8f0a8, 0x8cbf62],
  },
  desert: {
    title: 'DESERT CANYON', animals: 'Crocodiles and meerkats', big: 'croc', small: 'meerkat',
    bigSays: ['Snap snap!', 'Just a log…', 'So hot today'],
    ground: 0xf6d794, shade: 0xddb56c, halo: 0xb0f0ee, wave: 0xe2fffb, patch: 0x90e2dd, slush: 0xc79a5c, lump: 0xb98a55,
    bank: [0xe3bb72, 0xd98d4e, 0xb5653a], water: [0x62ccd0, 0x3fb3c2, 0x2f9bb3],
    bridge: [0xc77a45, 0xe6a468, 0xd98d4e], float: [0xf7dfb2, 0xcfa165],
  },
  sea: {
    title: 'TROPICAL SEA', animals: 'Sharks and pirate crabs', big: 'shark', small: 'crab',
    bigSays: ['Dun dun… dun dun…', 'I only want a hug', 'Nice feathers!'],
    ground: 0xfdeab8, shade: 0xe6cb8c, halo: 0xb5fbf4, wave: 0xffffff, patch: 0x9df5ea, slush: 0x3f9e7a, lump: 0x4fae6c,
    bank: [0xf0d79b, 0xfff6d8, 0xf0d08f], water: [0x6fe8dc, 0x3fcfdd, 0x27b0dc],
    bridge: [0xc98b52, 0xe0a96d, 0xfff6d8], float: [0xfff6dc, 0x6fd3d8],
  },
};

for (const [name, look] of Object.entries(THEMES)) look.shore = name;

export let theme = THEMES.ice; // the map that is being played now
export function useTheme(name) { theme = THEMES[name] ?? THEMES.ice; }
