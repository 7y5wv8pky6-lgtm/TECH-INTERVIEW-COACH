<span dir="rtl">מסמך דרישות מוצר</span>

<span dir="rtl">PRD \| Product Requirements Document</span>

<span dir="rtl">TECH INTERVIEW COACH</span>

<span dir="rtl">מאמן ראיונות טכנולוגיים מבוסס בינה מלאכותית</span>

<span dir="rtl">״מתרגלים בביטחון. מגיעים מוכנים.״</span>

# <span dir="rtl">ניהול מסמך ומטרת המסמך</span>

<span dir="rtl">מטרת ה-PRD היא להגדיר באופן חד-משמעי מה יש לבנות, כיצד
המשתמש יפעיל את המוצר, מהן אחריות הלקוח והשרת, כיצד משולב AI, ואיך נבדוק
שהמערכת עומדת בדרישות. המסמך מתאר MVP – גרסה ראשונה מצומצמת שניתן לפתח
ולבדוק.</span>

| <span dir="rtl">שדה</span>      | <span dir="rtl">ערך</span>                                           |
|---------------------------------|----------------------------------------------------------------------|
| <span dir="rtl">שם המוצר</span> | <span dir="rtl">Tech Interview Coach</span>                          |
| <span dir="rtl">סוג מסמך</span> | <span dir="rtl">PRD – Product Requirements Document</span>           |
| <span dir="rtl">קהל יעד</span>  | <span dir="rtl">סטודנטים, בוגרים ומועמדים לתפקידים טכנולוגיים</span> |
| <span dir="rtl">סטטוס</span>    | <span dir="rtl">הצעת אפיון ראשונית לאישור צוות/מרצה</span>           |

# <span dir="rtl">1. תיאור מדויק של המוצר</span>

<span dir="rtl">Tech Interview Coach היא מערכת Web לתרגול ראיונות עבודה
טכנולוגיים באמצעות שיחה טקסטואלית עם AI. המשתמש בוחר תפקיד יעד, רמת
ניסיון, שפה ונושאים. המערכת מציגה שאלה אחת בכל פעם, מקבלת תשובה, שומרת
אותה, ומפעילה AI כדי להחליט אם נדרשת שאלת המשך או מעבר לשאלה הבאה. בסיום
מופק דוח אישי עם הערכה, חוזקות, פערים והמלצות.</span>

# <span dir="rtl">1.1 מטרות מדידות</span>

- <span dir="rtl">לאפשר למשתמש להשלים סימולציית ראיון עצמאית מקצה
  לקצה.</span>

- <span dir="rtl">להתאים שאלות לתפקיד, לרמת הניסיון ולנושאים
  שנבחרו.</span>

- <span dir="rtl">להפיק משוב מובנה וברור שניתן לתרגם לתוכנית
  תרגול.</span>

- <span dir="rtl">לשמור היסטוריית תרגול באופן מאובטח ולאפשר מעקב אחר
  התקדמות.</span>

# <span dir="rtl">1.2 קהל יעד והצעת ערך</span>

| <span dir="rtl">קהל יעד</span>            | <span dir="rtl">צורך</span>              | <span dir="rtl">ערך מהמוצר</span>                             |
|-------------------------------------------|------------------------------------------|---------------------------------------------------------------|
| <span dir="rtl">סטודנטים ובוגרים</span>   | <span dir="rtl">הכנה לראיון ראשון</span> | <span dir="rtl">תרגול מובנה ומשוב בשפה נגישה</span>           |
| <span dir="rtl">מפתחים בתחילת הדרך</span> | <span dir="rtl">חיזוק ידע מקצועי</span>  | <span dir="rtl">שאלות לפי רמת ניסיון וזיהוי פערים</span>      |
| <span dir="rtl">מועמדים מנוסים</span>     | <span dir="rtl">תרגול ממוקד</span>       | <span dir="rtl">תרגול נושאים מתקדמים ושיפור אופן ההסבר</span> |

