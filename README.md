# Long Overdue Lite

The web-portal version of Long Overdue, made to fit Poki's rules for players of all ages. It is the same game as `long-overdue`, with these differences:

- **No voice chat.** Friends say hi with six emotes instead (👋 😂 👍 🎉 😮 🙏), shown over the sender's licence, car and name in the list. The server only passes on those six, at most one every 0.7 s.
- **No typed names.** Every driver gets a generated name like "Dusty Mango"; the dice on the friends page rolls a new one. The server refuses any other name.
- **Its own radio station.** The dashboard radio plays one station, Long Overdue FM: a 2-minute instrumental house track made for the game on Suno (Pro plan, so commercial use is allowed), stored in `public/radio/` and looped. No outside stations are streamed, because a portal does not allow them.
- **No outside links.** The Instagram link is gone from the menu.
- **Poki SDK.** `src/poki.js` loads Poki's SDK only when the game runs on Poki (or with `?poki` in the address, to try it). It tells Poki when the game has loaded and when driving starts and stops, and asks for an ad break before a solo drive. On any other site, the Render one included, the SDK is never fetched.

Everything else below is from the main game's README.

---

# Long Overdue

The trip we always wanted.

A low-poly suspension driving demo. Three.js + WebGL2 for rendering, Rapier for rigid bodies, Blender 5.2 for the models.

Double-click `Play.bat`, or run `npm run dev`.

The title screen has two buttons: Join team and Start solo. Join team makes a private lobby or joins one with its 4-character code; the invite link carries the code, so friends only type their name. Nothing lists the lobbies, and wrong codes are limited to 12 in ten minutes. In the lobby everyone meets, where each player's truck drives in beside the others. Whoever joins first is the host: they pick the map (see below) and traffic, and press Start once everyone else has pressed Ready. If the host leaves, the next in line takes over. Nobody needs to be at the host PC, and voice works in the lobby too. Friends who come later join the map being driven. While driving, Back to lobby in the settings takes everyone back to pick another map; only the host can do it, and the others can ask.

Five maps, picked on the title screen from the photos or in the diary that **Diary** opens (or `?map=valley`, `?map=gata`, `?map=rohtang`, `?map=mumbai`, `?map=home1`). Mumbai to Lonavala is a trip in legs with a fuel stop between them and lookouts along the way: park at one and the camera takes in the view, and stopping earns XP; all five legs are built (`?map=mumbai` to `?map=mumbai5`): the city and the creek bridge; an oil tanker on its side that shuts the highway, so you go down through a village and a jungle and climb back up, then the river bridge to the food mall; two tunnels, the rain, and the old road to Khopoli when a crash shuts the expressway; then the Khandala ghat, four hairpins, a mud slide and the clouds, up to Lonavala; and last, the water spilling across the road at Bhushi Dam, the road along the edge, and the finish at Tiger's Point as the sun sets: a dirt lookout with a wooden fence over the drop and a campfire, where night falls and the stars come out if you stay. Reaching it earns 500 XP, and you can drive it all again from Mumbai. Fuel runs down as you drive (more with a heavy foot, a damaged truck or off the tarmac), friends can share it, and clean driving earns XP kept in the browser. The next leg is prepared by `src/ahead.js` while you drive and swapped in without loading the page. Manali to Rohtang is a 5.7 km climb: orchards and the Beas, a steel bridge, 7 hairpins in deodar forest, a waterfall across the road, 5 more through open meadow, then the first snow at 3,978 m. Gata Loops is a 5.6 km climb: riverside camp, a ford, 21 hairpins beside a gorge, a ledge, then the pass at 4,739 m. The engine loses up to a third of its pull near the top. Go over the edge and you are put back at the last bend.

