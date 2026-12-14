# Host on Hugging Face Spaces (free, no card)

1. Create a free account at huggingface.co.
2. Click your profile picture → **New Space**.
   - Space name: `jodi-matrimony`
   - SDK: **Docker** → template **Blank**
   - Hardware: **CPU basic (free)**
   - Visibility: **Public**
   - Click **Create Space**.
3. In the Space, open **Files** → **Add file** → **Upload files** and upload exactly these from this repo:
   - `Dockerfile`
   - `package.json`
   - `server.js`
   - the whole `public` folder (it contains `index.html`)
   - `huggingface/README.md`, uploaded as `README.md` in the Space (replace the default one). It carries the settings the Space needs.
   Click **Commit changes to main**.
4. Open **Settings** → **Variables and secrets** → **New secret**:
   - Name `ADMIN_KEY`, value = a word only you know. (This stops students pressing Reset data.)
5. The Space builds for a few minutes. When it says **Running**, click the three dots (top right) → **Embed this Space** and copy the **Direct URL**, which looks like `https://yourname-jodi-matrimony.hf.space`.
6. Open the Direct URL in Chrome. That is the app and the Inspector. Give the same URL to students:

   `mvn test -DbaseUrl=https://yourname-jodi-matrimony.hf.space`

Notes
- Use the Direct URL, not the huggingface.co/spaces/... page, which shows the app inside a frame.
- Free Spaces sleep when idle and wake on the next visit (the first load can take a minute). Open it before class.
- Data lives in memory and resets when the Space restarts.
- To change the app later, edit or upload the files in the Space (or ask Claude to change this GitHub repo, then upload the changed files).
