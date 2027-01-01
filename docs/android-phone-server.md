# CAT CPN CLOUD — Android phone server (no Docker)

This guide runs the CAT CPN Cloud runtime directly on an Android phone using Termux. It does not require root access, Docker, a rented VPS or an external database.

## 1. Prepare the phone

1. Install Termux from its official F-Droid or GitHub distribution. Avoid mixing Termux with add-ons from a different source.
2. Open Termux and update its packages:

   ```sh
   pkg update && pkg upgrade
   ```

3. Install Git and Node.js:

   ```sh
   pkg install git nodejs-lts
   ```

4. Confirm Node.js is version 20 or newer:

   ```sh
   node --version
   ```

## 2. Get the CAT CPN Cloud source

Clone the repository:

```sh
git clone https://github.com/CPN256/cat-cpn-cloud.git
cd cat-cpn-cloud
```

If the project folder already exists, enter it and update it with `git pull`.

## 3. Install and initialize

Run:

```sh
npm run android:setup
```

This installs production dependencies, creates private random secrets in `.env` if needed, and prepares the local data folders. Do not share the `.env` file or its values. The data directory is `cat-data/` inside the project and should not be deleted during updates.

## 4. Start the server

Run:

```sh
npm run android:start
```

Keep Termux open while the server runs. Press CTRL+C in that session to stop it cleanly. If the Termux:API add-on and `termux-wake-lock` command are installed, the launcher requests a wake lock; this can increase battery use and does not prevent every Android process restriction.

## 5. Open the dashboard

On the phone, open:

`http://127.0.0.1:3000/dashboard`

For another device on the same trusted Wi-Fi, find the phone's local IP in Android Wi-Fi settings and open:

`http://PHONE-LAN-IP:3000/dashboard`

The PERSIST page is at `/persist`. Use the private `CAT_OS_ADMIN_TOKEN` value from the local `.env` file for administrator access. Do not share this token.

## 6. Important network and Android limits

- The database, storage and Host Agent listen only on phone-local loopback. Do not expose ports 3100, 3200 or 3300.
- Port 3000 is reachable on the local network. Use it only on a trusted Wi-Fi network.
- This setup does not automatically make the phone reachable from the public internet. Mobile carriers commonly use NAT, and public access needs a carefully configured HTTPS tunnel or reverse proxy with authentication.
- Android may stop Termux when the phone is in battery-saving mode, the app is force-stopped, memory is low or the device restarts. A wake lock helps with some sleep behavior but is not a 24/7 guarantee.
- Keep the phone ventilated, powered safely and within its normal operating limits. Monitor heat and battery condition.
- Back up `cat-data/` to a separate safe location. The phone is a single point of failure.

## 7. Updating the code safely

Stop the server with CTRL+C, back up `cat-data/` and `.env`, then run:

```sh
git pull
npm install --omit=dev
npm run android:start
```

Never run `git clean` or delete `cat-data/` if you need to preserve your database and stored files.

## Current status

This is a development and local-network test node. Before using it for important data or public customers, add automated encrypted backups, recovery testing, stronger operational monitoring, and an independently reviewed secure public-access design.
