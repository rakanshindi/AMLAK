#!/bin/sh
# يبني ملف الخدمة من قواعد الرسائل + الخادم
cd "$(dirname "$0")" && { sed 's/^export const /var /' ../../sms-core.js; cat server.js; } > Code.gs
