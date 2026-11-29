export const LANG_COOKIE_NAME = 'cardval_lang';
export const DEFAULT_LANG = 'ar';
export const SUPPORTED_LANGS = new Set(['ar', 'en']);

export function isValidLang(lang) {
  return SUPPORTED_LANGS.has(String(lang || '').trim().toLowerCase());
}

export function normalizeLang(lang) {
  const clean = String(lang || '').trim().toLowerCase();
  return SUPPORTED_LANGS.has(clean) ? clean : DEFAULT_LANG;
}

export function parseLangFromRequest(req) {
  const rawCookie = String(req?.headers?.cookie || '');
  if (!rawCookie) return DEFAULT_LANG;

  const parts = rawCookie.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key !== LANG_COOKIE_NAME) continue;
    try {
      const val = decodeURIComponent(part.slice(eqIdx + 1).trim());
      if (isValidLang(val)) return val.toLowerCase();
    } catch (_) {
      return DEFAULT_LANG;
    }
  }
  return DEFAULT_LANG;
}

export function sanitizeRedirectPath(rawTarget, requestHost = '', fallback = '/traders') {
  const raw = String(rawTarget || '').trim();
  if (!raw) return fallback;

  const isLoopPath = (p) => /^\/(?:(?:traders|brokers|companies)\/)?language\//i.test(p);

  if (raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/\\')) {
    return isLoopPath(raw) ? fallback : raw;
  }

  if (requestHost && /^https?:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw);
      if (parsed.host === requestHost) {
        const rel = `${parsed.pathname}${parsed.search}`;
        if (rel.startsWith('/') && !rel.startsWith('//') && !isLoopPath(rel)) {
          return rel;
        }
      }
    } catch (_) {
      return fallback;
    }
  }

  return fallback;
}

