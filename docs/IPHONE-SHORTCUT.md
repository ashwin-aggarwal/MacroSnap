# Log a meal with one tap on iPhone

This puts a button on your iPhone: tap it, take a photo, and the meal is saved in MacroSnap. You set it up once.

You need your own MacroSnap already online ([setup guide](SETUP.md)) and Apple's free **Shortcuts** app.

> The names below are from iOS 27. On other versions a button may look a little different.

## Part 1: Get your token and address

The token is a private password that lets the Shortcut add meals for you.

1. On your iPhone, open MacroSnap and sign in.
2. Go to **Settings**, then **iPhone Shortcut**.
3. Tap **Create token**, then **Copy token**.
4. Paste it into a new note in the Notes app. It starts with `msk_`. **MacroSnap shows it only once.**
5. Back in MacroSnap, tap **Copy address** and paste that into the same note. It ends in `/api/shortcut/log`.

Delete the note when everything works.

## Part 2: Install the Shortcut

1. On the same MacroSnap page, tap **Get the Shortcut**.
2. Open the downloaded file (in Safari, tap the download arrow near the address bar, or look in **Files**, **Downloads**).
3. Add the Shortcut. When it asks, paste your **address**, then your **token**.

Now skip to [Part 3](#part-3-test-it). If you would rather build it yourself, or the download doesn't work, open the steps below.

<details>
<summary><strong>Build it by hand instead (about 10 minutes)</strong></summary>

Open **Shortcuts** and tap **+**. You will add five actions, in this order. For each one, search for its name and tap it.

### 1. Take Photo

Leave it as it is. To pick from your library instead, use **Select Photos**.

### 2. Resize Image

Make it read: *Resize **Photo** to **Longest Edge** **1600***.

- If it shows a width and height, tap that part and choose **Longest Edge**.
- Don't skip this. Full-size photos can be too big to send.

### 3. Get Contents of URL

This is the step where most mistakes happen, so take it slowly.

**The address.** Tap the URL box. If a blue word is already in it, delete it. Paste your address from the note.

**The extra options.** Tap the small arrow or **Show More**, then fill in:

| Setting | What to choose |
|---|---|
| Method | **POST** |
| Headers | Add one row (see below) |
| Request Body | **Form**, with one field (see below) |

**The header row** has two boxes:

| Left box | Right box |
|---|---|
| `Authorization` | Your token from the note, starting with `msk_` |

The left box holds only that one word: no colon, no space after it, and not the token.

**The form field.** Add a new field and choose **File** as its type, not Text. It has two boxes:

| Left box | Right box |
|---|---|
| `photo` | The blue **Resized Image** |

To fill the right box, tap it and choose **Resized Image**. If it isn't offered, tap **Select Variable**, then tap **Resized Image** under the Resize Image action.

### 4. Get Dictionary Value

Make it read: *Get **Value** for **message** in **Contents of URL***. Type `message` where it says **Key**.

### 5. Show Content

It should show **Dictionary Value**. On older iPhones this action is called **Show Result**.

### Last: name it

Tap the name at the top, choose **Rename**, and call it something like "Log meal". Tap **Done**.

</details>

## Part 3: Test it

1. Tap the Shortcut and take a photo of some food.
2. Your iPhone asks to use the camera and to connect to your MacroSnap address. Allow both. **Always Allow** stops it asking again.
3. Wait a few seconds. You should see something like `Saved: Chicken and rice, ~520 kcal, 41 g protein`.
4. Open MacroSnap. The meal is in today's journal.

Shortcut meals save straight away, without the checking step. Fix anything that looks off in your journal.

## Part 4: Put it one tap away

- **Home Screen:** open the Shortcut's menu, tap **Details**, **Add to Home Screen**, then **Add**.
- **Action button** (iPhone 15 Pro or later): iPhone **Settings**, **Action Button**, swipe to **Shortcut**, then choose yours.
- **Tap the back of your phone:** iPhone **Settings**, **Accessibility**, **Touch**, **Back Tap**, **Double Tap**, then choose yours.

## Optional extras

**Add a note to the photo**, such as "cooked in butter":

1. Add **Ask for Input** and drag it to the very top. Set it to **Text** and type a question like "Anything to add?".
2. In **Get Contents of URL**, add a second form field of type **Text**. Left box: `note`. Right box: the answer from Ask for Input.
3. Check that the other steps still use the right blue words: Resize Image uses **Photo**, and the `photo` field uses **Resized Image**.

**Log with words only:** make a second Shortcut without Take Photo and Resize Image. Start with **Ask for Input** ("What did you eat?") and send only the `note` field.

## If something goes wrong

| What you see | What to do |
|---|---|
| The network connection was lost | Look at the **left** header box. It must be exactly `Authorization`, with no colon, space or token. |
| Problem: No token arrived | The header row is missing, or its right box is empty. |
| Problem: Invalid or revoked token | Create a new token in MacroSnap and put it in the Shortcut: in the **Token** box, or in the right header box if you built it by hand. |
| Problem: Send a photo, a note, or both | The form is empty. Check that the field type is **File** and its value is **Resized Image**. |
| Nothing, or a blank box | Check that the key is exactly `message`, Method is **POST**, and the photo is resized to 1600. |
| Could not connect | Check the address in the Shortcut. It starts with `https://` and ends with `/api/shortcut/log`. |
| It never asks for the camera or the connection | You may have tapped Don't Allow before. Open the Shortcut's details and look for **Privacy**. |
| A message about your AI key or credit | Open MacroSnap **Settings** and check your AI key and spending limit. |

To see the full reply while fixing things, delete **Get Dictionary Value** and let **Show Content** show **Contents of URL**.

## Keep your token private

Your token is stored inside the Shortcut. **Don't share the Shortcut or a screenshot of it**, because anyone with the token can add meals to your journal. If that happens, tap **Revoke** next to the token in MacroSnap Settings and create a new one.
