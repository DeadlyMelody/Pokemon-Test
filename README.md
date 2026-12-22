# Pokémon Battle — גרסה עצמאית לאתר עם דומיין משלך

משחק פוקימון בעברית (RTL) בדפדפן, כפרויקט קוד עצמאי ומוכן לפריסה:
React + Vite בצד לקוח, Node/Express כ־API, PostgreSQL בפריסה (SQLite לפיתוח מקומי),
חשבונות אמיתיים, דאטה־בייס משותף ורב־משתמשים אמיתי בשוק, במסחר, בצ׳אט, בפורום ובלוח המובילים.

## מה יש במשחק

- **חשבונות**: הרשמה/התחברות בשם משתמש וסיסמה (bcrypt + session cookie חתום), שמירה נפרדת לכל שחקן.
- **PokeAPI**: סנכרון רקע של כל 1,025 המינים ל־`species_cache` (סטטים, טיפוסים, יכולות, מהלכים לפי רמה,
  שרשראות התפתחות ודרישותיהן, ספרייטים), עם זרע מקומי של 154 מינים כגיבוי עד שהסנכרון מסתיים.
- **משחקיות**: בחירת התחלתי מ־9 דורות, בית כמרכז חי (הירו, ACE, תפיסות אחרונות בשרת, צעדים ראשונים),
  קרב פראי ב־8 אזורים לפי תורות (יתרונות טיפוס, סטטוסים, תפיסה, התפתחות, שייני), צוות ו־PC עם חיפוש/מסננים,
  IV מלא (0–31×6) + דרגות S–D, 25 טבעות, אושר וקשר, פוקי־סנטר, חנות+תיק+חנות פרמיום, 8 מכונים + ליגה
  (Elite Four ואלוף), זירת מאמנים עם מאמן נודד שעתי, פוקידקס עם גלובל סטטס וצלליות, חווה (חלקות, ביצים, מיץ),
  עירייה (פרס יומי עם רצף, משימות, גלגל מזל), חדשות, פוקיפדיה, מאסטר מהלכים, מחשבון עוצמה, סדנה, אירוע חורף.
- **רב־משתמשים אמיתי**: שוק עם מודעות שחקנים, מסחר דו־צדדי, צ׳אט משותף (polling), פורום, הודעות פרטיות,
  לוח מובילים מה־DB, ו־PvP אסינכרוני מול הצוות השמור האמיתי של שחקן אחר.
  פעולות רגישות (כסף, תפיסה, שוק, מסחר) מאומתות בצד שרת.
- **עיצוב**: שלד משולש — סרגל צד ימני RTL עם קבוצות מתקפלות, סרגל עליון (פרופיל/XP/מטבעות/התראות/
  שעון יום־לילה/טיימר איפוס), דוק תחתון עם פוקדור מרכזי; נייבי כהה, אדום־כתום, זהב; רספונסיבי למובייל.

### מה חלקי / מדומה
- PvP הוא אסינכרוני (מול צוות שמור), לא קרב חי בזמן אמת מול שחקן מחובר.
- חלק ממסכי אירוע החורף הם דוכנים/קישורים למשימות, לא מיני־משחקים מלאים.
- חנות הפרמיום משתמשת בזהב שנצבר במשחק — אין תשלומים אמיתיים.
- הצ׳אט מתעדכן ב־polling כל 5 שניות, לא WebSocket.

## הרצה מקומית

דרישות: Node 20+ (מומלץ 24).

```bash
npm install
npm run build
npm start            # http://localhost:3000  (SQLite מקומי ב־./data/game.db)
```

פיתוח עם רענון חי (שני טרמינלים):

```bash
npm run dev          # שרת API על :3000
npm run dev:client   # Vite על :5173 עם proxy ל־API
```

פקודות DB:

```bash
npm run db:migrate   # יצירת טבלאות + זרע מקומי
npm run db:seed      # זרע מקומי בלבד
npm run db:sync      # סנכרון מלא של 1,025 המינים מ־PokeAPI (לוקח כמה דקות)
npm run typecheck
```

בפעם הראשונה שהשרת עולה עם `SYNC_ON_START=true` (ברירת מחדל) הסנכרון רץ ברקע תוך כדי משחק.

## Docker (הדרך הפשוטה לפריסה)

```bash
cp .env.example .env   # וערוך SESSION_SECRET למחרוזת אקראית ארוכה!
docker compose up -d --build
# המשחק על http://localhost:3000 עם PostgreSQL צמוד
```

## משתני סביבה

| משתנה | תיאור |
|---|---|
| `PORT` | פורט השרת (ברירת מחדל 3000; פלטפורמות ענן מזריקות לבד) |
| `SESSION_SECRET` | **חובה בפריסה** — מחרוזת אקראית ארוכה לחתימת סשנים |
| `DATABASE_URL` | חיבור PostgreSQL. ריק = SQLite מקומי |
| `SQLITE_PATH` | נתיב קובץ SQLite כשאין `DATABASE_URL` |
| `SYNC_ON_START` | `true` לסנכרון PokeAPI ברקע בעלייה |
| `SITE_URL` | כתובת האתר הציבורית (לתיעוד/עתיד) |

## פריסה לענן

