# Nimbo ☁️

**English** · [Español](README.es.md)

<p>
  <a href="https://github.com/FedericoChalaca/nimbo/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/FedericoChalaca/nimbo?color=9d95ff&label=release"></a>
  <img alt="Windows · Linux · macOS" src="https://img.shields.io/badge/Windows%20%C2%B7%20Linux%20%C2%B7%20macOS-preview-1f2937">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-3ddc84"></a>
  <img alt="No API key needed" src="https://img.shields.io/badge/API%20key-not%20needed-f5b942">
</p>

A floating companion for [Claude Code](https://claude.com/claude-code) on Windows, and in preview on Linux and macOS. It lives on the top edge of your screen, shows what each of your chats is doing, and lets you approve permissions without switching to the terminal.

No API key: it uses the `claude` you already have installed and signed in.

[![Watch the 10-second intro](docs/media/nimbo-intro.jpg)](docs/media/nimbo-intro.mp4)

*▶ Click to watch the intro (10 s, Spanish captions). It is an AI-generated concept video; the real interface is the one below.*

![Nimbo in action](docs/media/nimbo.gif)

## Features at a glance

| | |
|---|---|
| 👀 **Your chats, live** | Every Claude Code session at once: thinking, working, needs you, done. The current step, diffs and terminal output. |
| ✅ **Approve from the island** | Allow, Deny or Always, with the full command in view. Away from the PC? Answer from your phone. |
| 💬 **Talk to Claude** | Type, dictate (local Whisper), paste images, drop files, or say **“Hey Nimbo”**. Slash commands that cost nothing. |
| 🧭 **Orchestrator** | Ask for something that belongs to another project: Nimbo drafts the prompt for that chat and sends it when you confirm. |
| 🗂️ **Your taskbar, reimagined** | Open and pinned apps live next to Nimbo, with search. Dock it top, bottom, left, right, in a corner, or let it float on any monitor. |
| 🕒 **Clock and permission queue** | The app strip ends with the time (your Windows taskbar is hidden) and, in the corner, the *show desktop* strip: one click minimizes everything and another brings it back. With several chats asking at once, permissions wait their turn (up to 4) instead of falling back to the terminal. |
| 🌡️ **Feels your PC** | GPU too hot or CPU maxed out two readings in a row: Nimbo blushes and tells you (a silent notification while you game). Nothing leaves your PC. |
| 🎵 **Music island** | Any player (Spotify, Apple Music, your browser): progress bar with seek, **synced lyrics**, and per-app volume. Nimbo steps aside while it plays. |
| 🧩 **Widgets, also on your desktop** | Clock and calendar, weather, your PC's meters, a focus timer and a quick note in one pill. On Windows they can live on your wallpaper, under your windows: drag them, resize them, or leave only the text. |
| 🌌 **Animated wallpaper** | Six styles drawn by Nimbo (Aurora, Peaks, Nebula, Rain on the window, Silk and Fireflies) behind your widgets, which take its colour and turn into glass. It stops when a program covers it, drops to 15 frames per second on battery and doesn't change your Windows wallpaper. While it is on, the desktop icons are hidden. *Right-click Nimbo → Animated wallpaper* (Windows only). |
| 🎮 **Get the PC ready to play** | On Windows, a list of what you have open with the memory each one uses, and one button that closes it before you start the game. You tick what goes; nothing closes by itself. |
| 📅 **Your Google** | Your agenda for the week and a Drive folder to work with your WhatsApp AI, with your own Google app and minimal permissions. |
| 📱 **WhatsApp, safely** | Read-only urgent-message summaries, and an optional bridge with your WhatsApp AI (e.g. Instinct): notes reach Nimbo in seconds, Nimbo can ask you things on WhatsApp, and you can send orders to your Claude chats, **always with a one-time code**. |
| 🔔 **Phone alerts** | Your own Telegram bot tells you when a long job finishes or a chat needs you, only when you are away. |
| 🏆 **Achievements** | A pill (and an in-game overlay) with the achievements you are missing and how to get them, from the Platino companion app. |
| ⚙️ **A real settings window** | Every option explained, and each connection with a step-by-step guide. |
| 🪶 **Light and private** | No servers, no telemetry, no API key: it uses the `claude` you already have. Keys stay encrypted by Windows. |

## Install

1. Download **[Nimbo-Setup.exe](https://github.com/FedericoChalaca/nimbo/releases/latest/download/Nimbo-Setup.exe)** and run it.
2. Windows may show "Windows protected your PC" because the installer is not code-signed. Choose **More info → Run anyway**.
3. Nimbo opens and shows the **Connections** panel. Click **Connect** next to Claude Code and you are done.

You do not need Node.js. You do need Claude Code installed and signed in (`claude` in a terminal).

### Linux and macOS (preview)

Nimbo also runs on Linux and macOS. These versions are newer than the Windows one: each build is started for real on Ubuntu and macOS by GitHub before it is published (the window loads, the panel answers, and a Claude Code hook event reaches the island), but nobody has used them day to day yet. Please [open an issue](https://github.com/FedericoChalaca/nimbo/issues) if something is off.

| | Windows | Linux | macOS |
|---|---|---|---|
| Download | [Nimbo-Setup.exe](https://github.com/FedericoChalaca/nimbo/releases/latest/download/Nimbo-Setup.exe) | [.deb](https://github.com/FedericoChalaca/nimbo/releases/latest/download/Nimbo-linux-x64.deb) (Ubuntu, Debian…) or [AppImage](https://github.com/FedericoChalaca/nimbo/releases/latest/download/Nimbo-linux-x64.AppImage) | [Apple Silicon](https://github.com/FedericoChalaca/nimbo/releases/latest/download/Nimbo-mac-arm64.dmg) or [Intel](https://github.com/FedericoChalaca/nimbo/releases/latest/download/Nimbo-mac-x64.dmg) |
| Claude Code, chats, permissions | ✅ | ✅ | ✅ |
| Telegram, other AIs, email, Trello, GitHub | ✅ | ✅ | ✅ |
| Music bar and Spotify buttons | built in | needs `playerctl` | asks permission to control Spotify |
| WhatsApp summaries | ✅ | — (reads Windows notifications) | — |
| Start with the system | ✅ | ✅ | ✅ |

- **Linux:** prefer the **.deb** (`sudo apt install ./Nimbo-linux-x64.deb`): its path never changes, so the Claude Code hooks stay connected. The **AppImage** works too but needs Node.js installed for the hooks. Transparency and "always on top" depend on your desktop (X11 with a compositor works best; Wayland may ignore some of it). Install `playerctl` for the music bar.
- **macOS:** open the `.dmg`, drag Nimbo to Applications, then **right-click → Open** the first time (the app is not signed by Apple; it only carries an ad-hoc signature, so macOS says "unidentified developer" instead of "damaged"). macOS will ask for permission to control Spotify, to use the microphone (dictation) and to record the screen (the 🖥 button) when you first use each. Nimbo has no Dock icon: look for it at the top of the screen.
- Everything else in this guide is the same on the three systems, except the paths: your settings live in `~/.config/nimbo` on Linux and `~/Library/Application Support/nimbo` on macOS (instead of `%APPDATA%\nimbo`).

To remove it, uninstall Nimbo from Windows Settings → Apps. The uninstaller also removes Nimbo's hooks from Claude Code; your settings in `%APPDATA%\nimbo` are kept.

> Nimbo follows your Windows language (English or Spanish). Change it any time: right-click → **Idioma / Language**.

## Connect everything

Everything is connected from one place: right-click Nimbo → **Connections & settings** (it also opens by itself the first time). Each row has a dot and one button:

- 🟢 green: connected and working
- 🟠 amber: needs a step from you
- ⚪ gray: optional, not set up

Only Claude Code is required. The rest is optional and you can add it whenever you want.

### 1. Claude Code (required)

What you get: your chats live on the island, and permission requests as cards.

1. Make sure Claude Code works: open a terminal, run `claude`, and sign in if it asks.
2. In Nimbo's Connections panel, click **Connect**.
3. Send any message in a Claude Code session (terminal, desktop app, or IDE). The island shows the chat's name and what it is doing.

If nothing shows up, close and reopen the Claude Code session that was already running: it picks up the connection when it starts.

What **Connect** does: it adds Nimbo's hooks to `~/.claude/settings.json`. It makes a dated backup first and does not touch hooks you already had. **Disconnect** removes them.

### 2. Your name

Type it in the box so Nimbo greets you by name.

### 3. GitHub (optional)

What you get: a purple pill with your unread GitHub notifications, and a heads-up when a new one arrives.

1. Install the [GitHub CLI](https://cli.github.com):

```bash
winget install --id GitHub.cli
```

2. Sign in:

```bash
gh auth login
```

3. Reopen the Connections panel: the GitHub row turns green. Nimbo checks every 5 minutes using that session; it never sees your password or token.

### 4. Trello (optional)

What you get: a blue pill with your boards. Click it, pick a board, and you see that board's pending cards (the ones due soonest first; cards in finished lists like Done are hidden), plus a warning when a pending card of a board you opened is due within 24 hours. Read-only: Nimbo cannot create, move, or delete cards.

1. Open [claude.ai → Settings → Connectors](https://claude.ai/settings/connectors), find **Trello**, click **Connect**, and authorize your Trello account. Use the same Claude account you use in Claude Code.
2. In Nimbo's Connections panel, click **Test**. The first read takes about a minute.
3. The row turns green with the number of boards. The list of boards refreshes once a day, or right away with right-click → **Refresh Trello**. A board's cards load when you open it (about a minute the first time, then they stay saved; **Refresh** inside the board reloads them).

A card counts as pending if it is open and has an unfinished due date, or sits in a list such as To do, In progress, Blocked, or Inbox.

### 5. WhatsApp (optional, read-only)

There are two levels. The first needs nothing from you.

**Level 1: unread count.** Open WhatsApp Desktop (the Microsoft Store app). Nimbo reads the number from the window title and shows it in the WhatsApp pill.

**Level 2: who wrote and what is urgent.** Off until you turn it on.

1. In the Connections panel, on the WhatsApp row, click **Turn on**.
2. Check that Windows shows WhatsApp notifications with their text: Windows Settings → System → Notifications → WhatsApp on, and in WhatsApp → Settings → Notifications, message previews on. Nimbo reads those notifications; no notification, no summary.
3. Tell it what matters to you: click **Rules** (or right-click → **WhatsApp rules**). It is a plain text file; write it in your own words and save. For example:

```text
Work: Laura (my boss), Andrés (client), the group "Team Rocket".
Groups I don't care about: Thursday football, Building neighbors.
Urgent: anything from work that needs an answer today, an upset client, a payment, something down, or a family emergency.
```

4. Recommended: make it fully local. Install [Ollama](https://ollama.com), then download a small model (2 GB, one time):

```bash
ollama pull llama3.2:3b
```

Leave Ollama running. The WhatsApp row will say "Summarized by a local model": about a second per chat, no tokens spent, and the messages never leave your PC. Without Ollama, your own Claude (Haiku) does it: 10 to 20 seconds per batch, counted against your Claude usage.

What you will see:

| On the island | Meaning |
|---|---|
| Green button with a number | Chats with a summary you have not seen yet. Click it to open it. |
| The button spins, "WhatsApp · summarizing…" | The model is reading the new messages. |
| "WhatsApp · Laura: asks for the report" | The summary, shown for a few seconds when it is ready. |
| Red island that pulses, three beeps | Something urgent according to your rules. |
| ↩ a line under each chat, with **Copy** | A suggested reply. Copy it and paste it into WhatsApp if you like it; Nimbo never sends anything. |
| **Seen** (inside the summary) | You read it: it closes and those messages do not come back. It also happens by itself when you close the summary. |
| **Summarize now** (inside the summary) | Ask for it again, for example after changing your rules. |

Good to know:

- What you have already seen is not summarized or announced again, even after restarting Nimbo. It only speaks up when a new message arrives.
- Replies are suggestions from a small model: read them before you paste. You can describe your style in the rules file ("I answer short and informal").
- Muted chats, and messages that arrive while the WhatsApp window is in front, do not produce a notification, so Nimbo does not see them.
- Groups you listed as not important are counted but never ring.
- Summaries pause in mini mode and catch up when you leave it.
- To force one or the other, set `waModel` in `%APPDATA%\nimbo\prefs.json` to `"claude"` or to an Ollama model name.

**Privacy.** Nimbo has no servers and no telemetry: nothing goes to Nimbo's author or to anyone else. It reads the notifications Windows already showed you through the official Windows API; it does not open your WhatsApp session, uses no unofficial libraries, and never sends anything or marks anything as read in WhatsApp. With a local model the text stays on your PC. Without one, the text of those notifications (written by other people) goes to Anthropic through **your** Claude account, the same as anything you type into Claude. Nimbo keeps messages in memory only, never on disk (the only thing saved is the internal number of the notifications you have already seen, with no text).

### 6. Start with Windows

Click **Turn on** and Nimbo launches when you log in.

### 7. Your notes (optional)

If you keep notes in a folder (an Obsidian vault, for example), Nimbo's chat can read them to answer questions like "which projects are on hold?". Add the folder to `%APPDATA%\nimbo\prefs.json` and restart Nimbo:

```json
{ "vault": "D:\\my-notes" }
```

### 8. Voice (optional)

Nimbo can read its replies aloud, with a different voice for each look (cloud and JARVIS). It reads only its short answer, never the prompts it proposes for other chats.

Nimbo does not talk to a voice provider and stores no keys. It sends the text to a text-to-speech service you choose and plays the audio that comes back:

Do not have a service yet? [examples/tts-service](examples/tts-service) is one ready to deploy for ElevenLabs: you add your own key and the ids of the two voices you like.

1. Put the address of your service in `%APPDATA%\nimbo\prefs.json` and restart Nimbo:

```json
{ "ttsUrl": "https://your-service.example/api/tts" }
```

2. In the Connections panel, on the Voice row, click **Turn on** (or right-click → **Read replies aloud**).

The service receives `POST {"text": "..."}` for the JARVIS look and `POST {"text": "...", "voz": "nube"}` for the cloud look, and must answer with `audio/mpeg`. Texts are cut at a sentence end to fit 1500 characters.

It stops talking when a new answer arrives, when you start dictating, when you switch looks, or when you turn the voice or all sounds off. If the service is down, slow (more than 10 seconds), or you are offline, Nimbo simply stays silent: one request per answer, no retries, no errors on screen.

Keep in mind that the text of each reply is sent to that service.

### 9. Daily plan (optional)

If another tool of yours leaves a daily plan as a JSON file in a branch of a git repository on your PC, Nimbo can show it, say it aloud the first time you open it each day, and give it to you when you type "what's the plan for today". It only reads (`git fetch` and `git show`), with the git you already have. Tell it where the plan is in `%APPDATA%\nimbo\prefs.json`:

```json
{ "planRepo": "D:\\my-repo", "planBranch": "daily-plan", "planFile": "plan.json" }
```

The file format is described at the top of [plan.js](src/main/plan.js).

### 10. Spotify (optional)

**Now playing, with no setup.** With the Spotify app open on your PC, hover to see the **Spotify** pill: cover art, song, artist, and previous, pause and next buttons. It uses the Windows media controls (the same ones your keyboard's music keys use): no account, keys or Premium needed.

**Search for songs.** Nimbo stores no keys: your Claude runs the search with the official Spotify connector, which is only allowed to search.

1. Open [claude.ai → Settings → Connectors](https://claude.ai/settings/connectors), find **Spotify**, click **Connect**, and authorize your account. Use the same Claude account you use in Claude Code.
2. In Nimbo's chat, type (or dictate) `spotify` and what you want: `spotify bohemian rhapsody`. `play …` and `play … on spotify` also work.
3. The list appears after 20–30 seconds. Click a song and Spotify opens its page; you press play there.

**Make the song you pick actually play (requires Spotify Premium).** Spotify only lets another app start a song through its API, and that API requires Premium and that each person registers their own "app" (free, 5 minutes). It also makes the search instant. No password and no "client secret" are involved.

1. Go to [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) with your Spotify account and click **Create app**.
2. Fill in the form:
   - **App name:** `Nimbo` (or anything). **App description:** any text.
   - **Redirect URIs:** `http://127.0.0.1:47823/spotify`, then click **Add**. It must be exactly that.
   - **Which API/SDKs are you planning to use?** check **Web API**.
   - Accept the terms and click **Save**.
3. In the app you just created, copy the **Client ID** (32 letters and numbers). The "Client secret" is not needed: do not copy it anywhere.
4. In Nimbo: right-click → **Connections** → **Spotify** row → paste the Client ID and press Enter. The row changes and shows **Connect**.
5. Click **Connect**: Spotify opens in your browser, you click **Agree**, and the tab says it is connected. If it opens in a browser where you are not signed in to Spotify, paste the link in the one you use: Nimbo leaves it copied.
6. Done: `spotify bohemian rhapsody` answers instantly, and clicking a song plays it in your Spotify.

What is stored: the Client ID in `prefs.json` and a refresh token in `%APPDATA%\nimbo\spotify.bin`, encrypted by Windows (only your user on that PC can read it). Nimbo only asks for permission to see and control playback; Spotify always adds your public profile (name and picture), which Nimbo does not read. Nothing about your private playlists or library. To remove it, click **Disconnect** in Connections and, if you like, **Remove access** at [spotify.com/account/apps](https://www.spotify.com/account/apps/).

If the Spotify app was closed, the first song only opens it: once it loads, click the song again.

### 11. Telegram (optional)

Talk to Nimbo from your phone. You write to your own Telegram bot and the reply comes from the same chat you have on the island (it can read your notes, answer, and create reminders). Nimbo needs no server and opens no port: it asks Telegram for new messages every few seconds.

1. In Telegram, open **@BotFather**, send `/newbot`, choose a name and a username ending in `bot`. It gives you a **token** (like `123456789:AAH…`). Treat it like a password: whoever has it controls the bot.
2. In Nimbo: right-click → **Connections** → **Telegram** row → paste the token and press Enter. Nimbo checks it with Telegram and stores it encrypted by Windows.
3. Press **Link**. Nimbo shows a 6-digit code. Open your bot (BotFather gave you its `t.me/…` link), press **Start**, and send it that code. The code lasts 10 minutes and allows 5 attempts.
4. Done. Write to your bot like you would in Nimbo's chat. `/plan` gives you today's plan.

What to know:
- **Only your account.** After linking, messages from any other account, group or bot are ignored silently. To change account, press **Disconnect** and link again.
- **Commands for other chats are not sent from Telegram.** If Nimbo drafts a task for another chat, Telegram only tells you it exists; you confirm it on the island.
- **Telegram sees the text.** Bot chats are not end-to-end encrypted, so do not send there what you would not send through Telegram normally. Nimbo stores the token encrypted on your PC (`%APPDATA%\nimbo\telegram.bin`) and nothing else.
- **While Nimbo is off, it does not answer.** On start it discards what you sent meanwhile (a stale message must not run hours later) and tells you, so resend what matters.
- **To-do inbox.** `/pendiente buy bread` (or `/p …`) adds a to-do to Nimbo's Pending list. If your PC was off, Nimbo adds what you sent as soon as it turns on and confirms in Telegram. `/pendientes` lists them and `/hecho 2` checks one off. Telegram keeps messages for 24 hours, and only these notes are kept: everything else you sent while Nimbo was off is discarded.
- **Phone alerts.** Right-click → **Phone alerts (Telegram)** chooses what reaches you: a Claude Code chat finished a job of a minute or more or needs you, reminders, important emails, and (off by default) urgent WhatsApp. Only the chat title and the tool name are sent, never a command or a message text, and by default only when you have been away from the PC for 2 minutes.
- `/correo` tells you which emails matter (step 13).
- **Each message costs like a message in Nimbo's chat.** Nimbo's chat (the island and Telegram) runs on Sonnet by default, a good balance of quality and cost. You can change it in `%APPDATA%\nimbo\prefs.json`: `"chatModel": "haiku"` spends even less, and an empty `""` uses whatever your Claude uses by default (usually the most expensive).

### 12. Other AIs (optional)

Besides Claude, the chat can talk to other models. A selector appears next to the chat box when there is more than one. They are chat only: they cannot read your files, make reminders or see your other chats, and attachments always go to Claude.

- **Ollama (free, local).** In the **Other AIs** row Nimbo walks you through it: **Install Ollama** opens its download page, **Open Ollama** starts it, and **Download a free model** gets `llama3.2:3b` (about 2 GB, only once) with a progress percentage. Nothing is downloaded until you click, and nothing leaves your PC afterwards. Or do it by hand: Install [Ollama](https://ollama.com) and a small model, for example `ollama pull llama3.2:3b` (about 2 GB). Nimbo detects it by itself; nothing leaves your PC. Your graphics card decides how big a model is comfortable.
- **Gemini.** Create a key in [Google AI Studio](https://aistudio.google.com/apikey) (Google decides its free limits). In Nimbo: right-click → **Connections** → **Other AIs** row → pick Gemini, paste the key, press Enter.
- **OpenAI.** Same, with a key from your OpenAI account (paid).
- **Claude (API).** Not another chat provider but a different *engine* for Nimbo itself. By default Nimbo talks to Claude through your subscription (it runs `claude -p`). If you have an API key from the [Claude Console](https://platform.claude.com) (Claude Max and Team plans include monthly API credits you can link to a Console organization), paste it in the **Other AIs** row (pick **Claude (API)**) and then choose right-click → **Nimbo engine** → **Claude API**. The chat (also from Telegram) and the WhatsApp summaries then call the API directly: about twice as fast and they spend your API credits instead of your plan's allowance (the chat uses Sonnet, WhatsApp uses Haiku, a few cents per thousand summaries). In this engine Claude has no file tools: it still sees images, text/code files and PDFs you attach, but it cannot read your notes vault or your code folders; switch back to **Subscription** for that. Gmail, Trello, Spotify and the interview trainer keep using your subscription. If the credits run out Nimbo tells you and does not switch by itself.

Keys are checked with the provider and stored encrypted by Windows (`%APPDATA%\nimbo\ai-keys.bin`). To change a model, set it in `prefs.json`, for example `"aiModels": { "gemini": "gemini-2.5-flash" }`. What you write (and the last few messages of that conversation) goes to the provider you chose.

**Claude asks Gemini (requests to other AIs).** Claude cannot draw. If you ask the chat for an image or a logo, or tell it to have Gemini do something, it writes the request and shows it as a card (you can edit it). Two buttons: **Open in Gemini** copies the request and opens gemini.google.com, so it works with your own Gemini account or student plan and needs no key; **Generate here** asks Gemini directly with the key above, saves images in `Pictures\Nimbo` and shows them in the card. **Give it to Claude** attaches the result to your next message. Nothing is sent until you press a button. Google may require billing to generate images with an API key; if so Nimbo says so, and **Open in Gemini** still works. (Gemini only for now.)

### 13. Email (optional)

Nimbo checks your unread Gmail and tells you which emails matter, with a one-line summary of each. It is read-only: your Claude's Gmail connector is allowed to do exactly one thing, search, and everything that sends, replies, forwards, deletes or labels is forbidden by name. Nimbo never opens the body of a message.

1. Open [claude.ai → Settings → Connectors](https://claude.ai/settings/connectors), find **Gmail**, click **Connect**, and authorize your account.
2. In Nimbo's Connections panel, find **Email** and click **Activate**. It checks for real (about a minute) before staying on.
3. A red **Email** pill appears when there is something unread; click it to see the list, most important first, and click a row to open it in Gmail. Type `check my email` in the chat or `/correo` in Telegram to see it.

It only checks when you ask: click the **✉** button on the bar (it appears once Email is on), type `check my email` in the chat, use **Check email** in the menu, or send `/correo` in Telegram. Each check takes about a minute and costs around 5 US cents. Sender, subject and a preview go to Anthropic through your own Claude, like everything else in the chat. Turning it off deletes what Nimbo saved.

### 14. Your Google and your WhatsApp AI (optional)

Nimbo can see your Google Calendar and share a Drive folder with an AI that lives in your WhatsApp (for example Instinct). Everything is in **Options → Connections**, with the steps and the instructions to paste:

1. **Your Google.** Create your own free app in [Google Cloud](https://console.cloud.google.com) (a project, the Drive, Docs and Calendar APIs, a consent screen and a *Desktop app* client ID), paste its ID and secret in Nimbo and sign in. Nimbo only gets `drive.file` (just the files it creates, not the rest of your Drive) and your Calendar events. The secret and the session stay encrypted by Windows.
2. **The folder.** Tap *Create the Instinct folder*: Nimbo makes “Nimbo e Instinct” with two documents, one your AI writes and one Nimbo writes.
3. **Your WhatsApp AI.** Connect Google Drive and Calendar in it (same Google account), tap *Copy instructions* in Nimbo and paste them in its chat.
4. **Remote control (optional).** Options → Alerts → *Remote control via WhatsApp*: tell your AI “[orden] chat :: message” and Nimbo sends it to that Claude chat only after you reply with the one-time code it sends you. If a chat asks for permission while you are away, you can ALLOW or DENY it the same way.

Nothing polls: Google Drive notifies Nimbo when the document changes (through a randomly named ntfy.sh topic that only learns *that* something changed), and Nimbo notifies your AI with a short “Pregunta de Nimbo” Calendar event that it deletes two hours later.

### If something does not work

| Problem | What to check |
|---|---|
| The island does not react to my chats | Connections → Claude Code must be green. Then restart the Claude Code session. |
| The Claude Code row says "points to another folder" | You moved or reinstalled Nimbo. Click **Reconnect**. |
| A pill is missing | Pills only appear when they have something: zero notifications or zero cards hides them. |
| WhatsApp says "No preview" | Those chats left no notification in Windows. See step 2 of WhatsApp. |
| WhatsApp summaries are slow | You are on Claude. Install Ollama and a small model (step 4 of WhatsApp). |
| Dictation does nothing the first time | It downloads the speech model once (about 76 MB). The island shows the progress. |

## What it does

- **Watches your chats live.** Reacts to every Claude Code session at once: thinking, working, waiting for you, done, or failed. Shows the current step and the diff or terminal output of the active chat.
- **Approves permissions from the island.** Allow, Deny, Always, or send it back to the terminal. The card shows the full command.
- **Chats with your Claude.** Type, dictate (local Whisper, no audio leaves your PC), paste images, or drop files on it.
- **Sees your screen when you ask.** Click 🖥 in the chat: it takes one screenshot, shows you the thumbnail, and you ask what you need ("what does this error mean?", "where do I click to export?"). No live view and nothing automatic: one picture, only when you press the button, sent to your Claude only when you send the message.
- **Other AIs.** Next to Claude, the chat can talk to a local model through Ollama (free, nothing leaves your PC), to Gemini or to OpenAI with your own key. A small selector appears in the chat. See step 12.
- **Email.** Optional: when you ask (a **✉** button on the bar), Nimbo checks your unread Gmail (read-only, with your Claude's Gmail connector) and tells you which emails matter. See step 13.
- **Phone alerts.** Through your own Telegram bot, Nimbo tells you when a Claude Code chat finishes a long job or needs you, plus reminders and important emails, only when you are away from the PC. Telegram also has a to-do inbox that fills even while your PC is off. See step 11.
- **Music island.** Whatever is playing (Spotify first, but also Apple Music or YouTube in your browser): cover, controls, a progress bar you can click to seek, the app's own volume (not Windows' master volume) and **synced lyrics** from LRCLIB (only when you tap *Lyrics*; just the title, artist and length are sent). The ⤢ button turns Nimbo into a small music island you can drag anywhere; click it to get Nimbo back.
- **Widgets.** The *Widgets* pill has a clock and calendar (it marks the days with events if you connected your Google), the weather of the city you type (Open-Meteo: only the city's name and coordinates travel, with no account), meters for your PC (processor, memory, graphics card, disk and battery), a focus timer (pomodoro) that Nimbo announces when it ends, and a quick note saved only on your PC. On Windows, **On the desktop** puts them on your wallpaper, above your icons and under your windows: right-click one to arrange them (drag it, the mouse wheel resizes it, ◐ leaves only the text, ✕ removes it) and add an analog clock, what is playing with its buttons, or how far along the day and the year are. They come to the front with *Show desktop* (Win+D) and never take the keyboard. Right-click Nimbo → *Desktop widgets* turns them on and off. You can also add **folders** there: while arranging, *+ Folder* creates one and ✎ lets you choose what goes in it from what is on your Windows desktop (shortcuts, files, folders). Small or medium, it shows its first icons and one click unfolds it; large or huge, it stays open. One click opens what you tap, like a double-click on the desktop. Pick its name from a list or type it in the *Widgets* pill. Folders never move or delete anything: your icons stay where they are. If you'd rather not see them twice, **clear the desktop**: while arranging, *Hide the Windows icons* (or right-click Nimbo → *Desktop widgets* → *Clear the desktop*) leaves only your widgets and what you put in your folders. It changes no Windows setting and touches none of your files: the icons come back with the same button, when you turn the widgets off, and whenever Nimbo closes.
- **Get the PC ready to play (Windows).** Right-click Nimbo → *Get the PC ready to play…* (or `/jugar` in the chat, or Nimbo's start menu). The card lists your programs with the memory each one uses: the **open** ones come ticked (except games, their launchers and anything running full screen) and what you tick or untick there is remembered; the **background** ones never come ticked: you pick those each time. *Close what's ticked* asks the open ones to close as if you clicked the X and never ends them on its own: if one asks whether to save, it stays open waiting for you (*Force close*, two taps, is there for the one that won't leave), and if one closes its window but keeps running next to the clock, it tells you and you end it with *Close it completely*. Background ones are closed straight away. If Linux (WSL) or Docker are running, you can shut them down right there. Nimbo never touches Windows' own programs, the games' anti-cheat or anything running as administrator, and it promises no miracles: what it does is give you memory and processor back. The list is read on your PC and never leaves it.
- **Trains you for interviews.** Type `practice interview for junior developer` (or `entrenar entrevista para …`): Nimbo asks one question at a time, you answer by typing or dictating, and your Claude scores the answer, gives one tip and a better version that never invents experience, then asks the next question. Say "end" to see your average. It is practice only: nothing is saved. With Sonnet (the default) a question costs under a cent and an evaluation about 2 cents.
- **Tells you about new versions.** The first time, Nimbo asks once whether it may look at its releases page on GitHub (a couple of times a day, nothing of yours is sent). When a newer one is out, a card shows what it brings; on an installed Windows copy **Update now** downloads the installer, checks its SHA-256 against the one GitHub publishes and opens it. Elsewhere it opens the release page. Right-click → *Check for updates* or *Tell me about new versions*. After updating, a card shows what is new.
- **Quiet when you are watching.** If a job finishes while the terminal, your editor or the Claude app is in front, Nimbo only changes state: no sound. Right-click → *Quiet when I'm watching the terminal* (on by default).
- **Plans in the permission card.** When Claude Code asks you to approve a plan, the card shows the plan itself.
- **Agent village.** Right-click → *Agent village*, `/aldea` in the chat or **🏡 Village** in the chats list opens a pixel-art village (original art, drawn in code): every topic or project is a little house and every Claude Code chat a villager. Houses live in `%APPDATA%\nimbo\aldea.json` (plain, editable text: name, topic, color, folders and title words). A chat goes, in order, where you moved it, where its title words point, where its folder (or the folders it worked in) belongs; a chat with its own new folder founds its own house, and the rest live in the square. From a villager: *Move me…* or *＋ New house*. Villagers hammer at their workbench while their chat works (smoke from the chimney), wait in the square with a "!" when they need you, celebrate when they finish and chat with each other about what they are really doing. You walk with WASD or the arrows (Nimbo floats behind you), press E to talk or enter, or click. Inside each house: the folder, its git branch and last commit, buttons to open the folder or GitHub, who lives there and photos found in the project (screenshots and images, never inside node_modules or build). The village follows the real time of day, with lit windows at night. It runs in its own normal window (cheap to draw) and stops drawing when minimized.
- **Context, mode and time of each chat.** Like Claude Code's own indicator, each chat in the list shows a ring with how much of its context window it has used (amber from 60 %, red from 80 %), its permission mode when it is not the normal one (Plan, Auto, Auto-edit, No prompts) and, when it finishes, how long the turn took.
- **Activity.** A pill with the latest of your chats while you were away: what finished (and how long it took), what needs you or asked for permission, what failed, reminders and GitHub. It lives only in memory.
- **Slash commands.** Type `/` in the chat: `/nuevo` (new conversation), `/pantalla`, `/modelo haiku|sonnet|opus`, `/actividad`, `/plan`, `/correo`, `/tema`, `/mini`, `/jugar` (Windows), `/ajustes`, `/ayuda`. They run on the spot, without spending Claude.
- **What each answer cost.** Under every answer: the model, how long it took and its cost in USD (as reported by your Claude).
- **“Hey Nimbo” (Windows).** Like “Hey Siri”: turn it on in Connections or right-click → *“Hey Nimbo”: always listen*, then say “Hey Nimbo” (in Spanish: “Oye Nimbo”). Nimbo greets you, opens the chat and listens; when you stop talking, what you said is sent. The wake phrase is heard by Windows' own offline speech recognizer with a closed grammar (it only tells that phrase apart, it does not transcribe anything else) and nothing leaves your PC; your request is then transcribed by the local Whisper dictation. It does not listen in mini mode or while you dictate. Measured: about 1.6 % of one CPU core and 106 MB while listening. Off by default.
- **Quick ask from anywhere.** `Ctrl+Alt+Space` opens Nimbo's chat ready to type, from any program.
- **Light on your PC.** The window is transparent, and Windows copies the whole window for every animated frame, so endless animations run at 6–30 frames per second, the window is only as tall as the island and the JARVIS sphere draws only the pixels you see. Measured on the author's laptop: the drawing process went from a full CPU core to about 14 % (Cloud) and 21–26 % (JARVIS).
- **Orchestrates.** It knows your chats: ask for something that belongs to another project and it drafts the prompt for that chat, and sends it only when you confirm.
- **Reminders.** "Remind me tomorrow at 9 to send the invoice": it alerts on the island and with a Windows notification.
- **Two looks.** A cloud with a face, or a JARVIS-style sphere of connected dots.
- **Mini mode.** `Ctrl+Alt+N` shrinks it into a corner while you play.
- **Moves.** Drag it along the top edge; it remembers where you left it.

## Using it

| Action | Result |
|---|---|
| Hover | Pills appear (Chats, Trello, GitHub, Spotify, WhatsApp, Reminders). Click one to see its detail. As your taskbar they live tucked behind Nimbo: they fly out of him, one after another, when you hover him and tuck themselves back when you move away. |
| Click | Opens or closes the chat. |
| Click the green button | Opens the WhatsApp summary. |
| 🖥 in the chat | Takes a screenshot of the screen where your cursor is and attaches it. Click the thumbnail to remove it. |
| Right-click | Menu: connections, language, look, mini mode, WhatsApp, voice, mute, quit. |
| ⋮ at the right end of the island | The **Options** window: every setting explained, and each connection with its step-by-step guide. |
| Nimbo's icon next to the clock | Click: Options. Right-click: the quick menu. Windows may keep the icon behind the little arrow (^) on the taskbar. |
| Drag the bar | Moves it along the top edge. |
| Drop a file on it | It "eats" the file and attaches it to the chat. |
| `Ctrl+Alt+N` | Mini mode. |
| `Ctrl+Alt+Space` | Opens the chat from anywhere. |
| `/` in the chat | Commands (`/ayuda` lists them). |

## Security

Nimbo sits between you and Claude Code's permission prompts, so this matters:

- The local server listens only on `127.0.0.1` and accepts only messages signed (HMAC-SHA256) by `hook.js` with a secret that changes on every start. A web page or another program cannot approve commands for you.
- The permission card shows the full command or change. Read before you allow.
- Nimbo's own chat can only read files. To change something in a project it proposes a prompt and sends it only when you click.
- The Trello and WhatsApp summaries run with no tools: text written by someone else cannot make a model execute anything.
- Nimbo stores no passwords, tokens, or API keys. GitHub uses your `gh` session; Trello uses your Claude connector. The exceptions are optional and encrypted by Windows: Spotify Premium's refresh token, your Telegram bot's token, and the Gemini or OpenAI keys you paste.

Found a security problem? Please open an issue.

## Code signing

The installer is **not code-signed yet**. That is the only reason Windows shows "Windows protected your PC" when you open it: Windows does not know the publisher. Signing needs a certificate from a recognized authority, and we applied to the [SignPath Foundation](https://signpath.org), which signs open-source projects for free. It declined for now: the project is too new to show the public visibility the program asks for (stars, mentions, sustained activity). We plan to reapply as the project grows. If Nimbo helps you, a star on GitHub is exactly the kind of signal that matters.

In the meantime, two things let you trust what you download:

- The installer attached to each release is built by [GitHub Actions](.github/workflows/build.yml) straight from this repository, with no manual steps.
- You can skip the installer and [run from source](#run-from-source).

Code signing policy:

- Authors, reviewers and approvers: [@FedericoChalaca](https://github.com/FedericoChalaca). Changes from anyone else are reviewed before they are merged.
- Privacy: see [PRIVACY.md](PRIVACY.md) for every case in which Nimbo connects to the network.

## Run from source

Requires [Node.js](https://nodejs.org) 20+.

```bash
git clone https://github.com/FedericoChalaca/nimbo.git
```

```bash
cd nimbo
```

```bash
npm install
```

```bash
npm start
```

Then connect Claude Code from the Connections panel (or `npm run install-hooks`).

Other scripts: `npm test`, `npm run dist` (builds the installer), `npm run promo` (records the demo video), `npm run promo:gif` (regenerates the GIF above).

Where things are:

| Folder | What is in it |
|---|---|
| `src/main/` | The main process: window, hook server, chat with your Claude, reminders, daily plan, voice. |
| `src/integrations/` | WhatsApp, Trello, Spotify, and what is playing. |
| `src/renderer/` | The island itself: HTML, styles, and its code. |
| `src/shared/` | Interface texts. |
| `hook.js` | What Claude Code runs on each event. It stays at the top level because its path is written into your Claude Code settings. |
| `scripts/promo/`, `docs/media/` | The generators of the demo video and GIF, and the files they produce. |

Your settings live in `%APPDATA%\nimbo\`, never in the project folder. The interface texts live in `src/shared/i18n.js` (Spanish in the code, English in that file). `CLAUDE.md` explains the architecture, the flows, and the lessons learned (in Spanish; useful for people and for Claude Code).

If your `claude.exe` is not where npm or the native installer puts it, set the `NIMBO_CLAUDE` environment variable to its path.

## Credits

The idea and several island-interface techniques come from [Coucou](https://github.com/louis-cfm/coucou) by Louis Raillé (MIT), a companion for the Mac notch. Nimbo is an independent implementation for Windows, with its own character, sounds, and code.

## License

MIT. See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).