Lonavala to Mumbai (`?map=home1`, `?map=home2`) is the drive home, a trip of its own in two legs, off the tar and the way the locals go, with low range, diff lock and AWD back on. Leg 1 leaves Rajmachi Road before dawn: glowing mushrooms and a jungle where the headlights flicker out and the trees fill with fireflies, a stream to wade, an old white stone bridge lit gold in the drizzle, a steep climb into the cloud that comes out above a sea of it at sunrise, the forts of Rajmachi and a hillside of purple karvi, then down to Kondane by the hairpins or the short way through a cave with light falling through its roof. Leg 2 goes under a waterfall pouring off a rock arch, across the paddy (the road goes round the village, a bund track cuts straight across; the egrets lift off as you come), through a shower to a rainbow over the Ulhas (the bridge, or the ford), back onto the road at Karjat, and into Mumbai as the day goes by, to finish on Marine Drive at sunset: a road round the bay with a promenade and a sea wall on your side, Art Deco flats on the other, and the Queen's Necklace of lamps coming on and shining in the water. Pull in by the wall, or drive on to the end of the bay and turn round. Tiger's Point offers it as Drive home to Mumbai, and Marine Drive offers Mumbai to Lonavala, so the two make a round trip. The moments are in `src/magic.js`, the two legs in `src/home.js`; side tracks that leave the road and rejoin it (`alts`), earth tracks (`dirt`), rock caves and the stone bridge are in `src/trip.js`. The stereo in the cockpit has three volume bars (25, 50, 75%), remembered between visits.

Both mountain roads carry traffic, which keeps left. Choose Empty road, Some traffic or Busy road on the title screen. Sound the horn (B) behind a slow one and it pulls over. In co-op one computer drives the traffic for everyone on the same road: the first player there whose game is in view.

## Engine and parking brake

- I (or the Start button; on phones above the P): start and stop the engine. The engine dies when the car breaks down and stays off after the repair, until you start it. From 85% damage it may stall: every 30 s there is a 40% chance. Tap the accelerator to try again: 40% that it catches, and after a cough you wait 2 s before the next try.
- Space: the handbrake while you hold it. On phones a tap on P puts the parking brake on straight away. Hold Space a little longer and the lever ratchets up into the parking brake, which stays on; tap again to let it off. A red P lamp shows it.

## Recorded car sounds

The starter motor (starting, coughing, or turning over on a dead engine), the stall, and the parking brake ratchet and release are short MP3 clips in `public/sfx`, and so is the sound of the tyres rolling: a seamless loop each for tarmac, dirt and grass, mixed by what each wheel is on and played faster with speed. The running engine is three recorded loops too (idle, mid and high revs), blended and pitched to the rpm, brighter under throttle, with the synthesised engine kept quietly underneath (290 KB in all), made with ElevenLabs Sound Effects. Everything else is still synthesised in `src/audio.js`, and so are these whenever a clip fails to load.

- To hear the old synthesised versions, add `?sfx=0` to the address.
- To drop the clips for good, delete `public/sfx`. Nothing else needs to change.

## Lights

