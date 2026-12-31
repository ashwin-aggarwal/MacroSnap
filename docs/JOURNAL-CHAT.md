# The layout chat: what it can do, what it cannot, and what it may spend

Open it from Settings, Journal layout, "Change it by chatting".

## How it is contained

The AI never touches the app. It fills in a short form: a reply, plus up to 12 actions chosen from a fixed list of 16. The server throws away any action, target or value that is not on its own lists, then turns the rest into the same requests the ordinary buttons make, with the same checks. The code is in `src/lib/assistant/plan.ts`.

- Changes to the look happen at once and have an Undo button.
- Changes to meals wait until the person presses Apply, and can then be undone.
- Meal names and notes are treated as data. If one contains hidden instructions, the worst result is an unwanted look change, which has Undo, or a suggested meal change, which needs Apply.

## It can

- Change the 13 layout options: opening view, page order, week chart, what the week chart shows, macro bars, day ledger, photos, ingredient lists, running totals, spacing, text size, paper, highlighter
- Switch light, dark or match device, and show or hide calories
- Choose which nutrients the day ledger shows
- Add, remove, resize and reorder graphs on Today, or apply a preset
- For meals saved in the last 14 days (the newest 40 at most): change the name, type, date, time, note, portion or an ingredient's weight, leave out an ingredient, or delete the meal in the way that can be undone

## It cannot

- Add meals, or delete anything for good
- See photos, or meals older than 14 days
- Change nutrition targets, spending limits, API keys, sign-in, account, exports or saved foods
- Write or run code, styles or database commands
- Open the web, send messages, or reach another person's data
- Answer general questions or give diet or health advice

## What it may spend

| Limit | Value | Why |
| --- | --- | --- |
| One message, worst case | 1 cent | A usual message should cost about a tenth of a cent. The longest allowed message on the dearest budget model stays under 1 cent, so ordinary use is never blocked, but a frontier model is. |
| One day | 10 cents | About 100 usual messages. Reaching it means something is wrong. |
| Messages in a day | 30 | More than rearranging a journal needs. Also 6 a minute. |
| Message length | 500 characters | Enough for a request, too short to paste a document. |
| Reply length | 2,000 tokens, thinking included | Output is the dear part of the bill. |

At 10 cents a day a month cannot pass about $3, which is under the default $5 monthly limit. Chat spending counts toward that monthly limit too.

The check runs before anything is sent, using the worst case. The chat always uses the company's budget model, even when a frontier model reads the photos. It never retries by itself. If a request fails without reporting its cost, it is counted as 1 cent. If the price of a model is unknown, the chat stays off.

These figures are calculated from list prices, not measured from a bill. Set a spending cap with the AI company as well.
