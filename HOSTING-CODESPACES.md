# Host on GitHub Codespaces

The server starts by itself when the Codespace opens. You only need to make port 3000 public and copy the link.

## Start (every class)
1. Open this repository on github.com. Click the green **Code** button → **Codespaces** tab → **Create codespace on main**. (Next time, open the same Codespace from the same list instead of creating a new one.)
2. Wait about a minute while it sets up. A VS Code editor opens in the browser.
3. At the bottom, open the **PORTS** tab. You should see port **3000** (Jodi app + API).
4. Right-click port 3000 → **Port Visibility** → **Public**. Without this, only you can open the link.
5. Copy the **Forwarded Address** of port 3000. It looks like `https://<name>-3000.app.github.dev`. This is the link for students.
6. Open the link in Chrome. If GitHub shows a "continue" page the first time, click **Continue**.
7. Students run: `mvn test -DbaseUrl=https://<name>-3000.app.github.dev`

## Set the teacher key (one time)
On github.com: repository **Settings** → **Secrets and variables** → **Codespaces** → **New repository secret**. Name `ADMIN_KEY`, value = a word only you know. Stop and start the Codespace once so the server picks it up. Without it, anyone can press Reset data.

## If the server is not running
In the Codespace, open **Terminal** → **New Terminal** and run: `PUBLIC_MODE=1 node server.js`

## Keep it alive and save your allowance
- A Codespace stops after it has been idle for a while (30 minutes by default). GitHub → **Settings** → **Codespaces** → **Default idle timeout** lets you raise it.
- When class ends, stop it: the Codespaces list → the three dots → **Stop codespace**. This saves your free monthly hours.
- Data lives in memory and resets whenever the server restarts.
- Check GitHub's current free allowance under **Settings** → **Billing** → **Codespaces**.
