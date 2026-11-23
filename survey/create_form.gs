/**
 * Създава Google Forms анкетата „Как избираш специалност?“ за проекта „Курс“ (НОИТ 2027).
 *
 * Как се ползва:
 * 1. Отвори https://script.google.com → „Нов проект“.
 * 2. Изтрий примерния код, постави целия този файл, натисни 💾 (Запази).
 * 3. Избери функцията createSurvey горе и натисни ▶ Run. Разреши достъпа (първия път Google пита).
 * 4. Отвори „Execution log“: там са линкът за попълване и линкът за редакция.
 *    Във формата натисни „Изпращане“, за да вземеш кратък линк или QR код.
 */
function createSurvey() {
  const form = FormApp.create('Как избираш специалност? (анонимна анкета)');
  form.setDescription(
    'Здравей! Анкетата е за ученически проект за Националната олимпиада по информационни технологии (НОИТ): ' +
    'сайт, който помага на учениците да изберат специалност и да се подготвят за кандидатстване.\n\n' +
    '• Анонимна е. Не събираме имена, имейли или училище.\n' +
    '• Отнема около 4 минути.\n' +
    '• Няма верни и грешни отговори. Интересува ни как е при теб в момента.'
  );
  form.setProgressBar(true);
  form.setAllowResponseEdits(false);
  form.setLimitOneResponsePerUser(false); // иначе изисква вход с Google акаунт
  form.setShowLinkToRespondAgain(false);
  form.setConfirmationMessage('Благодарим ти! Отговорите ти ще помогнат да направим сайта наистина полезен.');

  // Отговорите отиват автоматично в Google Sheets.
  const sheet = SpreadsheetApp.create('Анкета „Как избираш специалност?“ – отговори');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, sheet.getId());

  const atMost = (n) => FormApp.createCheckboxValidation()
    .setHelpText('Избери най-много ' + n + '.')
    .requireSelectAtMost(n)
    .build();

  // ---------- Раздел 1: За теб ----------
  form.addSectionHeaderItem().setTitle('1. За теб');

  form.addMultipleChoiceItem()
    .setTitle('В кой клас си?')
    .setChoiceValues(['10 клас', '11 клас', '12 клас'])
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('В какво училище учиш?')
    .setChoiceValues(['Профилирана гимназия (езикова, математическа, природоматематическа и др.)',
                      'Професионална гимназия', 'Средно училище (СУ)', 'Частно училище'])
    .showOtherOption(true)
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Къде се намира училището ти?')
    .setChoiceValues(['София', 'Пловдив, Варна или Бургас', 'Друг областен град', 'По-малък град или село'])
    .setRequired(true);

  // ---------- Раздел 2: Изборът ----------
  form.addPageBreakItem().setTitle('2. Изборът на специалност');

  const qPlan = form.addMultipleChoiceItem()
    .setTitle('Знаеш ли какво ще кандидатстваш след училище?')
    .setRequired(true);
  // Изборите се задават по-долу (нужно е разклонение към края).

  form.addScaleItem()
    .setTitle('Колко сигурен/сигурна си, че това е правилният избор за теб?')
    .setBounds(1, 5)
    .setLabels('Изобщо не съм сигурен/а', 'Напълно сигурен/а')
    .setRequired(true);

  form.addCheckboxItem()
    .setTitle('Кое влияе най-много на избора ти? (до 3)')
    .setChoiceValues(['Родителите ми', 'Приятелите ми', 'Учителите ми', 'Интернет и социалните мрежи',
                      'Каква заплата и работа ще имам след това', 'Интересът ми към предмета',
                      'Престижът на университета', 'Да е близо до дома или в определен град',
                      'Нищо конкретно, още не съм мислил/а'])
    .setValidation(atMost(3))
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Говорил/а ли си с кариерен консултант или педагогически съветник за избора на специалност?')
    .setChoiceValues(['Да, повече от веднъж', 'Да, веднъж', 'Не, въпреки че в училище има такъв човек',
                      'Не, и не знам дали в училище има такъв човек'])
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Попълвал/а ли си тест за кариерно ориентиране (какви професии ти подхождат)?')
    .setChoiceValues(['Да, и ми помогна', 'Да, но не ми помогна', 'Не', 'Не помня'])
    .setRequired(true);

  // ---------- Раздел 3: Бал и ДЗИ ----------
  form.addPageBreakItem().setTitle('3. Бал и матури (ДЗИ)');

  form.addMultipleChoiceItem()
    .setTitle('Знаеш ли как се образува балът за специалността, която те интересува?')
    .setChoiceValues(['Да, мога сам/а да си го сметна', 'Горе-долу', 'Не',
                      'Още нямам конкретна специалност'])
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Знаеш ли какъв е бил минималният бал миналата година за специалността, която искаш?')
    .setChoiceValues(['Да', 'Не, но знам къде да го намеря', 'Не, и не знам къде да търся',
                      'Не знаех, че има такава информация'])
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Знаеш ли, че предметът на втория ДЗИ определя за кои специалности можеш да кандидатстваш (и с какъв бал)?')
    .setChoiceValues(['Да и съобразих (ще съобразя) избора си с това', 'Да, но не съм го съобразил/а',
                      'Не знаех това'])
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('По кой предмет е (или ще бъде) вторият ти ДЗИ?')
    .setChoiceValues(['Английски език', 'Друг чужд език', 'Математика', 'Биология', 'Химия', 'Физика',
                      'История', 'География', 'Философия', 'Информатика / Информационни технологии',
                      'Професионален ДЗИ (по специалност)', 'Още не съм избрал/а'])
    .showOtherOption(true)
    .setRequired(true);

  form.addCheckboxItem()
    .setTitle('Защо избра (или ще избереш) точно този втори ДЗИ? (до 2)')
    .setChoiceValues(['Най-лесен е за мен', 'Нужен е за специалността, която искам',
                      'Така правят повечето в класа', 'Посъветваха ме родители или учители',
                      'Още не съм избрал/а'])
    .showOtherOption(true)
    .setValidation(atMost(2))
    .setRequired(true);

  // ---------- Раздел 4: Подготовка ----------
  form.addPageBreakItem().setTitle('4. Подготовка');

  form.addMultipleChoiceItem()
    .setTitle('Колко часа седмично отделяш в момента за подготовка за матури или кандидатстудентски изпити?')
    .setChoiceValues(['0', 'До 2 часа', '2–5 часа', '5–10 часа', 'Над 10 часа'])
    .setRequired(true);

  form.addCheckboxItem()
    .setTitle('Как се подготвяш? (всички, които важат)')
    .setChoiceValues(['Частни уроци', 'Онлайн платформи (Уча.се и др.)', 'Решавам матури от минали години',
                      'Сам/а с учебници', 'Само в часовете в училище', 'Използвам ChatGPT или друг AI',
                      'Още не съм започнал/а'])
    .showOtherOption(true)
    .setRequired(true);

  form.addScaleItem()
    .setTitle('Колко подготвен/а се чувстваш за матурите в момента?')
    .setBounds(1, 5)
    .setLabels('Изобщо не', 'Напълно')
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Знаеш ли кои теми от матурата ти носят най-много точки и по кои си най-слаб/а?')
    .setChoiceValues(['Да, имам ясен план', 'Отчасти', 'Не'])
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Около колко харчи семейството ти месечно за частни уроци? (по желание)')
    .setChoiceValues(['0 €', 'До 100 €', '100–300 €', 'Над 300 €', 'Не знам'])
    .setRequired(false);

  // ---------- Раздел 5: Сайтът ----------
  form.addPageBreakItem().setTitle('5. Би ли ползвал/а такъв сайт?');

  form.addScaleItem()
    .setTitle('Ако има безплатен сайт, който по оценките ти показва къде влизаш, какво ти пасва и ти прави план за подготовка, колко вероятно е да го ползваш?')
    .setBounds(1, 5)
    .setLabels('Никак', 'Със сигурност')
    .setRequired(true);

  form.addCheckboxItem()
    .setTitle('Кое би ти помогнало най-много? (до 2)')
    .setChoiceValues(['Калкулатор на бала за всички университети наведнъж',
                      'Разговор/тест, който ми предлага подходящи специалности и обяснява защо',
                      'Личен план за подготовка за матурите според оставащото време',
                      'Календар с всички срокове и напомняния',
                      'Каква е реализацията и заплатата след всяка специалност',
                      'Какво точно се учи в първи курс'])
    .setValidation(atMost(2))
    .setRequired(true);

  form.addParagraphTextItem()
    .setTitle('Кое е най-трудното за теб в избора на специалност? (по желание)')
    .setRequired(false);

  // ---------- Край ----------
  const endPage = form.addPageBreakItem()
    .setTitle('Благодарим!')
    .setHelpText('Натисни „Изпращане“. Ако искаш да тестваш сайта сред първите, кажи на човека, който ти прати анкетата.');

  // Разклонение: които не планират висше образование, отиват директно в края.
  qPlan.setChoices([
    qPlan.createChoice('Да, знам конкретна специалност', FormApp.PageNavigationType.CONTINUE),
    qPlan.createChoice('Имам 2–3 варианта, но не съм решил/а', FormApp.PageNavigationType.CONTINUE),
    qPlan.createChoice('Знам само областта (напр. „нещо с икономика“)', FormApp.PageNavigationType.CONTINUE),
    qPlan.createChoice('Нямам идея', FormApp.PageNavigationType.CONTINUE),
    qPlan.createChoice('Ще уча в чужбина', FormApp.PageNavigationType.CONTINUE),
    qPlan.createChoice('Не планирам да уча в университет', endPage)
  ]);

  Logger.log('Линк за попълване: ' + form.getPublishedUrl());
  Logger.log('Линк за редакция:  ' + form.getEditUrl());
  Logger.log('Таблица с отговори: ' + sheet.getUrl());
}
