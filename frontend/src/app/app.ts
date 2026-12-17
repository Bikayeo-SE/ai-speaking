import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

interface Voice {
  id: string;
  name: string;
  gender: 'Female' | 'Male';
}

interface Language {
  code: string;
  name: string;
  voices: Voice[];
}

interface AuthUser {
  id: string;
  email: string;
  name: string;
  picture: string;
}

interface GoogleCredentialResponse {
  credential: string;
}

interface GoogleAuthConfigResponse {
  clientId: string;
}

interface HistoryItem {
  id: string;
  text: string;
  voice: string;
  rate: string;
  createdAt: string;
}

interface AdminOverviewSummary {
  totalUsers: number;
  totalRequests: number;
  totalCharacters: number;
  totalEstimatedCostUsd: number;
  lastRequestAt: string | null;
}

interface AdminUserOverview {
  userId: string;
  email: string;
  name: string;
  totalRequests: number;
  totalCharacters: number;
  totalEstimatedCostUsd: number;
  createdAt: string;
  lastSeenAt: string;
  lastUsedAt: string | null;
}

interface AdminUsageOverview {
  id: string;
  userId: string;
  email: string;
  name: string;
  characterCount: number;
  voice: string;
  rate: string;
  estimatedCostUsd: number;
  createdAt: string;
}

interface AdminOverviewResponse {
  summary: AdminOverviewSummary;
  users: AdminUserOverview[];
  recentUsage: AdminUsageOverview[];
}

interface AdminAccessResponse {
  isAdmin: boolean;
}

type BillingMarket = 'vn' | 'international';
type PaymentMethod = 'lemon_squeezy';

interface SubscriptionPlanOption {
  id: string;
  name: string;
  durationDays: number;
  priceUsd: number;
}

interface SubscriptionMarketOption {
  market: BillingMarket;
  paymentMethods: PaymentMethod[];
}

interface SubscriptionOptionsResponse {
  plans: SubscriptionPlanOption[];
  vietnam: SubscriptionMarketOption;
  international: SubscriptionMarketOption;
}

interface SubscriptionSummary {
  planId: string;
  planName: string;
  paymentMethod: PaymentMethod;
  startsAt: string;
  expiresAt: string;
}

interface SubscriptionStatusResponse {
  hasActiveSubscription: boolean;
  subscription: SubscriptionSummary | null;
  freeRequestsLimit: number;
  freeRequestsRemaining: number;
  isFreeTrialEligible: boolean;
}

interface SubscriptionCheckoutResponse {
  message: string;
  subscription: SubscriptionSummary | null;
  redirectUrl: string | null;
  status: 'pending' | 'completed';
}

interface RateOption {
  value: string;
  labelKey: string;
}

interface JwtPayload {
  sub?: string;
  email?: string;
  name?: string;
  picture?: string;
  exp?: number;
  aud?: string;
}

interface GoogleButtonOptions {
  theme: string;
  size: string;
  shape: string;
  text: string;
  width: number;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize(config: {
            client_id: string;
            callback: (response: GoogleCredentialResponse) => void;
            auto_select?: boolean;
          }): void;
          renderButton(parent: HTMLElement, options: GoogleButtonOptions): void;
          disableAutoSelect(): void;
        };
      };
    };
  }
}

const LANGUAGES: Language[] = [
  {
    code: 'en-US', name: 'English (US)', voices: [
      { id: 'en-US-JennyNeural', name: 'Jenny', gender: 'Female' },
      { id: 'en-US-AriaNeural', name: 'Aria', gender: 'Female' },
      { id: 'en-US-GuyNeural', name: 'Guy', gender: 'Male' },
      { id: 'en-US-DavisNeural', name: 'Davis', gender: 'Male' },
    ]
  },
  {
    code: 'en-GB', name: 'English (UK)', voices: [
      { id: 'en-GB-SoniaNeural', name: 'Sonia', gender: 'Female' },
      { id: 'en-GB-RyanNeural', name: 'Ryan', gender: 'Male' },
    ]
  },
  {
    code: 'vi-VN', name: 'Vietnamese', voices: [
      { id: 'vi-VN-HoaiMyNeural', name: 'Hoài My', gender: 'Female' },
      { id: 'vi-VN-NamMinhNeural', name: 'Nam Minh', gender: 'Male' },
    ]
  },
  {
    code: 'zh-CN', name: 'Chinese (Mandarin)', voices: [
      { id: 'zh-CN-XiaoxiaoNeural', name: 'Xiaoxiao', gender: 'Female' },
      { id: 'zh-CN-YunxiNeural', name: 'Yunxi', gender: 'Male' },
    ]
  },
  {
    code: 'ja-JP', name: 'Japanese', voices: [
      { id: 'ja-JP-NanamiNeural', name: 'Nanami', gender: 'Female' },
      { id: 'ja-JP-KeitaNeural', name: 'Keita', gender: 'Male' },
    ]
  },
  {
    code: 'ko-KR', name: 'Korean', voices: [
      { id: 'ko-KR-SunHiNeural', name: 'Sun-Hi', gender: 'Female' },
      { id: 'ko-KR-InJoonNeural', name: 'InJoon', gender: 'Male' },
    ]
  },
  {
    code: 'fr-FR', name: 'French', voices: [
      { id: 'fr-FR-DeniseNeural', name: 'Denise', gender: 'Female' },
      { id: 'fr-FR-HenriNeural', name: 'Henri', gender: 'Male' },
    ]
  },
  {
    code: 'de-DE', name: 'German', voices: [
      { id: 'de-DE-KatjaNeural', name: 'Katja', gender: 'Female' },
      { id: 'de-DE-ConradNeural', name: 'Conrad', gender: 'Male' },
    ]
  },
  {
    code: 'es-ES', name: 'Spanish', voices: [
      { id: 'es-ES-ElviraNeural', name: 'Elvira', gender: 'Female' },
      { id: 'es-ES-AlvaroNeural', name: 'Alvaro', gender: 'Male' },
    ]
  },
  {
    code: 'pt-BR', name: 'Portuguese (Brazil)', voices: [
      { id: 'pt-BR-FranciscaNeural', name: 'Francisca', gender: 'Female' },
      { id: 'pt-BR-AntonioNeural', name: 'Antonio', gender: 'Male' },
    ]
  },
  {
    code: 'it-IT', name: 'Italian', voices: [
      { id: 'it-IT-ElsaNeural', name: 'Elsa', gender: 'Female' },
      { id: 'it-IT-DiegoNeural', name: 'Diego', gender: 'Male' },
    ]
  },
  {
    code: 'th-TH', name: 'Thai', voices: [
      { id: 'th-TH-PremwadeeNeural', name: 'Premwadee', gender: 'Female' },
      { id: 'th-TH-NiwatNeural', name: 'Niwat', gender: 'Male' },
    ]
  },
  {
    code: 'hi-IN', name: 'Hindi', voices: [
      { id: 'hi-IN-SwaraNeural', name: 'Swara', gender: 'Female' },
      { id: 'hi-IN-MadhurNeural', name: 'Madhur', gender: 'Male' },
    ]
  },
  {
    code: 'ar-SA', name: 'Arabic', voices: [
      { id: 'ar-SA-ZariyahNeural', name: 'Zariyah', gender: 'Female' },
      { id: 'ar-SA-HamedNeural', name: 'Hamed', gender: 'Male' },
    ]
  },
  {
    code: 'ru-RU', name: 'Russian', voices: [
      { id: 'ru-RU-SvetlanaNeural', name: 'Svetlana', gender: 'Female' },
      { id: 'ru-RU-DmitryNeural', name: 'Dmitry', gender: 'Male' },
    ]
  },
];

const RATES = [
  { value: 'x-slow', labelKey: 'rateVerySlow' },
  { value: 'slow', labelKey: 'rateSlow' },
  { value: 'medium', labelKey: 'rateNormal' },
  { value: 'fast', labelKey: 'rateFast' },
  { value: 'x-fast', labelKey: 'rateVeryFast' },
] as const satisfies ReadonlyArray<RateOption>;

const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlanOption[] = [
  { id: 'day_1', name: '1 Day', durationDays: 1, priceUsd: 1 },
  { id: 'day_7', name: '7 Days', durationDays: 7, priceUsd: 5 },
  { id: 'month_1', name: '1 Month', durationDays: 30, priceUsd: 17 }
];

