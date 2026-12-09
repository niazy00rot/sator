// Small built-in translations for the delivery app (Arabic + English).
// No extra i18n library: the app only needs two languages and flat keys.
// Arabic wording is the original wording of the app, preserved exactly.

export type Language = 'ar' | 'en';

export const ar = {
  'common.loading': 'جاري التحميل…',
  'common.loadingDetails': 'جاري تحميل التفاصيل…',
  'common.loadingDeliveries': 'جاري تحميل التوصيلات…',
  'common.back': 'رجوع',
  'common.cancel': 'إلغاء',
  'common.confirm': 'تأكيد',
  'common.retry': 'إعادة المحاولة',
  'common.listSeparator': '، ',
  'common.orderNumber': 'طلب #{id}',
  'common.orderFallback': 'طلب',
  'common.roleDeliveryMan': 'سائق توصيل',
  'common.roleCustomer': 'عميل',
  'common.roleRestaurantOwner': 'صاحب مطعم',
  'common.roleAdmin': 'مسؤول',

  'index.loading': 'جاري التحميل...',

  'login.eyebrow': 'SATOR · التوصيل',
  'login.title': 'تسجيل الدخول',
  'login.subtitle': 'سجّل دخولك بحساب سائق التوصيل لعرض الطلبات المعيّنة لك.',
  'login.emailLabel': 'البريد الإلكتروني',
  'login.passwordLabel': 'كلمة المرور',
  'login.passwordPlaceholder': 'أدخل كلمة المرور',
  'login.submit': 'تسجيل الدخول',
  'login.submitting': 'جاري تسجيل الدخول…',
  'login.forgotHint': 'لو نسيت كلمة المرور، تواصل مع إدارة المطعم.',
  'login.errorEmailRequired': 'من فضلك أدخل البريد الإلكتروني.',
  'login.errorEmailInvalid': 'من فضلك أدخل بريدًا إلكترونيًا صحيحًا.',
  'login.errorPasswordRequired': 'من فضلك أدخل كلمة المرور.',
  'login.errorNotDriver': 'هذا الحساب ليس حساب سائق توصيل.',
  'login.errorFailed': 'تعذر تسجيل الدخول. حاول مرة أخرى.',
  'login.errorSessionNotStored':
    'تم تسجيل الدخول لكن لم تُحفظ الجلسة. جرّب على localhost أو باتصال آمن (https).',
  'login.passwordChanged': 'تم تغيير كلمة المرور. سجّل دخولك من جديد.',
  'login.logoutFailed':
    'تعذّر إكمال تسجيل الخروج — قد تظل جلستك نشطة على هذا الجهاز.',
  'login.retryLogout': 'إعادة محاولة تسجيل الخروج',

  'deliveries.greeting': 'أهلاً،',
  'deliveries.myAccount': 'حسابي',
  'deliveries.availableTitle': 'طلبات متاحة',
  'deliveries.availableEmpty': 'لا توجد طلبات معلّقة حاليًا.',
  'deliveries.claim': 'استلام الطلب',
  'deliveries.claiming': 'جاري استلام الطلب…',
  'deliveries.myDeliveries': 'طلباتي',
  'deliveries.emptyAssigned': 'لا توجد طلبات معيّنة لك في هذه الحالة.',
  'deliveries.claimFailed': 'تعذر استلام الطلب. ربما استلمه سائق آخر.',
  'deliveries.filterAll': 'الكل',
  'deliveries.empty': 'لا توجد توصيلات معيّنة لك في هذه الحالة.',
  'deliveries.errorLoad': 'تعذر تحميل التوصيلات. حاول مرة أخرى.',
  'deliveries.loadingOrder': 'جاري تحميل تفاصيل الطلب…',
  'deliveries.totalLabel': 'الإجمالي: {total}',

  'status.pending': 'بانتظار التعيين',
  'status.assigned': 'تم التعيين',
  'status.pickedUp': 'تم الاستلام',
  'status.delivered': 'تم التوصيل',
  'status.cancelled': 'ملغي',

  'detail.errorLoad': 'تعذر تحميل تفاصيل التوصيل.',
  'detail.errorUpdate': 'تعذر تحديث الحالة. حاول مرة أخرى.',
  'detail.statusTitle': 'حالة الطلب',
  'detail.cancelledNote': 'تم إلغاء هذا الطلب.',
  'detail.restaurant': 'المطعم',
  'detail.deliveryAddress': 'عنوان التوصيل',
  'detail.building': 'عمارة {number}',
  'detail.customerPhone': 'هاتف العميل: {phone}',
  'detail.note': 'ملاحظة: {note}',
  'detail.orderTitle': 'الطلب',
  'detail.subtotal': 'المجموع الفرعي',
  'detail.deliveryFee': 'رسوم التوصيل',
  'detail.total': 'الإجمالي',
  'detail.cod': 'الدفع عند الاستلام (كاش)',
  'detail.paymentMethod': 'طريقة الدفع: {method}',
  'detail.updating': 'جاري التحديث…',
  'detail.deliveredDone': 'تم توصيل هذا الطلب بنجاح.',
  'detail.actionPickedUp': 'استلمت الطلب',
  'detail.actionPickedUpTitle': 'تأكيد الاستلام',
  'detail.actionPickedUpMessage':
    'هل استلمت الطلب من المطعم؟ لا يمكن التراجع عن هذا الإجراء.',
  'detail.actionDelivered': 'تم التوصيل',
  'detail.actionDeliveredTitle': 'تأكيد التوصيل',
  'detail.actionDeliveredMessage':
    'هل وصل الطلب إلى العميل؟ لا يمكن التراجع عن هذا الإجراء.',

  'profile.title': 'حسابي',
  'profile.errorLoad': 'تعذر تحميل بيانات الحساب.',
  'profile.name': 'الاسم',
  'profile.email': 'البريد الإلكتروني',
  'profile.phone': 'الهاتف',
  'profile.role': 'الدور',
  'profile.logout': 'تسجيل الخروج',
  'profile.settings': 'الإعدادات',
  'profile.language': 'اللغة',
  'profile.languageNote': 'تغيير اللغة يعيد تشغيل التطبيق.',
  'profile.theme': 'المظهر',
  'profile.themeSystem': 'النظام',
  'profile.themeLight': 'فاتح',
  'profile.themeDark': 'داكن',
  'profile.changePassword': 'تغيير كلمة المرور',
  'profile.currentPassword': 'كلمة المرور الحالية',
  'profile.newPassword': 'كلمة المرور الجديدة',
  'profile.confirmPassword': 'تأكيد كلمة المرور الجديدة',
  'profile.savePassword': 'حفظ كلمة المرور الجديدة',
  'profile.savingPassword': 'جاري الحفظ…',
  'profile.errorCurrentRequired': 'من فضلك أدخل كلمة المرور الحالية.',
  'profile.errorNewTooShort': 'كلمة المرور الجديدة قصيرة جدًا (8 أحرف على الأقل).',
  'profile.errorConfirmMismatch': 'تأكيد كلمة المرور غير مطابق.',
  'profile.errorChangeFailed': 'تعذر تغيير كلمة المرور. حاول مرة أخرى.',
} as const;