# <span dir="rtl">1.3 היקף MVP</span>

| <span dir="rtl">בתוך היקף MVP</span>                    | <span dir="rtl">מחוץ להיקף MVP</span>                   |
|---------------------------------------------------------|---------------------------------------------------------|
| <span dir="rtl">הרשמה, התחברות ופרופיל משתמש</span>     | <span dir="rtl">חיבור למערכות גיוס של מעסיקים</span>    |
| <span dir="rtl">בחירת תפקיד, ניסיון, שפה ונושאים</span> | <span dir="rtl">חיזוי קבלה לעבודה אצל מעסיק</span>      |
| <span dir="rtl">ראיון טקסטואלי עם שאלות המשך</span>     | <span dir="rtl">ניתוח וידאו, הבעות פנים או רגשות</span> |
| <span dir="rtl">דוח משוב והיסטוריית תרגולים</span>      | <span dir="rtl">ראיון וידאו חי עם מראיין אנושי</span>   |

# <span dir="rtl">2. דרישות פונקציונליות</span>

| <span dir="rtl">מזהה</span>  | <span dir="rtl">דרישה</span>                                               | <span dir="rtl">עדיפות</span> |
|------------------------------|----------------------------------------------------------------------------|-------------------------------|
| <span dir="rtl">FR-01</span> | <span dir="rtl">המערכת תאפשר הרשמה, התחברות והתנתקות.</span>               | <span dir="rtl">חובה</span>   |
| <span dir="rtl">FR-02</span> | <span dir="rtl">המשתמש יגדיר תפקיד יעד, ניסיון, שפה ונושאי תרגול.</span>   | <span dir="rtl">חובה</span>   |
| <span dir="rtl">FR-03</span> | <span dir="rtl">המשתמש יבחר משך ראיון ורמת קושי.</span>                    | <span dir="rtl">חובה</span>   |
| <span dir="rtl">FR-04</span> | <span dir="rtl">המערכת תציג שאלה אחת בכל פעם ותאפשר שליחת תשובה.</span>    | <span dir="rtl">חובה</span>   |
| <span dir="rtl">FR-05</span> | <span dir="rtl">AI יוכל להציע שאלת המשך על בסיס התשובה וההקשר.</span>      | <span dir="rtl">חובה</span>   |
| <span dir="rtl">FR-06</span> | <span dir="rtl">המשתמש יוכל לדלג או לסיים ראיון באופן יזום.</span>         | <span dir="rtl">חובה</span>   |
| <span dir="rtl">FR-07</span> | <span dir="rtl">המערכת תפיק דוח הכולל ציון, חוזקות, פערים והמלצות.</span>  | <span dir="rtl">חובה</span>   |
| <span dir="rtl">FR-08</span> | <span dir="rtl">המשתמש יוכל לצפות בהיסטוריית הראיונות.</span>              | <span dir="rtl">רצוי</span>   |
| <span dir="rtl">FR-09</span> | <span dir="rtl">המשתמש יוכל למחוק ראיון או חשבון לפי מדיניות ברורה.</span> | <span dir="rtl">חובה</span>   |
| <span dir="rtl">FR-10</span> | <span dir="rtl">תקלה לא תגרום לאובדן תשובות שכבר נשמרו.</span>             | <span dir="rtl">חובה</span>   |

# <span dir="rtl">3. התרחיש העיקרי – Happy Scenario</span>

- <span dir="rtl">1. המשתמש נכנס למערכת ונרשם או מתחבר.</span>

- <span dir="rtl">2. המשתמש בוחר Backend Developer, ניסיון 0–2 שנים, שפה
  עברית ונושאים OOP ומבני נתונים.</span>

- <span dir="rtl">3. המשתמש בוחר ראיון בן 20 דקות ולוחץ על ״התחלת
  ראיון״.</span>

