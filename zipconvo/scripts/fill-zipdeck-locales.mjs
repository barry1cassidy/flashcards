import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = 'C:/flashcards/frontend/src/i18n/locales'
const englishStudio = {
  filterPracticing: 'To practice',
  statusPracticing: 'Still practicing',
  ratePracticingHint: 'You still want to practice this scene.',
}

const copy = {
  de: {
    blogNav: 'Blog',
    analyticsHeading: 'Produktanalyse',
    analyticsBody:
      'Wir nutzen PostHog, um zu verstehen, wie Zipdeck verwendet wird. Dazu gehören Registrierung, Anmeldung, erstellte Stapel, kopierte Beispielstapel und Versuche, Pro-Funktionen zu öffnen. Nach der Anmeldung sind Ereignisse mit deiner Konto-ID verknüpft. Sie enthalten auch die Plattform (Web, Android oder iOS) und Angaben wie die Sprachen der Stapel. Wir senden nicht deinen Namen, deine E-Mail oder Kartentext. PostHog speichert diese Ereignisse in den Vereinigten Staaten.',
    shareFrom: 'und die optionale AI-Stapelerzeugung.',
    shareTo: 'die optionale AI-Stapelerzeugung und PostHog für die Produktanalyse.',
    filterPracticing: 'Zum Üben',
    statusPracticing: 'Noch am Üben',
    ratePracticingHint: 'Sie möchten diese Szene noch üben.',
    home: 'Start',
  },
  es: {
    blogNav: 'Blog',
    analyticsHeading: 'Analítica del producto',
    analyticsBody:
      'Usamos PostHog para entender cómo se usa Zipdeck. Eso incluye el registro, el inicio de sesión, los mazos creados, los mazos de ejemplo copiados y los intentos de abrir funciones Pro. Cuando inicias sesión, los eventos se vinculan al id de tu cuenta. También incluyen la plataforma (web, Android o iOS) y datos como los idiomas de los mazos. No enviamos tu nombre, tu correo ni el texto de las tarjetas. PostHog guarda estos eventos en Estados Unidos.',
    shareFrom: 'y la generación opcional de mazos con IA.',
    shareTo: 'la generación opcional de mazos con IA y PostHog para la analítica del producto.',
    filterPracticing: 'Por practicar',
    statusPracticing: 'Aún practicando',
    ratePracticingHint: 'Todavía quieres practicar esta escena.',
    home: 'Inicio',
  },
  fr: {
    blogNav: 'Blog',
    analyticsHeading: 'Analyse du produit',
    analyticsBody:
      'Nous utilisons PostHog pour comprendre comment Zipdeck est utilisé. Cela comprend l’inscription, la connexion, les paquets créés, les paquets d’exemple copiés et les tentatives d’ouvrir des fonctions Pro. Après la connexion, les événements sont liés à l’identifiant de votre compte. Ils indiquent aussi la plateforme (web, Android ou iOS) et des détails comme les langues des paquets. Nous n’envoyons pas votre nom, votre e-mail ni le texte des cartes. PostHog conserve ces événements aux États-Unis.',
    shareFrom: 'et la génération de paquets par AI facultative.',
    shareTo: 'la génération de paquets par AI facultative, et PostHog pour l’analyse du produit.',
    filterPracticing: 'À pratiquer',
    statusPracticing: 'Encore en pratique',
    ratePracticingHint: 'Vous voulez encore pratiquer cette scène.',
    home: 'Accueil',
  },
  it: {
    blogNav: 'Blog',
    analyticsHeading: 'Analisi del prodotto',
    analyticsBody:
      'Usiamo PostHog per capire come viene usato Zipdeck. Questo include la registrazione, l’accesso, i mazzi creati, i mazzi di esempio copiati e i tentativi di aprire le funzioni Pro. Dopo l’accesso, gli eventi sono collegati all’id del tuo account. Includono anche la piattaforma (web, Android o iOS) e dettagli come le lingue dei mazzi. Non inviamo il tuo nome, la tua email né il testo delle carte. PostHog conserva questi eventi negli Stati Uniti.',
    shareFrom: 'e la generazione facoltativa di mazzi con AI.',
    shareTo: 'la generazione facoltativa di mazzi con AI e PostHog per l’analisi del prodotto.',
    filterPracticing: 'Da praticare',
    statusPracticing: 'Ancora in pratica',
    ratePracticingHint: 'Vuoi ancora praticare questa scena.',
    home: 'Inizio',
  },
  nl: {
    blogNav: 'Blog',
    analyticsHeading: 'Productanalyse',
    analyticsBody:
      'We gebruiken PostHog om te begrijpen hoe Zipdeck wordt gebruikt. Dat omvat registratie, aanmelden, gemaakte stapels, gekopieerde voorbeeldstapels en pogingen om Pro-functies te openen. Nadat je bent aangemeld, zijn gebeurtenissen gekoppeld aan je account-id. Ze bevatten ook het platform (web, Android of iOS) en details zoals de talen van stapels. We sturen je naam, e-mailadres of kaarttekst niet mee. PostHog bewaart deze gebeurtenissen in de Verenigde Staten.',
    shareFrom: 'en optioneel stapels genereren met AI.',
    shareTo: 'optioneel stapels genereren met AI, en PostHog voor productanalyse.',
    filterPracticing: 'Nog oefenen',
    statusPracticing: 'Nog aan het oefenen',
    ratePracticingHint: 'Je wilt deze scène nog oefenen.',
    home: 'Start',
  },
  pt: {
    blogNav: 'Blog',
    analyticsHeading: 'Análise do produto',
    analyticsBody:
      'Usamos o PostHog para entender como o Zipdeck é usado. Isso inclui cadastro, entrada, baralhos criados, baralhos de exemplo copiados e tentativas de abrir recursos Pro. Depois que você entra, os eventos ficam ligados ao id da sua conta. Eles também incluem a plataforma (web, Android ou iOS) e detalhes como os idiomas dos baralhos. Não enviamos seu nome, seu e-mail nem o texto dos cartões. O PostHog armazena esses eventos nos Estados Unidos.',
    shareFrom: 'e a geração opcional de baralhos com AI.',
    shareTo: 'a geração opcional de baralhos com AI e o PostHog para a análise do produto.',
    filterPracticing: 'Para praticar',
    statusPracticing: 'Ainda praticando',
    ratePracticingHint: 'Você ainda quer praticar esta cena.',
    home: 'Início',
  },
  pl: {
    blogNav: 'Blog',
    analyticsHeading: 'Analityka produktu',
    analyticsBody:
      'Używamy PostHog, aby rozumieć, jak używany jest Zipdeck. Obejmuje to rejestrację, logowanie, utworzone talie, skopiowane talie przykładowe i próby otwarcia funkcji Pro. Po zalogowaniu zdarzenia są powiązane z identyfikatorem Twojego konta. Zawierają też platformę (web, Android lub iOS) i szczegóły, takie jak języki talii. Nie wysyłamy Twojego imienia, e-maila ani tekstu kart. PostHog przechowuje te zdarzenia w Stanach Zjednoczonych.',
    shareFrom: 'i opcjonalnego generowania talii z AI.',
    shareTo: 'opcjonalnego generowania talii z AI oraz PostHog do analityki produktu.',
    filterPracticing: 'Do ćwiczenia',
    statusPracticing: 'Nadal ćwiczę',
    ratePracticingHint: 'Nadal chcesz ćwiczyć tę scenę.',
    home: 'Start',
  },
  ru: {
    blogNav: 'Блог',
    analyticsHeading: 'Аналитика продукта',
    analyticsBody:
      'Мы используем PostHog, чтобы понимать, как пользуются Zipdeck. Сюда входят регистрация, вход, созданные колоды, скопированные примеры колод и попытки открыть функции Pro. После входа события связаны с идентификатором вашего аккаунта. Они также включают платформу (веб, Android или iOS) и сведения, например языки колод. Мы не отправляем ваше имя, эл. почту и текст карточек. PostHog хранит эти события в Соединённых Штатах.',
    shareFrom: 'и необязательного создания колод с AI.',
    shareTo: 'необязательного создания колод с AI и PostHog для аналитики продукта.',
    ...englishStudio,
    home: 'Главная',
  },
  uk: {
    blogNav: 'Блог',
    analyticsHeading: 'Аналітика продукту',
    analyticsBody:
      'Ми використовуємо PostHog, щоб розуміти, як користуються Zipdeck. Сюди входять реєстрація, вхід, створені колоди, скопійовані приклади колод і спроби відкрити функції Pro. Після входу події пов’язані з ідентифікатором вашого облікового запису. Вони також містять платформу (веб, Android або iOS) і відомості, наприклад мови колод. Ми не надсилаємо ваше ім’я, ел. пошту та текст карток. PostHog зберігає ці події у Сполучених Штатах.',
    shareFrom: 'і необов’язкового створення колод з AI.',
    shareTo: 'необов’язкового створення колод з AI і PostHog для аналітики продукту.',
    ...englishStudio,
    home: 'Головна',
  },
  zh: {
    blogNav: '博客',
    analyticsHeading: '产品分析',
    analyticsBody:
      '我们使用 PostHog 了解 Zipdeck 的使用情况。这包括注册、登录、创建的卡组、复制的示例卡组，以及尝试打开 Pro 功能。登录后，事件会关联到你的账户 id。事件还包括平台（网页、Android 或 iOS）以及卡组语言等细节。我们不会发送你的姓名、电子邮件或卡片文字。PostHog 将这些事件存储在美国。',
    shareFrom: 'Google 用于可选的 Google 登录和可选的 AI 卡组生成。',
    shareTo: 'Google 用于可选的 Google 登录和可选的 AI 卡组生成，PostHog 用于产品分析。',
    ...englishStudio,
    home: '首页',
  },
  ja: {
    blogNav: 'ブログ',
    analyticsHeading: 'プロダクト分析',
    analyticsBody:
      'Zipdeck の使われ方を把握するために PostHog を使います。対象には、登録、サインイン、作成したデッキ、コピーしたサンプルデッキ、Pro 機能を開こうとした操作が含まれます。サインイン後のイベントはアカウント id に紐づきます。プラットフォーム（ウェブ、Android、iOS）やデッキの言語などの詳細も含みます。名前、メール、カードの本文は送りません。PostHog はこれらのイベントを米国に保存します。',
    shareFrom: '任意の Google サインインと任意の AI デッキ生成は Google です。',
    shareTo: '任意の Google サインインと任意の AI デッキ生成は Google、プロダクト分析は PostHog です。',
    ...englishStudio,
    home: 'ホーム',
  },
  ko: {
    blogNav: '블로그',
    analyticsHeading: '제품 분석',
    analyticsBody:
      'Zipdeck가 어떻게 쓰이는지 파악하려고 PostHog를 사용합니다. 여기에는 가입, 로그인, 만든 덱, 복사한 샘플 덱, Pro 기능을 열려는 시도가 포함됩니다. 로그인한 뒤의 이벤트는 계정 id에 연결됩니다. 플랫폼(웹, Android, iOS)과 덱 언어 같은 세부 정보도 포함됩니다. 이름, 이메일, 카드 본문은 보내지 않습니다. PostHog는 이 이벤트를 미국에 저장합니다.',
    shareFrom: '선택적 Google 로그인과 선택적 AI 덱 생성은 Google입니다.',
    shareTo: '선택적 Google 로그인과 선택적 AI 덱 생성은 Google, 제품 분석은 PostHog입니다.',
    ...englishStudio,
    home: '홈',
  },
  ar: {
    blogNav: 'المدونة',
    analyticsHeading: 'تحليلات المنتج',
    analyticsBody:
      'نستخدم PostHog لفهم كيفية استخدام Zipdeck. يشمل ذلك إنشاء الحساب وتسجيل الدخول والرزم التي تُنشأ ونسخ الرزم التجريبية ومحاولات فتح ميزات Pro. بعد تسجيل الدخول تُربَط الأحداث بمعرّف حسابك. وتشمل أيضاً المنصة (الويب أو Android أو iOS) وتفاصيل مثل لغات الرزم. لا نرسل اسمك ولا بريدك ولا نص البطاقات. يخزّن PostHog هذه الأحداث في الولايات المتحدة.',
    shareFrom: 'ولإنشاء الرزم الاختياري باستخدام AI.',
    shareTo: 'ولإنشاء الرزم الاختياري باستخدام AI، وPostHog لتحليلات المنتج.',
    ...englishStudio,
    home: 'الرئيسية',
  },
  hi: {
    blogNav: 'ब्लॉग',
    analyticsHeading: 'उत्पाद विश्लेषण',
    analyticsBody:
      'Zipdeck का उपयोग कैसे होता है, यह समझने के लिए हम PostHog का उपयोग करते हैं। इसमें साइन-अप, साइन-इन, बनाए गए डेक, कॉपी किए गए नमूना डेक और Pro सुविधाएँ खोलने की कोशिशें शामिल हैं। साइन-इन के बाद इवेंट आपके खाता id से जुड़े होते हैं। इनमें प्लैटफ़ॉर्म (वेब, Android या iOS) और डेक की भाषाएँ जैसी जानकारी भी होती है। हम आपका नाम, ईमेल या कार्ड का पाठ नहीं भेजते। PostHog इन इवेंट को संयुक्त राज्य अमेरिका में रखता है।',
    shareFrom: 'तथा वैकल्पिक AI डेक निर्माण के लिए Google।',
    shareTo: 'वैकल्पिक AI डेक निर्माण के लिए Google, और उत्पाद विश्लेषण के लिए PostHog।',
    ...englishStudio,
    home: 'होम',
  },
  bn: {
    blogNav: 'ব্লগ',
    analyticsHeading: 'পণ্য বিশ্লেষণ',
    analyticsBody:
      'Zipdeck কীভাবে ব্যবহৃত হয় তা বুঝতে আমরা PostHog ব্যবহার করি। এর মধ্যে সাইন-আপ, সাইন-ইন, তৈরি ডেক, কপি করা নমুনা ডেক এবং Pro ফিচার খোলার চেষ্টা অন্তর্ভুক্ত। সাইন-ইন করার পর ইভেন্ট আপনার অ্যাকাউন্ট id-র সঙ্গে যুক্ত হয়। এতে প্ল্যাটফর্ম (ওয়েব, Android বা iOS) এবং ডেকের ভাষার মতো বিবরণও থাকে। আমরা আপনার নাম, ইমেল বা কার্ডের লেখা পাঠাই না। PostHog এই ইভেন্ট যুক্তরাষ্ট্রে রাখে।',
    shareFrom: 'ও ঐচ্ছিক AI ডেক তৈরির জন্য Google।',
    shareTo: 'ঐচ্ছিক AI ডেক তৈরির জন্য Google, এবং পণ্য বিশ্লেষণের জন্য PostHog।',
    ...englishStudio,
    home: 'হোম',
  },
  th: {
    blogNav: 'บล็อก',
    analyticsHeading: 'การวิเคราะห์ผลิตภัณฑ์',
    analyticsBody:
      'เราใช้ PostHog เพื่อเข้าใจว่า Zipdeck ถูกใช้อย่างไร ซึ่งรวมถึงการสมัคร การลงชื่อเข้าใช้ สำรับที่สร้าง สำรับตัวอย่างที่คัดลอก และความพยายามเปิดฟีเจอร์ Pro หลังจากลงชื่อเข้าใช้ เหตุการณ์จะผูกกับไอดีบัญชีของคุณ และรวมแพลตฟอร์ม (เว็บ, Android หรือ iOS) กับรายละเอียดเช่นภาษาของสำรับ เราไม่ส่งชื่อ อีเมล หรือข้อความในการ์ด PostHog เก็บเหตุการณ์เหล่านี้ในสหรัฐอเมริกา',
    shareFrom: 'และการสร้างสำรับด้วย AI ที่เลือกได้',
    shareTo: 'การสร้างสำรับด้วย AI ที่เลือกได้ และ PostHog สำหรับการวิเคราะห์ผลิตภัณฑ์',
    ...englishStudio,
    home: 'หน้าแรก',
  },
  vi: {
    blogNav: 'Blog',
    analyticsHeading: 'Phân tích sản phẩm',
    analyticsBody:
      'Chúng tôi dùng PostHog để hiểu cách Zipdeck được dùng. Việc này gồm đăng ký, đăng nhập, bộ thẻ đã tạo, bộ thẻ mẫu đã sao chép và các lần thử mở tính năng Pro. Sau khi bạn đăng nhập, sự kiện được gắn với id tài khoản của bạn. Chúng cũng gồm nền tảng (web, Android hoặc iOS) và chi tiết như ngôn ngữ của bộ thẻ. Chúng tôi không gửi tên, email hoặc nội dung thẻ của bạn. PostHog lưu các sự kiện này tại Hoa Kỳ.',
    shareFrom: 'cùng tạo bộ thẻ AI tùy chọn.',
    shareTo: 'cùng tạo bộ thẻ AI tùy chọn, và PostHog cho phân tích sản phẩm.',
    ...englishStudio,
    home: 'Trang chủ',
  },
  id: {
    blogNav: 'Blog',
    analyticsHeading: 'Analitik produk',
    analyticsBody:
      'Kami memakai PostHog untuk memahami bagaimana Zipdeck digunakan. Itu mencakup pendaftaran, masuk, dek yang dibuat, dek contoh yang disalin, dan percobaan membuka fitur Pro. Setelah kamu masuk, peristiwa dikaitkan dengan id akunmu. Peristiwa juga mencakup platform (web, Android, atau iOS) dan detail seperti bahasa dek. Kami tidak mengirim namamu, emailmu, atau teks kartu. PostHog menyimpan peristiwa ini di Amerika Serikat.',
    shareFrom: 'serta pembuatan dek AI opsional.',
    shareTo: 'pembuatan dek AI opsional, dan PostHog untuk analitik produk.',
    ...englishStudio,
    home: 'Beranda',
  },
  tr: {
    blogNav: 'Blog',
    analyticsHeading: 'Ürün analitiği',
    analyticsBody:
      'Zipdeck’in nasıl kullanıldığını anlamak için PostHog kullanırız. Buna kayıt, giriş, oluşturulan desteler, kopyalanan örnek desteler ve Pro özelliklerini açma denemeleri dahildir. Giriş yaptıktan sonra olaylar hesap kimliğinize bağlanır. Platform (web, Android veya iOS) ve deste dilleri gibi ayrıntılar da yer alır. Adınızı, e-postanızı veya kart metnini göndermeyiz. PostHog bu olayları Amerika Birleşik Devletleri’nde saklar.',
    shareFrom: 'ile isteğe bağlı AI deste üretimi için Google.',
    shareTo: 'isteğe bağlı AI deste üretimi için Google ve ürün analitiği için PostHog.',
    ...englishStudio,
    home: 'Ana sayfa',
  },
}

