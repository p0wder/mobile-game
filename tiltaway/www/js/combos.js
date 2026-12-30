// The combo book: what each combo is called, how to make it and what it earns. Ids come from reward() in core.js.
export const COMBOS = [
  { id: 'crash', name: 'Kaboom', how: 'Get three blocks of one color touching', earns: 'They explode' },
  { id: 'mega', name: 'Mega blast', how: 'Get four or more of one color touching', earns: 'Everything around them goes too' },
  { id: 'double', name: 'Double', how: 'Clear two lines at once', earns: 'Earns a bomb', gem: 'bomb' },
  { id: 'hot', name: 'Hot streak', how: 'Clear five times, never missing three drops in a row', earns: 'Earns a bomb', gem: 'bomb' },
  { id: 'triple', name: 'Triple', how: 'Clear three or more lines at once', earns: 'Earns lightning', gem: 'bolt' },
  { id: 'chain', name: 'Chain', how: 'Clear twice in one tilt', earns: 'Earns lightning', gem: 'bolt' },
  { id: 'color', name: 'Color burst', how: 'Fill a line with one color', earns: 'That color clears everywhere' },
  { id: 'bang', name: 'Big bang', how: 'Set off one bomb or lightning with another', earns: 'Double points' },
  { id: 'clean', name: 'Clean board', how: 'Clear every last block', earns: 'Earns 300 points and a free tilt' },
];