- <span dir="rtl">4. השרת יוצר InterviewSession ושולף/מייצר שאלה
  מתאימה.</span>

- <span dir="rtl">5. הלקוח מציג את השאלה; המשתמש מקליד תשובה
  ושולח.</span>

- <span dir="rtl">6. השרת שומר את התשובה ורק אז שולח ל-AI את המידע הנדרש
  לניתוח.</span>

- <span dir="rtl">7. ה-AI מחזיר ניתוח ושאלת המשך או המלצה לעבור לשאלה
  הבאה.</span>

- <span dir="rtl">8. התהליך חוזר עד שהמשתמש מסיים או שמספר השאלות/הזמן
  מסתיים.</span>

- <span dir="rtl">9. השרת מאמת את מבנה הדוח, שומר אותו ומחזיר אותו
  ללקוח.</span>

- <span dir="rtl">10. המשתמש רואה משוב, יכול לשמור את התוצאה ולעבור
  לתרגול נוסף.</span>

# <span dir="rtl">3.1 תרשים זרימת משתמש</span>

<img src="media/image1.png" style="width:6.8in;height:2.07465in" />

<span dir="rtl">התרשים מציג את המסלול העיקרי. בלולאת הראיון מתבצעים שוב
ושוב הצגת שאלה, קבלת תשובה, שמירה וניתוח עד לתנאי הסיום.</span>

# <span dir="rtl">3.2 מקרי קצה</span>

| <span dir="rtl">מקרה</span>                | <span dir="rtl">התנהגות נדרשת</span>                                  |
|--------------------------------------------|-----------------------------------------------------------------------|
| <span dir="rtl">תשובה ריקה</span>          | <span dir="rtl">לא לשלוח ל-AI; לבקש תשובה או לאפשר דילוג.</span>      |
| <span dir="rtl">תשובה לא קשורה</span>      | <span dir="rtl">להציג הודעה מכבדת ולהציע ניסיון נוסף.</span>          |
| <span dir="rtl">תשובה קצרה/לא ברורה</span> | <span dir="rtl">לבקש הבהרה ולא להסיק מסקנות מעבר לתוכן.</span>        |
| <span dir="rtl">ניתוק אינטרנט</span>       | <span dir="rtl">לשמור טיוטה ככל האפשר ולהציע שליחה מחדש.</span>       |
| <span dir="rtl">שירות AI אינו זמין</span>  | <span dir="rtl">לשמור מצב סשן, להציג הודעה ולאפשר ניסיון חוזר.</span> |
| <span dir="rtl">פלט AI לא תקין</span>      | <span dir="rtl">לדחות את הפלט; לא להציג דוח פגום.</span>              |
| <span dir="rtl">יציאה באמצע</span>         | <span dir="rtl">לשמור מצב ולהציע חזרה או סימון כלא הושלם.</span>      |
| <span dir="rtl">בקשת מחיקה</span>          | <span dir="rtl">לאמת הרשאה ולמחוק בהתאם למדיניות.</span>              |

# <span dir="rtl">4. חלוקת אחריות – לקוח, שרת ומסד נתונים</span>

| <span dir="rtl">רכיב</span>              | <span dir="rtl">אחריות</span>                                                          | <span dir="rtl">נימוק</span>                                                |
|------------------------------------------|----------------------------------------------------------------------------------------|-----------------------------------------------------------------------------|
| <span dir="rtl">Client / React</span>    | <span dir="rtl">מסכים, טפסים, הצגת שאלות ודוחות, מצב טעינה ואימות קלט בסיסי.</span>    | <span dir="rtl">תגובה מהירה וחוויית משתמש; אין לשמור בו סודות.</span>       |
| <span dir="rtl">Backend / FastAPI</span> | <span dir="rtl">אימות משתמש, הרשאות, ניהול סשנים, שמירה, קריאה ל-AI ואימות פלט.</span> | <span dir="rtl">ריכוז הלוגיקה העסקית והאבטחה; שמירת מפתחות API בשרת.</span> |
| <span dir="rtl">PostgreSQL</span>        | <span dir="rtl">שמירת משתמשים, פרופילים, ראיונות, שאלות, תשובות ודוחות.</span>         | <span dir="rtl">עקביות, קשרים בין ישויות והיסטוריה.</span>                  |
| <span dir="rtl">AI Provider</span>       | <span dir="rtl">יצירת שאלות, שאלות המשך וניתוח תשובות.</span>                          | <span dir="rtl">עיבוד שפה טבעית והתאמה אישית; הפלט עובר אימות בשרת.</span>  |