export const TRANSLATIONS = {
  ar: {
    'nav.dashboard': 'الصفحة الرئيسية',
    'nav.traders': 'التجار',
    'nav.brokers': 'الدلالين',
    'nav.companies': 'الشركات',
    'nav.profile': 'الملف الشخصي',
    'nav.site_admin': 'Site Admin',
    'nav.logout': 'تسجيل الخروج',
    'lang.ar': 'العربية',
    'lang.en': 'English',

    'auth.login_title': 'تسجيل الدخول',
    'auth.login_subtitle': 'نظام إدارة الهويات والاشتراكات — غرفة تجارة كربلاء المقدسة',
    'auth.identifier_label': 'اسم المستخدم أو البريد الإلكتروني',
    'auth.identifier_placeholder': 'أدخل اسم المستخدم أو البريد الإلكتروني',
    'auth.password_label': 'كلمة المرور',
    'auth.sign_in': 'تسجيل الدخول',
    'auth.invalid_credentials': 'اسم المستخدم أو كلمة المرور غير صحيحة.',
    'auth.account_disabled': 'هذا الحساب معطل حالياً. يرجى التواصل مع مدير النظام.',
    'auth.rate_limited': 'تم تجاوز عدد محاولات تسجيل الدخول المسموح بها. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.',
    'auth.unauthenticated': 'انتهت الجلسة أو يجب تسجيل الدخول أولاً.',
    'auth.logged_out': 'تم تسجيل الخروج بنجاح.',
    'auth.forbidden_title': 'غير مصرح بالوصول',
    'auth.forbidden_restore': 'عذراً، لا تملك صلاحية استرجاع السجلات المشطوبة.',
    'auth.forbidden_permanent_delete': 'عذراً، لا تملك صلاحية الحذف النهائي للسجلات المشطوبة.',
    'auth.forbidden_global_typography': 'عذراً، لا تملك صلاحية تعديل إعدادات الخطوط العامة للبطاقات.',
    'auth.forbidden_card_typography': 'عذراً، لا تملك صلاحية تعديل خط هذه البطاقة.',
    'auth.forbidden_admin': 'عذراً، هذه الصفحة مخصصة لمديري النظام فقط.',
    'auth.back_to_list': 'العودة إلى القائمة',

    'role.admin': 'مدير النظام',
    'role.staff': 'موظف',
    'perm.restore_deleted': 'استرجاع المشطوبين',
    'perm.permanent_delete': 'الحذف النهائي للمشطوبين',
    'perm.edit_global_typography': 'تعديل الخط العام (استوديو البطاقة)',
    'perm.edit_card_typography': 'تعديل خط البطاقة الفردي',
    'perm.all_included_admin': 'كامل الصلاحيات (مدير النظام)',

    'action.advanced_search': 'بحث متقدم',
    'action.download_csv': 'تحميل CSV',
    'action.reset': 'اعادة تعيين',
    'action.list_deleted': 'عرض المشطوبين',
    'action.list_active': 'عرض السجلات الفعالة',
    'action.edit': 'تعديل',
    'action.delete': 'شطب',
    'action.permanent_delete': 'حذف نهائي',
    'action.restore': 'استرجاع',
    'action.save': 'حفظ',
    'action.saving': 'جاري الحفظ...',
    'action.cancel': 'إلغاء',
    'action.back': 'رجوع',
    'action.remove_photo': 'حذف الصورة',
    'confirm.remove_photo': 'هل أنت متأكد من حذف صورة هذا الشخص؟',
    'status.photo_removed': 'تم حذف الصورة بنجاح',
    'action.print_id_card': 'طباعة الهوية',
    'action.return_to_traders': 'العودة إلى التجار',
    'status.saved_success': 'تم حفظ التعديلات بنجاح',
    'status.created_success': 'تمت الإضافة والحفظ بنجاح',
    'badge.deleted': 'مشطوب',
    'deleted.edit_banner': 'هذا السجل مشطوب حالياً بتاريخ {date}',
    'meta.edited': 'تم التعديل',
    'meta.recently': 'حديثاً',
    'meta.deleted_at': 'تاريخ الشطب',

    'filter.status': 'الحالة',
    'filter.status_active': 'السجلات الفعالة',
    'filter.status_deleted': 'السجلات المشطوبة',
    'filter.status_all': 'كل السجلات',
    'filter.any': 'الكل',
    'filter.card_class': 'صنف الهوية',
    'class.0': 'الممتاز',
    'class.1': 'الاول',
    'class.2': 'الثاني',
    'class.3': 'الثالث',
    'class.4': 'الرابع',
    'filter.gender': 'الجنس',
    'gender.male': 'ذكر',
    'gender.female': 'أنثى',
    'filter.company_role': 'صفة المدير',
    'role.ceo': 'المدير المفوض (CEO)',
    'role.bm': 'مدير الفرع (BM)',
    'badge.bm': 'مدير فرع · BM',
    'filter.affiliation_from': 'تاريخ الانتماء من',
    'filter.affiliation_to': 'تاريخ الانتماء الى',
    'filter.expire_from': 'تاريخ الانتهاء من',
    'filter.expire_to': 'تاريخ الانتهاء الى',

    'field.person_pic': 'صورة الشخص',
    'field.card_no': 'رقم الهوية',
    'field.renewal_no': 'رقم التجديد',
    'field.address': 'العنوان',
    'field.phone_number': 'رقم الهاتف',
    'field.activity': 'النشاط',
    'field.english_activity': 'النشاط باللغة الانجليزية',
    'field.commercial_name': 'الاسم التجاري',
    'field.commercial_name_no': 'رقم الاسم التجاري',
    'field.speciality': 'التخصص الدقيق',
    'field.affiliation_date': 'تاريخ الانتماء',
    'field.expire_date': 'تاريخ الانتهاء',

    'traders.title': 'التجار',
    'traders.add': 'اضافة تاجر',
    'traders.edit': 'تعديل تاجر',
    'traders.search_placeholder': 'البحث عن أسم, أسم تجاري او نشاط',
    'traders.field.name': 'اسم التاجر',
    'traders.field.english_name': 'اسم التاجر باللغة الانجليزية',
    'traders.empty': 'لم يتم العثور على تجار مطابقين لبحثك.',
    'traders.confirm_delete': 'هل أنت متأكد من شطب هذا التاجر؟',
    'traders.confirm_restore': 'هل أنت متأكد من استرجاع هذا التاجر؟',
    'traders.confirm_permanent_delete': 'تحذير: سيتم حذف هذا التاجر نهائياً من الموقع ولا يمكن التراجع عن هذا الإجراء. هل أنت متأكد؟',

    'brokers.title': 'الدلالين',
    'brokers.add': 'اضافة دلال',
    'brokers.edit': 'تعديل دلال',
    'brokers.search_placeholder': 'البحث عن أسم, أسم تجاري او نشاط',
    'brokers.field.name': 'اسم الدلال',
    'brokers.field.english_name': 'اسم الدلال بالانكليزية',
    'brokers.empty': 'لم يتم العثور على دلالين مطابقين لبحثك.',
    'brokers.confirm_delete': 'هل أنت متأكد من شطب هذا الدلال؟',
    'brokers.confirm_restore': 'هل أنت متأكد من استرجاع هذا الدلال؟',
    'brokers.confirm_permanent_delete': 'تحذير: سيتم حذف هذا الدلال نهائياً من الموقع ولا يمكن التراجع عن هذا الإجراء. هل أنت متأكد؟',

    'companies.title': 'الشركات',
    'companies.add': 'اضافة شركة',
    'companies.edit': 'تعديل شركة',
    'companies.search_placeholder': 'ابحث عن أسم الشركة, مديرها تنفيذي او نشاطها',
    'companies.field.company_name': 'اسم شركة',
    'companies.field.english_company_name': 'اسم شركة باللغة الانكليزية',
    'companies.field.ceo_name': 'اسم المدير التنفيذي',
    'companies.field.english_ceo_name': 'اسم المدير التنفيذي باللغة الانكليزية',
    'companies.field.company_role': 'نموذج الهوية وصفة المدير',
    'companies.field.incorporation_certificate_no': 'رقم شهادة التأسيس',
    'companies.field.incorporation_certificate_symbol': 'رمز شهادة التأسيس',
    'companies.field.incorporation_certificate_symbol_placeholder': 'رمز شهادة التأسيس (مثال: م.ش.أ)',
    'companies.empty': 'لم يتم العثور على شركات مطابقة لبحثك.',
    'companies.confirm_delete': 'هل أنت متأكد من شطب هذه الشركة؟',
    'companies.confirm_restore': 'هل أنت متأكد من استرجاع هذه الشركة؟',
    'companies.confirm_permanent_delete': 'تحذير: سيتم حذف هذه الشركة نهائياً من الموقع ولا يمكن التراجع عن هذا الإجراء. هل أنت متأكد؟',

    'dashboard.title': 'الصفحة الرئيسية',
    'dashboard.welcome': 'مرحباً بك في Cardval - غرفة تجارة كربلاء المقدسة',
    'dashboard.subtitle': 'إدارة هويات الانتماء، تسجيلات التجار والشركات والدلالين، وبوابة التحقق الرقمي.',
    'dashboard.view_traders': 'عرض التجار →',
    'dashboard.view_brokers': 'عرض الدلالين →',
    'dashboard.view_companies': 'عرض الشركات →',
    'dashboard.active_members': 'الأعضاء الفعالون',
    'dashboard.valid_memberships': 'اشتراكات سارية المفعول',
    'dashboard.photos_synced': 'الصور المحفوظة',
    'dashboard.stored_locally': 'مخزنة محلياً',
    'dashboard.card_typography_settings': 'إعدادات خطوط البطاقة',

    'profile.title': 'الملف الشخصي',
    'profile.heading': 'الملف الشخصي وإعدادات خطوط الهوية',
    'profile.jump_account': 'حسابي وكلمة المرور',
    'profile.jump_users': 'إدارة المستخدمين والصلاحيات',
    'profile.jump_studio': 'إعدادات خطوط البطاقة',
    'profile.account_heading': 'بيانات الحساب',
    'profile.account_desc': 'تحديث اسم المستخدم والاسم الظاهر والبريد الإلكتروني.',
    'profile.username': 'اسم المستخدم',
    'profile.name': 'الاسم الكامل',
    'profile.email': 'البريد الإلكتروني',
    'profile.save_account': 'حفظ بيانات الحساب',
    'profile.account_saved': 'تم حفظ بيانات الحساب بنجاح.',
    'profile.password_heading': 'تغيير كلمة المرور',
    'profile.password_desc': 'أدخل كلمة المرور الحالية ثم كلمة المرور الجديدة.',
    'profile.current_password': 'كلمة المرور الحالية',
    'profile.new_password': 'كلمة المرور الجديدة',
    'profile.confirm_password': 'تأكيد كلمة المرور الجديدة',
    'profile.save_password': 'تحديث كلمة المرور',
    'profile.password_saved': 'تم تغيير كلمة المرور بنجاح.',
    'profile.default_password_warning': 'تنبيه أمني: أنت تستخدم كلمة المرور الافتراضية حالياً. يرجى تغييرها فوراً.',
    'profile.err_username_invalid': 'اسم المستخدم غير صالح (استخدم أحرفاً إنجليزية وأرقاماً أو _ أو . أو -).',
    'profile.err_username_taken': 'اسم المستخدم مستخدم بالفعل.',
    'profile.err_email_taken': 'البريد الإلكتروني مستخدم بالفعل.',
    'profile.err_name_required': 'الاسم مطلوب.',
    'profile.err_current_password_wrong': 'كلمة المرور الحالية غير صحيحة.',
    'profile.err_password_short': 'كلمة المرور الجديدة قصيرة جداً.',
    'profile.err_password_mismatch': 'كلمة المرور الجديدة وتأكيدها غير متطابقتين.',
    'profile.err_email_invalid': 'صيغة البريد الإلكتروني غير صالحة.',

    'users.section_heading': 'إدارة المستخدمين والصلاحيات',
    'users.section_desc': 'إنشاء حسابات الموظفين وتحديد صلاحيات استرجاع السجلات المشطوبة والحذف النهائي.',
    'users.add_heading': 'إضافة مستخدم جديد',
    'users.list_heading': 'المستخدمون الحاليون',
    'users.role': 'الدور',
    'users.permissions': 'الصلاحيات',
    'users.status': 'الحالة',
    'users.active': 'نشط',
    'users.inactive': 'معطل',
    'users.actions': 'الإجراءات',
    'users.create_btn': 'إنشاء المستخدم',
    'users.save_btn': 'حفظ التعديلات',
    'users.reset_password_btn': 'تعيين كلمة المرور',
    'users.new_password_placeholder': 'كلمة مرور جديدة',
    'users.delete_btn': 'حذف',
    'users.confirm_delete': 'هل أنت متأكد من حذف هذا المستخدم نهائياً؟',
    'users.you_badge': 'أنت',
    'users.created_success': 'تم إنشاء المستخدم بنجاح.',
    'users.updated_success': 'تم تحديث بيانات وصلاحيات المستخدم بنجاح.',
    'users.password_reset_success': 'تم إعادة تعيين كلمة مرور المستخدم بنجاح.',
    'users.deleted_success': 'تم حذف المستخدم بنجاح.',
    'users.err_cannot_delete_self': 'لا يمكنك حذف حسابك الحالي.',
    'users.err_cannot_disable_self': 'لا يمكنك تعطيل حسابك الحالي أو خفض صلاحيته.',
    'users.err_last_admin': 'لا يمكن حذف أو تعطيل آخر مدير نظام نشط.',
    'users.err_not_found': 'المستخدم غير موجود.',
    'users.err_password_required': 'كلمة المرور مطلوبة.',
    'users.no_extra_perms': 'بدون صلاحيات إضافية للمشطوبين',
    'users.password_col': 'كلمة المرور',
    'users.password_hint_unrecorded': 'كلمة قديمة قبل التحديث — أدخل كلمة جديدة واضغط حفظ لإظهارها',
    'users.toggle_password_visibility': 'إظهار / إخفاء كلمة المرور',

    'modal.default_title': 'طباعة الهوية',

    'pagination.previous': '« السابق',
    'pagination.next': 'التالي »',
    'pagination.showing': 'عرض {from} إلى {to} من أصل {total} نتيجة',
  },
  en: {
    'nav.dashboard': 'Dashboard',
    'nav.traders': 'Traders',
    'nav.brokers': 'Brokers',
    'nav.companies': 'Companies',
    'nav.profile': 'Profile',
    'nav.site_admin': 'Site Admin',
    'nav.logout': 'Log Out',
    'lang.ar': 'العربية',
    'lang.en': 'English',

    'auth.login_title': 'Sign In',
    'auth.login_subtitle': 'Membership & ID Card System — Karbala Chamber of Commerce',
    'auth.identifier_label': 'Username or Email',
    'auth.identifier_placeholder': 'Enter your username or email',
    'auth.password_label': 'Password',
    'auth.sign_in': 'Sign In',
    'auth.invalid_credentials': 'Invalid username or password.',
    'auth.account_disabled': 'This account is currently disabled. Please contact an administrator.',
    'auth.rate_limited': 'Too many failed login attempts. Please wait a bit and try again.',
    'auth.unauthenticated': 'Your session has expired. Please sign in to continue.',
    'auth.logged_out': 'You have been signed out successfully.',
    'auth.forbidden_title': 'Access Denied',
    'auth.forbidden_restore': 'Sorry, you do not have permission to restore deleted records.',
    'auth.forbidden_permanent_delete': 'Sorry, you do not have permission to permanently delete records.',
    'auth.forbidden_global_typography': 'Sorry, you do not have permission to edit global card font settings.',
    'auth.forbidden_card_typography': 'Sorry, you do not have permission to edit individual card fonts.',
    'auth.forbidden_admin': 'Sorry, this area is restricted to administrators only.',
    'auth.back_to_list': 'Back to List',

    'role.admin': 'Administrator',
    'role.staff': 'Staff',
    'perm.restore_deleted': 'Restore Deleted Records',
    'perm.permanent_delete': 'Permanently Delete Records',
    'perm.edit_global_typography': 'Edit Global Card Fonts (Studio)',
    'perm.edit_card_typography': 'Edit Per-Card Fonts',
    'perm.all_included_admin': 'Full Access (Administrator)',

    'action.advanced_search': 'Advanced Search',
    'action.download_csv': 'Download CSV',
    'action.reset': 'Reset',
    'action.list_deleted': 'List Deleted',
    'action.list_active': 'List Active',
    'action.edit': 'Edit',
    'action.delete': 'Delete',
    'action.permanent_delete': 'Delete Permanently',
    'action.restore': 'Restore',
    'action.save': 'Save',
    'action.saving': 'Saving...',
    'action.cancel': 'Cancel',
    'action.back': 'Back',
    'action.remove_photo': 'Remove Photo',
    'confirm.remove_photo': 'Are you sure you want to delete this person\'s photo?',
    'status.photo_removed': 'Photo deleted successfully',
    'action.print_id_card': 'Print ID Card',
    'action.return_to_traders': 'Return to Traders',
    'status.saved_success': 'Changes saved successfully',
    'status.created_success': 'Record created and saved successfully',
    'badge.deleted': 'Deleted',
    'deleted.edit_banner': 'This record is currently deleted as of {date}',
    'meta.edited': 'edited',
    'meta.recently': 'Recently',
    'meta.deleted_at': 'Deleted at',

    'filter.status': 'Status',
    'filter.status_active': 'Active Records',
    'filter.status_deleted': 'Deleted Records',
    'filter.status_all': 'All Records',
    'filter.any': 'Any',
    'filter.card_class': 'Card class',
    'class.0': 'Excellent',
    'class.1': 'First',
    'class.2': 'Second',
    'class.3': 'Third',
    'class.4': 'Fourth',
    'filter.gender': 'Gender',
    'gender.male': 'Male',
    'gender.female': 'Female',
    'filter.company_role': 'Manager Role',
    'role.ceo': 'CEO (المدير المفوض)',
    'role.bm': 'Branch Manager (BM)',
    'badge.bm': 'BM · Branch Manager',
    'filter.affiliation_from': 'Affiliation from',
    'filter.affiliation_to': 'Affiliation to',
    'filter.expire_from': 'Expire from',
    'filter.expire_to': 'Expire to',

    'field.person_pic': 'Person Image',
    'field.card_no': 'Card No',
    'field.renewal_no': 'Renewal No',
    'field.address': 'Address',
    'field.phone_number': 'Phone Number',
    'field.activity': 'Activity',
    'field.english_activity': 'Activity in English',
    'field.commercial_name': 'Commercial Name',
    'field.commercial_name_no': 'Commercial Name No',
    'field.speciality': 'Speciality',
    'field.affiliation_date': 'Affiliation Date',
    'field.expire_date': 'Expire Date',

    'traders.title': 'Traders',
    'traders.add': 'Add trader',
    'traders.edit': 'Edit Trader',
    'traders.search_placeholder': 'Find by Name, Commercial Name or Activity',
    'traders.field.name': 'Trader name',
    'traders.field.english_name': 'Trader name in English',
    'traders.empty': 'No traders found matching your search.',
    'traders.confirm_delete': 'Are you sure you want to delete this trader?',
    'traders.confirm_restore': 'Are you sure you want to restore this trader?',
    'traders.confirm_permanent_delete': 'Warning: This trader will be permanently deleted and cannot be recovered. Are you sure?',

    'brokers.title': 'Brokers',
    'brokers.add': 'Add Broker',
    'brokers.edit': 'Edit Broker',
    'brokers.search_placeholder': 'Find by Name, Commercial Name or Activity',
    'brokers.field.name': 'Broker name',
    'brokers.field.english_name': 'Broker name in English',
    'brokers.empty': 'No brokers found matching your search.',
    'brokers.confirm_delete': 'Are you sure you want to delete this broker?',
    'brokers.confirm_restore': 'Are you sure you want to restore this broker?',
    'brokers.confirm_permanent_delete': 'Warning: This broker will be permanently deleted and cannot be recovered. Are you sure?',

    'companies.title': 'Companies',
    'companies.add': 'Add Company',
    'companies.edit': 'Edit Company',
    'companies.search_placeholder': 'Find by Company Name, CEO Name or Activity',
    'companies.field.company_name': 'Company name',
    'companies.field.english_company_name': 'Company name in English',
    'companies.field.ceo_name': 'CEO Name',
    'companies.field.english_ceo_name': 'English CEO Name',
    'companies.field.company_role': 'Card Template & Manager Role',
    'companies.field.incorporation_certificate_no': 'Incorporation Certificate No',
    'companies.field.incorporation_certificate_symbol': 'Incorporation Certificate Symbol',
    'companies.field.incorporation_certificate_symbol_placeholder': 'Incorporation Certificate Symbol (e.g. م.ش.أ)',
    'companies.empty': 'No companies found matching your search.',
    'companies.confirm_delete': 'Are you sure you want to delete this company?',
    'companies.confirm_restore': 'Are you sure you want to restore this company?',
    'companies.confirm_permanent_delete': 'Warning: This company will be permanently deleted and cannot be recovered. Are you sure?',

    'dashboard.title': 'Dashboard',
    'dashboard.welcome': 'Welcome to Cardval - Karbala Chamber of Commerce',
    'dashboard.subtitle': 'Membership card management, trader registrations, and digital verification portal.',
    'dashboard.view_traders': 'View Traders →',
    'dashboard.view_brokers': 'View Brokers →',
    'dashboard.view_companies': 'View Companies →',
    'dashboard.active_members': 'Active Members',
    'dashboard.valid_memberships': 'Valid memberships',
    'dashboard.photos_synced': 'Photos Synced',
    'dashboard.stored_locally': 'Stored locally',
    'dashboard.card_typography_settings': 'Card Typography Settings',

    'profile.title': 'Profile',
    'profile.heading': 'Profile & Card Typography Settings',
    'profile.jump_account': 'My Account & Password',
    'profile.jump_users': 'Users & Permissions',
    'profile.jump_studio': 'Card Typography Settings',
    'profile.account_heading': 'Account Information',
    'profile.account_desc': 'Update your username, display name, and email address.',
    'profile.username': 'Username',
    'profile.name': 'Full Name',
    'profile.email': 'Email Address',
    'profile.save_account': 'Save Account',
    'profile.account_saved': 'Account details saved successfully.',
    'profile.password_heading': 'Change Password',
    'profile.password_desc': 'Enter your current password and choose a new password.',
    'profile.current_password': 'Current Password',
    'profile.new_password': 'New Password',
    'profile.confirm_password': 'Confirm New Password',
    'profile.save_password': 'Update Password',
    'profile.password_saved': 'Password updated successfully.',
    'profile.default_password_warning': 'Security notice: You are using the default password. Please change it immediately.',
    'profile.err_username_invalid': 'Invalid username (use English letters, numbers, _, ., or -).',
    'profile.err_username_taken': 'That username is already taken.',
    'profile.err_email_taken': 'That email address is already in use.',
    'profile.err_name_required': 'Name is required.',
    'profile.err_current_password_wrong': 'The current password is incorrect.',
    'profile.err_password_short': 'The new password is too short.',
    'profile.err_password_mismatch': 'The new password and confirmation do not match.',
    'profile.err_email_invalid': 'Please enter a valid email address.',

    'users.section_heading': 'Users & Permissions Management',
    'users.section_desc': 'Manage staff accounts and grant restore or permanent-delete permissions for deleted records.',
    'users.add_heading': 'Add New User',
    'users.list_heading': 'Existing Users',
    'users.role': 'Role',
    'users.permissions': 'Permissions',
    'users.status': 'Status',
    'users.active': 'Active',
    'users.inactive': 'Inactive',
    'users.actions': 'Actions',
    'users.create_btn': 'Create User',
    'users.save_btn': 'Save Changes',
    'users.reset_password_btn': 'Set Password',
    'users.new_password_placeholder': 'New password',
    'users.delete_btn': 'Delete',
    'users.confirm_delete': 'Are you sure you want to permanently delete this user?',
    'users.you_badge': 'You',
    'users.created_success': 'User created successfully.',
    'users.updated_success': 'User details and permissions updated successfully.',
    'users.password_reset_success': 'User password has been reset successfully.',
    'users.deleted_success': 'User deleted successfully.',
    'users.err_cannot_delete_self': 'You cannot delete your own account.',
    'users.err_cannot_disable_self': 'You cannot disable or demote your own account.',
    'users.err_last_admin': 'Cannot delete or disable the last active administrator.',
    'users.err_not_found': 'User not found.',
    'users.err_password_required': 'Password is required.',
    'users.no_extra_perms': 'No extra deleted-section permissions',
    'users.password_col': 'Password',
    'users.password_hint_unrecorded': 'Set before reveal update — enter & save a password to reveal',
    'users.toggle_password_visibility': 'Show / Hide Password',

    'modal.default_title': 'Print Trader ID Card',

    'pagination.previous': '« Previous',
    'pagination.next': 'Next »',
    'pagination.showing': 'Showing {from} to {to} of {total} results',
  },
};

