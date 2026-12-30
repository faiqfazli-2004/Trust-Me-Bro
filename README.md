<img src="public/share.jpg" width="100%" alt="Trust Me, Bro! 2027. An International Conference of Questionable Research.">

# Trust Me, Bro!

**A live presentation game show for one TV and a room full of phones.** I built it for a family game night. Everyone gets a ridiculous research topic and three to five minutes to defend it. The judges have questions.

Could you convince your family that one of them is an alien? Nova is about to try.

[Watch a round](#watch-a-round) · [Run it locally](#run-it-locally) · [How it works](#how-it-works) · [Run the rehearsal](#run-the-rehearsal)

## Watch a round

<img src="docs/game-night.gif" width="100%" alt="The TV spins a wheel, selects Nova to defend an alien theory, opens questions, waits for the judges and reveals the grand champion.">

The host controls the TV from a phone. The three judges score different parts of the talk, while everyone else can react and rate it. At the end of the night, the audience picks a separate People’s Choice winner.

| Host remote | Judge’s scorecard | Audience rating |
| :---: | :---: | :---: |
| <img src="docs/host.png" width="280" alt="The host previews the current and next slide, controls the timer and starts questions."> | <img src="docs/judge.png" width="280" alt="The comedy judge awards points for humour, timing and audience engagement."> | <img src="docs/audience.png" width="280" alt="An audience member rates the alien theory on a five-star scale."> |

These captures come from a local rehearsal with fictional players. Every new installation creates an independent game with its own credentials.

## Run it locally

Use **Node.js 24** and npm. For slide previews, install **Poppler** with `pdfinfo` and `pdftoppm` on your path. You can also set `PDF_BIN` to their directory in a local `.env` file. See [.env.example](.env.example) for optional settings.

```sh
git clone https://github.com/faiqfazli-2004/Trust-Me-Bro.git
cd Trust-Me-Bro
npm ci
npm run build
npm start
```

Open [the lobby](http://127.0.0.1:3270). On Windows, `Start Website.cmd` can install the dependencies, build the app and start the server on first use.

### Try your first spin

1. Read `.private/FIRST-ACCESS.txt` privately. Sign in as `OWNER` at [Admin login](http://127.0.0.1:3270/admin/login). Store the initial credentials securely and delete that file.
2. In [Accounts](http://127.0.0.1:3270/admin/accounts), select **Generate all missing logins**. Save the one-time login cards. Use a separate browser profile for each role so their sessions stay independent.
3. Sign in at [Researcher / Staff login](http://127.0.0.1:3270/login) as a presenter. Upload a five-to-ten-slide PDF or PPTX, preview it and select **Confirm slides**. The automated rehearsal below prepares all ten decks for a complete test.
4. Open [TV mode](http://127.0.0.1:3270/tv) in another profile. Sign in as the host in a separate profile, enter the TV pairing code and choose **Pair TV**, then **Take control**.
5. Choose **Open lobby**, **Introduce judges** and **Spin the wheel**. The host can advance slides and start Q&A. Each judge signs in with their own card to submit a score.

The local address works on the computer running the server. For other devices, use an HTTPS address they can reach, configure `PUBLIC_ORIGIN` and forward WebSocket connections. See the [access and deployment notes](docs/security.md) before inviting people. Only accept uploads from people you trust.

<details>
<summary>Run with Docker instead</summary>

The image includes Poppler and LibreOffice. A named volume keeps game data across container restarts.

```sh
docker build -t trust-me-bro .
docker run -d --name trust-me-bro -p 127.0.0.1:3270:3270 -v tmb-data:/data trust-me-bro
```

The initial access file is `/data/FIRST-ACCESS.txt` inside the container. Read it in a private terminal with `docker exec trust-me-bro cat /data/FIRST-ACCESS.txt`. After saving the credentials, remove the file from the volume.

</details>

## How it works

| Part | Design |
| --- | --- |
| [Client](client) | React 19 and Vite serve the organiser dashboard, presenter uploads, phone interfaces and shared TV. The TV preloads slides so a short network interruption doesn’t blank the screen. |
| [Show control](server/competition.js) | The server owns the draw, slide position, clock, scoring and awards. A control lease gives one host the remote, and version checks reject stale commands. |
| [Live updates](server/realtime.js) | WebSockets keep connected screens in sync on the local server. Audience taps feed the Nonsense Meter. |
| [Storage](server/db.js) | SQLite stores accounts, slide versions, ballots and game progress. The owner can start a new game with the same roster and confirmed decks. |
| [Slides](server/worker.js) | A separate worker converts PPTX using LibreOffice and renders PDF pages for the TV. |

The local server runs as one persistent Node process. The optional [Vercel adapter](api/server.js) uses a separately provisioned private Blob store with an initial database snapshot. The local and Docker versions work without a cloud account.

## Run the rehearsal

After `npm ci` and `npm run build`, run these from the project root. The browser checks use Playwright with an installed Chrome or Chromium browser. Set the `CHROME_PATH` environment variable to its executable if it is outside the default Windows Chrome location.

| Command | What it checks |
| --- | --- |
| `npm test` | Upload permissions, voting rules, 50 connected audience clients, TV audio, storage conflicts and owner-only resets |
| `npm run test:browser` | Sign-in, slide and video previews, TV pairing, offline slide playback, judging and a new game |
| `npm run rehearse` | A full game on a disposable local server with 10 presenters, 3 judges, 1 host and 1 TV |

The full rehearsal uploads ten five-slide decks, collects 30 judge scorecards, 90 audience ratings and 10 votes, reveals eight awards and verifies that every presenter returns to the wheel for the next game.

## Credits

Developed by **[Faiq Fazli](https://github.com/faiqfazli-2004)**, also known as Uncle Roy. Try tapping the developer credit in the footer.

Project illustrations were created with OpenAI ImageGen and original music with OpenAI Sound. The TV uses CC0 effects from [Breviceps](https://freesound.org/people/Breviceps/sounds/462362/), [Joseph Sardin](https://bigsoundbank.com/drum-roll-2-s-s2403.html) and [Kenney Interface Sounds](https://cc0-sounds.exi.software/download/kenney_interfacesounds/).