<img src="media/image2.png" style="width:6.5in;height:2.68182in" />

<span dir="rtl">הלקוח מתקשר עם השרת באמצעות HTTPS ו-JSON. השרת הוא הגורם
היחיד שמורשה לגשת למפתחות ספק ה-AI ולמסד הנתונים.</span>

# <span dir="rtl">5. טכנולוגיות מוצעות וקישורים רשמיים</span>

<span dir="rtl">הטכנולוגיות הן הצעת מימוש ל-MVP, ולא דרישה מפורשת מתוך
דף ההנחיות. יש לאשר את הבחירה בהתאם לידע הצוות ולדרישות הקורס.</span>

| <span dir="rtl">טכנולוגיה</span>                       | <span dir="rtl">תפקיד</span>                 | <span dir="rtl">קישור רשמי</span>                                                       |
|--------------------------------------------------------|----------------------------------------------|-----------------------------------------------------------------------------------------|
| <span dir="rtl">React</span>                           | <span dir="rtl">ממשק משתמש בדפדפן</span>     | <span dir="rtl">https://react.dev/</span>                                               |
| <span dir="rtl">Python + FastAPI</span>                | <span dir="rtl">שרת ו-API</span>             | <span dir="rtl">https://fastapi.tiangolo.com/</span>                                    |
| <span dir="rtl">PostgreSQL</span>                      | <span dir="rtl">מסד נתונים יחסי</span>       | <span dir="rtl">https://www.postgresql.org/docs/</span>                                 |
| <span dir="rtl">OpenAI API – Structured Outputs</span> | <span dir="rtl">יצירת תוכן ופלט מובנה</span> | <span dir="rtl">https://developers.openai.com/api/docs/guides/structured-outputs</span> |
| <span dir="rtl">HTTPS</span>                           | <span dir="rtl">הצפנת תקשורת</span>          | <span dir="rtl">https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview</span>       |

# <span dir="rtl">6. UI/UX – מסכים, תוכן ו-Flow</span>

| <span dir="rtl">מסך</span>            | <span dir="rtl">תוכן</span>                                  | <span dir="rtl">פעולות</span>                 |
|---------------------------------------|--------------------------------------------------------------|-----------------------------------------------|
| <span dir="rtl">1. דף פתיחה</span>    | <span dir="rtl">תיאור המוצר, יתרונות וכפתורי כניסה.</span>   | <span dir="rtl">הרשמה / התחברות</span>        |
| <span dir="rtl">2. פרופיל</span>      | <span dir="rtl">תפקיד, ניסיון, שפה ונושאים.</span>           | <span dir="rtl">שמירה והמשך</span>            |
| <span dir="rtl">3. הגדרת ראיון</span> | <span dir="rtl">משך, סוג ורמת קושי.</span>                   | <span dir="rtl">התחלת ראיון</span>            |
| <span dir="rtl">4. חדר ראיון</span>   | <span dir="rtl">שאלה, תיבת תשובה, התקדמות ומצב שמירה.</span> | <span dir="rtl">שליחה / דילוג / סיום</span>   |
| <span dir="rtl">5. דוח משוב</span>    | <span dir="rtl">ציון, ממדים, חוזקות, פערים והמלצות.</span>   | <span dir="rtl">שמירת דוח / תרגול חוזר</span> |
| <span dir="rtl">6. היסטוריה</span>    | <span dir="rtl">ראיונות קודמים ומדדי התקדמות.</span>         | <span dir="rtl">פתיחת דוח / מחיקה</span>      |

