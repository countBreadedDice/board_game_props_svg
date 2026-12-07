// dump DOM from a headless screenshot of the playroom and inspect pawn placement
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';

const OUT = 'C:\\Users\\Maxim\\AppData\\Local\\Temp\\opencode\\dom3.html';
const edge = process.env.ProgramFiles_x86
  ? `${process.env.ProgramFiles_x86}\\Microsoft\\Edge\\Application\\msedge.exe`
  : 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

if (!existsSync(OUT)) {
  spawnSync('cmd.exe', ['/c', `"${edge}" --headless --disable-gpu --virtual-time-budget=3000 --dump-dom file:///N:/Projects/personal/board_game_props_svg/dist/play/index.html > "${OUT}" 2>nul`]);
}
const s = readFileSync(OUT, 'utf8');
console.log('dump length:', s.length);

for (const m of s.matchAll(/<bg-pawn[^>]*>(?=(<svg))?/g)) console.log('pawn tag:', m[0]);
for (const m of s.matchAll(/<bg-pawn[^>]*style="([^"]*)"/g)) console.log('pawn style:', m[1]);

const boardSvg = s.match(/<bg-board[^>]*>[\s\S]{0,400}/);
console.log('board start:', boardSvg ? boardSvg[0].slice(0, 220).replace(/\n/g, ' ') : 'n/a');

// how many cells rendered, sample last-cell coords
const cells = [...s.matchAll(/class="cell[^"]*" data-q="(\d+)" data-r="(-?\d+)"/g)];
console.log('cells:', cells.length, '| q6 entries:', cells.filter(c => c[1] === '6').map(c => `${c[1]},${c[2]}`).join(' '));

// any console-visible errors? check for un-rendered custom elements fallback
console.log('has bg-die:', s.includes('<bg-die'));
