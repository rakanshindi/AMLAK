# شركة غسان القابضة: إدارة الأملاك
الموقع: https://rakanshindi.github.io/AMLAK/

- `index.html` الصفحة والشكل، و`app.js` الشاشات والعمليات، و`db.js` الاتصال بقاعدة البيانات.
- `docs/firestore.rules` نسخة من قواعد الحماية المنشورة في Firebase (المشروع amlak-f4261).
- `sms-core.js` قواعد رسائل SMS (مين تروح له ومتى)، و`docs/sms/` خدمة الإرسال في Google Apps Script. بعد أي تعديل شغّل `docs/sms/build.sh`. الرسائل مقفلة طول ما `SMSU` فاضي في `app.js`. المستأجر اللي عقده ساري ينفتح حسابه لحاله من الخدمة أول ما يدخل بالرمز.