<img src="media/image3.png" style="width:6.8in;height:2.55541in" />

<span dir="rtl">מסכי הדוגמה הם Wireframes להמחשת מבנה ותוכן בלבד; הם
אינם עיצוב גרפי סופי.</span>

- <span dir="rtl">יש להציג שאלה אחת בכל פעם כדי לצמצם עומס
  קוגניטיבי.</span>

- <span dir="rtl">יש להציג התקדמות ומצב שמירה באופן ברור.</span>

- <span dir="rtl">יש לתמוך בפריסת עברית מימין לשמאל ובאנגלית משמאל
  לימין.</span>

- <span dir="rtl">משוב מלא יוצג בסיום הראיון כדי לא להפריע
  לסימולציה.</span>

# <span dir="rtl">7. תכנון מונחה עצמים – OOP</span>

| <span dir="rtl">מחלקה</span>               | <span dir="rtl">שדות מרכזיים</span>                                  | <span dir="rtl">פונקציות חשובות</span>                                                         |
|--------------------------------------------|----------------------------------------------------------------------|------------------------------------------------------------------------------------------------|
| <span dir="rtl">User</span>                | <span dir="rtl">id, name, email, passwordHash</span>                 | <span dir="rtl">register(), login(), updateProfile(), deleteAccount()</span>                   |
| <span dir="rtl">UserProfile</span>         | <span dir="rtl">targetRole, experienceLevel, language, topics</span> | <span dir="rtl">validateProfile(), updatePreferences()</span>                                  |
| <span dir="rtl">InterviewSession</span>    | <span dir="rtl">id, userId, status, startTime, endTime</span>        | <span dir="rtl">start(), submitAnswer(), nextQuestion(), finish()</span>                       |
| <span dir="rtl">Question</span>            | <span dir="rtl">id, topic, difficulty, prompt</span>                 | <span dir="rtl">validate(), getFollowUpContext()</span>                                        |
| <span dir="rtl">Answer</span>              | <span dir="rtl">id, questionId, text, submittedAt</span>             | <span dir="rtl">isEmpty(), normalizeText()</span>                                              |
| <span dir="rtl">AIInterviewService</span>  | <span dir="rtl">provider, modelConfig</span>                         | <span dir="rtl">generateQuestion(), generateFollowUp(), analyzeAnswer(), createReport()</span> |
| <span dir="rtl">FeedbackReport</span>      | <span dir="rtl">score, strengths, gaps, recommendations</span>       | <span dir="rtl">validateReport(), calculateSummary()</span>                                    |
| <span dir="rtl">InterviewRepository</span> | <span dir="rtl">databaseConnection</span>                            | <span dir="rtl">saveSession(), getHistory(), deleteSession()</span>                            |

<img src="media/image4.png" style="width:6.7in;height:3.41559in" />

<span dir="rtl">קשרי UML עיקריים: משתמש אחד יכול להחזיק מספר ראיונות;
ראיון אחד כולל מספר שאלות; לכל שאלה יכולות להיות מספר תשובות/ניסיונות
בהתאם למימוש; לראיון יש לכל היותר דוח מסכם אחד. AIInterviewService
ו-InterviewRepository הן מחלקות שירות.</span>

# <span dir="rtl">8. מה אסור שיקרה</span>

- <span dir="rtl">לא לחשוף מפתחות API, סיסמאות או מידע אישי בלוגים או
  בקוד צד לקוח.</span>

- <span dir="rtl">לא לאפשר למשתמש לצפות בראיונות או בדוחות של משתמש
  אחר.</span>

