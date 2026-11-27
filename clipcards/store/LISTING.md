# ClipCards: Chrome Web Store listing

**Name:** ClipCards: YouTube Notes That Become Flashcards
**Summary (132 max):** Take timestamped notes on YouTube lectures, then revise them as flashcards that replay the exact clip you learned it from.
**Category:** Education · **Language:** English (India)

## Description

You watched a 3-hour lecture. A week later you remember the topic and nothing else. ClipCards fixes the second part.

While you watch, press Alt+Shift+N. The video pauses, you type what you just learned, and the note is saved at that exact second. Add a question under it ("Why does Dijkstra fail with negative edges?") and the note becomes a flashcard.

When you revise, ClipCards shows the question. Can't remember? Click "Play the clip" and it plays the 20 seconds of the lecture where you made the note, then stops. Grade yourself (Again, Hard, Good, Easy) and ClipCards schedules the next review: tomorrow, in 3 days, in a week, in a month. Cards you know come back less often. Cards you don't come back sooner.

Good for GATE, JEE, NEET, UPSC, CA, college exams, coding courses, and anything you learn from YouTube.

• Side panel with all notes for the video. Click a time to jump there.
• Library of every video you took notes on, with search across all of them.
• Toolbar badge shows how many cards are due today.
• Works on regular videos and live replays.
• No account, no server, no AI guessing. Your notes, your words, in your browser.

• Export everything to Markdown (Notion, Obsidian) or to Anki.

Free, with no limits and no ads.

## Single purpose
Lets the user take timestamped notes on YouTube videos and review them as flashcards that replay the matching part of the video.

## Permission justifications
- **Host permission youtube.com + content script:** to read the current video's ID, title and time, and to seek, play and pause the video for notes and clip playback.
- **sidePanel:** the notes and revision interface.
- **storage, unlimitedStorage:** notes and the review schedule are saved locally and can grow over months of study.
- **scripting:** to add the content script to YouTube tabs that were open before installation.
- **alarms:** to update the "cards due" badge.

## Data usage answers
Collects: none. Website content (video title, channel) and user notes are stored locally only.
Remote code: No.
