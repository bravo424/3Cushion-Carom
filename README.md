# Three-cushion

A pass-and-play three-cushion carom game in the browser. The table opens in 3D from the head of the cloth, and a button beside the music control switches to a flat upright view of the whole table. Swipe the tip for spin, set power on the gauge along the bottom and release to shoot, and the live game stays in this browser if you refresh or leave the page by accident.

Play it at <https://bravo424.github.io/3Cushion-Carom/>.

White is player 1. Yellow is player 2. Red is the object ball. A point requires your cue ball to meet both of the other balls, with at least three cushion contacts before the second ball. A corner counts as two cushions. Make the point and you shoot again from where the balls stop. Miss, and the other player shoots their own ball. First to the chosen score wins. Average is points divided by innings.

## Play

- The view looks down the table, so the far balls stay in sight. One finger swings the cue. Lift and continue from another spot on the glass; the cue keeps its direction. Moving the cue resets the power gauge to 0.
- Put both fingers on the glass and slide, or tilt the phone while they stay down. The table turns with that movement. Spread the fingers to zoom in and bring them together to zoom out, far enough to see the whole table smaller. One finger still only aims.
- **3D** at the top right, beside the music button, switches to **2D**. The flat view stands the table up and fits the whole cloth on the screen, the way a phone held vertically does. Tap **2D** to come back.
- The bar along the bottom is the shot. Drag it from 0 to 100 and release. 100 is the hardest stroke. Releasing at 0 does not shoot.
- Swipe the round tip for spin. The mark follows your finger. Up is follow: after the cue ball meets another ball it runs on. Down is draw: the cue ball is pulled back. Left and right are side english. Right english throws the cue ball to your right off a cushion, and left english throws it to your left. The same spin stays on the ball for the second and third cushion, fading a little at each rail. The control sits at the lower right and slides to an open corner when a ball is underneath. Arrow keys nudge it.
- On a keyboard, `A` and `D` nudge the aim, and space shoots the current gauge.
- The dashed line is the cue ball's path until it meets the first ball, at the current speed and spin. Turn **Guide** off if you want the diamonds only.
- The circle magnifies the ball the cue is aimed at, with the same left and right as the table in front of you. Drag inside that circle and the cue turns more slowly than your finger, so the hit can be nudged. The pale ring is where the cue ball will meet it, so a thin hit and a full hit read differently. A red mark on that ring is the tip. If a ball rolls under that circle, the circle slides to an open corner and comes back to the lower left once the corner is clear.
- Each ball has a short horizontal mark and a short vertical mark, so roll and sidespin show as it turns. A reverse tip into a cushion shortens the angle and still sends the ball on the way it was traveling.
- **Undo** takes back the last shot, including the one that ended the match. **Replay** beside it plays that shot again.
- Before the break, drag your cue ball anywhere in the baulk, behind the head string.

Practice keeps the turn on the white ball. Reaching the race, or pressing **Finish practice**, writes the run into the record.

## Record

Friends, results, and the in-progress game are stored in `localStorage` on this device. There is no account. Export a JSON file from **Friends** if you want a copy you can import later, on this browser or another.

Adding a friend stores a name on this device and, when you play them, their wins, losses, and average. Two people share one screen and alternate shots.

## Run

```bash
npm install
npm run dev
```

The dev server listens on port 4731. Other scripts:

```bash
npm test
npm run lint
npm run build
npm run preview
```

## Sound

Four original ballads are synthesized in the browser and chosen at random: a slow romance, a night drive, a pentatonic moon piece, and a Korean-ballad mood. They are not recordings or transcriptions of commercial songs. Ball and cushion sounds are synthesized too. Music starts after the first tap, and the header button turns it off. The choice is remembered with the rest of the save.