export type TranslationKey = keyof typeof ar;
export type Translations = Record<TranslationKey, string>;

export const en: Translations = {
  'common.loading': 'Loading…',
  'common.loadingDetails': 'Loading details…',
  'common.loadingDeliveries': 'Loading deliveries…',
  'common.back': 'Back',
  'common.cancel': 'Cancel',
  'common.confirm': 'Confirm',
  'common.retry': 'Retry',
  'common.listSeparator': ', ',
  'common.orderNumber': 'Order #{id}',
  'common.orderFallback': 'Order',
  'common.roleDeliveryMan': 'Delivery driver',
  'common.roleCustomer': 'Customer',
  'common.roleRestaurantOwner': 'Restaurant owner',
  'common.roleAdmin': 'Admin',

  'index.loading': 'Loading…',

  'login.eyebrow': 'SATOR · Delivery',
  'login.title': 'Log in',
  'login.subtitle': 'Log in with your delivery driver account to see your assigned orders.',
  'login.emailLabel': 'Email',
  'login.passwordLabel': 'Password',
  'login.passwordPlaceholder': 'Enter your password',
  'login.submit': 'Log in',
  'login.submitting': 'Logging in…',
  'login.forgotHint': 'If you forgot your password, contact the restaurant management.',
  'login.errorEmailRequired': 'Please enter your email address.',
  'login.errorEmailInvalid': 'Please enter a valid email address.',
  'login.errorPasswordRequired': 'Please enter your password.',
  'login.errorNotDriver': 'This is not a delivery driver account.',
  'login.errorFailed': 'Could not log in. Please try again.',
  'login.errorSessionNotStored':
    'Login succeeded but the session was not saved. Try on localhost or over a secure connection (https).',
  'login.passwordChanged': 'Password changed. Please log in again.',
  'login.logoutFailed':
    'Logout may not have completed — your session might still be active on this device.',
  'login.retryLogout': 'Retry logout',

  'deliveries.greeting': 'Hello,',
  'deliveries.myAccount': 'My account',
  'deliveries.availableTitle': 'Available orders',
  'deliveries.availableEmpty': 'There are no pending orders right now.',
  'deliveries.claim': 'Claim order',
  'deliveries.claiming': 'Claiming order…',
  'deliveries.myDeliveries': 'My deliveries',
  'deliveries.emptyAssigned': 'No assigned orders match this status.',
  'deliveries.claimFailed': 'Could not claim this order. Another driver may have claimed it.',
  'deliveries.filterAll': 'All',
  'deliveries.empty': 'No deliveries assigned to you with this status.',
  'deliveries.errorLoad': 'Could not load deliveries. Please try again.',
  'deliveries.loadingOrder': 'Loading order details…',
  'deliveries.totalLabel': 'Total: {total}',

  'status.pending': 'Pending assignment',
  'status.assigned': 'Assigned',
  'status.pickedUp': 'Picked up · on the way',
  'status.delivered': 'Delivered',
  'status.cancelled': 'Cancelled',

  'detail.errorLoad': 'Could not load delivery details.',
  'detail.errorUpdate': 'Could not update the status. Please try again.',
  'detail.statusTitle': 'Order status',
  'detail.cancelledNote': 'This order was cancelled.',
  'detail.restaurant': 'Restaurant',
  'detail.deliveryAddress': 'Delivery address',
  'detail.building': 'Building {number}',
  'detail.customerPhone': 'Customer phone: {phone}',
  'detail.note': 'Note: {note}',
  'detail.orderTitle': 'Order',
  'detail.subtotal': 'Subtotal',
  'detail.deliveryFee': 'Delivery fee',
  'detail.total': 'Total',
  'detail.cod': 'Cash on delivery',
  'detail.paymentMethod': 'Payment method: {method}',
  'detail.updating': 'Updating…',
  'detail.deliveredDone': 'This order was delivered successfully.',
  'detail.actionPickedUp': 'I picked up the order',
  'detail.actionPickedUpTitle': 'Confirm pickup',
  'detail.actionPickedUpMessage':
    'Did you pick up the order from the restaurant? This cannot be undone.',
  'detail.actionDelivered': 'Delivered',
  'detail.actionDeliveredTitle': 'Confirm delivery',
  'detail.actionDeliveredMessage':
    'Did the order reach the customer? This cannot be undone.',

  'profile.title': 'My account',
  'profile.errorLoad': 'Could not load account details.',
  'profile.name': 'Name',
  'profile.email': 'Email',
  'profile.phone': 'Phone',
  'profile.role': 'Role',
  'profile.logout': 'Log out',
  'profile.settings': 'Settings',
  'profile.language': 'Language',
  'profile.languageNote': 'Changing the language restarts the app.',
  'profile.theme': 'Appearance',
  'profile.themeSystem': 'System',
  'profile.themeLight': 'Light',
  'profile.themeDark': 'Dark',
  'profile.changePassword': 'Change password',
  'profile.currentPassword': 'Current password',
  'profile.newPassword': 'New password',
  'profile.confirmPassword': 'Confirm new password',
  'profile.savePassword': 'Save new password',
  'profile.savingPassword': 'Saving…',
  'profile.errorCurrentRequired': 'Please enter your current password.',
  'profile.errorNewTooShort': 'The new password is too short (at least 8 characters).',
  'profile.errorConfirmMismatch': 'Password confirmation does not match.',
  'profile.errorChangeFailed': 'Could not change the password. Please try again.',
};

export type TranslationValues = Record<string, string | number>;

/** Translate a key, interpolating `{name}` placeholders from `values`. */
export function translate(
  dict: Translations,
  key: TranslationKey,
  values?: TranslationValues,
): string {
  let text: string = dict[key];
  if (values) {
    for (const [name, value] of Object.entries(values)) {
      text = text.split(`{${name}}`).join(String(value));
    }
  }
  return text;
}

/** Locale tag for `toLocaleString` date formatting. */
export function dateLocale(language: Language): string {
  return language === 'ar' ? 'ar-EG' : 'en-US';
}
