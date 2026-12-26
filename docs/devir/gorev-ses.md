# Task "ses": the riders of a room talk to each other

The player's words (26 December): "Add voice too, people in the room should talk directly. And add starting a race directly, with the people in the room, 3 2 1, everybody starts at the same moment."

The race part is done on the server (`{ t:'race', course, all: true }`, docs/ONLINE.md) and gets its button from team online. **This task is the voice.**

## Decisions
- **Through our own server, not phone to phone.** Mobile networks often block direct connections, a relay would cost money, and a direct connection shows every friend's IP address. The line is there already: Opus through WebCodecs (`AudioEncoder`, `AudioDecoder`; our browser engine has it), mono, about 16 to 20 kbit/s, 60 ms frames, three frames in one message, new binary messages next to STATE and PING in `src/net/codec.js` (`VOICE` up, `VOICES` down with seat, running number and end mark). The server only passes on: nothing is stored, nothing is logged, nobody can listen in from another room.
- **Costs count.** The free server counts incoming messages 20:1 (docs/ONLINE.md "Bedava plan"). Send only while somebody speaks: voice detection with a soft start (keep the last 150 ms) and 400 ms of tail. At rest not one message. Server limit per rider (bytes and messages per second), at most four speakers at once passed on, a slow line gets states before voice, a day with little left switches voice off before riding. Measure and write down what an hour costs.
- **Older games stay in the room.** 2.9.9 is on the phones: check what it does with an unknown binary message, and if it matters, send voice only to games that said in their greeting that they know it. `PROTOCOL` stays 1.
- **Only among friends.** Voice exists in rooms entered by code or invitation (`room.open` false), checked by the server. In the open room for everybody there are only the ready-made calls: the game is played by children, and strangers must not talk to them. Every rider can be muted singly; "hide" mutes too.
- **"Directly":** the first time in a friends' room one clear question "Talk with your friends?" (a tap, then Android's own question). After that voice is simply on in friends' rooms, without another tap. The microphone button always shows whether one is heard, one tap switches off, the choice is remembered. App in the background, pause of the app, leaving the room: the microphone is really released (Android's green dot goes out). Refused permission: listening still works, the button explains it in one short line.

## Sound
- `getUserMedia` with echo cancellation, noise suppression, automatic gain. The game's own sound comes out of the same loudspeaker: check that it does not travel back, lower game sound a little (about 6 dB, soft) while a friend speaks.
- Playback: jitter buffer that starts at about 120 ms and adapts, lost packets covered, clock drift corrected, no clicks. Voices are always understandable, only a slight direction to left or right, no fading with distance. Target from mouth to ear under 500 ms.
- Android: does the WebView switch to the telephone sound path while the microphone is open (music suddenly quiet and thin, wrong volume buttons)? Read what is known, choose the setting that keeps the game's sound good, headphones and Bluetooth included; write down what only a real phone can show.

## Android shell
`RECORD_AUDIO` (and `MODIFY_AUDIO_SETTINGS` if the engine needs it), microphone feature `required="false"`, `onPermissionRequest` grants only audio, only to our own origin, only after Android said yes; asked when needed, never at the start. Tests `android-kopru`, `tools/android/webview.mjs`, permission list in `build-apk.mjs`. iOS shell: note in `docs/devir/yarim/` what it needs.

## Look
Small round microphone button in the ride (thumb never needs it for steering, not under the other buttons, at 844x390), three clear states: on, speaking, off. A small sound mark on the name tag of the friend who speaks and in the list of the room page with a tap to mute. Settings: voice on or off, volume of the voices. No long text. Team online is rebuilding `src/ui/online.js` right now: put the voice into its own files (`src/net/voice.js`, `src/ui/ses.js`) with a few lines of connection.

## Privacy page
`server/src/pages.js`: voice is passed on live to the friends in the room, never recorded or stored.

## Proof
Two and four game pages on a local server of both kinds (Node and Cloudflare's engine) with a recorded test voice as microphone (`--use-fake-device-for-media-stream --use-file-for-fake-audio-capture=...`): the received sound is measured (delay, gaps, loudness), also with 200 ms delay, 5 percent loss and a line cut. Nobody speaks: zero voice messages. Attack tests as in `tests/online-saldiri.test.mjs`. Frame rate with four speakers.