const UI_TRANSLATIONS = {
  en: {
    appTitle: 'Text to Speech',
    appSubtitle: 'Convert text to natural-sounding audio in multiple languages',
    loadingSignIn: 'Loading sign-in...',
    welcomeTitle: 'Welcome to AI Text to Speech',
    welcomeCopy: 'Create natural voice audio from your text in seconds. Sign in with Google to unlock full access.',
    featureLangTitle: 'Multi-language voices',
    featureLangCopy: 'Choose from multiple languages and natural-sounding male or female voices.',
    featureFastTitle: 'Fast generation',
    featureFastCopy: 'Convert text into high-quality MP3 quickly and download your audio in one click.',
    featureHistoryTitle: 'Private history',
    featureHistoryCopy: 'Each signed-in user gets personal text-audio history with replay and reuse tools.',
    freeRequestsPromo: 'New users get 5 free requests before subscribing.',
    introNote: 'Use the Google sign-in button at the top-right to continue.',
    signOut: 'Sign out',
    navTts: 'Text to Speech',
    navSubscription: 'Subscription',
    navAdmin: 'Admin',
    appLanguage: 'App Language',
    language: 'Language',
    voice: 'Voice',
    speed: 'Speed',
    text: 'Text',
    textPlaceholder: 'Type or paste your text here...',
    generateAudio: 'Generate Audio',
    generating: 'Generating...',
    yourAudio: 'Your Audio',
    downloadMp3: 'Download MP3',
    history: 'History',
    clearAll: 'Clear all',
    loadingHistory: 'Loading history...',
    noHistory: 'No history yet. Generate your first audio.',
    play: 'Play',
    useText: 'Use text',
    delete: 'Delete',
    rateVerySlow: 'Very Slow',
    rateSlow: 'Slow',
    rateNormal: 'Normal',
    rateFast: 'Fast',
    rateVeryFast: 'Very Fast',
    errSignInRequired: 'Please sign in with Google to use text-to-speech.',
    errInvalidForm: 'Please enter text and select valid options.',
    errGenerateFailed: 'Failed to generate audio. Please try again.',
    errLoadHistoryAudioFailed: 'Failed to load audio from history.',
    errDeleteHistoryFailed: 'Failed to delete history item.',
    errClearHistoryFailed: 'Failed to clear history.',
    errGoogleInvalidResponse: 'Invalid Google sign-in response.',
    errGoogleNotConfigured: 'Google sign-in is not configured on the server.',
    errGoogleLoadFailed: 'Failed to load Google sign-in.',
    errAuthSettingsFailed: 'Failed to load authentication settings. Backend may be offline.',
    adminTitle: 'Admin Overview',
    adminSubtitle: 'Monitor users, usage, and estimated application cost.',
    adminRefresh: 'Refresh',
    adminLoading: 'Loading admin overview...',
    adminUsers: 'Users',
    adminUsage: 'Recent usage',
    adminNoUsers: 'No users have generated audio yet.',
    adminNoUsage: 'No usage data available yet.',
    adminTotalUsers: 'Total users',
    adminTotalRequests: 'Total requests',
    adminTotalCharacters: 'Total characters',
    adminTotalCost: 'Estimated cost (USD)',
    adminLastRequest: 'Last request',
    adminNever: 'Never',
    adminUserName: 'Name',
    adminUserEmail: 'Email',
    adminUserRequests: 'Requests',
    adminUserCharacters: 'Characters',
    adminUserCost: 'Est. cost',
    adminUserLastUsed: 'Last used',
    adminUsageTime: 'Time',
    adminUsageUser: 'User',
    adminUsageCharacters: 'Characters',
    adminUsageVoice: 'Voice',
    adminUsageRate: 'Rate',
    adminUsageCost: 'Est. cost',
    errAdminAccessDenied: 'Access denied. This account is not configured as admin.',
    errAdminLoadFailed: 'Failed to load admin overview.',
    subscriptionTitle: 'Subscription',
    subscriptionSubtitle: 'Choose a plan to unlock text-to-speech generation.',
    subscriptionMarket: 'Billing Region',
    marketVietnam: 'Vietnam',
    marketInternational: 'International',
    paymentMethod: 'Payment Method',
    paymentLemonSqueezy: 'Lemon Squeezy',
    subscriptionValidUntil: 'Active until',
    subscriptionNoActive: 'No active subscription.',
    subscriptionChoosePlan: 'Select one plan below:',
    registerSubscription: 'Register subscription',
    subscriptionSelectTitle: 'Select Subscription Plan',
    subscriptionPaymentTitle: 'Payment',
    subscriptionSelectedPlan: 'Selected plan',
    subscriptionSelectPlanFirst: 'Please select a plan first.',
    freeRequestsRemainingLabel: 'Free requests remaining',
    freeRequestsDepleted: 'Your free requests are used. Subscribe to continue.',
    continueToPayment: 'Continue to payment',
    backToPlans: 'Back to plans',
    buyNow: 'Pay now',
    checkoutProcessing: 'Processing payment...',
    paymentVerificationPending: 'Payment received. Verifying subscription activation...',
    paymentVerificationSuccess: 'Payment successful. Your subscription is active.',
    paymentVerificationDelayed: 'Payment received. Activation is taking longer than expected.',
    planDay1: '1 Day',
    planDay7: '7 Days',
    planMonth1: '1 Month',
    errSubscriptionRequired: 'Please subscribe first to use text-to-speech.',
    errSubscriptionLoadFailed: 'Failed to load subscription settings.',
    errSubscriptionCheckoutFailed: 'Payment failed. Please try again.',
  },
  vi: {
    appTitle: 'Chuyển văn bản thành giọng nói',
    appSubtitle: 'Chuyển đổi văn bản thành âm thanh tự nhiên với nhiều ngôn ngữ',
    loadingSignIn: 'Đang tải đăng nhập...',
    welcomeTitle: 'Chào mừng đến với AI Chuyển văn bản thành giọng nói',
    welcomeCopy: 'Tạo âm thanh tự nhiên từ văn bản chỉ trong vài giây. Đăng nhập Google để sử dụng đầy đủ.',
    featureLangTitle: 'Giọng đọc đa ngôn ngữ',
    featureLangCopy: 'Chọn từ nhiều ngôn ngữ với giọng nam và nữ tự nhiên.',
    featureFastTitle: 'Tạo nhanh',
    featureFastCopy: 'Chuyển văn bản thành MP3 chất lượng cao nhanh chóng và tải xuống chỉ với một lần nhấp.',
    featureHistoryTitle: 'Lịch sử riêng tư',
    featureHistoryCopy: 'Mỗi người dùng đăng nhập có lịch sử văn bản-âm thanh riêng để nghe lại và tái sử dụng.',
    freeRequestsPromo: 'Người dùng mới có 5 lượt miễn phí trước khi đăng ký gói.',
    introNote: 'Dùng nút đăng nhập Google ở góc trên bên phải để tiếp tục.',
    signOut: 'Đăng xuất',
    navTts: 'Chuyển giọng nói',
    navSubscription: 'Gói thuê bao',
    navAdmin: 'Quản trị',
    appLanguage: 'Ngôn ngữ giao diện',
    language: 'Ngôn ngữ',
    voice: 'Giọng đọc',
    speed: 'Tốc độ',
    text: 'Văn bản',
    textPlaceholder: 'Nhập hoặc dán văn bản của bạn tại đây...',
    generateAudio: 'Tạo âm thanh',
    generating: 'Đang tạo...',
    yourAudio: 'Âm thanh của bạn',
    downloadMp3: 'Tải MP3',
    history: 'Lịch sử',
    clearAll: 'Xóa tất cả',
    loadingHistory: 'Đang tải lịch sử...',
    noHistory: 'Chưa có lịch sử. Hãy tạo âm thanh đầu tiên.',
    play: 'Phát',
    useText: 'Dùng văn bản',
    delete: 'Xóa',
    rateVerySlow: 'Rất chậm',
    rateSlow: 'Chậm',
    rateNormal: 'Bình thường',
    rateFast: 'Nhanh',
    rateVeryFast: 'Rất nhanh',
    errSignInRequired: 'Vui lòng đăng nhập Google để dùng chuyển văn bản thành giọng nói.',
    errInvalidForm: 'Vui lòng nhập văn bản và chọn tùy chọn hợp lệ.',
    errGenerateFailed: 'Không thể tạo âm thanh. Vui lòng thử lại.',
    errLoadHistoryAudioFailed: 'Không thể tải âm thanh từ lịch sử.',
    errDeleteHistoryFailed: 'Không thể xóa mục lịch sử.',
    errClearHistoryFailed: 'Không thể xóa toàn bộ lịch sử.',
    errGoogleInvalidResponse: 'Phản hồi đăng nhập Google không hợp lệ.',
    errGoogleNotConfigured: 'Đăng nhập Google chưa được cấu hình trên máy chủ.',
    errGoogleLoadFailed: 'Không thể tải đăng nhập Google.',
    errAuthSettingsFailed: 'Không thể tải cấu hình xác thực. Backend có thể đang tắt.',
    subscriptionTitle: 'Gói thuê bao',
    subscriptionSubtitle: 'Chọn gói để mở khóa tính năng tạo giọng nói.',
    subscriptionMarket: 'Khu vực thanh toán',
    marketVietnam: 'Việt Nam',
    marketInternational: 'Quốc tế',
    paymentMethod: 'Phương thức thanh toán',
    paymentLemonSqueezy: 'Lemon Squeezy',
    subscriptionValidUntil: 'Hiệu lực đến',
    subscriptionNoActive: 'Chưa có gói đang hoạt động.',
    subscriptionChoosePlan: 'Chọn một gói bên dưới:',
    registerSubscription: 'Đăng ký gói',
    subscriptionSelectTitle: 'Chọn gói thuê bao',
    subscriptionPaymentTitle: 'Thanh toán',
    subscriptionSelectedPlan: 'Gói đã chọn',
    subscriptionSelectPlanFirst: 'Vui lòng chọn gói trước.',
    freeRequestsRemainingLabel: 'Lượt miễn phí còn lại',
    freeRequestsDepleted: 'Bạn đã dùng hết lượt miễn phí. Hãy đăng ký gói để tiếp tục.',
    continueToPayment: 'Tiếp tục thanh toán',
    backToPlans: 'Quay lại chọn gói',
    buyNow: 'Thanh toán',
    checkoutProcessing: 'Đang xử lý thanh toán...',
    paymentVerificationPending: 'Đã nhận thanh toán. Đang xác minh kích hoạt gói...',
    paymentVerificationSuccess: 'Thanh toán thành công. Gói của bạn đã được kích hoạt.',
    paymentVerificationDelayed: 'Đã nhận thanh toán. Việc kích hoạt đang mất nhiều thời gian hơn dự kiến.',
    planDay1: '1 ngày',
    planDay7: '7 ngày',
    planMonth1: '1 tháng',
    errSubscriptionRequired: 'Vui lòng đăng ký gói trước khi dùng chuyển văn bản thành giọng nói.',
    errSubscriptionLoadFailed: 'Không thể tải cấu hình gói thuê bao.',
    errSubscriptionCheckoutFailed: 'Thanh toán thất bại. Vui lòng thử lại.',
  },
  fr: {
    appTitle: 'Texte en parole',
    appSubtitle: 'Convertissez le texte en audio naturel dans plusieurs langues',
    loadingSignIn: 'Chargement de la connexion...',
    welcomeTitle: 'Bienvenue dans AI Texte en parole',
    welcomeCopy: 'Créez une voix naturelle à partir de votre texte en quelques secondes. Connectez-vous avec Google pour un accès complet.',
    featureLangTitle: 'Voix multilingues',
    featureLangCopy: 'Choisissez parmi plusieurs langues et des voix naturelles masculines ou féminines.',
    featureFastTitle: 'Génération rapide',
    featureFastCopy: 'Convertissez rapidement le texte en MP3 de haute qualité et téléchargez-le en un clic.',
    featureHistoryTitle: 'Historique privé',
    featureHistoryCopy: 'Chaque utilisateur connecté dispose d’un historique personnel texte-audio avec lecture et réutilisation.',
    introNote: 'Utilisez le bouton Google en haut à droite pour continuer.',
    signOut: 'Se déconnecter',
    appLanguage: 'Langue de l’interface',
    language: 'Langue',
    voice: 'Voix',
    speed: 'Vitesse',
    text: 'Texte',
    textPlaceholder: 'Saisissez ou collez votre texte ici...',
    generateAudio: 'Générer l’audio',
    generating: 'Génération...',
    yourAudio: 'Votre audio',
    downloadMp3: 'Télécharger MP3',
    history: 'Historique',
    clearAll: 'Tout effacer',
    loadingHistory: 'Chargement de l’historique...',
    noHistory: 'Pas encore d’historique. Générez votre premier audio.',
    play: 'Lire',
    useText: 'Utiliser le texte',
    delete: 'Supprimer',
    rateVerySlow: 'Très lent',
    rateSlow: 'Lent',
    rateNormal: 'Normal',
    rateFast: 'Rapide',
    rateVeryFast: 'Très rapide',
    errSignInRequired: 'Veuillez vous connecter avec Google pour utiliser la synthèse vocale.',
    errInvalidForm: 'Veuillez saisir du texte et sélectionner des options valides.',
    errGenerateFailed: 'Échec de la génération audio. Veuillez réessayer.',
    errLoadHistoryAudioFailed: 'Échec du chargement audio depuis l’historique.',
    errDeleteHistoryFailed: 'Échec de la suppression de l’élément historique.',
    errClearHistoryFailed: 'Échec de la suppression de l’historique.',
    errGoogleInvalidResponse: 'Réponse de connexion Google invalide.',
    errGoogleNotConfigured: 'La connexion Google n’est pas configurée sur le serveur.',
    errGoogleLoadFailed: 'Échec du chargement de la connexion Google.',
    errAuthSettingsFailed: 'Impossible de charger les paramètres d’authentification. Le backend est peut-être hors ligne.',
  },
  de: {
    appTitle: 'Text zu Sprache',
    appSubtitle: 'Wandle Text in natürlich klingendes Audio in mehreren Sprachen um',
    loadingSignIn: 'Anmeldung wird geladen...',
    welcomeTitle: 'Willkommen bei AI Text zu Sprache',
    welcomeCopy: 'Erstelle in Sekunden natürliche Sprachausgabe aus deinem Text. Melde dich mit Google an, um den vollen Zugriff zu erhalten.',
    featureLangTitle: 'Mehrsprachige Stimmen',
    featureLangCopy: 'Wähle aus mehreren Sprachen und natürlich klingenden männlichen oder weiblichen Stimmen.',
    featureFastTitle: 'Schnelle Generierung',
    featureFastCopy: 'Konvertiere Text schnell in hochwertige MP3-Dateien und lade dein Audio mit einem Klick herunter.',
    featureHistoryTitle: 'Private Historie',
    featureHistoryCopy: 'Jeder angemeldete Benutzer erhält eine persönliche Text-Audio-Historie mit Wiedergabe und Wiederverwendung.',
    introNote: 'Nutze den Google-Anmeldebutton oben rechts, um fortzufahren.',
    signOut: 'Abmelden',
    appLanguage: 'App-Sprache',
    language: 'Sprache',
    voice: 'Stimme',
    speed: 'Geschwindigkeit',
    text: 'Text',
    textPlaceholder: 'Text hier eingeben oder einfügen...',
    generateAudio: 'Audio erzeugen',
    generating: 'Wird erzeugt...',
    yourAudio: 'Dein Audio',
    downloadMp3: 'MP3 herunterladen',
    history: 'Verlauf',
    clearAll: 'Alle löschen',
    loadingHistory: 'Verlauf wird geladen...',
    noHistory: 'Noch kein Verlauf. Erzeuge dein erstes Audio.',
    play: 'Abspielen',
    useText: 'Text verwenden',
    delete: 'Löschen',
    rateVerySlow: 'Sehr langsam',
    rateSlow: 'Langsam',
    rateNormal: 'Normal',
    rateFast: 'Schnell',
    rateVeryFast: 'Sehr schnell',
    errSignInRequired: 'Bitte melde dich mit Google an, um Text-zu-Sprache zu verwenden.',
    errInvalidForm: 'Bitte gib Text ein und wähle gültige Optionen.',
    errGenerateFailed: 'Audio konnte nicht erzeugt werden. Bitte versuche es erneut.',
    errLoadHistoryAudioFailed: 'Audio aus dem Verlauf konnte nicht geladen werden.',
    errDeleteHistoryFailed: 'Verlaufseintrag konnte nicht gelöscht werden.',
    errClearHistoryFailed: 'Verlauf konnte nicht gelöscht werden.',
    errGoogleInvalidResponse: 'Ungültige Google-Anmeldeantwort.',
    errGoogleNotConfigured: 'Google-Anmeldung ist auf dem Server nicht konfiguriert.',
    errGoogleLoadFailed: 'Google-Anmeldung konnte nicht geladen werden.',
    errAuthSettingsFailed: 'Authentifizierungseinstellungen konnten nicht geladen werden. Das Backend ist möglicherweise offline.',
  },
  es: {
    appTitle: 'Texto a voz',
    appSubtitle: 'Convierte texto en audio natural en varios idiomas',
    loadingSignIn: 'Cargando inicio de sesión...',
    welcomeTitle: 'Bienvenido a AI Texto a voz',
    welcomeCopy: 'Crea audio natural a partir de tu texto en segundos. Inicia sesión con Google para acceso completo.',
    featureLangTitle: 'Voces multilingües',
    featureLangCopy: 'Elige entre varios idiomas y voces naturales masculinas o femeninas.',
    featureFastTitle: 'Generación rápida',
    featureFastCopy: 'Convierte texto a MP3 de alta calidad rápidamente y descarga tu audio con un clic.',
    featureHistoryTitle: 'Historial privado',
    featureHistoryCopy: 'Cada usuario autenticado tiene un historial personal de texto-audio con reproducción y reutilización.',
    introNote: 'Usa el botón de Google en la esquina superior derecha para continuar.',
    signOut: 'Cerrar sesión',
    appLanguage: 'Idioma de la app',
    language: 'Idioma',
    voice: 'Voz',
    speed: 'Velocidad',
    text: 'Texto',
    textPlaceholder: 'Escribe o pega tu texto aquí...',
    generateAudio: 'Generar audio',
    generating: 'Generando...',
    yourAudio: 'Tu audio',
    downloadMp3: 'Descargar MP3',
    history: 'Historial',
    clearAll: 'Borrar todo',
    loadingHistory: 'Cargando historial...',
    noHistory: 'Aún no hay historial. Genera tu primer audio.',
    play: 'Reproducir',
    useText: 'Usar texto',
    delete: 'Eliminar',
    rateVerySlow: 'Muy lento',
    rateSlow: 'Lento',
    rateNormal: 'Normal',
    rateFast: 'Rápido',
    rateVeryFast: 'Muy rápido',
    errSignInRequired: 'Inicia sesión con Google para usar texto a voz.',
    errInvalidForm: 'Ingresa texto y selecciona opciones válidas.',
    errGenerateFailed: 'No se pudo generar el audio. Inténtalo de nuevo.',
    errLoadHistoryAudioFailed: 'No se pudo cargar audio del historial.',
    errDeleteHistoryFailed: 'No se pudo eliminar el elemento del historial.',
    errClearHistoryFailed: 'No se pudo borrar el historial.',
    errGoogleInvalidResponse: 'Respuesta de inicio de sesión de Google no válida.',
    errGoogleNotConfigured: 'El inicio de sesión con Google no está configurado en el servidor.',
    errGoogleLoadFailed: 'No se pudo cargar el inicio de sesión con Google.',
    errAuthSettingsFailed: 'No se pudieron cargar los ajustes de autenticación. El backend puede estar fuera de línea.',
  },
  pt: {
    appTitle: 'Texto para fala',
    appSubtitle: 'Converta texto em áudio natural em vários idiomas',
    loadingSignIn: 'Carregando login...',
    welcomeTitle: 'Bem-vindo ao AI Texto para fala',
    welcomeCopy: 'Crie áudio natural a partir do seu texto em segundos. Entre com o Google para acesso completo.',
    featureLangTitle: 'Vozes multilíngues',
    featureLangCopy: 'Escolha entre vários idiomas e vozes naturais masculinas ou femininas.',
    featureFastTitle: 'Geração rápida',
    featureFastCopy: 'Converta texto em MP3 de alta qualidade rapidamente e baixe seu áudio com um clique.',
    featureHistoryTitle: 'Histórico privado',
    featureHistoryCopy: 'Cada usuário conectado tem um histórico pessoal de texto-áudio com reprodução e reutilização.',
    introNote: 'Use o botão do Google no canto superior direito para continuar.',
    signOut: 'Sair',
    appLanguage: 'Idioma do app',
    language: 'Idioma',
    voice: 'Voz',
    speed: 'Velocidade',
    text: 'Texto',
    textPlaceholder: 'Digite ou cole seu texto aqui...',
    generateAudio: 'Gerar áudio',
    generating: 'Gerando...',
    yourAudio: 'Seu áudio',
    downloadMp3: 'Baixar MP3',
    history: 'Histórico',
    clearAll: 'Limpar tudo',
    loadingHistory: 'Carregando histórico...',
    noHistory: 'Sem histórico ainda. Gere seu primeiro áudio.',
    play: 'Reproduzir',
    useText: 'Usar texto',
    delete: 'Excluir',
    rateVerySlow: 'Muito lento',
    rateSlow: 'Lento',
    rateNormal: 'Normal',
    rateFast: 'Rápido',
    rateVeryFast: 'Muito rápido',
    errSignInRequired: 'Faça login com o Google para usar texto para fala.',
    errInvalidForm: 'Digite texto e selecione opções válidas.',
    errGenerateFailed: 'Falha ao gerar áudio. Tente novamente.',
    errLoadHistoryAudioFailed: 'Falha ao carregar áudio do histórico.',
    errDeleteHistoryFailed: 'Falha ao excluir item do histórico.',
    errClearHistoryFailed: 'Falha ao limpar histórico.',
    errGoogleInvalidResponse: 'Resposta de login do Google inválida.',
    errGoogleNotConfigured: 'O login do Google não está configurado no servidor.',
    errGoogleLoadFailed: 'Falha ao carregar login do Google.',
    errAuthSettingsFailed: 'Falha ao carregar configurações de autenticação. O backend pode estar offline.',
  },
  it: {
    appTitle: 'Testo in voce',
    appSubtitle: 'Converti testo in audio naturale in più lingue',
    loadingSignIn: 'Caricamento accesso...',
    welcomeTitle: 'Benvenuto in AI Testo in voce',
    welcomeCopy: 'Crea audio naturale dal tuo testo in pochi secondi. Accedi con Google per l’accesso completo.',
    featureLangTitle: 'Voci multilingua',
    featureLangCopy: 'Scegli tra più lingue e voci naturali maschili o femminili.',
    featureFastTitle: 'Generazione rapida',
    featureFastCopy: 'Converti rapidamente il testo in MP3 di alta qualità e scarica l’audio con un clic.',
    featureHistoryTitle: 'Cronologia privata',
    featureHistoryCopy: 'Ogni utente autenticato ha una cronologia personale testo-audio con riproduzione e riutilizzo.',
    introNote: 'Usa il pulsante Google in alto a destra per continuare.',
    signOut: 'Disconnetti',
    appLanguage: 'Lingua app',
    language: 'Lingua',
    voice: 'Voce',
    speed: 'Velocità',
    text: 'Testo',
    textPlaceholder: 'Scrivi o incolla qui il tuo testo...',
    generateAudio: 'Genera audio',
    generating: 'Generazione...',
    yourAudio: 'Il tuo audio',
    downloadMp3: 'Scarica MP3',
    history: 'Cronologia',
    clearAll: 'Cancella tutto',
    loadingHistory: 'Caricamento cronologia...',
    noHistory: 'Nessuna cronologia. Genera il tuo primo audio.',
    play: 'Riproduci',
    useText: 'Usa testo',
    delete: 'Elimina',
    rateVerySlow: 'Molto lento',
    rateSlow: 'Lento',
    rateNormal: 'Normale',
    rateFast: 'Veloce',
    rateVeryFast: 'Molto veloce',
    errSignInRequired: 'Accedi con Google per usare testo in voce.',
    errInvalidForm: 'Inserisci testo e seleziona opzioni valide.',
    errGenerateFailed: 'Impossibile generare audio. Riprova.',
    errLoadHistoryAudioFailed: 'Impossibile caricare audio dalla cronologia.',
    errDeleteHistoryFailed: 'Impossibile eliminare elemento della cronologia.',
    errClearHistoryFailed: 'Impossibile cancellare la cronologia.',
    errGoogleInvalidResponse: 'Risposta di accesso Google non valida.',
    errGoogleNotConfigured: 'L’accesso Google non è configurato sul server.',
    errGoogleLoadFailed: 'Impossibile caricare l’accesso Google.',
    errAuthSettingsFailed: 'Impossibile caricare le impostazioni di autenticazione. Il backend potrebbe essere offline.',
  },
  zh: {
    appTitle: '文本转语音',
    appSubtitle: '将文本转换为多语言自然语音',
    loadingSignIn: '正在加载登录...',
    welcomeTitle: '欢迎使用 AI 文本转语音',
    welcomeCopy: '几秒钟内将文本转换为自然语音。使用 Google 登录以获得完整功能。',
    featureLangTitle: '多语言语音',
    featureLangCopy: '可选择多种语言及自然男声、女声。',
    featureFastTitle: '快速生成',
    featureFastCopy: '快速将文本转换为高质量 MP3，并一键下载。',
    featureHistoryTitle: '私有历史',
    featureHistoryCopy: '每位登录用户都有个人文本音频历史，可回放和复用。',
    introNote: '请使用右上角 Google 登录按钮继续。',
    signOut: '退出登录',
    appLanguage: '界面语言',
    language: '语言',
    voice: '语音',
    speed: '语速',
    text: '文本',
    textPlaceholder: '在此输入或粘贴文本...',
    generateAudio: '生成音频',
    generating: '生成中...',
    yourAudio: '你的音频',
    downloadMp3: '下载 MP3',
    history: '历史记录',
    clearAll: '清空全部',
    loadingHistory: '正在加载历史...',
    noHistory: '暂无历史，先生成第一条音频吧。',
    play: '播放',
    useText: '使用文本',
    delete: '删除',
    rateVerySlow: '非常慢',
    rateSlow: '慢',
    rateNormal: '正常',
    rateFast: '快',
    rateVeryFast: '非常快',
    errSignInRequired: '请先使用 Google 登录再使用文本转语音。',
    errInvalidForm: '请输入文本并选择有效选项。',
    errGenerateFailed: '生成音频失败，请重试。',
    errLoadHistoryAudioFailed: '加载历史音频失败。',
    errDeleteHistoryFailed: '删除历史记录失败。',
    errClearHistoryFailed: '清空历史记录失败。',
    errGoogleInvalidResponse: 'Google 登录返回无效。',
    errGoogleNotConfigured: '服务器未配置 Google 登录。',
    errGoogleLoadFailed: '加载 Google 登录失败。',
    errAuthSettingsFailed: '加载认证配置失败，后端可能离线。',
  },
  ja: {
    appTitle: 'テキスト読み上げ',
    appSubtitle: '複数言語でテキストを自然な音声に変換します',
    loadingSignIn: 'サインインを読み込み中...',
    welcomeTitle: 'AI テキスト読み上げへようこそ',
    welcomeCopy: '数秒でテキストを自然な音声に変換します。Googleでサインインすると全機能を利用できます。',
    featureLangTitle: '多言語ボイス',
    featureLangCopy: '複数言語と自然な男性・女性ボイスから選べます。',
    featureFastTitle: '高速生成',
    featureFastCopy: 'テキストを高品質MP3にすばやく変換し、ワンクリックでダウンロードできます。',
    featureHistoryTitle: 'プライベート履歴',
    featureHistoryCopy: 'ログインユーザーごとに再生・再利用できる個別の履歴を保持します。',
    introNote: '右上のGoogleサインインボタンで続行してください。',
    signOut: 'サインアウト',
    appLanguage: 'アプリの言語',
    language: '言語',
    voice: '音声',
    speed: '速度',
    text: 'テキスト',
    textPlaceholder: 'ここにテキストを入力または貼り付け...',
    generateAudio: '音声を生成',
    generating: '生成中...',
    yourAudio: 'あなたの音声',
    downloadMp3: 'MP3をダウンロード',
    history: '履歴',
    clearAll: 'すべて削除',
    loadingHistory: '履歴を読み込み中...',
    noHistory: '履歴はまだありません。最初の音声を生成してください。',
    play: '再生',
    useText: 'テキストを使用',
    delete: '削除',
    rateVerySlow: 'とても遅い',
    rateSlow: '遅い',
    rateNormal: '標準',
    rateFast: '速い',
    rateVeryFast: 'とても速い',
    errSignInRequired: 'テキスト読み上げを使うにはGoogleでサインインしてください。',
    errInvalidForm: 'テキストを入力し、有効なオプションを選択してください。',
    errGenerateFailed: '音声の生成に失敗しました。もう一度お試しください。',
    errLoadHistoryAudioFailed: '履歴から音声を読み込めませんでした。',
    errDeleteHistoryFailed: '履歴項目を削除できませんでした。',
    errClearHistoryFailed: '履歴を削除できませんでした。',
    errGoogleInvalidResponse: 'Googleサインインの応答が無効です。',
    errGoogleNotConfigured: 'サーバーでGoogleサインインが設定されていません。',
    errGoogleLoadFailed: 'Googleサインインの読み込みに失敗しました。',
    errAuthSettingsFailed: '認証設定の読み込みに失敗しました。バックエンドがオフラインの可能性があります。',
  },
  ko: {
    appTitle: '텍스트 음성 변환',
    appSubtitle: '여러 언어에서 텍스트를 자연스러운 음성으로 변환합니다',
    loadingSignIn: '로그인 불러오는 중...',
    welcomeTitle: 'AI 텍스트 음성 변환에 오신 것을 환영합니다',
    welcomeCopy: '몇 초 안에 텍스트를 자연스러운 음성으로 만드세요. 전체 기능을 사용하려면 Google로 로그인하세요.',
    featureLangTitle: '다국어 음성',
    featureLangCopy: '여러 언어와 자연스러운 남성/여성 음성을 선택할 수 있습니다.',
    featureFastTitle: '빠른 생성',
    featureFastCopy: '텍스트를 고품질 MP3로 빠르게 변환하고 한 번에 다운로드하세요.',
    featureHistoryTitle: '개인 기록',
    featureHistoryCopy: '로그인한 각 사용자에게 재생 및 재사용 가능한 개인 텍스트-오디오 기록이 제공됩니다.',
    introNote: '오른쪽 상단의 Google 로그인 버튼을 사용해 계속하세요.',
    signOut: '로그아웃',
    appLanguage: '앱 언어',
    language: '언어',
    voice: '음성',
    speed: '속도',
    text: '텍스트',
    textPlaceholder: '여기에 텍스트를 입력하거나 붙여넣으세요...',
    generateAudio: '오디오 생성',
    generating: '생성 중...',
    yourAudio: '내 오디오',
    downloadMp3: 'MP3 다운로드',
    history: '기록',
    clearAll: '전체 삭제',
    loadingHistory: '기록 불러오는 중...',
    noHistory: '아직 기록이 없습니다. 첫 오디오를 생성해보세요.',
    play: '재생',
    useText: '텍스트 사용',
    delete: '삭제',
    rateVerySlow: '매우 느림',
    rateSlow: '느림',
    rateNormal: '보통',
    rateFast: '빠름',
    rateVeryFast: '매우 빠름',
    errSignInRequired: '텍스트 음성 변환을 사용하려면 Google로 로그인하세요.',
    errInvalidForm: '텍스트를 입력하고 올바른 옵션을 선택하세요.',
    errGenerateFailed: '오디오 생성에 실패했습니다. 다시 시도하세요.',
    errLoadHistoryAudioFailed: '기록에서 오디오를 불러오지 못했습니다.',
    errDeleteHistoryFailed: '기록 항목 삭제에 실패했습니다.',
    errClearHistoryFailed: '기록 삭제에 실패했습니다.',
    errGoogleInvalidResponse: 'Google 로그인 응답이 올바르지 않습니다.',
    errGoogleNotConfigured: '서버에 Google 로그인이 구성되어 있지 않습니다.',
    errGoogleLoadFailed: 'Google 로그인 로드에 실패했습니다.',
    errAuthSettingsFailed: '인증 설정을 불러오지 못했습니다. 백엔드가 오프라인일 수 있습니다.',
  },
  th: {
    appTitle: 'แปลงข้อความเป็นเสียง',
    appSubtitle: 'แปลงข้อความเป็นเสียงธรรมชาติได้หลายภาษา',
    loadingSignIn: 'กำลังโหลดการเข้าสู่ระบบ...',
    welcomeTitle: 'ยินดีต้อนรับสู่ AI แปลงข้อความเป็นเสียง',
    welcomeCopy: 'สร้างเสียงธรรมชาติจากข้อความของคุณภายในไม่กี่วินาที เข้าสู่ระบบด้วย Google เพื่อใช้งานเต็มรูปแบบ',
    featureLangTitle: 'เสียงหลายภาษา',
    featureLangCopy: 'เลือกได้หลายภาษาและเสียงชายหรือหญิงที่เป็นธรรมชาติ',
    featureFastTitle: 'สร้างได้รวดเร็ว',
    featureFastCopy: 'แปลงข้อความเป็น MP3 คุณภาพสูงอย่างรวดเร็วและดาวน์โหลดได้ในคลิกเดียว',
    featureHistoryTitle: 'ประวัติส่วนตัว',
    featureHistoryCopy: 'ผู้ใช้ที่เข้าสู่ระบบแต่ละคนมีประวัติข้อความ-เสียงส่วนตัวสำหรับเล่นซ้ำและนำกลับมาใช้ได้',
    introNote: 'ใช้ปุ่มเข้าสู่ระบบ Google ที่มุมขวาบนเพื่อดำเนินการต่อ',
    signOut: 'ออกจากระบบ',
    appLanguage: 'ภาษาของแอป',
    language: 'ภาษา',
    voice: 'เสียง',
    speed: 'ความเร็ว',
    text: 'ข้อความ',
    textPlaceholder: 'พิมพ์หรือวางข้อความที่นี่...',
    generateAudio: 'สร้างเสียง',
    generating: 'กำลังสร้าง...',
    yourAudio: 'เสียงของคุณ',
    downloadMp3: 'ดาวน์โหลด MP3',
    history: 'ประวัติ',
    clearAll: 'ล้างทั้งหมด',
    loadingHistory: 'กำลังโหลดประวัติ...',
    noHistory: 'ยังไม่มีประวัติ สร้างเสียงแรกของคุณได้เลย',
    play: 'เล่น',
    useText: 'ใช้ข้อความ',
    delete: 'ลบ',
    rateVerySlow: 'ช้ามาก',
    rateSlow: 'ช้า',
    rateNormal: 'ปกติ',
    rateFast: 'เร็ว',
    rateVeryFast: 'เร็วมาก',
    errSignInRequired: 'โปรดเข้าสู่ระบบด้วย Google เพื่อใช้การแปลงข้อความเป็นเสียง',
    errInvalidForm: 'โปรดกรอกข้อความและเลือกตัวเลือกที่ถูกต้อง',
    errGenerateFailed: 'สร้างเสียงไม่สำเร็จ กรุณาลองอีกครั้ง',
    errLoadHistoryAudioFailed: 'โหลดเสียงจากประวัติไม่สำเร็จ',
    errDeleteHistoryFailed: 'ลบรายการประวัติไม่สำเร็จ',
    errClearHistoryFailed: 'ล้างประวัติไม่สำเร็จ',
    errGoogleInvalidResponse: 'ผลลัพธ์การเข้าสู่ระบบ Google ไม่ถูกต้อง',
    errGoogleNotConfigured: 'ยังไม่ได้ตั้งค่า Google Sign-in บนเซิร์ฟเวอร์',
    errGoogleLoadFailed: 'โหลด Google Sign-in ไม่สำเร็จ',
    errAuthSettingsFailed: 'โหลดการตั้งค่าการยืนยันตัวตนไม่สำเร็จ Backend อาจออฟไลน์',
  },
  hi: {
    appTitle: 'टेक्स्ट से स्पीच',
    appSubtitle: 'टेक्स्ट को कई भाषाओं में प्राकृतिक ऑडियो में बदलें',
    loadingSignIn: 'साइन-इन लोड हो रहा है...',
    welcomeTitle: 'AI टेक्स्ट से स्पीच में आपका स्वागत है',
    welcomeCopy: 'कुछ सेकंड में अपने टेक्स्ट से प्राकृतिक आवाज़ बनाएं। पूर्ण एक्सेस के लिए Google से साइन-इन करें।',
    featureLangTitle: 'बहुभाषी आवाज़ें',
    featureLangCopy: 'कई भाषाओं और प्राकृतिक पुरुष/महिला आवाज़ों में से चुनें।',
    featureFastTitle: 'तेज़ जनरेशन',
    featureFastCopy: 'टेक्स्ट को जल्दी से उच्च-गुणवत्ता MP3 में बदलें और एक क्लिक में डाउनलोड करें।',
    featureHistoryTitle: 'निजी इतिहास',
    featureHistoryCopy: 'हर साइन-इन उपयोगकर्ता को व्यक्तिगत टेक्स्ट-ऑडियो इतिहास मिलता है, जिसमें रिप्ले और री-यूज़ की सुविधा है।',
    introNote: 'जारी रखने के लिए ऊपर दाईं ओर Google साइन-इन बटन का उपयोग करें।',
    signOut: 'साइन आउट',
    appLanguage: 'ऐप भाषा',
    language: 'भाषा',
    voice: 'आवाज़',
    speed: 'गति',
    text: 'टेक्स्ट',
    textPlaceholder: 'यहाँ अपना टेक्स्ट लिखें या पेस्ट करें...',
    generateAudio: 'ऑडियो बनाएं',
    generating: 'बन रहा है...',
    yourAudio: 'आपका ऑडियो',
    downloadMp3: 'MP3 डाउनलोड करें',
    history: 'इतिहास',
    clearAll: 'सब साफ़ करें',
    loadingHistory: 'इतिहास लोड हो रहा है...',
    noHistory: 'अभी कोई इतिहास नहीं है। अपना पहला ऑडियो बनाएं।',
    play: 'चलाएँ',
    useText: 'टेक्स्ट उपयोग करें',
    delete: 'हटाएँ',
    rateVerySlow: 'बहुत धीमा',
    rateSlow: 'धीमा',
    rateNormal: 'सामान्य',
    rateFast: 'तेज़',
    rateVeryFast: 'बहुत तेज़',
    errSignInRequired: 'टेक्स्ट से स्पीच उपयोग करने के लिए कृपया Google से साइन-इन करें।',
    errInvalidForm: 'कृपया टेक्स्ट दर्ज करें और वैध विकल्प चुनें।',
    errGenerateFailed: 'ऑडियो जनरेट नहीं हो सका। कृपया फिर से प्रयास करें।',
    errLoadHistoryAudioFailed: 'इतिहास से ऑडियो लोड नहीं हो सका।',
    errDeleteHistoryFailed: 'इतिहास आइटम हटाया नहीं जा सका।',
    errClearHistoryFailed: 'इतिहास साफ़ नहीं किया जा सका।',
    errGoogleInvalidResponse: 'Google साइन-इन प्रतिक्रिया अमान्य है।',
    errGoogleNotConfigured: 'सर्वर पर Google साइन-इन कॉन्फ़िगर नहीं है।',
    errGoogleLoadFailed: 'Google साइन-इन लोड नहीं हो सका।',
    errAuthSettingsFailed: 'ऑथ सेटिंग्स लोड नहीं हो सकीं। बैकएंड ऑफ़लाइन हो सकता है।',
  },
  ar: {
    appTitle: 'تحويل النص إلى كلام',
    appSubtitle: 'حوّل النص إلى صوت طبيعي بعدة لغات',
    loadingSignIn: 'جارٍ تحميل تسجيل الدخول...',
    welcomeTitle: 'مرحبًا بك في AI لتحويل النص إلى كلام',
    welcomeCopy: 'أنشئ صوتًا طبيعيًا من نصك خلال ثوانٍ. سجّل الدخول عبر Google للوصول الكامل.',
    featureLangTitle: 'أصوات متعددة اللغات',
    featureLangCopy: 'اختر من عدة لغات وأصوات طبيعية ذكورية أو أنثوية.',
    featureFastTitle: 'توليد سريع',
    featureFastCopy: 'حوّل النص بسرعة إلى MP3 عالي الجودة ونزّل الصوت بنقرة واحدة.',
    featureHistoryTitle: 'سجل خاص',
    featureHistoryCopy: 'لكل مستخدم مسجل دخول سجل شخصي للنصوص الصوتية مع إعادة التشغيل وإعادة الاستخدام.',
    introNote: 'استخدم زر تسجيل الدخول عبر Google أعلى اليمين للمتابعة.',
    signOut: 'تسجيل الخروج',
    appLanguage: 'لغة التطبيق',
    language: 'اللغة',
    voice: 'الصوت',
    speed: 'السرعة',
    text: 'النص',
    textPlaceholder: 'اكتب أو الصق النص هنا...',
    generateAudio: 'إنشاء الصوت',
    generating: 'جارٍ الإنشاء...',
    yourAudio: 'الصوت الخاص بك',
    downloadMp3: 'تنزيل MP3',
    history: 'السجل',
    clearAll: 'مسح الكل',
    loadingHistory: 'جارٍ تحميل السجل...',
    noHistory: 'لا يوجد سجل بعد. أنشئ أول ملف صوتي.',
    play: 'تشغيل',
    useText: 'استخدام النص',
    delete: 'حذف',
    rateVerySlow: 'بطيء جدًا',
    rateSlow: 'بطيء',
    rateNormal: 'عادي',
    rateFast: 'سريع',
    rateVeryFast: 'سريع جدًا',
    errSignInRequired: 'يرجى تسجيل الدخول عبر Google لاستخدام تحويل النص إلى كلام.',
    errInvalidForm: 'يرجى إدخال نص واختيار خيارات صحيحة.',
    errGenerateFailed: 'فشل إنشاء الصوت. يرجى المحاولة مرة أخرى.',
    errLoadHistoryAudioFailed: 'فشل تحميل الصوت من السجل.',
    errDeleteHistoryFailed: 'فشل حذف عنصر السجل.',
    errClearHistoryFailed: 'فشل مسح السجل.',
    errGoogleInvalidResponse: 'استجابة تسجيل دخول Google غير صالحة.',
    errGoogleNotConfigured: 'تسجيل الدخول عبر Google غير مهيأ على الخادم.',
    errGoogleLoadFailed: 'فشل تحميل تسجيل الدخول عبر Google.',
    errAuthSettingsFailed: 'تعذر تحميل إعدادات المصادقة. قد تكون الخدمة الخلفية غير متصلة.',
  },
  ru: {
    appTitle: 'Текст в речь',
    appSubtitle: 'Преобразуйте текст в естественный звук на разных языках',
    loadingSignIn: 'Загрузка входа...',
    welcomeTitle: 'Добро пожаловать в AI Текст в речь',
    welcomeCopy: 'Создавайте естественный звук из текста за секунды. Войдите через Google для полного доступа.',
    featureLangTitle: 'Многоязычные голоса',
    featureLangCopy: 'Выбирайте из нескольких языков и естественных мужских или женских голосов.',
    featureFastTitle: 'Быстрая генерация',
    featureFastCopy: 'Быстро преобразуйте текст в MP3 высокого качества и скачивайте в один клик.',
    featureHistoryTitle: 'Личная история',
    featureHistoryCopy: 'У каждого пользователя есть личная история текст-аудио с воспроизведением и повторным использованием.',
    introNote: 'Используйте кнопку входа Google в правом верхнем углу, чтобы продолжить.',
    signOut: 'Выйти',
    appLanguage: 'Язык приложения',
    language: 'Язык',
    voice: 'Голос',
    speed: 'Скорость',
    text: 'Текст',
    textPlaceholder: 'Введите или вставьте текст здесь...',
    generateAudio: 'Сгенерировать аудио',
    generating: 'Генерация...',
    yourAudio: 'Ваше аудио',
    downloadMp3: 'Скачать MP3',
    history: 'История',
    clearAll: 'Очистить все',
    loadingHistory: 'Загрузка истории...',
    noHistory: 'Истории пока нет. Сгенерируйте первое аудио.',
    play: 'Воспроизвести',
    useText: 'Использовать текст',
    delete: 'Удалить',
    rateVerySlow: 'Очень медленно',
    rateSlow: 'Медленно',
    rateNormal: 'Нормально',
    rateFast: 'Быстро',
    rateVeryFast: 'Очень быстро',
    errSignInRequired: 'Войдите через Google, чтобы использовать текст в речь.',
    errInvalidForm: 'Введите текст и выберите корректные параметры.',
    errGenerateFailed: 'Не удалось сгенерировать аудио. Попробуйте снова.',
    errLoadHistoryAudioFailed: 'Не удалось загрузить аудио из истории.',
    errDeleteHistoryFailed: 'Не удалось удалить элемент истории.',
    errClearHistoryFailed: 'Не удалось очистить историю.',
    errGoogleInvalidResponse: 'Некорректный ответ входа Google.',
    errGoogleNotConfigured: 'Вход Google не настроен на сервере.',
    errGoogleLoadFailed: 'Не удалось загрузить вход Google.',
    errAuthSettingsFailed: 'Не удалось загрузить настройки аутентификации. Бэкенд может быть офлайн.',
  },
} as const;