- <span dir="rtl">לא להציג פלט AI כעובדה ודאית כאשר קיימת
  אי-ודאות.</span>

- <span dir="rtl">לא לדרג לפי מאפיינים אישיים מוגנים או להסיק גיל, מגדר,
  מוצא, דת או מצב בריאותי.</span>

- <span dir="rtl">לא להבטיח קבלה לעבודה ולא לטעון שהציון מנבא בוודאות
  החלטת מגייס.</span>

- <span dir="rtl">לא לשמור מידע מעבר לנדרש ללא מדיניות ברורה והסכמת
  משתמש.</span>

- <span dir="rtl">לא לשלוח תשובות לשירות AI ללא פעולה מודעת של
  המשתמש.</span>

# <span dir="rtl">9. קריטריוני קבלה</span>

| <span dir="rtl">דרישה</span>          | <span dir="rtl">תנאי קבלה מדיד</span>                                                       |
|---------------------------------------|---------------------------------------------------------------------------------------------|
| <span dir="rtl">הרשמה והתחברות</span> | <span dir="rtl">משתמש חדש נרשם; משתמש קיים מתחבר; פרטים שגויים נדחים בהודעה ברורה.</span>   |
| <span dir="rtl">פרופיל</span>         | <span dir="rtl">לא ניתן להתחיל ראיון ללא שדות חובה; הערכים נשמרים לאחר התחברות מחדש.</span> |
| <span dir="rtl">ניהול ראיון</span>    | <span dir="rtl">אפשר להתחיל, לענות, לדלג ולסיים; כל תשובה משויכת לשאלה הנכונה.</span>       |
| <span dir="rtl">התאמת שאלות</span>    | <span dir="rtl">מדגם בדיקה מוסכם מראה התאמה לתפקיד, לרמה ולנושאים.</span>                   |
| <span dir="rtl">דוח משוב</span>       | <span dir="rtl">כל שדות החובה קיימים; דוח חסר אינו מוצג.</span>                             |
| <span dir="rtl">היסטוריה</span>       | <span dir="rtl">משתמש רואה רק את הראיונות שלו ויכול לפתוח דוח קודם.</span>                  |
| <span dir="rtl">פרטיות</span>         | <span dir="rtl">בדיקות הרשאה חוסמות גישה לנתונים של משתמש אחר.</span>                       |
| <span dir="rtl">התאוששות</span>       | <span dir="rtl">כשל רשת או AI אינו מוחק תשובות שכבר נשמרו.</span>                           |

# <span dir="rtl">10. שילוב AI – איזה AI ולמה?</span>

<span dir="rtl">ל-MVP מוצע להשתמש במודל שפה דרך OpenAI API. הבחירה נועדה
לאפשר יצירת שאלות בשפה טבעית, שאלות המשך וניתוח תשובות. יש להשתמש בפלט
מובנה (Structured Outputs) כדי לקבל אובייקט לפי JSON Schema, אך אין בכך
הבטחה לנכונות מקצועית.</span>

| <span dir="rtl">משימת AI</span>    | <span dir="rtl">קלט</span>                                     | <span dir="rtl">פלט נדרש</span>                                       |
|------------------------------------|----------------------------------------------------------------|-----------------------------------------------------------------------|
| <span dir="rtl">יצירת שאלה</span>  | <span dir="rtl">תפקיד, רמה, נושא, שפה והיסטוריית שאלות.</span> | <span dir="rtl">prompt, topic, difficulty, evaluationGoal</span>      |
| <span dir="rtl">שאלת המשך</span>   | <span dir="rtl">שאלה מקורית, תשובה והקשר הראיון.</span>        | <span dir="rtl">followUpQuestion או nextStep</span>                   |
| <span dir="rtl">ניתוח תשובה</span> | <span dir="rtl">שאלה, תשובה ומחוון.</span>                     | <span dir="rtl">scores, rationale, strengths, improvement</span>      |
| <span dir="rtl">דוח מסכם</span>    | <span dir="rtl">ניתוחים תקינים של הראיון.</span>               | <span dir="rtl">overallScore, strengths, gaps, recommendations</span> |

