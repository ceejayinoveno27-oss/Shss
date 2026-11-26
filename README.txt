Shhh... Who's UNO?  Complete game folder

FILES
  server.js     Game server. Needs Node.js 18+, no packages, no internet.
  index.html    The game. One self-contained file: menu, live lobby, one-device game. Open it in a browser or use it as
                the HTML file / project folder / pasted HTML in your app builder.
  offline.html  Optional standalone version with a typed-code lobby, for play with no server at all.

HOW IT WORKS
  The HOST runs the server on one device (laptop, or Android phone with Termux: pkg install nodejs):
      node server.js
  1. Turn on a hotspot and connect the host device and every player's phone to it.
  2. On the host device open the address the server prints (the line marked "<- hotspot") in a browser.
  3. Menu > Via hotspot (host the game) > Create lobby.
     The host screen shows a 12-character HOST CODE and a QR code, and fills in live as people join.
  4. PLAYERS open index.html (in the app or a browser) > Via wifi (connect to the host and join by code).
     They type only the host code. A name is optional. They immediately see everyone who has joined.
  5. The host taps Start when 4 to 11 people are in.

HOSTING WITHOUT A SERVER (inside the app)
  In the app, Via hotspot (host the game) > Host without a server. Players choose Via wifi and type the 4-character lobby code,
  get a short join code and read it to the host, who types it in. Then the host shows a start code. No computer needed.

QR CODES
  Every code in the game also has a QR code, and every screen that asks for a code has a Scan button.
  - Live lobby: the host screen shows a QR code with the host code. Players tap Scan the host's QR code and they are in.
  - Serverless lobby: the host shows a lobby QR; the player shows a join QR (with their name) for the host to scan;
    the host shows a start QR and a round QR for players to scan.
  Scanning uses the phone camera inside the app, so the app must be allowed to use the camera. If the camera is blocked
  or unavailable, the screen says so and the code can be typed instead. QR scanning from a plain http address
  (the live server page in a browser) is blocked by the browser, so use the app or type the code there.

MENU
  Pass the phone                                     One device, everyone takes turns. Needs no network.
  Via hotspot (host the game)                        Create the lobby (the page must be opened from the server address).
  Via wifi (connect to the host and join by code)    Type the host code to join.

TIPS FOR A STEADY CONNECTION
  - Keep phones close to the hotspot and keep the page open. The game keeps the screen awake.
  - The top of the screen shows "Connection good / slow / poor" with the response time.
  - A phone that drops reconnects when the page is reopened.
  - If joining fails, check that the phone is on the host's hotspot or Wi-Fi and the server is still running. Some Wi-Fi
    networks block devices from seeing each other. A phone hotspot avoids that.
  - If your app blocks plain http connections, players can open the host's address in a browser instead.

RULES
  4 to 11 people, first to 10 points. Impostor holds card 1 and survives = +2. Impostor caught = +1 for each normal player.
  2 Impostors from 7 active players. The host rotates clockwise each round. Votes are secret and simultaneous.
  Landscape button for screen casting. Rules help button answers rule questions offline.
  One live game per server. Restart the server to wipe it.
