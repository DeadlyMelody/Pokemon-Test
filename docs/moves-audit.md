# ביקורת מהלכים מלאה — PokeNerds (2026-12-25)

מקור אמין: **PokeAPI** (`https://pokeapi.co/api/v2/move`), כל **938 המהלכים**.
הרצה חוזרת: `node scripts/audit-moves.mjs` (השוואה) / `--write-data` (רגנר snapshot).

## מה נמצא לפני התיקון

- רק 89 מהלכים בקטלוג הסטטי; 77 הבדלים מול PokeAPI — כמעט כולם `PP=20` קבוע שגוי,
  בנוסף `night-shade`/`grass-knot` עם power 60 במקום משתנה, `protect` priority 0 במקום 4.
- מהלכים לא בקטלוג נטענו מ־DB cache שעלול להיות ישן ולדרוס נתונים נכונים.
- **recoil** (drain שלילי, 22 מהלכים) התעלם לגמרי — Double-Edge לא פגע במשתמש.
- **multi-hit** (28), **OHKO** (4) ו**נזק קבוע/משתנה** (77 מהלכים עם power null)
  עשו 0 נזק.
- קריט קבוע 1/16 בלי `crit_rate` (26 מהלכים), בלי always-crit.
- מזג־אוויר/שטח/מלכודות/מסכים־צד/גירוש/החלפה־מתקיפה/דו־תורי/טעינה־מחדש/
  תחליף/משאלה/עתידי ועוד — לא מיושמים או חלקיים, ובשני מנועי קרב נפרדים
  (רגיל + PvP חי) שיכלו להתנהג שונה — שורש באג False Swipe.
- learnset: מיזוג כל הדורות ברמה המוקדמת ביותר + `slice(0,40)` שמחק מהלכי רמה גבוהה;
  אין TM compatibility קנונית (היוריסטיקת טיפוס + אישור לימד בכל זאת);
  **סירוב התפתחות לא חסם TM**; Move Master לימד מהלך עתידי לפני הרמה;
  לצורות (מגה/פרימל/לוח/Rotom/Deoxys/Zacian/אזוריות) לא היה learnset משלהן
  ומהלך החתימה לא התחלף בשינוי צורה.

## מה תוקן

1. **Snapshot קנוני** `server/src/move-data.ts` — כל 938 המהלכים מ־PokeAPI:
   type/power/accuracy/PP/class/priority/target/ailment+chances/stat changes/
   drain/healing/category/min-max hits/crit. `getMove` מחזיר אותו ראשון;
   DB/סטטי לא דורסים. מדריך המהלכים מציג אותו. ביקורת חוזרת: **0 הבדלים**,
   וקטלוג TM001–TM229 תואם PokeAPI בכל שדה.
2. **מנוע ביצוע משותף אחד** `server/src/battle-move.ts` + `move-effects.ts`
   לשני המנועים (שדה/מאמן/מכון/ליגה/PvP אסינכרוני + PvP חי):
   - נזק: נוסחה קנונית, STAB/adaptability, מזג־אוויר ×1.5/×0.5, שטח ×1.3,
     מסכים (כולל Aurora Veil), קריט לפי דרגות (1/24, 1/8, 1/2, תמיד),
     multi-hit 2–5 (35/35/15/15), OHKO (30 + הפרש רמות, Sheer Cold 20 ללא קרח,
     נכשל מול רמה גבוהה), נזק קבוע (Night Shade/Seismic Toss = רמה, Dragon Rage 40,
     Super Fang חצי, Counter/Mirror Coat ×2, Metal Burst ×1.5, Endeavor…),
     עוצמה משתנה (Gyro/Electro Ball, Eruption, Flail, Return, Stored Power,
     Hex/Venoshock/Facade/Brine, Weather Ball/Terrain Pulse, Low Kick/Grass Knot/
     Heavy Slam לפי משקל, Magnitude, Present, Rollout, Fury Cutter, Rage Fist…),
     False Swipe/Hold Back משאירים 1 HP, recoil, drain, crash בהחטאה,
     יכולות ספיגה/חסינות (Flash Fire, Water Absorb, Levitate, Wonder Guard…),
     Substitute/Disguise/Sturdy/Endure, Destiny Bond, Grudge.
   - שדה: מזג־אוויר, שטח, Trick/Gravity/Magic/Wonder Room, מלכודות
     (Stealth Rock/Spikes/Toxic Spikes/Sticky Web) עם נזק בכניסה, Tailwind,
     Safeguard/Mist/Lucky Chant, Wish/Future Sight/Healing Wish, ניקוי מלכודות,
     Court Change, Defog.
   - סטטוס/ailment עם סיכויים קנוניים, חסימות Safeguard/שטח, flinch,
     שינויי סטט עם Mist, Psycho Shift, Rest, Heal Bell, Refresh, Purify.
   - מיוחדים: Protect ונגזרות, דו־תורי (Fly/Dig/Solar Beam… עם שמש/גשם מיידי),
     recharge, rampage+בלבול, Encore/Disable/Taunt/Torment, trapping,
     phazing (Roar/Whirlwind/Circle Throw/Dragon Tail), החלפה־מתקיפה
     (U-turn/Volt Switch/Baton Pass/Parting Shot…), Transform, Sketch,
     Metronome/Mirror Move/Copycat/Assist/Sleep Talk/Nature Power, Pay Day,
     Explosion/Memento/Final Gambit, Stockpile/Swallow/Spit Up, Conversion/
     Reflect Type/Soak, Gastro Acid/Skill Swap, Haze/Clear Smog/Topsy-Turvy,
     Belly Drum, Salt Cure, Syrup Bomb, Throat Chop, Octolock, Aqua Ring,
     Magnet Rise, Focus Energy/Laser Focus, Lock-On, Imprison, Roost.
   - סדר תורות: priority קנוני + Grassy Glide, מהירות עם Tailwind/שיתוק,
     Trick Room הופך סדר — בשני המנועים.