export function createTranslator(lang) {
  const safeLang = normalizeLang(lang);
  const dict = TRANSLATIONS[safeLang];
  const fallback = TRANSLATIONS.en;
  return function t(key, vars = {}) {
    let text = dict[key] ?? fallback[key] ?? key;
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll(`{${k}}`, String(v ?? ''));
    }
    return text;
  };
}

const CSV_HEADERS = {
  trader: {
    ar: [
      'اسم التاجر', 'اسم التاجر باللغة الانجليزية', 'الاسم التجاري', 'النشاط', 'النشاط باللغة الانجليزية',
      'رقم الهوية', 'رقم التجديد', 'صنف الهوية', 'الجنس', 'رقم الاسم التجاري', 'التخصص الدقيق',
      'رقم الهاتف', 'العنوان', 'تاريخ الانتماء', 'تاريخ الانتهاء', 'أنشئ بواسطة',
      'تاريخ الإنشاء', 'تاريخ التحديث', 'تاريخ الشطب',
    ],
    en: [
      'Name', 'English Name', 'Commercial Name', 'Activity', 'English Activity',
      'Card No', 'Renewal No', 'Card Class', 'Gender', 'Commercial Name No', 'Speciality',
      'Phone Number', 'Address', 'Affiliation Date', 'Expire Date', 'Created By',
      'Created At', 'Updated At', 'Deleted At',
    ],
  },
  broker: {
    ar: [
      'اسم الدلال', 'اسم الدلال بالانكليزية', 'الاسم التجاري', 'النشاط', 'النشاط باللغة الانجليزية',
      'رقم الهوية', 'رقم التجديد', 'صنف الهوية', 'الجنس', 'رقم الاسم التجاري',
      'رقم الهاتف', 'العنوان', 'تاريخ الانتماء', 'تاريخ الانتهاء', 'أنشئ بواسطة',
      'تاريخ الإنشاء', 'تاريخ التحديث', 'تاريخ الشطب',
    ],
    en: [
      'Name', 'English Name', 'Commercial Name', 'Activity', 'English Activity',
      'Card No', 'Renewal No', 'Card Class', 'Gender', 'Commercial Name No',
      'Phone Number', 'Address', 'Affiliation Date', 'Expire Date', 'Created By',
      'Created At', 'Updated At', 'Deleted At',
    ],
  },
  company: {
    ar: [
      'اسم شركة', 'اسم شركة باللغة الانكليزية', 'اسم المدير التنفيذي', 'اسم المدير التنفيذي باللغة الانكليزية',
      'النشاط', 'النشاط باللغة الانجليزية', 'رقم الهوية', 'رقم التجديد', 'صنف الهوية',
      'الجنس', 'صفة المدير', 'رقم الاسم التجاري',
      'رقم شهادة التأسيس', 'رمز شهادة التأسيس', 'التخصص الدقيق',
      'رقم الهاتف', 'العنوان', 'تاريخ الانتماء', 'تاريخ الانتهاء', 'أنشئ بواسطة',
      'تاريخ الإنشاء', 'تاريخ التحديث', 'تاريخ الشطب',
    ],
    en: [
      'Company Name', 'English Company Name', 'CEO Name', 'English CEO Name',
      'Activity', 'English Activity', 'Card No', 'Renewal No', 'Card Class',
      'Gender', 'Manager Role', 'Commercial Name No',
      'Incorporation Certificate No', 'Incorporation Symbol', 'Speciality',
      'Phone Number', 'Address', 'Affiliation Date', 'Expire Date', 'Created By',
      'Created At', 'Updated At', 'Deleted At',
    ],
  },
};

export function getCsvHeaders(memberType, lang) {
  const safeType = CSV_HEADERS[memberType] ? memberType : 'trader';
  const safeLang = normalizeLang(lang);
  return CSV_HEADERS[safeType][safeLang];
}