# <span dir="rtl">10.1 מחוון הערכה מוצע</span>

| <span dir="rtl">ממד</span>                | <span dir="rtl">משקל</span> | <span dir="rtl">מה נבדק</span>                  |
|-------------------------------------------|-----------------------------|-------------------------------------------------|
| <span dir="rtl">נכונות מקצועית</span>     | <span dir="rtl">40%</span>  | <span dir="rtl">דיוק והבנה של המושגים</span>    |
| <span dir="rtl">הסבר ותקשורת</span>       | <span dir="rtl">25%</span>  | <span dir="rtl">בהירות, ארגון והסבר מובן</span> |
| <span dir="rtl">חשיבה ופתרון בעיות</span> | <span dir="rtl">25%</span>  | <span dir="rtl">דרך החשיבה והשיקולים</span>     |
| <span dir="rtl">שלמות התשובה</span>       | <span dir="rtl">10%</span>  | <span dir="rtl">התייחסות לחלקים המרכזיים</span> |

<span dir="rtl">המשקולות הן הנחת תכנון ראשונית בלבד ויש לכייל אותן בעזרת
מרצה או מומחה. הציון הוא כלי לימודי ולא כלי מיון תעסוקתי.</span>

# <span dir="rtl">11. המחשת המערכת – Flow, מסכים ו-UML</span>

<span dir="rtl">המחשות המערכת מופיעות בפרקים 3, 4, 6 ו-7: תרשים זרימת
משתמש, תרשים ארכיטקטורה, Wireframes לשלושה מסכים מרכזיים ותרשים UML של
הישויות והקשרים.</span>

# <span dir="rtl">12. טסטים חשובים</span>

| <span dir="rtl">מזהה</span> | <span dir="rtl">בדיקה</span>                       | <span dir="rtl">תוצאה צפויה</span>                             |
|-----------------------------|----------------------------------------------------|----------------------------------------------------------------|
| <span dir="rtl">T-01</span> | <span dir="rtl">הרשמה עם פרטים תקינים.</span>      | <span dir="rtl">חשבון נוצר והמשתמש עובר לפרופיל.</span>        |
| <span dir="rtl">T-02</span> | <span dir="rtl">הרשמה עם דוא״ל קיים.</span>        | <span dir="rtl">הודעת שגיאה; אין חשבון כפול.</span>            |
| <span dir="rtl">T-03</span> | <span dir="rtl">התחלת ראיון ללא פרופיל מלא.</span> | <span dir="rtl">המערכת חוסמת ומציינת שדות חסרים.</span>        |
| <span dir="rtl">T-04</span> | <span dir="rtl">שליחת תשובה ריקה.</span>           | <span dir="rtl">לא נשלח AI; מוצגת בקשה לתשובה או דילוג.</span> |
| <span dir="rtl">T-05</span> | <span dir="rtl">שליחת תשובה תקינה.</span>          | <span dir="rtl">התשובה נשמרת ומתקבלת תגובה תקינה.</span>       |
| <span dir="rtl">T-06</span> | <span dir="rtl">AI מחזיר JSON לא תקין.</span>      | <span dir="rtl">השרת דוחה פלט ולא מציג דוח פגום.</span>        |
| <span dir="rtl">T-07</span> | <span dir="rtl">ניתוק רשת לאחר שמירת תשובה.</span> | <span dir="rtl">התשובה נשארת שמורה וניתן להמשיך.</span>        |
| <span dir="rtl">T-08</span> | <span dir="rtl">פתיחת דוח של משתמש אחר.</span>     | <span dir="rtl">השרת מחזיר סירוב גישה.</span>                  |
| <span dir="rtl">T-09</span> | <span dir="rtl">מחיקת ראיון.</span>                | <span dir="rtl">הראיון מוסר מההיסטוריה בהתאם למדיניות.</span>  |
| <span dir="rtl">T-10</span> | <span dir="rtl">ראיון מלא מקצה לקצה.</span>        | <span dir="rtl">נוצר דוח מלא עם מדדים והמלצות.</span>          |

