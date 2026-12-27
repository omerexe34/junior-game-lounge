# Task "seslendirme": a voice in the game

The player's words (26 December, 15:22 UTC): use his ElevenLabs account, "add voice wherever voice is needed, introduction, teaching, jumps and so on; add the languages that are needed, even most languages, it shall suit the whole world; wherever you think voice is good, add it, spoken expressions too."

**Access.** The key is a network secret for `api.elevenlabs.io` (header `xi-api-key`) of this session's environment; the proxy adds it. Send no key, or a dummy. NEVER write a key into a file, command, commit or report. The voices are made here once and shipped as files: the game itself never talks to ElevenLabs.
**Allowance.** 23,750 characters were left on 26 December (starter plan, no overage; the subscription is cancelled for 3 January 2027, so there may be no refill: everything must be made before that day). `GET /v1/user/subscription` before and after each batch. Write all lines and count them first; try voices with at most 600 characters; make no line twice. At most 3 requests at a time. `eleven_v4` costs 1 per character, `eleven_v4_turbo` 0.5. Keep 2,500 in reserve. Read the current model list and prices per character in the documentation before choosing the model. Use premade or library voices that may be used in products, no cloned ones, nobody imitated.

1. **Announcer.** One voice per language, young, warm, a mate at the edge of the track, not an advertisement. About 45 lines of 1 to 6 words, so about 900 characters per language:
   - teaching (first minutes): one short sentence for each lesson (push forward to pedal, let go to coast, pull back to brake, press to jump, land with both wheels, wheelie), said once when the lesson appears, never repeated more than once;
   - race: three, two, one, go; last gate; first, second, third; new record; so close;
   - jumps: transfer, double, triple, huge, clean landing, chain, new wheelie record; for one situation two or three variants so that it does not get boring;
   - places: welcome to Scalara (introduction), Maçka, the mountain; medals gold, silver, bronze; big moments; friend has joined; it starts to rain.
2. **Expressions without words** for all languages together: effort when pedalling hard, breath on landing, whoop on a big jump, "oof" in a fall, laugh, disappointed sigh; one lower and one higher voice, chosen by the rider's looks, no more than 14 sounds. Never pain, no screams: children play.
3. **Rules of speaking** (own small module, tested without sound): at most one line at a time, at least 12 s between two lines except countdown and lessons; the bigger event wins, old lines are dropped after 0.6 s; silent while a friend talks (`audio.under`) and while a video is being recorded only if the player wants it so; game sounds go down 4 dB below the line. Setting "Announcer": on, only race and lessons, off; own volume. Lines belong to the language of the game; if a language has no voice, English is not used instead: only the countdown beeps.
4. **Files.** Mono, about 24 to 32 kbit/s, in a format that both Android WebView 24+ and iOS decode with `decodeAudioData`; one pack per language, loaded only for the chosen language after the start picture, at most 350 KB per language. All packs together at most 6 MB in the APK. Trim silence, same loudness (measure LUFS), no clicks.
5. **Tool** `tools/seslendir.mjs`: lines from one table (`src/data/sozler.js`, English source with t()), translations from src/i18n, makes only what is missing or changed (hash per line in a list that lies in the repo), prints characters used; `--deneme` counts only.
6. **Languages:** those of docs/devir/gorev-dil.md, in the order of this list as far as the allowance reaches: English, Turkish, Spanish, Portuguese (Brazil), German, French, Italian, Polish, Russian, Indonesian, Japanese, Korean, Chinese, Arabic, Hindi, Vietnamese, Ukrainian, Dutch, Czech, Romanian. English and Turkish first; the coordinator and the player listen to them before the rest is made.

Proof: a video with sound of the first two minutes in Turkish (lessons, jump, race start, fall), a list of all lines with length and loudness, characters used, tests green.

# The player's choice (26 December, 18:05 UTC). It wins over the text above
- About the first announcers he said: "must not sound like AI, very artificial, boring". Then he heard six livelier voices and chose: "number 4 is good, without 'dur dur'". **Turkish voice: Tugay, library id `0yPH5QBdN7W2kpLjfaL4`**, eleven_v4, stability 0.25, similarity 0.75, style 0.6.
- **No announcer: a friend at the edge of the stairs who films you.** Everyday spoken Turkish with swallowed endings ("bi' daha", "nasıl indin öyle"), short, never a full written sentence, never the phrase "dur dur". Direct with tags ([shouting], [laughs], [out of breath], [whispers], [excited]) that fit the situation. Seldom rather than often: he says something at real moments, silence is fine. At least three variants for everything that happens often; the same variant never twice in a row; no variant again within five minutes where possible.
- No swearing, no insults; children play. Seven tried lines in the scratch folder yap/seslendirme/deneme3.
- First Turkish and English (an English voice with the same character: young, casual, not an advertisement), plus the expressions without words. The other languages follow with the translations. Text of the lines is spoken language in each language, not a translation word by word, so this table does not go through t().
- Allowance now: about 19,700 characters. This job: at most 5,000.

# State (26 December, evening)
- Built: `src/audio/dost.js` (when), `konus.js` (playing), settings "Sound" page (volume, whole ride / lessons and races / off, language), 75 lines each in Turkish and English, 13 breaths. Architecture: `docs/MIMARI.md`, sound section.
- Not recorded yet: `EKSIK` in `tools/sozler.js` (16 lines per language, about 430 characters each). Other languages have no voice: silence there, unless the player picks Turkish or English.
- The player has not heard it in the game yet.