function line(key, value) {
  return `    ${JSON.stringify(key)}: ${JSON.stringify(value)},`
}

function insertOnce(text, label, pattern, replacement) {
  const global = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`)
  const found = [...text.matchAll(global)]
  if (found.length !== 1) {
    throw new Error(`${label}: expected 1 match, got ${found.length}`)
  }
  return text.replace(pattern, replacement)
}

for (const file of readdirSync(root)) {
  if (!file.endsWith('.json') || file === 'en.json') continue
  const code = file.slice(0, -5)
  const textCopy = copy[code]
  if (!textCopy) throw new Error(`No copy for ${file}`)
  const path = join(root, file)
  let text = readFileSync(path, 'utf8')
  const data = JSON.parse(text)
  if (data.studio?.filterLearning === 'In progress') {
    textCopy.filterPracticing = englishStudio.filterPracticing
    textCopy.statusPracticing = englishStudio.statusPracticing
    textCopy.ratePracticingHint = englishStudio.ratePracticingHint
  }
  if (!text.includes('"blogNav"')) {
    text = insertOnce(
      text,
      `${file} blogNav`,
      /("teachersFooter": .*?\n)/,
      `$1${line('blogNav', textCopy.blogNav)}\n`,
    )
  }
  if (!text.includes('"analyticsHeading"')) {
    text = insertOnce(
      text,
      `${file} analytics`,
      /("hostingBody": .*?\n)/,
      `$1${line('analyticsHeading', textCopy.analyticsHeading)}\n${line('analyticsBody', textCopy.analyticsBody)}\n`,
    )
  }
  if (!text.includes('PostHog') || !text.includes(textCopy.shareTo)) {
    if (!text.includes(textCopy.shareFrom)) {
      throw new Error(`${file} shareBody anchor missing`)
    }
    text = text.replace(textCopy.shareFrom, textCopy.shareTo)
  }
  if (!text.includes('"filterPracticing"')) {
    text = insertOnce(
      text,
      `${file} filterPracticing`,
      /("filterAll": .*?\n)( {4}"filterLearning":)/,
      `$1${line('filterPracticing', textCopy.filterPracticing)}\n$2`,
    )
  }
  if (!text.includes('"statusPracticing"')) {
    text = insertOnce(
      text,
      `${file} statusPracticing`,
      /( {4}"statusLearning":)/,
      `${line('statusPracticing', textCopy.statusPracticing)}\n$1`,
    )
  }
  if (!text.includes('"ratePracticingHint"')) {
    text = insertOnce(
      text,
      `${file} ratePracticingHint`,
      /( {4}"rateLearningHint":)/,
      `${line('ratePracticingHint', textCopy.ratePracticingHint)}\n$1`,
    )
  }
  if (!text.includes('"home":')) {
    text = insertOnce(
      text,
      `${file} home`,
      /("scheduleNote": .*?\n {4}"back": .*?\n)( {4}"doneTitle":)/,
      `$1${line('home', textCopy.home)}\n$2`,
    )
  }
  JSON.parse(text)
  writeFileSync(path, text)
  console.log(`${file} updated`)
}