- K: headlights off, low beam, high beam. The low beam is wide and flat with a sharp top edge that steps up on the left, the kerb side; the high beam reaches about twice as far (and turns on the truck's roof bar).
- After dark the beams hang in the air, thicker in mist and rain, and the tail lamps throw red on the road, more when you brake; the same on friends' cars. They follow each lamp: a broken one has no beam, a loose wire flickers. Off on Low, a switch each in the Graphics tab (Headlight beams, Brake glow). How strong: `STRENGTH` in `src/beams.js`; where the lamps are: `head` and `tail` in `src/cars.js` (`eyes` in `src/truck.js`).
- After dark a dim warm lamp in the roof and the glow of the dials light the cockpit, and nothing outside it. The lamp sits between the sun visors: tap it to switch it, day or night. Left alone, it comes on by itself after dark. Where it sits: `LAMP`. How bright: `CABIN` in `src/cockpit.js`.
- Comma and full stop: left and right indicators. They click off by themselves when the wheel comes back after the turn. Slash: hazard lights.
- The strip at the top of the screen shows them, and works by mouse or touch (on phones it sits between the wheel and the pedals). Friends see your lamps.
- How they look and the beam patterns: `src/lights.js`.

## Two to drive

Pick on the title screen or in the lobby, each player for themselves; the choice is kept in the browser (`?car=chikoo` picks it too).

- Truck: all-wheel drive, low range, diff lock. Goes anywhere.
- Chikoo: a small, boxy car of 790 kg with a loaded roof basket. Front-wheel drive, no low range or diff lock, and it uses 40% less fuel. Quick to turn, but you feel every rock.
- Jamun: a long, low late-80s family saloon of 1,000 kg. Front-wheel drive, the quickest on the road and the comfiest ride, but its overhangs need care over ditches. It borrows the Chikoo's engine.

## Playing together

Up to four trucks: one person hosts, the others join in a browser with nothing to install.

- Same Wi-Fi: the host double-clicks `Host.bat` and sends friends the link shown. Windows asks once whether Node.js may use the network: allow private networks.
- One address for good: run `Setup-Netlify.bat` once. It puts a small page with a Join Coop button on your Netlify account. After that, `Host-Online.bat` tells the page where the game is, and the button opens while the host window is open. The key is kept in `coop-page.json`; do not share that file. Friends still need a lobby code to join you.
- Online: the host double-clicks `Host-Online.bat`. It needs Cloudflare's free tunnel tool (`winget install Cloudflare.cloudflared`). The link is public and new each time, so share it only with friends.

The number beside each name is that player's round trip to the host in milliseconds: orange from 100, red above 200.

Voice: press N, or tap the microphone, to talk; tap again to switch it off, which releases the microphone. It starts off. Talking needs a secure page, so friends need the link from `Host-Online.bat`; on `Host.bat` only the host can talk, and everyone can listen. Players connect to each other directly, so their browsers see each other's network address. Where that is blocked, the sound goes through the host. In the player list, the speaker next to a friend's name mutes them for you, and a click on the name opens their volume (0 to 200%); on a phone, tap the list. In the lobby, the speaker button opens the same panel. It closes 3 seconds after your last touch, and your settings are kept by name in this browser. Truck radios have their own mute (L).

The host sets the time of day. J, or Find in the phone menu, jumps to a friend. A thin line under a friend's name, in the list and over their truck, is their health: full when the car is fine, empty when it breaks down, and red once the damage is past 60%. Barrels are not shared between players.

| Path | What it does |
| --- | --- |
| `blender/build_models.py` | Builds every model and ray-traces ambient occlusion into vertex colours. Rebuild with `npm run models` |
| `src/vehicle.js` | Suspension, tyres, drivetrain, for whichever vehicle you drive |
| `src/cars.js` | The vehicles: size, weight, engine, gears, suspension setups, in SI units |
| `src/smallcar.js`, `blender/build_cars.py`, `blender/build_jamun.py` | How the Chikoo and the Jamun look and move, and their models. Rebuild with `npm run models:cars` and `npm run models:jamun` |
| `src/trip.js`, `src/mumbai.js` | A leg of a trip with a proper road surface, lanes, circles and stops; and the legs themselves. Models: `npm run models:city`, and `npm run models:marine` for Marine Drive's (`blender/build_marine.py`) |
| `src/valley.js`, `src/gata.js`, `src/rohtang.js` | The maps: terrain, road, obstacles. Add an obstacle by adding an entry to `sections` |
| `src/blocks.js` | Fallen trees, rockfalls and deep pits. Each map lists its own in `blocks`: metres along the road, then the kind. After changing pits, run `npm run sight` |
| `src/radio.js` | The dashboard radio: the station list, volume, and skipping stations that do not answer. Each truck has its own station; a friend's is heard within 60 m while yours is off |
| `src/settings.js` | The settings sheet (main menu, Esc, or the phone menu): quality, frame rate, steering, mirrors, tips, friends' radios, the keys, back to lobby |
| `src/layout.js` | Moving and resizing the touch controls, kept in the browser |
| `src/damage.js` | Damage and repairs: what a crash costs, the wrench game that repairs it (tyres from 25%, the engine at 100%), and friends helping |
| `src/traffic.js`, `src/fleet.js` | Cars, taxis, buses and lorries on the mountain roads: how they drive, how they look |
| `src/atlas.js`, `src/atlas-data.js`, `public/atlas/` | The diary behind **Diary**: a flip book with two pages to a road, its map and notes, then the photos taken there, four to a spread. `npm run atlas` redraws the maps and names from the real roads (run it after changing a road); `npm test` fails if they are out of date |
| `src/shoot.js`, `src/polaroid.js`, `src/photos.js` | The camera (Y, or the photo button): six views, drag to turn, scroll or pinch to zoom. The world stands still when you drive alone. Each photo is a polaroid with a title (the place) and a travel line (`QUOTES`), both can be written over. Photos are kept in the browser (IndexedDB `long-overdue`), on that device only |
| `src/world.js` | Switches between maps |
| `src/atmosphere.js` | Sky, fog, sun, moon, stars. Looks are in `TIMES`, the day in `DAY`, its length in `HOUR` (seconds per hour) |
| `src/cockpit.js` | Driver's-seat view: dials, steering wheel, arms |
| `src/shifter.js` | The gear lever: gate, detents, refusals, vibration. 3D on a computer, flat 2D on phones |
| `src/governor.js` | Lowers the resolution when frames take too long |
| `src/touch.js` | Phones and tablets: steering wheel, pedals, menu |
| `src/coop.js` | Co-op: friends' trucks, prediction, shoving |
| `src/sight.js`, `tools/sight.mjs` | Phones draw only ground the road can see; run `npm run sight` after changing a mountain road |
| `doorway/`, `tools/doorway.mjs` | The Netlify page with the Join Coop button, and its setup |
| `src/friends.js` | The list of friends: distance, health line, mute and volume for each voice |
| `src/voice.js` | Voice chat: direct between browsers, through the host as a backup |
| `server/host.mjs` | Co-op host: serves the built game, up to five private lobbies of four. An empty lobby closes after two minutes |
| `src/post.js` | Ambient occlusion, light shafts, bloom, colour grade |
| `test/physics.mjs` | `npm test`: settles the truck and drives a full lap on each setup |

Gearbox: hold Shift and move the mouse to pull the lever (the right mouse button works too, or drag it directly); Q and E shift, G switches manual and automatic, Z is low range (for any gear), X locks the diffs (manual R, 1 or low range), F toggles all-wheel drive. Ratios are in `src/cars.js`. On a gamepad: bumpers shift, d-pad up, down, left and right for AWD, diff lock, mode and low range.

On a phone or tablet: turn the wheel with your left thumb (tap its centre for the horn), press the pedals with your right (higher is harder), and drag the round gear button, or tap it to open the gearbox (it stays open in manual). Everything else is under Menu: symbols with one word, cream when on (sound, time of day, slow motion and auto drive; with friends, find and invite instead of the last two; low gear, 4x4 and diff lock on rough roads), with Main menu and Settings at the foot. Full screen and picture sharpness are in the settings. Safari on an iPad leaves full screen when you swipe down; the game goes back when you lift your finger. To avoid it altogether, use Share, Add to Home Screen. Graphics are lighter there. If it looks blurry or runs slowly, change Picture in the settings (auto, sharp, fast). `?touch=1` shows these controls on a computer, `?quality=low` or `?quality=high` picks the graphics.

Also: P toggles the autopilot (not in co-op), M mutes, dragging the mouse orbits the camera, gamepads work. On phones the driving camera sits higher and further back, so the road shows over the roof (`cameras` in `src/main.js`).
`?res=1` lowers the starting resolution, `?grass=0.5` halves the grass.

## Always on

`render.yaml` describes the always-on server on Render (free plan, Singapore). It builds the game and runs `npm start`. It falls asleep after 15 minutes with nobody connected and takes about a minute to wake; the Netlify page shows that and wakes it. `Host-Online.bat` still works: while it runs, the Netlify page sends people to that computer instead.

## Fuel stops and driving modes

- **Hold to fill:** at a fuel stop the tank no longer fills by itself. Stop by the pump and hold the nozzle button (or **U**) to fill it up bit by bit. The repair still runs on its own.
- **Driving past a stop:** if you drive on past the end-of-leg station without pressing Drive on, the next leg loads instead of putting you back at the pump.
- **Boundaries:** every station has fences round the sides and back and concrete barriers along the road, with gaps at both ends to drive in and out.
- **Eco / Sport:** **O** (or the small Eco button above the brake on mobile) switches Eco on: 30% power, gentle acceleration. Sport is the normal full power.
- The suspension panel (wheel loads, Comfort / Rally / Crawler, Tune) is hidden. Keys 1 2 3 still change the setup.
- **Car names:** the small 4x4 is now called **Mini SUV** and the old saloon **Sedan** (their ids in code stay `chikoo` and `jamun`). The Sedan is red by default.
- **Getting in:** when you start a map the screen is black, the door shuts, and the view fades in with the engine off. Press Start (or **I**) to start it. Respawns and the next leg keep it running.

## First drive: lesson, tips and the first lap

- **Short lesson:** the first drive in The Valley has no text cards. A hand taps, holds or turns the real button (on a computer, a drawn key) with a word or three: start, drive, steer, stop (tap P, or hold Space), look around, let go of the brake. A tick and a dot for each. Code: `src/tutor.js` (`STEPS`; `Hint` is the small card and the hand).
- **Drive counts down:** pressing Drive on the main menu counts 3, 2, 1 and then starts. Pressing it again (or Esc, or anything else on the menu) calls it off.
- **Map photos:** once a second road is open, a hand swipes over the photos on the main menu until you have moved them yourself. In the lobby the host swipes (or taps) them to pick the road for everyone; a road the team can't drive yet slides back.
- **Roads open one by one:** The Valley, Gata Loops, Manali to Rohtang, Mumbai to Lonavala, Lonavala to Mumbai. Finishing one opens the next: a full lap of The Valley (every twelfth of the loop, then back to the start), the pass on the two mountain roads, the end of the last leg on the trips. An unfinished trip goes on from the leg you reached. Players who already had every road open keep them open. Code: `src/journey.js` (rules and the saved record, `long-overdue-journey`). Test: `node test/journey.mjs`.
- **With friends, nobody is left behind:** the licences in the lobby show a stamp for each road, and the lobby picks the earliest road somebody still needs. The host can choose an earlier one, not a later one. The player who is behind can press **Go ahead without me** for one drive. When they reach the end, everyone who came to help gets 200 XP and a Guide stamp in the diary. `server/host.mjs` checks the same rules.
- **Buttons with pictures:** vehicles, traffic and the microphone show icons (`src/icons.js`); the names are in the hover hint and for screen readers. The lesson and the tips wait until the road's title has gone.
- **A quiet page:** while you drive, the display writes to the page only what has changed, the menu behind it is not drawn, and no style rule may search the whole page with `body:has()`: use an `f-` class from `src/still.js`. Phones' browsers pay for each of these on every frame.
- **Steady on phones:** a new picture size is set before a frame is drawn, never after (that showed a black frame). A building's walls, trim and windows are drawn as one (`join` in `src/scenery.js`), so are the boxes of a toll plaza (`weld` in `src/toll.js`). Settings has a Graphics tab with a switch for every effect (`EFFECTS` in `src/main.js`): what you change is kept on top of the quality and turns it to Custom; picking a quality puts its own switches back, and Custom brings your last mix. It also has an FPS meter; it also names the quality really being drawn. Low is a different build of the world: picked while driving it lightens what it can at once, and the rest follows at the main menu. To find what slows a phone down, open the game there with `?map=mumbai&tutor=0&check=1` (`src/check.js`): it leaves out one thing at a time and shows what each costs.
- **The diary while you drive:** the small book next to the photo button (Tab) opens the whole diary at the road you are on, with every page, the photos and tearing them out, as on the main menu. Alone, the game waits; with friends it goes on and your car brakes. Code: `diary()` in `src/main.js`, `over` in `src/atlas.js`.
- **The diary and the map photos run smoothly:** the 3D world behind the open diary stands still (with friends the drive itself goes on), and so does the menu's while a photo moves. Code: `paint` and `loop` in `src/main.js`, `moving` in `src/menu.js`, `ink` in `src/atlas.js`.
- **The mouse** is a cartoon glove: it warms up over buttons, presses, and closes when you drag. After 5 seconds without the mouse it leaves; move it and it is back. Code: `src/cursor.js`, drawings at the end of `src/style.css`.
- **The main menu on phones is a picture:** the map is not loaded or drawn behind it. It is fetched while Drive counts down (or when you go into a lobby), made behind a black screen with a gold line, and stays for the way back to the menu. The pictures are `public/menu/still-<map>.jpg`, one for each road on the menu: make a new one when a map changes a lot. Code: `PLAIN`, `wake`, `scenery` and `resting` in `src/main.js`.
- **The opening:** a black screen with the logo while the game loads, then the logo lands on the main menu, which tilts LONG up and OVERDUE down by 2°, each round its first letter, and the camera shakes a little. The black stays until the picture runs evenly. On the way from the lobby (or the menu) to another road, the page loads again without the logo or the menu: black with a gold line, then the road's title card. Code: `src/opening.js`.
- **Tips when it happens:** the same hand and a few words, once each, when the situation comes up: stuck, breakdown, fixed (start the engine), burst tyre, stall, rolling back (parking brake), damage, low fuel, petrol pump, darkness (headlights), the dashboard radio (25 s into the first road after The Valley: sit inside, drag to look at it, tap it), and with friends: lobby code, microphone, a friend far away, a friend broken down, a friend low on fuel, a friend's radio. Code: `TIPS` in `src/tutor.js`. Settings has **Tips: On/Off**.
- **Hidden for now:** Low range (Z), Diff lock (X) and All-wheel drive (F) are switched off on every map, until a map built for them sets `offroad: true`.
- **To play the lesson again:** in the browser console, `['washboard-tutor','washboard-tips','washboard-lap','long-overdue-journey','lo-swiped'].forEach(k => localStorage.removeItem(k))`, then reload.

## Fuel stops, repair shops and tolls (Mumbai trip)

- **Pumps** are for fuel only: stop beside one and hold the fuel button (or U). There is no fuel in the garage or elsewhere on the forecourt.
- **Repair shop:** every station with pumps has a REPAIRS garage on the right of the forecourt. Drive in, stop, press **Repair** (or Enter).
- **Toll plaza** just past the last station of each leg (not at the end of the trip): the boom is down on your side of the road, with walls so you can't go round. Stop at the boom and press **Pay toll** (or Enter): coins, beep, the boom goes up, and the next leg starts just past the toll, engine running, fuel as it was. There is no Drive on button any more.
- **With friends:** each player pays. Once you've paid, your truck waits past the booth and the camera becomes a drone following the friend still on the road (C switches between friends), with "Waiting for … · distance". When the last one pays, everyone moves on together. After a minute of waiting, **Pay for (name)** pays a slow friend's toll and takes everyone on. Someone leaving or losing connection (dropped after about 5–10 s) never blocks the rest.
- **The Atal Tunnel, from Rohtang to Mumbai, with friends:** the same waiting, with nothing to pay. Once you have been to the top, drive into the tunnel and wait there with the drone view. When the last one is in, everyone goes on to Mumbai together, without loading the page. If someone has not been to the top yet, **Go back and help** puts you back on the road; after a minute **Bring (name) along** fetches a friend who has finished Rohtang. Code: `tunnelling` in `src/main.js`.
- Code: `src/toll.js` (shops, toll plaza, booms), `tolling`/`repairing` in `src/main.js`, `stopfor` in `server/host.mjs`. Test: `node test/toll.mjs`.