# <span dir="rtl">13. מדדי הצלחה לפיילוט</span>

- <span dir="rtl">שיעור השלמת ראיונות מתוך הראיונות שהתחילו.</span>

- <span dir="rtl">שיעור יצירת דוחות תקינים ללא שגיאת מבנה.</span>

- <span dir="rtl">זמן ממוצע לקבלת שאלה וליצירת דוח.</span>

- <span dir="rtl">דירוג שימושיות ושביעות רצון לאחר תרגול.</span>

- <span dir="rtl">שינוי בציון בין תרגול ראשון לחוזר, תוך שימוש באותו
  מחוון.</span>

# <span dir="rtl">14. הנחות, סיכונים ותלויות</span>

- <span dir="rtl">נדרש חיבור אינטרנט ושירות AI זמין; עלות וזמינות תלויות
  בספק ובתוכנית.</span>

- <span dir="rtl">איכות המשוב תלויה במודל, בהנחיות, בשאלות ובמחוון; נדרש
  תהליך בדיקה מתמשך.</span>

- <span dir="rtl">המערכת מיועדת ללמידה ולתרגול בלבד, ולא לקבלת החלטות
  גיוס.</span>

- <span dir="rtl">שפות MVP מוצעות: עברית ואנגלית; שפות נוספות ייבחנו
  בהמשך.</span>

# <span dir="rtl">15. שאלות פתוחות לאישור לפני פיתוח</span>

| <span dir="rtl">נושא</span>         | <span dir="rtl">החלטה נדרשת</span>                                    |
|-------------------------------------|-----------------------------------------------------------------------|
| <span dir="rtl">שפות</span>         | <span dir="rtl">האם עברית ואנגלית נדרשות כבר בגרסה הראשונה?</span>    |
| <span dir="rtl">אורך ראיון</span>   | <span dir="rtl">האם להציע 10, 20 ו-30 דקות או מספר שאלות קבוע?</span> |
| <span dir="rtl">התחברות</span>      | <span dir="rtl">האם נדרשת הרשמה מלאה או שניתן להתחיל כאורח?</span>    |
| <span dir="rtl">שמירת נתונים</span> | <span dir="rtl">מהי תקופת השמירה הרצויה וכיצד מבצעים מחיקה?</span>    |
| <span dir="rtl">מחוון</span>        | <span dir="rtl">האם המרצה/מומחה יאשר את המשקולות והקריטריונים?</span> |

# <span dir="rtl">סיכום</span>

<span dir="rtl">Tech Interview Coach הופכת הכנה לראיון טכנולוגי לתהליך
אישי ומדיד: בחירת יעד, סימולציה, משוב ותוכנית שיפור. מסמך זה מגדיר את
דרישות ה-MVP, את חלוקת הרכיבים, את מבנה ה-OOP, את שילוב ה-AI ואת הבדיקות
הנדרשות, ומוסיף המחשות חזותיות כדי לאפשר לצוות להבין מה יש לבנות.</span>

# <span dir="rtl">מקורות טכנולוגיים – קישורים רשמיים</span>

- <span dir="rtl">React Documentation – https://react.dev/</span>

- <span dir="rtl">FastAPI Documentation –
  https://fastapi.tiangolo.com/</span>

- <span dir="rtl">PostgreSQL Documentation –
  https://www.postgresql.org/docs/</span>

- <span dir="rtl">OpenAI Structured Outputs –
  https://developers.openai.com/api/docs/guides/structured-outputs</span>

- <span dir="rtl">MDN HTTP Overview –
  https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview</span>
