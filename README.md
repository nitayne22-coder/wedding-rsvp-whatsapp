# Wedding WhatsApp RSVPs

אתר מלא לניהול אישורי הגעה בוואטסאפ. כולל:
- קישורי הודעה אישית + דף RSVP לכל אורח
- טבלת ניהול, ייבוא CSV, ייצוא Excel/PDF
- עיצוב RTL נעים עם Tailwind
- עובד ב-HashRouter כך שאפשר לפרוס סטטי (Vercel/Netlify/GitHub Pages)

## איך מריצים מקומית (פעם ראשונה)
1. ודאו שמותקן Node.js (מומלץ 18+).  
2. פתחו טרמינל בתיקייה של הפרויקט והתקינו חבילות:
   ```bash
   npm i
   npm run dev
   ```
3. פתחו את הכתובת שמודפסת (בד"כ http://localhost:5173).

## פריסה מהירה ל-Vercel
1. צרו חשבון/התחברו ל–https://vercel.com
2. New Project → Import → גררו את התיקייה או חברו דרך GitHub
3. Framework: **Vite**
4. Build Command: `npm run build`  | Output: `dist`
5. Deploy → תקבלו קישור מידי.

## פריסה ל-Netlify
1. https://app.netlify.com → Add new site → Import
2. Build command: `npm run build`  | Publish directory: `dist`
3. Deploy → קבלו קישור.

> הערה: שליחה אוטומטית אמיתית של הודעות (ללא לחיצה ידנית) דורשת WhatsApp Business Platform. בקוד זה הכפתור "שלח" פותח הודעה עם טקסט מוכן, ואתם מאשרים בוואטסאפ.