3. **מהלכי התפתחות/צורה**:
   - learnset מה־version group האחרון של המין, בלי חיתוך 40; TM moves
     (machine) נשמרים בעמודה חדשה `tm_moves` ומסונכרנים מחדש אוטומטית.
   - TM compatibility קנונית מ־`tm_moves` (היוריסטיקה רק כשטרם סונכרן).
   - **סירוב התפתחות חוסם קשיח** מהלך ששייך רק לצורה הסרובה — ב־TM
     (גם עם `confirmIncompatible`) וב־Move Master. אישור התפתחות פותח
     את learnset הצורה החדשה כרגיל.
   - Move Master: שער רמה (אי אפשר ללמד מהלך מרמה עתידית).
   - learnset לצורה: טבלת `form_learnsets` מסונכרנת מ־PokeAPI לכל צורה
     (מגה/פרימל/Rotom/Deoxys/Zacian/אזוריות/לוחות…); עליית רמה, TM ו־Move
     Master משתמשים בה. מגה/פרימל/Arceus קנונית זהים לבסיס; Judgment
     משנה טיפוס לפי צורת Arceus.
   - מהלך חתימה בשינוי צורה: Rotom (Overheat/Hydro Pump/Blizzard/Air Slash/
     Leaf Storm), Zacian/Zamazenta (Behemoth Blade/Bash מחליפים Iron Head),
     Kyurem, Necrozma, Calyrex, Shaymin, Giratina, Hoopa, Ogerpon.
     moveset מלא — המהלך מחכה ב־Move Master.

## מגבלות ידועות (מודע, לא באג)

- אין פריט מוחזק בקרב: Fling/Natural Gift/Thief/Knock Off/Trick וכו' בלי אפקט
  פריט (Acrobatics תמיד 110). Z-moves/Max moves לא ניתנים לשימוש רגיל.
- קרב יחידים: מהלכי זוגות (Helping Hand, Follow Me…) בלי אפקט.
- יכולת פעילה = הראשונה ברשימת המין (מגבלה קיימת של המשחק).

## אימות

- בדיקות: 183/183 (14 חדשות ב־`battle-move.test.ts`: snapshot, False Swipe,
  recoil, drain, multi-hit, נזק קבוע, OHKO, קריט, מזג־אוויר/שטח, מלכודות,
  phazing/החלפה, ריפוי/Rest, חתימת צורה, learnset/TM sync).
- אינטגרציה מקומית (שרת + SQLite זמני): קרב שדה — Sunny Day נשמר בשדה
  (sun, ספירה לאחור), Stealth Rock נרשם בצד היריב, False Swipe השאיר 1 HP,
  Double-Edge סיים קרב; TM של צורה סרובה נחסם גם עם אישור.
- `scripts/audit-moves.mjs` מול PokeAPI חי: 938 מהלכים, 0 הבדלים,
  TM001–TM229 תואם.