### הדרך החינמית המומלצת: Render (שרת) + Neon (דאטה־בייס)
הדאטה־בייס החינמי של Render פג אחרי 30 יום, ולכן שומרים את הנתונים ב־Neon החינמי
(1GB, בלי תפוגה) ואת השרת ב־Render החינמי (נרדם אחרי 15 דקות חוסר פעילות, מתעורר תוך כדקה).

1. **Neon**: הירשמו ב־neon.tech, צרו פרויקט, והעתיקו את מחרוזת החיבור (Connection string).
   ודאו שהיא מסתיימת ב־`?sslmode=require`.
2. **GitHub**: צרו ריפו חדש והעלו אליו את תוכן הפרויקט (בלי `node_modules` ובלי `.env`).
3. **Render**: הירשמו ב־render.com עם GitHub → New → Blueprint → בחרו את הריפו.
   הקובץ `render.yaml` בפרויקט מגדיר הכול; Render יבקש רק את `DATABASE_URL` — הדביקו את מחרוזת Neon.
   `SESSION_SECRET` נוצר אוטומטית.
4. לחצו Apply וחכו לסיום הבנייה. תקבלו כתובת `https://pokemon-battle-XXXX.onrender.com`.
5. פתחו את הכתובת, הירשמו כשחקן ראשון, ובדקו קרב ותפיסה. סנכרון 1,025 המינים רץ ברקע.
6. **דומיין משלכם** (אופציונלי, בתשלום אצל רשם): ב־Render → Settings → Custom Domains,
   הוסיפו את הדומיין ועדכנו DNS לפי ההוראות. HTTPS מונפק אוטומטית.

### Render (עם הדאטה־בייס של Render)
1. צור **PostgreSQL** (New → PostgreSQL) והעתק את ה־Internal Database URL.
2. צור **Web Service** מהריפו/ZIP, עם Build Command: `npm install && npm run build`, Start Command: `npm start`.
3. הוסף משתני סביבה: `DATABASE_URL`, `SESSION_SECRET`, `SYNC_ON_START=true`.
4. ב־Settings → Custom Domains הוסף את הדומיין שלך ופעל לפי הוראות ה־DNS. HTTPS מונפק אוטומטית.

### Railway
1. New Project → Deploy from GitHub/ZIP, והוסף תוסף **PostgreSQL**.
2. Railway מזריק `DATABASE_URL` אוטומטית; הוסף `SESSION_SECRET`.
3. Settings → Networking → Custom Domain, ועדכן DNS לפי ההוראות. HTTPS אוטומטי.

### Fly.io
```bash
fly launch          # מזהה את ה־Dockerfile
fly postgres create && fly postgres attach
fly secrets set SESSION_SECRET=<random-long-string>
fly deploy
fly certs add your-domain.example
```

### VPS (למשל Hetzner/DigitalOcean)
1. התקן Docker, העתק את הפרויקט, `cp .env.example .env` וערוך סוד.
2. `docker compose up -d --build`
3. שים Reverse Proxy עם HTTPS אוטומטי, למשל Caddy:
   ```
   your-domain.example {
       reverse_proxy localhost:3000
   }
   ```

## חיבור דומיין (DNS)

אצל רשם הדומיין (למשל Cloudflare/Namecheap/GoDaddy):
- לדומיין שורש (`example.com`): רשומת **A** ל־IP של השרת (VPS), או ALIAS/ANAME לפי הוראות הפלטפורמה.
- ל־`www`: רשומת **CNAME** לכתובת שהפלטפורמה נותנת (למשל `your-app.onrender.com`).
- המתן להתפשטות (דקות עד שעות) וודא שהפלטפורמה הנפיקה תעודת HTTPS לפני שמפרסמים את הלינק.

## גיבוי דאטה־בייס

- PostgreSQL: `pg_dump "$DATABASE_URL" > backup-$(date +%F).sql` (אפשר לתזמן ב־cron).
  ב־Render/Railway יש גם גיבויים מובנים בתוכניות בתשלום.
- SQLite מקומי: פשוט העתק את קובץ ה־DB כשהשרת כבוי.

## מבנה הפרויקט

```
client/src/App.tsx     כל ממשק המשחק (React, RTL)
client/src/styles.css  עיצוב: שלד משולש, נייבי/אדום־כתום/זהב, מובייל
server/src/index.ts    API: auth, קרבות, שוק, מסחר, צ׳אט, פורום, חווה, עירייה…
server/src/db.ts       PostgreSQL/SQLite + סכמה (users, pokemon_instances, market_listings,
                       trades, chat_messages, forum_*, messages, species_cache, …)
server/src/pokeapi.ts  סנכרון PokeAPI + זרע מקומי + קאש מהלכים
server/src/game.ts     סטטים/IV/טבעות, XP, התפתחויות
server/src/data.ts     טיפוסים, מהלכים, פריטים, אזורים, מכונים, זרע מינים
Dockerfile, docker-compose.yml, .env.example
```

## זכויות יוצרים

זהו **משחק מעריצים לא־מסחרי** שנבנה בהשראת משחקי Pokémon. Pokémon, שמות הפוקימונים והספרייטים הם
קניין רוחני של Nintendo / Game Freak / Creatures Inc. הנתונים מגיעים מ־[PokeAPI](https://pokeapi.co)
הציבורי. פרסום ציבורי — במיוחד מסחרי — עלול להפר זכויות; השאירו את המשחק חינמי, עם הבהרת מעריצים,
ושקלו ייעוץ משפטי לפני כל שימוש מסחרי.
