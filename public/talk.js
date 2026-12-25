// What the animals say. Every character has its own lines.
import { sketch } from '/pencil.js';
import { theme } from '/themes.js';

const LINES = {
  bear: {
    sleepy: ['Zzz…', '*yawn*', 'Five more minutes'], grumpy: ['Hmpf.', 'MY river!', 'Shoo!'],
    silly: ['Wheee!', 'I am a boat!', 'Boop!'], shy: ['Oh… hi', 'Don\'t look!', '*hides*'],
    curious: ['Ooh, what\'s that?', 'Are you a snack?', 'Nice boat!'], angry: ['COME BACK!', 'Grrr!', 'My nose!'],
  },
  fish: {
    dreamy: ['La la la…', 'So blue…'], scared: ['Eek!', 'Not me!', 'Nope nope'],
    proud: ['Look at me!', 'So shiny!'], silly: ['Round and round!', 'Which way?'],
  },
  swimmer: {
    cool: ['Chill…', 'Nice waves', 'No rush'], sleepy: ['Zzz…', 'Zzz… fish…'],
    nervous: ['Who\'s there?', 'Not too close!'], fancy: ['Lovely weather', 'More tea?'],
  },
  thrower: { naughty: ['Hehehe!', 'Catch!', 'Fish for you!', 'My island!'] },
  guide: {
    way: ['This way!', 'Follow the arrow!', 'Over here!'], bridge: ['Under the bridge!', 'Straight on!'],
    lost: ['Lost? This way!', 'Follow me!', 'I know the way!', 'Turn around!'],
  },
  fan: {
    loud: ['GO GO GO!', 'FASTER!', 'YOU CAN DO IT!'], dancer: ['Woo!', 'Shake it!', 'La la!'],
    dozer: ['Huh? Go!', 'I\'m awake!', 'Did we win?'], asleep: ['Zzz…', 'Zzz… go…'],
  },
};

export const lineFor = (animal, mood) => {
  let lines = LINES[animal][mood] ?? ['Hi!'];
  // Every map's big animal also has a few lines of its own.
  if (animal === 'bear' && mood !== 'angry' && mood !== 'sleepy') lines = [...lines, ...theme.bigSays];
  return lines[Math.floor(Math.random() * lines.length)];
};

// A hand-drawn bubble. Its tip points at (0, 0).
export function createBubble(scene, message, font) {
  const text = scene.add.text(0, -46, message, { fontFamily: font, fontSize: 34, fontStyle: 'bold', color: '#1b2036' }).setOrigin(0.5);
  const w = text.width + 38, g = sketch(scene), tip = [{ x: -13, y: -24 }, { x: 0, y: 0 }, { x: 13, y: -24 }];
  g.fillStyle(0x1b2036).fillRoundedRect(-w / 2 - 5, -77, w + 10, 60, 28);
  g.fillPoints([{ x: -20, y: -24 }, { x: 0, y: 9 }, { x: 20, y: -24 }], true);
  g.fillStyle(0xffffff).fillRoundedRect(-w / 2, -72, w, 50, 24).fillPoints(tip, true);
  return scene.add.container(0, 0, [g, text]);
}
