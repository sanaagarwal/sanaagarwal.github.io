# In Your Hands

*An interactive thought experiment about AI and moral responsibility.*

[Click here to try the experience!](https://in-your-hands-nine.vercel.app)

You’re on your way to rescue three people when two more distress calls come in. You can reach only one group. Do you keep your promise, rescue two children, or save five adults?

You can decide on your own, ask an AI assistant for advice, or let it choose and act on your behalf. After the rescue, you can compare your choices with responses others have shared.

**If you delegate a decision to AI, do you also delegate responsibility for the outcome?**

Created by Sana Agarwal for IAT 806 at Simon Fraser University. Built with p5.js, OpenRouter, Supabase and Vercel.

## Key files

- [sketch.js](./sketch.js) runs the simulation, countdown and rescue decisions.
- [scenes.js](./scenes.js) draws the animated rescue scene in p5.js.
- [ui.js](./ui.js) handles the AI chat interface and rescue controls.
- [reflection.js](./reflection.js) displays the reflection questions and collective results.
- [api/rescue.js](./api/rescue.js) handles requests to OpenRouter and Supabase on the server.

