// Driver names for the lite version: nobody types a name, so nothing personal or rude can reach other players.
// Two words from these lists, like "Dusty Mango". The server only accepts names made this way.
export const FIRST = ['Dusty', 'Turbo', 'Sunny', 'Zippy', 'Lucky', 'Rusty', 'Misty', 'Jolly', 'Speedy', 'Breezy', 'Happy', 'Snowy', 'Chai', 'Masala', 'Rocket', 'Cosmic', 'Lazy', 'Swift', 'Plucky', 'Honky', 'Bumpy', 'Sleepy', 'Fuzzy', 'Mighty'];
export const LAST = ['Mango', 'Panda', 'Tiger', 'Yak', 'Camel', 'Parrot', 'Otter', 'Pickle', 'Samosa', 'Jalebi', 'Gecko', 'Monkey', 'Peacock', 'Koala', 'Rhino', 'Penguin', 'Owl', 'Ladoo', 'Turtle', 'Lemur', 'Puffin', 'Mongoose', 'Paratha', 'Badger'];
export const pick = (rnd = Math.random) => `${FIRST[Math.floor(rnd() * FIRST.length)]} ${LAST[Math.floor(rnd() * LAST.length)]}`;
export const okName = (v) => { const [a, b, ...rest] = String(v ?? '').split(' '); return !rest.length && FIRST.includes(a) && LAST.includes(b) ? `${a} ${b}` : null; };
export const EMOTES = ['👋', '😂', '👍', '🎉', '😮', '🙏']; // the only things players can say to each other: hello, laughing, nice, party, wow, thanks
export const EMOTE_NAMES = ['Wave', 'Laugh', 'Thumbs up', 'Party', 'Wow', 'Thanks'];