type UiLocale = keyof typeof UI_TRANSLATIONS;

const UI_LOCALE_OPTIONS: ReadonlyArray<{ code: UiLocale; label: string; flag: string }> = [
  { code: 'en', label: 'English', flag: '🇺🇸' },
  { code: 'vi', label: 'Tiếng Việt', flag: '🇻🇳' },
  { code: 'fr', label: 'Français', flag: '🇫🇷' },
  { code: 'de', label: 'Deutsch', flag: '🇩🇪' },
  { code: 'es', label: 'Español', flag: '🇪🇸' },
  { code: 'pt', label: 'Português', flag: '🇧🇷' },
  { code: 'it', label: 'Italiano', flag: '🇮🇹' },
  { code: 'zh', label: '中文', flag: '🇨🇳' },
  { code: 'ja', label: '日本語', flag: '🇯🇵' },
  { code: 'ko', label: '한국어', flag: '🇰🇷' },
  { code: 'th', label: 'ไทย', flag: '🇹🇭' },
  { code: 'hi', label: 'हिन्दी', flag: '🇮🇳' },
  { code: 'ar', label: 'العربية', flag: '🇸🇦' },
  { code: 'ru', label: 'Русский', flag: '🇷🇺' },
];

@Component({
  selector: 'app-root',
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App implements OnInit, OnDestroy, AfterViewInit {
  @ViewChild('googleButtonContainer')
  private set googleButtonContainerRef(value: ElementRef<HTMLDivElement> | undefined) {
    this.googleButtonContainer = value;
    if (value && !this.isAuthenticated()) {
      queueMicrotask(() => this.initializeGoogleIdentity());
    }
  }
  private googleButtonContainer?: ElementRef<HTMLDivElement>;

  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly tokenStorageKey = 'tts.auth.token';
  private readonly userStorageKey = 'tts.auth.user';
  private readonly localApiBase = 'http://localhost:5212';
  private readonly cloudApiBase = 'https://your-api-app.azurewebsites.net';
  private readonly fallbackGoogleClientId: string = '';

  protected readonly apiBase = signal(this.resolveInitialApiBase());
  protected readonly languages = LANGUAGES;
  protected readonly rates = RATES;
  protected readonly maxLength = 5000;

  protected readonly selectedLanguage = signal<Language>(LANGUAGES[0]);
  protected readonly availableVoices = computed(() => this.selectedLanguage().voices);

  protected readonly form = this.fb.group({
    language: [LANGUAGES[0].code, Validators.required],
    voice: [LANGUAGES[0].voices[0].id, Validators.required],
    rate: ['medium', Validators.required],
    text: ['', [Validators.required, Validators.maxLength(this.maxLength)]],
  });

  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly audioUrl = signal('');
  protected readonly authToken = signal('');
  protected readonly currentUser = signal<AuthUser | null>(null);
  protected readonly authLoading = signal(false);
  protected readonly authError = signal('');
  protected readonly historyLoading = signal(false);
  protected readonly historyItems = signal<HistoryItem[]>([]);
  protected readonly canAccessAdmin = signal(false);
  protected readonly adminView = signal<'tts' | 'subscription' | 'admin'>('tts');
  protected readonly adminLoading = signal(false);
  protected readonly adminError = signal('');
  protected readonly adminSummary = signal<AdminOverviewSummary | null>(null);
  protected readonly adminUsers = signal<AdminUserOverview[]>([]);
  protected readonly adminUsage = signal<AdminUsageOverview[]>([]);
  protected readonly subscriptionPlans = signal<SubscriptionPlanOption[]>([]);
  protected readonly subscriptionStatus = signal<SubscriptionSummary | null>(null);
  protected readonly subscriptionLoading = signal(false);
  protected readonly subscriptionError = signal('');
  protected readonly subscriptionNotice = signal('');
  protected readonly subscriptionNoticeType = signal<'info' | 'success'>('info');
  protected readonly freeRequestsLimit = signal(5);
  protected readonly freeRequestsRemaining = signal(0);
  protected readonly isFreeTrialEligible = signal(false);
  protected readonly checkoutLoading = signal(false);
  protected readonly selectedPlan = signal<SubscriptionPlanOption | null>(null);
  protected readonly selectedBillingMarket = signal<BillingMarket>('vn');
  protected readonly selectedPaymentMethod = signal<PaymentMethod>('lemon_squeezy');
  protected readonly googleClientId = signal('');
  protected readonly uiLocale = signal<UiLocale>('en');
  protected readonly uiLocales = UI_LOCALE_OPTIONS;
  private subscriptionActivationPollId: number | null = null;
  private subscriptionActivationAttempts = 0;
  private audioBlob: Blob | null = null;

  protected readonly isAuthenticated = computed(() => !!this.authToken() && !!this.currentUser());
  protected readonly isTtsView = computed(() => this.adminView() === 'tts');
  protected readonly isSubscriptionView = computed(() => this.adminView() === 'subscription');
  protected readonly isAdminView = computed(() => this.adminView() === 'admin');
  protected readonly hasActiveSubscription = computed(() => !!this.subscriptionStatus());
  protected readonly hasFreeRequests = computed(() => !this.hasActiveSubscription() && this.isFreeTrialEligible() && this.freeRequestsRemaining() > 0);
  protected readonly isGenerationLocked = computed(() => !this.hasActiveSubscription() && !this.hasFreeRequests());
  protected readonly canGenerateAudio = computed(() => this.isTtsView() && (this.hasActiveSubscription() || this.hasFreeRequests()));
  protected readonly availablePaymentMethods = computed<PaymentMethod[]>(() => ['lemon_squeezy']);

  ngOnInit(): void {
    this.applyDarkTheme();
    this.applyBrowserLanguagePreference();
    this.loadSubscriptionOptions();
    this.restoreSession();
    this.handleLemonReturnFromUrl();
    this.fetchGoogleClientId();
  }

  ngOnDestroy(): void {
    this.stopSubscriptionActivationPolling();
    this.clearAudio();
  }

  ngAfterViewInit(): void {
    this.initializeGoogleIdentity();
  }

  protected get textLength(): number {
    return this.form.get('text')?.value?.length ?? 0;
  }

  protected get selectedVoiceName(): string {
    const voiceId = this.form.get('voice')?.value;
    return this.availableVoices().find(v => v.id === voiceId)?.name ?? voiceId ?? 'Unknown';
  }

  protected get selectedRateLabel(): string {
    const rate = this.form.get('rate')?.value;
    const selectedRate = this.rates.find(r => r.value === rate);
    return this.t(selectedRate?.labelKey ?? 'rateNormal');
  }

  protected onLanguageChange(): void {
    const code = this.form.get('language')?.value;
    const lang = LANGUAGES.find(l => l.code === code) ?? LANGUAGES[0];
    this.selectedLanguage.set(lang);
    this.form.patchValue({ voice: lang.voices[0].id });
  }

  protected onUiLocaleChange(locale: string): void {
    if (!this.isSupportedUiLocale(locale)) {
      return;
    }

    this.setUiLocale(locale);
  }

  protected onBillingMarketChange(market: string): void {
    if (!this.isBillingMarket(market)) {
      return;
    }

    this.selectedBillingMarket.set(market);
    const methods = this.availablePaymentMethods();
    if (!methods.includes(this.selectedPaymentMethod())) {
      this.selectedPaymentMethod.set(methods[0]);
    }
  }

  protected onPaymentMethodChange(method: string): void {
    if (!this.isPaymentMethod(method)) {
      return;
    }

    if (this.availablePaymentMethods().includes(method)) {
      this.selectedPaymentMethod.set(method);
    }
  }

  protected startSubscriptionRegistration(): void {
    this.selectedPlan.set(null);
    this.switchView('subscription');
  }

  protected selectSubscriptionPlan(plan: SubscriptionPlanOption): void {
    this.selectedPlan.set(plan);
  }

  private applyBrowserLanguagePreference(): void {
    this.applyUiLocaleFromBrowser();
    const preferredLanguage = this.resolvePreferredLanguage();
    this.selectedLanguage.set(preferredLanguage);
    this.form.patchValue({
      language: preferredLanguage.code,
      voice: preferredLanguage.voices[0].id
    });
  }

  protected onSubmit(): void {
    this.errorMessage.set('');
    this.clearAudio();
    if (!this.isAuthenticated()) {
      this.errorMessage.set(this.t('errSignInRequired'));
      return;
    }

    if (!this.hasActiveSubscription() && !this.hasFreeRequests()) {
      this.errorMessage.set(this.isFreeTrialEligible() ? this.t('freeRequestsDepleted') : this.t('errSubscriptionRequired'));
      return;
    }

    if (this.form.invalid) {
      this.errorMessage.set(this.t('errInvalidForm'));
      return;
    }

    const { text, voice, rate } = this.form.getRawValue();
    this.loading.set(true);

    this.http.post(`${this.apiBase()}/api/tts`, { text, voice, rate }, {
      headers: this.authorizationHeaders(),
      responseType: 'blob'
    }).subscribe({
      next: (blob) => {
        this.audioBlob = blob;
        this.audioUrl.set(URL.createObjectURL(blob));
        this.loading.set(false);
        this.loadHistory();
        if (this.adminSummary()) {
          this.loadAdminOverview(true);
        }
      },
      error: async (err) => {
        this.loading.set(false);
        if (err.error instanceof Blob) {
          try {
            const errText = await err.error.text();
            const json = JSON.parse(errText);
            this.errorMessage.set(json.message || json.detail || this.t('errGenerateFailed'));
          } catch {
            this.errorMessage.set(this.t('errGenerateFailed'));
          }
        } else {
          this.errorMessage.set(err?.error?.message ?? this.t('errGenerateFailed'));
        }
      }
    });
  }

  protected downloadAudio(): void {
    if (!this.audioBlob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(this.audioBlob);
    a.download = 'speech.mp3';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  protected signOut(): void {
    window.google?.accounts.id.disableAutoSelect();
    this.clearAuthSession();
    this.historyItems.set([]);
    this.canAccessAdmin.set(false);
    this.adminView.set('tts');
    this.adminSummary.set(null);
    this.adminUsers.set([]);
    this.adminUsage.set([]);
    this.adminError.set('');
    this.subscriptionStatus.set(null);
    this.subscriptionError.set('');
    this.subscriptionNotice.set('');
    this.subscriptionNoticeType.set('info');
    this.freeRequestsLimit.set(5);
    this.freeRequestsRemaining.set(0);
    this.isFreeTrialEligible.set(false);
    this.checkoutLoading.set(false);
    this.selectedBillingMarket.set('vn');
    this.selectedPaymentMethod.set('lemon_squeezy');
    this.clearAudio();
    this.errorMessage.set('');
    queueMicrotask(() => this.initializeGoogleIdentity());
  }

  protected checkoutSubscription(): void {
    if (!this.isAuthenticated()) {
      this.subscriptionError.set(this.t('errSignInRequired'));
      return;
    }

    if (this.isTokenExpired(this.authToken())) {
      this.clearAuthSession();
      this.subscriptionError.set(this.t('errSignInRequired'));
      return;
    }

    const plan = this.selectedPlan();
    if (!plan) {
      this.subscriptionError.set(this.t('subscriptionSelectPlanFirst'));
      return;
    }

    this.subscriptionError.set('');
    this.subscriptionNotice.set('');
    this.subscriptionNoticeType.set('info');
    this.stopSubscriptionActivationPolling();
    this.checkoutLoading.set(true);
    this.http.post<SubscriptionCheckoutResponse>(`${this.apiBase()}/api/subscription/checkout`, {
      planId: plan.id,
      paymentMethod: this.selectedPaymentMethod(),
      market: this.selectedBillingMarket()
    }, {
      headers: this.authorizationHeaders()
    }).subscribe({
      next: (response) => {
        if (response.redirectUrl) {
          globalThis.location.href = response.redirectUrl;
          return;
        }

        if (response.subscription) {
          this.subscriptionStatus.set(response.subscription);
          this.adminView.set('tts');
          this.errorMessage.set('');
        } else {
          this.subscriptionError.set(this.t('errSubscriptionCheckoutFailed'));
        }
        this.checkoutLoading.set(false);
      },
      error: (error) => {
        this.checkoutLoading.set(false);
        if (error?.status === 401) {
          this.clearAuthSession();
          this.subscriptionError.set(this.t('errSignInRequired'));
          return;
        }
        this.subscriptionError.set(this.t('errSubscriptionCheckoutFailed'));
      }
    });
  }

  protected switchView(view: 'tts' | 'subscription' | 'admin'): void {
    if (view === 'admin' && !this.canAccessAdmin()) {
      this.adminView.set('tts');
      return;
    }

    this.adminView.set(view);
    if (view === 'admin') {
      this.loadAdminOverview();
      return;
    }

    if (view === 'subscription') {
      this.loadSubscriptionStatus();
    }

    this.adminError.set('');
  }

  protected refreshAdminOverview(): void {
    this.loadAdminOverview(true);
  }

  protected playHistory(item: HistoryItem): void {
    if (!this.isAuthenticated()) {
      return;
    }

    this.errorMessage.set('');
    this.loading.set(true);
    this.clearAudio();

    this.http.get(`${this.apiBase()}/api/history/${item.id}/audio`, {
      headers: this.authorizationHeaders(),
      responseType: 'blob'
    }).subscribe({
      next: (blob) => {
        this.audioBlob = blob;
        this.audioUrl.set(URL.createObjectURL(blob));
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.errorMessage.set(this.t('errLoadHistoryAudioFailed'));
      }
    });
  }

  protected useHistoryText(item: HistoryItem): void {
    this.form.patchValue({
      text: item.text,
      voice: item.voice,
      rate: item.rate
    });
    const languageCode = item.voice.slice(0, 5);
    const language = this.languages.find(lang => lang.code === languageCode);
    if (language) {
      this.form.patchValue({ language: language.code });
      this.selectedLanguage.set(language);
    }
  }

  protected deleteHistory(item: HistoryItem): void {
    if (!this.isAuthenticated()) {
      return;
    }

    this.http.delete(`${this.apiBase()}/api/history/${item.id}`, {
      headers: this.authorizationHeaders()
    }).subscribe({
      next: () => {
        this.historyItems.update(items => items.filter(x => x.id !== item.id));
      },
      error: () => {
        this.errorMessage.set(this.t('errDeleteHistoryFailed'));
      }
    });
  }

  protected clearHistory(): void {
    if (!this.isAuthenticated()) {
      return;
    }

    this.http.delete(`${this.apiBase()}/api/history`, {
      headers: this.authorizationHeaders()
    }).subscribe({
      next: () => {
        this.historyItems.set([]);
      },
      error: () => {
        this.errorMessage.set(this.t('errClearHistoryFailed'));
      }
    });
  }

  private restoreSession(): void {
    const token = localStorage.getItem(this.tokenStorageKey);
    const userRaw = localStorage.getItem(this.userStorageKey);

    if (!token || !userRaw) {
      return;
    }

    try {
      const user = JSON.parse(userRaw) as AuthUser;
      if (this.isTokenExpired(token)) {
        this.clearAuthSession();
        return;
      }
      this.authToken.set(token);
      this.currentUser.set(user);
      this.loadHistory();
      this.loadSubscriptionStatus();
      this.loadAdminAccess();
    } catch {
      this.clearAuthSession();
    }
  }

  private fetchGoogleClientId(): void {
    this.authLoading.set(true);
    this.authError.set('');
    this.http.get<GoogleAuthConfigResponse>(`${this.apiBase()}/api/auth/google-client-id`).subscribe({
      next: async (response) => {
        if (!response.clientId) {
          this.tryFallbackGoogleClientId(this.t('errGoogleNotConfigured'));
          return;
        }
        this.googleClientId.set(response.clientId);
        try {
          await this.loadGoogleScript();
          this.initializeGoogleIdentity();
        } catch {
          this.authError.set(this.t('errGoogleLoadFailed'));
        } finally {
          this.authLoading.set(false);
        }
      },
      error: () => {
        if (this.apiBase() !== this.localApiBase) {
          this.apiBase.set(this.localApiBase);
          this.fetchGoogleClientId();
          return;
        }

        this.tryFallbackGoogleClientId(this.t('errAuthSettingsFailed'));
      }
    });
  }

  private async loadGoogleScript(): Promise<void> {
    if (window.google?.accounts?.id) {
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-google-identity="true"]');
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error('Google script load failed')), { once: true });
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.dataset['googleIdentity'] = 'true';
      script.addEventListener('load', () => resolve(), { once: true });
      script.addEventListener('error', () => reject(new Error('Google script load failed')), { once: true });
      document.head.appendChild(script);
    });
  }

  private initializeGoogleIdentity(): void {
    if (!window.google?.accounts?.id || !this.googleClientId()) {
      return;
    }

    window.google.accounts.id.initialize({
      client_id: this.googleClientId(),
      callback: (response) => this.onGoogleCredential(response),
      auto_select: false
    });

    queueMicrotask(() => {
      const container = this.googleButtonContainer?.nativeElement;
      if (!container) {
        return;
      }
      container.innerHTML = '';
      window.google?.accounts.id.renderButton(container, {
        theme: 'filled_black',
        size: 'large',
        shape: 'pill',
        text: 'signin_with',
        width: 280
      });
    });
  }

  private onGoogleCredential(response: GoogleCredentialResponse): void {
    const token = response.credential;
    const payload = this.parseJwtPayload(token);
    if (!payload?.sub) {
      this.authError.set(this.t('errGoogleInvalidResponse'));
      return;
    }

    const user: AuthUser = {
      id: payload.sub,
      email: payload.email ?? '',
      name: payload.name ?? 'Google User',
      picture: payload.picture ?? ''
    };

    this.authToken.set(token);
    this.currentUser.set(user);
    localStorage.setItem(this.tokenStorageKey, token);
    localStorage.setItem(this.userStorageKey, JSON.stringify(user));
    this.authError.set('');
    this.loadHistory();
    this.loadSubscriptionStatus();
    this.loadAdminAccess();
  }

  private parseJwtPayload(token: string): JwtPayload | null {
    try {
      const parts = token.split('.');
      if (parts.length < 2) {
        return null;
      }
      const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const normalized = payload.padEnd(Math.ceil(payload.length / 4) * 4, '=');
      const decoded = atob(normalized);
      return JSON.parse(decoded) as JwtPayload;
    } catch {
      return null;
    }
  }

  private isTokenExpired(token: string): boolean {
    const payload = this.parseJwtPayload(token);
    if (!payload?.exp) {
      return false;
    }

    const now = Math.floor(Date.now() / 1000);
    return payload.exp <= now;
  }

  private clearAuthSession(): void {
    localStorage.removeItem(this.tokenStorageKey);
    localStorage.removeItem(this.userStorageKey);
    this.authToken.set('');
    this.currentUser.set(null);
  }

  private authorizationHeaders(): Record<string, string> {
    const token = this.authToken();
    return { Authorization: `Bearer ${token}` };
  }

  private loadHistory(): void {
    if (!this.isAuthenticated()) {
      this.historyItems.set([]);
      return;
    }

    this.historyLoading.set(true);
    this.http.get<HistoryItem[]>(`${this.apiBase()}/api/history`, {
      headers: this.authorizationHeaders()
    }).subscribe({
      next: (items) => {
        this.historyItems.set(items);
        this.historyLoading.set(false);
      },
      error: () => {
        this.historyLoading.set(false);
        this.historyItems.set([]);
      }
    });
  }

  private loadSubscriptionOptions(): void {
    this.subscriptionLoading.set(true);
    this.subscriptionError.set('');
    this.http.get<SubscriptionOptionsResponse>(`${this.apiBase()}/api/subscription/options`).subscribe({
      next: (response) => {
        if (response.plans?.length) {
          this.subscriptionPlans.set(response.plans);
        } else {
          this.subscriptionPlans.set(DEFAULT_SUBSCRIPTION_PLANS);
        }
        this.subscriptionLoading.set(false);
      },
      error: () => {
        this.subscriptionPlans.set(DEFAULT_SUBSCRIPTION_PLANS);
        this.subscriptionLoading.set(false);
        this.subscriptionError.set('');
      }
    });
  }

  private loadSubscriptionStatus(): void {
    this.fetchSubscriptionStatus();
  }

  private fetchSubscriptionStatus(onResolved?: (subscription: SubscriptionSummary | null) => void): void {
    if (!this.isAuthenticated()) {
      this.subscriptionStatus.set(null);
      this.freeRequestsLimit.set(5);
      this.freeRequestsRemaining.set(0);
      this.isFreeTrialEligible.set(false);
      onResolved?.(null);
      return;
    }

    this.http.get<SubscriptionStatusResponse>(`${this.apiBase()}/api/subscription/status`, {
      headers: this.authorizationHeaders()
    }).subscribe({
      next: (response) => {
        const subscription = response.hasActiveSubscription ? response.subscription : null;
        this.subscriptionStatus.set(subscription);
        this.freeRequestsLimit.set(response.freeRequestsLimit ?? 5);
        this.freeRequestsRemaining.set(response.freeRequestsRemaining ?? 0);
        this.isFreeTrialEligible.set(response.isFreeTrialEligible ?? false);
        onResolved?.(subscription);
      },
      error: () => {
        this.subscriptionStatus.set(null);
        this.freeRequestsLimit.set(5);
        this.freeRequestsRemaining.set(0);
        this.isFreeTrialEligible.set(false);
        onResolved?.(null);
      }
    });
  }

  private handleLemonReturnFromUrl(): void {
    const params = new URLSearchParams(globalThis.location.search);
    let hasReturnSignal = false;

    for (const key of params.keys()) {
      const normalized = key.toLowerCase();
      if (
        normalized.startsWith('checkout[') ||
        normalized.includes('order') ||
        normalized.includes('checkout') ||
        normalized.includes('lemonsqueezy')
      ) {
        hasReturnSignal = true;
        break;
      }
    }

    if (!hasReturnSignal) {
      return;
    }

    const cleanUrl = `${globalThis.location.origin}${globalThis.location.pathname}`;
    globalThis.history.replaceState({}, '', cleanUrl);

    this.adminView.set('subscription');
    this.selectedPlan.set(null);
    this.subscriptionError.set('');
    this.subscriptionNoticeType.set('info');
    this.subscriptionNotice.set(this.t('paymentVerificationPending'));
    this.startSubscriptionActivationPolling();
  }

  private startSubscriptionActivationPolling(): void {
    this.stopSubscriptionActivationPolling();
    this.subscriptionActivationAttempts = 0;
    const maxAttempts = 18;
    const intervalMs = 2000;

    this.fetchSubscriptionStatus((subscription) => {
      if (subscription) {
        this.subscriptionNoticeType.set('success');
        this.subscriptionNotice.set(this.t('paymentVerificationSuccess'));
        return;
      }

      this.subscriptionActivationPollId = globalThis.setInterval(() => {
        this.subscriptionActivationAttempts += 1;
        this.fetchSubscriptionStatus((current) => {
          if (current) {
            this.stopSubscriptionActivationPolling();
            this.subscriptionNoticeType.set('success');
            this.subscriptionNotice.set(this.t('paymentVerificationSuccess'));
            return;
          }

          if (this.subscriptionActivationAttempts >= maxAttempts) {
            this.stopSubscriptionActivationPolling();
            this.subscriptionNoticeType.set('info');
            this.subscriptionNotice.set(this.t('paymentVerificationDelayed'));
          }
        });
      }, intervalMs);
    });
  }

  private stopSubscriptionActivationPolling(): void {
    if (this.subscriptionActivationPollId !== null) {
      globalThis.clearInterval(this.subscriptionActivationPollId);
      this.subscriptionActivationPollId = null;
    }
  }

  private loadAdminOverview(force = false): void {
    if (!this.isAuthenticated() || !this.canAccessAdmin()) {
      this.adminSummary.set(null);
      this.adminUsers.set([]);
      this.adminUsage.set([]);
      return;
    }

    if (!force && this.adminSummary()) {
      return;
    }

    this.adminLoading.set(true);
    this.adminError.set('');
    this.http.get<AdminOverviewResponse>(`${this.apiBase()}/api/admin/overview`, {
      headers: this.authorizationHeaders()
    }).subscribe({
      next: (response) => {
        this.adminSummary.set(response.summary);
        this.adminUsers.set(response.users);
        this.adminUsage.set(response.recentUsage);
        this.adminLoading.set(false);
      },
      error: (error) => {
        this.adminLoading.set(false);
        if (error?.status === 403) {
          this.canAccessAdmin.set(false);
          this.adminView.set('tts');
          this.adminSummary.set(null);
          this.adminUsers.set([]);
          this.adminUsage.set([]);
          this.adminError.set(this.t('errAdminAccessDenied'));
          return;
        }

        this.adminError.set(this.t('errAdminLoadFailed'));
      }
    });
  }

  private loadAdminAccess(): void {
    if (!this.isAuthenticated()) {
      this.canAccessAdmin.set(false);
      return;
    }

    this.http.get<AdminAccessResponse>(`${this.apiBase()}/api/admin/access`, {
      headers: this.authorizationHeaders()
    }).subscribe({
      next: (response) => {
        const isAdmin = !!response?.isAdmin;
        this.canAccessAdmin.set(isAdmin);
        if (!isAdmin) {
          this.adminView.set('tts');
          this.adminSummary.set(null);
          this.adminUsers.set([]);
          this.adminUsage.set([]);
          this.adminError.set('');
        }
      },
      error: (error) => {
        if (error?.status === 404) {
          this.http.get<AdminOverviewResponse>(`${this.apiBase()}/api/admin/overview`, {
            headers: this.authorizationHeaders()
          }).subscribe({
            next: () => {
              this.canAccessAdmin.set(true);
            },
            error: () => {
              this.canAccessAdmin.set(false);
              this.adminView.set('tts');
              this.adminSummary.set(null);
              this.adminUsers.set([]);
              this.adminUsage.set([]);
              this.adminError.set('');
            }
          });
          return;
        }

        this.canAccessAdmin.set(false);
        this.adminView.set('tts');
        this.adminSummary.set(null);
        this.adminUsers.set([]);
        this.adminUsage.set([]);
        this.adminError.set('');
      }
    });
  }

  private clearAudio(): void {
    const url = this.audioUrl();
    if (url) {
      URL.revokeObjectURL(url);
    }
    this.audioUrl.set('');
    this.audioBlob = null;
  }

  private resolveInitialApiBase(): string {
    const hostname = globalThis.location.hostname;
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') {
      return this.localApiBase;
    }

    return this.cloudApiBase;
  }

  private applyDarkTheme(): void {
    const root = document.documentElement;
    root.dataset['theme'] = 'dark';
    root.style.colorScheme = 'dark';
  }

  private resolvePreferredLanguage(): Language {
    const supportedByCode = new Map(LANGUAGES.map(language => [language.code.toLowerCase(), language]));
    const englishLanguage = LANGUAGES.find(language => language.code.startsWith('en-')) ?? LANGUAGES[0];
    const browserLanguages = this.resolveBrowserLanguages();

    for (const locale of browserLanguages) {
      const normalizedLocale = locale.toLowerCase();
      const exactLanguage = supportedByCode.get(normalizedLocale);
      if (exactLanguage) {
        return exactLanguage;
      }

      const localePrefix = normalizedLocale.split('-')[0];
      const matchingLanguage = LANGUAGES.find(language => language.code.toLowerCase().startsWith(`${localePrefix}-`));
      if (matchingLanguage) {
        return matchingLanguage;
      }
    }

    return englishLanguage;
  }

  private resolveBrowserLanguages(): string[] {
    if (!globalThis.navigator) {
      return [];
    }

    const locales = globalThis.navigator.languages?.length
      ? globalThis.navigator.languages
      : [globalThis.navigator.language];

    return locales.filter((value): value is string => typeof value === 'string' && value.length > 0);
  }

  private applyUiLocaleFromBrowser(): void {
    const browserLanguages = this.resolveBrowserLanguages();
    const supportedLocales = Object.keys(UI_TRANSLATIONS) as UiLocale[];

    for (const locale of browserLanguages) {
      const normalized = locale.toLowerCase();
      const exact = supportedLocales.find(item => item.toLowerCase() === normalized);
      if (exact) {
        this.setUiLocale(exact);
        return;
      }

      const prefix = normalized.split('-')[0];
      const prefixLocale = supportedLocales.find(item => item.toLowerCase().startsWith(prefix));
      if (prefixLocale) {
        this.setUiLocale(prefixLocale);
        return;
      }
    }

    this.setUiLocale('en');
  }

  protected t(key: string): string {
    const active = UI_TRANSLATIONS[this.uiLocale()] as Record<string, string>;
    const fallback = UI_TRANSLATIONS.en as Record<string, string>;
    return active[key] ?? fallback[key] ?? key;
  }

  private tryFallbackGoogleClientId(errorMessage: string): void {
    if (!this.googleClientId() && this.fallbackGoogleClientId) {
      this.googleClientId.set(this.fallbackGoogleClientId);
      this.authError.set('');
      this.loadGoogleScript()
        .then(() => this.initializeGoogleIdentity())
        .catch(() => this.authError.set(this.t('errGoogleLoadFailed')));
    } else {
      this.authError.set(errorMessage);
    }

    this.authLoading.set(false);
  }

  private setUiLocale(locale: UiLocale): void {
    this.uiLocale.set(locale);
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }

  private isSupportedUiLocale(locale: string): locale is UiLocale {
    return this.uiLocales.some(item => item.code === locale);
  }

  private isBillingMarket(market: string): market is BillingMarket {
    return market === 'vn' || market === 'international';
  }

  private isPaymentMethod(method: string): method is PaymentMethod {
    return method === 'lemon_squeezy';
  }

  protected planLabel(planId: string): string {
    if (planId === 'day_1') {
      return this.t('planDay1');
    }
    if (planId === 'day_7') {
      return this.t('planDay7');
    }
    return this.t('planMonth1');
  }

  protected freeRequestsRemainingText(): string {
    return `${this.t('freeRequestsRemainingLabel')}: ${this.freeRequestsRemaining()} / ${this.freeRequestsLimit()}`;
  }
}
