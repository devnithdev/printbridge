// "What's new" pop-up: shown once on each device after the website moves to a
// new version. Every release needs an entry here, in all three languages
// (publish-update.js refuses to publish without one). Written by hand, not by
// Google Translate, so the pop-up is marked "notranslate".
// Newest first. At most 3 items, each [picture, about five bold words, one short line];
// the pictures are in WHATS_NEW_ICONS. "si" is everyday Sinhala mixed with English words.
var WHATS_NEW = {
  "4.2.38": {
    en: {
      title: "Better on weak Wi-Fi",
      items: [
        ["wifi", "Weak Wi-Fi? It keeps trying", "If the Wi-Fi drops for a moment, your print is sent when it comes back."],
        ["fixed", "No more stuck \"Sending...\"", "If there is no answer, it tells you to check the queue first."],
      ],
      ok: "Got it",
    },
    si: {
      title: "Wi-Fi එක දුර්වල වුණත් දැන් හොඳට වැඩ",
      items: [
        ["wifi", "Wi-Fi weak ද? ආයෙත් try කරනවා", "Wi-Fi එක පොඩ්ඩකට ගියත්, ආපහු ආවම print එක යවනවා."],
        ["fixed", "\"Sending...\" එකේ හිරවෙන්නේ නෑ", "Answer එකක් නැත්නම්, මුලින්ම queue එක බලන්න කියලා කියනවා."],
      ],
      ok: "හරි",
    },
    ta: {
      title: "பலவீனமான Wi-Fi-இலும் நன்றாக அச்சிடும்",
      items: [
        ["wifi", "Wi-Fi பலவீனமா? மீண்டும் முயற்சிக்கும்", "Wi-Fi சிறிது நேரம் நின்றாலும், திரும்பி வந்ததும் உங்கள் அச்சு அனுப்பப்படும்."],
        ["fixed", "\"Sending...\" இல் இனி சிக்காது", "பதில் வராவிட்டால், முதலில் queue-ஐப் பார்க்கச் சொல்லும்."],
      ],
      ok: "சரி",
    },
  },
  "4.2.37": {
    en: {
      title: "Printing many files is easier",
      items: [
        ["files", "Choose once for all files", "Printer, copies and sides now apply to every file."],
        ["change", "One file different?", "Click that file, then change it. The others stay the same."],
        ["printer", "It remembers your printer", "The printer you used last is already chosen."],
      ],
      ok: "Got it",
    },
    si: {
      title: "Files ගොඩක් print කරන එක දැන් ලේසියි",
      items: [
        ["files", "එක පාරක් තෝරන්න, files ඔක්කොටම", "Printer එක, copies ගාණ සහ sides දැන් හැම file එකකටම වැටෙනවා."],
        ["change", "එක file එකක් විතරක් වෙනස් ද?", "ඒ file එක click කරලා වෙනස් කරන්න. අනිත් ඒවා එහෙමම තියෙනවා."],
        ["printer", "ඔයාගේ printer එක මතක තියාගන්නවා", "අන්තිමට use කරපු printer එක දැනටමත් තෝරලා තියෙනවා."],
      ],
      ok: "හරි",
    },
    ta: {
      title: "பல கோப்புகளை அச்சிடுவது இப்போது எளிது",
      items: [
        ["files", "எல்லா கோப்புகளுக்கும் ஒரே முறை தேர்வு", "பிரிண்டர், நகல்கள், பக்கங்கள் எல்லா கோப்புகளுக்கும் பொருந்தும்."],
        ["change", "ஒரு கோப்பு மட்டும் வேறா?", "அந்தக் கோப்பை click செய்து மாற்றுங்கள். மற்றவை அப்படியே இருக்கும்."],
        ["printer", "உங்கள் பிரிண்டரை நினைவில் வைக்கும்", "கடைசியாகப் பயன்படுத்திய பிரிண்டர் ஏற்கனவே தேர்வாகியிருக்கும்."],
      ],
      ok: "சரி",
    },
  },
  "4.2.36": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "\"Printed\" now shows only when the printer has taken the whole printout, so it may appear a little later than before.",
        "If a printer is off or stuck and doesn't print within 30 minutes, the page now says so instead of saying Printed.",
        "Printouts waiting their turn are no longer lost when a printer's computer drops off the network for a moment.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "දැන් Printed ලෙස පෙන්වන්නේ ප්‍රින්ටරය මුළු මුද්‍රණයම ලබා ගත් පසුව පමණි. ඒ නිසා එය පෙරට වඩා මඳක් ප්‍රමාද වී පෙන්විය හැක.",
        "ප්‍රින්ටරය off වී හෝ හිරවී මිනිත්තු 30ක් ඇතුළත මුද්‍රණය නොවුණොත්, Printed ලෙස පෙන්වීම වෙනුවට දැන් පිටුව ඒ බව කියයි.",
        "ප්‍රින්ටරයේ පරිගණකය මොහොතකට network එකෙන් ඉවත් වුවත්, වාරය එනතුරු සිටින මුද්‍රණ තවදුරටත් නැති නොවේ.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "பிரிண்டர் முழு அச்சையும் பெற்ற பிறகே இப்போது Printed என்று காட்டும். அதனால் அது முன்பை விட சற்றுத் தாமதமாகத் தோன்றலாம்.",
        "பிரிண்டர் off ஆக இருந்தாலோ சிக்கியிருந்தாலோ 30 நிமிடங்களுக்குள் அச்சாகாவிட்டால், Printed என்று காட்டாமல் பக்கம் இப்போது அதைச் சொல்லும்.",
        "பிரிண்டரின் கணினி சிறிது நேரம் network இணைப்பை இழந்தாலும், முறைக்காகக் காத்திருக்கும் அச்சுகள் இனி தொலையாது.",
      ],
      ok: "சரி",
    },
  },
  "4.2.35": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "New left space: tick it on the print screen to leave 2 cm clear down the left side, for hole punching or binding. It works when the job is more than one sheet.",
        "Printouts no longer get lost when a printer's computer drops off the network for a moment. They are sent again as soon as it is back.",
        "Security and reliability fixes from a full check of PrintBridge, including printing from anywhere and stuck printouts on Macs.",
        "PrintBridge is still free and open source, now under the AGPL-3.0 licence.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "අලුත් වම් පැත්තේ ඉඩ: සිදුරු විදීමට හෝ binding සඳහා වම් පැත්තේ 2 cm ක් හිස්ව තැබීමට මුද්‍රණ තිරයේ එය සලකුණු කරන්න. කොළ එකකට වඩා ඇති විට මෙය ක්‍රියා කරයි.",
        "ප්‍රින්ටරයේ පරිගණකය මොහොතකට network එකෙන් ඉවත් වුවත් මුද්‍රණ තවදුරටත් නැති නොවේ. එය නැවත සම්බන්ධ වූ විගස ඒවා නැවත යවයි.",
        "PrintBridge සම්පූර්ණයෙන් පරීක්ෂා කර කළ ආරක්ෂක සහ විශ්වසනීයත්ව නිවැරදි කිරීම්. ඕනෑම තැනක සිට මුද්‍රණය සහ Mac වල හිරවූ මුද්‍රණ ද ඊට ඇතුළත් ය.",
        "PrintBridge තවමත් නොමිලේ සහ open source වේ. දැන් එය AGPL-3.0 බලපත්‍රය යටතේ ය.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "புதிய இடதுபக்க இடம்: துளையிட அல்லது binding செய்ய இடதுபக்கத்தில் 2 cm காலியாக விட, அச்சுத் திரையில் அதைத் தேர்வு செய்யவும். ஒன்றுக்கும் மேற்பட்ட தாள்கள் உள்ளபோது இது செயல்படும்.",
        "பிரிண்டரின் கணினி சிறிது நேரம் network இணைப்பை இழந்தாலும் அச்சுகள் இனி தொலையாது. அது மீண்டும் இணைந்தவுடன் அவை மறுபடியும் அனுப்பப்படும்.",
        "PrintBridge முழுவதையும் சோதித்துச் செய்த பாதுகாப்பு மற்றும் நம்பகத்தன்மை திருத்தங்கள். எங்கிருந்தும் அச்சிடுதல், Mac-இல் சிக்கிய அச்சுகள் ஆகியவையும் இதில் அடங்கும்.",
        "PrintBridge இப்போதும் இலவசம், open source. இப்போது AGPL-3.0 உரிமத்தின் கீழ் உள்ளது.",
      ],
      ok: "சரி",
    },
  },
  "4.2.34": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "New left space: tick it on the print screen to leave 2 cm clear down the left side, for hole punching or binding.",
        "It works when the job is more than one sheet. On both sides, the back is kept clear along the same edge of the paper.",
        "PrintBridge is still free and open source, now under the AGPL-3.0 licence.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "අලුත් වම් පැත්තේ ඉඩ: සිදුරු විදීමට හෝ binding සඳහා වම් පැත්තේ 2 cm ක් හිස්ව තැබීමට මුද්‍රණ තිරයේ එය සලකුණු කරන්න.",
        "කොළ එකකට වඩා ඇති විට මෙය ක්‍රියා කරයි. දෙපැත්තේම මුද්‍රණය කරන විට, පිටුපසත් කොළයේ එම දාරයම හිස්ව තැබේ.",
        "PrintBridge තවමත් නොමිලේ සහ open source වේ. දැන් එය AGPL-3.0 බලපත්‍රය යටතේ ය.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "புதிய இடதுபக்க இடம்: துளையிட அல்லது binding செய்ய இடதுபக்கத்தில் 2 cm காலியாக விட, அச்சுத் திரையில் அதைத் தேர்வு செய்யவும்.",
        "ஒன்றுக்கும் மேற்பட்ட தாள்கள் உள்ளபோது இது செயல்படும். இருபுறமும் அச்சிடும்போது, பின்புறத்திலும் தாளின் அதே விளிம்பு காலியாக இருக்கும்.",
        "PrintBridge இப்போதும் இலவசம், open source. இப்போது AGPL-3.0 உரிமத்தின் கீழ் உள்ளது.",
      ],
      ok: "சரி",
    },
  },
  "4.2.33": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "New staple space: tick it on the print screen to keep the corner clear for a staple or clip.",
        "It works when the job is more than one sheet, and the preview shows how the pages will sit.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "අලුත් staple ඉඩ: stapler කටුවකට හෝ clip එකකට කොන හිස්ව තැබීමට මුද්‍රණ තිරයේ එය සලකුණු කරන්න.",
        "කොළ එකකට වඩා ඇති විට මෙය ක්‍රියා කරයි. පිටු පිහිටන ආකාරය preview එකේ පෙනේ.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "புதிய staple இடம்: stapler பின் அல்லது clip-க்காக மூலையைக் காலியாக விட, அச்சுத் திரையில் அதைத் தேர்வு செய்யவும்.",
        "ஒன்றுக்கும் மேற்பட்ட தாள்கள் உள்ளபோது இது செயல்படும். பக்கங்கள் எப்படி அமையும் என்பதை preview காட்டும்.",
      ],
      ok: "சரி",
    },
  },
  "4.2.32": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "Sharper text contrast across printer cards, placeholders and colour badges in light mode, plus clean sizing for Tamil and Sinhala wall signs on tablets.",
        "Better reliability when printing both sides by hand, uploading files, or keeping files in your bucket.",
        "Updated setup guides, Mac and Windows installer checks, and website FAQ.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "Light mode හි මුද්‍රණ යන්ත්‍ර කාඩ්පත් සහ ලේබල් වඩාත් පැහැදිලිව පෙනෙන අතර, ටැබ්ලට් තිරවල සිංහල සහ දෙමළ බිත්ති පෝස්ටර් නිවැරදිව ගැළපේ.",
        "අතින් දෙපැත්ත මුද්‍රණය, ගොනු යැවීම සහ Bucket හි ආරක්ෂාව තවත් වැඩිදියුණු කර ඇත.",
        "Setup මාර්ගෝපදේශ, Windows/Mac ස්ථාපන පරීක්ෂා සහ වෙබ් අඩවියේ FAQ යාවත්කාලීන කර ඇත.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "Light mode-இல் அச்சுப்பொறி அட்டைகள் மற்றும் வண்ணக் குறியீடுகள் தெளிவாகத் தெரியும்; டேப்லெட் திரைகளில் தமிழ் மற்றும் சிங்கள சுவர் அறிவிப்புகள் சரியாகப் பொருந்தும்.",
        "கையால் இருபக்க அச்சிடுதல், கோப்பு பதிவேற்றம் மற்றும் Bucket பாதுகாப்பு மேம்படுத்தப்பட்டுள்ளன.",
        "அமைவு வழிகாட்டிகள், Windows/Mac நிறுவிச் சரிபார்ப்புகள் மற்றும் இணையதள FAQ புதுப்பிக்கப்பட்டுள்ளன.",
      ],
      ok: "சரி",
    },
  },
  "4.2.31": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "Cleaner Print & bucket screens: files in Your bucket sit neatly on one line, removing an extra file keeps your chosen file open, and printer dropdowns stay open while files finish sending.",
        "Clearer on phones and tablets: printer status dots stay beside their names, Rename boxes and Tamil/Sinhala wall signs fit small screens, and printer badges are easier to read.",
        "Smoother updates and two-sided printing: Update PrintBridge now responds right away when an update is installing, and stopping a hand-flipped print cleans up cleanly.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "වඩාත් පැහැදිලි මුද්‍රණ සහ Bucket තිර: Bucket එකේ ගොනු පිළිවෙලට තනි පේළියේ පෙන්වන අතර, අමතර ගොනුවක් ඉවත් කළත් ඔබ තෝරාගත් ගොනුව එලෙසම පවතී.",
        "දුරකථන සහ කුඩා තිර සඳහා පහසු දසුන: මුද්‍රණ යන්ත්‍රයේ තත්ත්ව තිත නම අසලම රැඳී පවතින අතර, Rename කොටු සහ සිංහල/දෙමළ බිත්ති පෝස්ටර් කුඩා තිරවලට හොඳින් ගැළපේ.",
        "වඩාත් විශ්වාසදායක යාවත්කාලීන සහ දෙපැත්ත මුද්‍රණය: යාවත්කාලීනයක් ස්ථාපනය වෙමින් පවතින විට එය වහාම දන්වන අතර, අතින් දෙපැත්ත මුද්‍රණය නැවැත්වූ විට ඉතිරි ගොනු පිරිසිදුව ඉවත් වේ.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "தெளிவான அச்சு மற்றும் Bucket திரைகள்: Bucket-இல் உள்ள கோப்புகள் ஒரே வரியில் நேர்த்தியாகத் தெரியும்; கூடுதல் கோப்பை நீக்கினாலும் நீங்கள் பார்த்த கோப்பு மாறாது.",
        "தொலைபேசிகளில் தெளிவான அமைப்பு: அச்சுப்பொறி நிலைப் புள்ளி பெயருக்கு அருகிலேயே இருக்கும்; Rename பெட்டியும் தமிழ்/சிங்கள சுவர் அறிவிப்புகளும் சிறிய திரைகளில் சரியாகப் பொருந்தும்.",
        "நம்பகமான புதுப்பிப்புகள் மற்றும் இருபக்க அச்சிடுதல்: புதுப்பிப்பு நடக்கும்போது உடனே தகவல் காட்டும்; கையால் திருப்பி அச்சிடுவதை நிறுத்தினால் கோப்புகள் சுத்தமாக நீக்கப்படும்.",
      ],
      ok: "சரி",
    },
  },
  "4.2.30": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "Simpler screen for multiple files: when printing 2 or more files, the big printer cards on the right are hidden so you pick printers in one place (on each file on the left, or use \"All files\" at the top).",
        "Your print settings (Pages, Copies, Paper size, Colour and Sides) now sit right at the top on the right without scrolling past printer cards.",
        "Removed \"Print this file on more than one printer\" to keep the screen clean.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "ගොනු කිහිපයක් මුද්‍රණය කිරීමේදී පහසු තිරය: ගොනු 2ක් හෝ වැඩි ගණනක් තෝරා ඇති විට දකුණු පස විශාල මුද්‍රණ යන්ත්‍ර කාඩ්පත් සඟවා ඇත. වම් පස ඇති ගොනු ලැයිස්තුවෙන් (හෝ ඉහළින් ඇති \"All files\" මගින්) මුද්‍රණ යන්ත්‍ර තෝරන්න.",
        "ඔබේ මුද්‍රණ සැකසුම් (Pages, Copies, Paper size, Colour සහ Sides) දැන් දකුණු පස ඉහළින්ම පෙනේ.",
        "තිරය පිරිසිදුව තබා ගැනීමට \"Print this file on more than one printer\" ඉවත් කර ඇත.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "பல கோப்புகளை அச்சிடும் திரை எளிதாக்கப்பட்டுள்ளது: 2 அல்லது அதற்கு மேற்பட்ட கோப்புகள் இருக்கும்போது வலதுபுற பெரிய அச்சுப்பொறி அட்டைகள் மறைக்கப்படும். இடதுபுற கோப்புப் பட்டியலில் (அல்லது மேலே உள்ள \"All files\" மூலம்) அச்சுப்பொறிகளைத் தேர்ந்தெடுக்கவும்.",
        "உங்கள் அச்சு அமைப்புகள் (Pages, Copies, Paper size, Colour மற்றும் Sides) இப்போது வலதுபுறத்தில் மேலேயே தெரியும்.",
        "திரையை எளிமையாக வைத்திருக்க \"Print this file on more than one printer\" நீக்கப்பட்டுள்ளது.",
      ],
      ok: "சரி",
    },
  },
  "4.2.29": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "Printing different files on different printers is now simpler: pick each file's printer straight from the dropdown next to its name. The extra \"Choose printers for each file\" tickbox is gone.",
        "Each file keeps its own settings (Copies, Paper size, Colour and Both sides), and different printers start printing at the same time.",
        "Need one file on more than one printer? Tap \"Print this file on more than one printer\" under the printer cards.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "වෙනස් ගොනු වෙනස් මුද්‍රණ යන්ත්‍රවල මුද්‍රණය කිරීම දැන් වඩාත් පහසුයි: එක් එක් ගොනුවේ නම අසල ඇති ලැයිස්තුවෙන් මුද්‍රණ යන්ත්‍රය කෙලින්ම තෝරන්න. අමතර “Choose printers for each file” කොටුව ඉවත් කර ඇත.",
        "සෑම ගොනුවක්ම එහිම සැකසුම් (Copies, Paper size, Colour සහ Both sides) තබා ගන්නා අතර, වෙනස් මුද්‍රණ යන්ත්‍ර එකවර මුද්‍රණය ආරම්භ කරයි.",
        "එක් ගොනුවක් මුද්‍රණ යන්ත්‍ර කිහිපයකට යැවීමට අවශ්‍ය නම්, මුද්‍රණ යන්ත්‍ර කාඩ්පත් යට ඇති “Print this file on more than one printer” ඔබන්න.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "வெவ்வேறு கோப்புகளை வெவ்வேறு அச்சுப்பொறிகளில் அச்சிடுவது இப்போது எளிதாகியுள்ளது: ஒவ்வொரு கோப்பின் பெயருக்குப் பக்கத்தில் உள்ள பட்டியலிலிருந்து அதன் அச்சுப்பொறியை நேரடியாகத் தேர்ந்தெடுங்கள். கூடுதல் “Choose printers for each file” பெட்டி நீக்கப்பட்டுள்ளது.",
        "ஒவ்வொரு கோப்பும் அதன் சொந்த அமைப்புகளை (Copies, Paper size, Colour மற்றும் Both sides) வைத்திருக்கும், மேலும் வெவ்வேறு அச்சுப்பொறிகள் ஒரே நேரத்தில் அச்சிடத் தொடங்கும்.",
        "ஒரு கோப்பைப் பல அச்சுப்பொறிகளில் அச்சிட வேண்டுமா? அச்சுப்பொறி அட்டைகளின் கீழே உள்ள “Print this file on more than one printer” என்பதைத் தட்டுங்கள்.",
      ],
      ok: "சரி",
    },
  },
  "4.2.28": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "Any file on any printer: tick Choose printers for each file, then tick the printers under each file. One file can go to several printers.",
        "Printing on one printer works as before.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "ඕනෑම ගොනුවක් ඕනෑම මුද්‍රණ යන්ත්‍රයක: “Choose printers for each file” ඔබා, එක් එක් ගොනුව යට මුද්‍රණ යන්ත්‍ර තෝරන්න. එක් ගොනුවක් මුද්‍රණ යන්ත්‍ර කිහිපයකට යැවිය හැක.",
        "එක් මුද්‍රණ යන්ත්‍රයක මුද්‍රණය කිරීම පෙර පරිදිම වේ.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "எந்தக் கோப்பும் எந்த அச்சுப்பொறியிலும்: “Choose printers for each file” என்பதைத் தேர்ந்தெடுத்து, ஒவ்வொரு கோப்பின் கீழும் அச்சுப்பொறிகளைத் தேர்ந்தெடுங்கள். ஒரு கோப்பைப் பல அச்சுப்பொறிகளுக்கு அனுப்பலாம்.",
        "ஒரே அச்சுப்பொறியில் அச்சிடுவது முன்பு போலவே இருக்கும்.",
      ],
      ok: "சரி",
    },
  },
  "4.2.27": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "Better on phones: the WhatsApp and Email buttons in Contact IT no longer squeeze together.",
        "The large page preview fits the screen, and the light/dark button stays at the top of the page.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "දුරකථනවල වඩා හොඳින්: “Contact IT” හි WhatsApp සහ Email බොත්තම් තවදුරටත් එකට හැකිළෙන්නේ නැත.",
        "විශාල පිටු පෙරදසුන තිරයට ගැළපේ, සහ ආලෝක/අඳුරු බොත්තම පිටුවේ ඉහළින්ම පවතී.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "தொலைபேசிகளில் இன்னும் சிறப்பாக: “Contact IT”-இல் உள்ள WhatsApp, Email பொத்தான்கள் இனி நெருக்கமாக ஒட்டிக்கொள்ளாது.",
        "பெரிய பக்க முன்னோட்டம் திரைக்குப் பொருந்தும், ஒளி/இருள் பொத்தான் பக்கத்தின் மேலேயே இருக்கும்.",
      ],
      ok: "சரி",
    },
  },
  "4.2.26": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "Contact IT now has Save problem report: save it, press WhatsApp or Email, then attach the saved file.",
        "The Check page shows the same steps.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "“Contact IT” හි දැන් “Save problem report” ඇත: එය සුරකින්න, WhatsApp හෝ Email ඔබන්න, පසුව සුරැකූ ගොනුව අමුණන්න.",
        "Check පිටුවේද එම පියවර පෙන්වයි.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "“Contact IT”-இல் இப்போது “Save problem report” உள்ளது: அதைச் சேமித்து, WhatsApp அல்லது Email அழுத்தி, சேமித்த கோப்பை இணைக்கவும்.",
        "Check பக்கமும் அதே படிகளைக் காட்டும்.",
      ],
      ok: "சரி",
    },
  },
  "4.2.25": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "Both sides by hand: the “turn the paper over” box now also opens on the computer the printer is connected to.",
        "Press Continue there or on your own device. The back sides print even if your phone has gone to sleep.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "අතින් දෙපැත්තම මුද්‍රණය: “කඩදාසිය අනිත් පැත්ත හරවන්න” කවුළුව දැන් මුද්‍රණ යන්ත්‍රය සම්බන්ධ පරිගණකයේත් විවෘත වේ.",
        "එහිදී හෝ ඔබේ උපාංගයෙන් “Continue” ඔබන්න. ඔබේ දුරකථනය නිද්‍රාවට ගොස් තිබුණත් පිටුපස පැති මුද්‍රණය වේ.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "கையால் இருபுறமும் அச்சிடுதல்: “காகிதத்தைத் திருப்புங்கள்” பெட்டி இப்போது அச்சுப்பொறி இணைக்கப்பட்ட கணினியிலும் திறக்கும்.",
        "அங்கே அல்லது உங்கள் சாதனத்தில் “Continue” அழுத்துங்கள். உங்கள் தொலைபேசி உறக்கத்தில் இருந்தாலும் பின்பக்கங்கள் அச்சாகும்.",
      ],
      ok: "சரி",
    },
  },
  "4.2.24": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "Contact IT: when something goes wrong, call, WhatsApp or email your IT person from Need help? (add them once in Printers & setup on the main computer).",
        "The Check page can save a problem report to send them. Printed file names are left out.",
        "Standby computer: choose a Windows printer computer in Printers & setup. If the main computer breaks, open the Start menu there and choose Make this the main computer.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "IT අමතන්න: යමක් වැරදුණු විට “Need help?” වෙතින් ඔබේ IT නිලධාරියාට ඇමතුමක්, WhatsApp හෝ ඊමේල් යවන්න (ප්‍රධාන පරිගණකයේ Printers & setup හි එක් වරක් එක් කරන්න).",
        "Check පිටුවෙන් ඔවුන්ට යැවීමට ගැටලු වාර්තාවක් සුරැකිය හැක. මුද්‍රණය කළ ගොනු නම් එහි ඇතුළත් නොවේ.",
        "ආදේශක පරිගණකය: Printers & setup හි Windows මුද්‍රණ පරිගණකයක් තෝරන්න. ප්‍රධාන පරිගණකය බිඳුණොත්, එම පරිගණකයේ Start menu විවෘත කර “Make this the main computer” තෝරන්න.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "IT-ஐத் தொடர்புகொள்ளுங்கள்: ஏதேனும் தவறானால் “Need help?” இலிருந்து உங்கள் IT பொறுப்பாளரை அழைக்கலாம், WhatsApp அல்லது மின்னஞ்சல் அனுப்பலாம் (முதன்மைக் கணினியில் Printers & setup-இல் ஒருமுறை சேர்க்கவும்).",
        "அவருக்கு அனுப்ப Check பக்கத்தில் சிக்கல் அறிக்கையைச் சேமிக்கலாம். அச்சிட்ட கோப்புப் பெயர்கள் அதில் இடம்பெறாது.",
        "மாற்றுக் கணினி: Printers & setup-இல் ஒரு Windows அச்சுக் கணினியைத் தேர்ந்தெடுக்கவும். முதன்மைக் கணினி பழுதானால், அங்கே Start menu-ஐத் திறந்து “Make this the main computer” என்பதைத் தேர்ந்தெடுக்கவும்.",
      ],
      ok: "சரி",
    },
  },
  "4.2.23": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "Fixed: after the last update, some computers could no longer open their own printer list, so printing stopped. This update repairs that by itself.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "නිවැරදි කළා: පසුගිය යාවත්කාලීනයෙන් පසු සමහර පරිගණකවලට තමන්ගේම මුද්‍රණ යන්ත්‍ර ලැයිස්තුව විවෘත කළ නොහැකි වූ නිසා මුද්‍රණය නතර විය. මෙම යාවත්කාලීනය එය ස්වයංක්‍රීයව නිවැරදි කරයි.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "சரிசெய்யப்பட்டது: கடந்த புதுப்பிப்புக்குப் பிறகு சில கணினிகளால் தங்கள் அச்சுப்பொறி பட்டியலைத் திறக்க முடியாததால் அச்சிடுதல் நின்றது. இந்தப் புதுப்பிப்பு அதைத் தானாகவே சரிசெய்யும்.",
      ],
      ok: "சரி",
    },
  },
  "4.2.22": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "Printer settings (names, colour, both sides, hidden, out of order) are no longer lost when PrintBridge updates itself or restarts.",
        "Many smaller fixes: pressing Edit in the 7-second notice keeps your choices, several files upload more reliably, and renaming a printer keeps the “print from anywhere” lists working.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "PrintBridge තමන්ම යාවත්කාලීන වූ විට හෝ නැවත ආරම්භ වූ විට මුද්‍රණ යන්ත්‍රවල සැකසුම් (නම්, වර්ණය, දෙපැත්තේ මුද්‍රණය, සඟවා තැබීම, අක්‍රිය ලකුණ) තවදුරටත් නැති නොවේ.",
        "තවත් කුඩා නිවැරදි කිරීම් රැසක්: 7 තත්පර දැනුම්දීමේදී Edit ඔබන විට ඔබේ තේරීම් තබා ගැනේ, ගොනු කිහිපයක් වඩා විශ්වසනීයව උඩුගත වේ, මුද්‍රණ යන්ත්‍රයක නම වෙනස් කළ පසුත් “ඕනෑම තැනක සිට මුද්‍රණය” ලැයිස්තු ක්‍රියා කරයි.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "PrintBridge தானாகப் புதுப்பிக்கும்போதோ மீண்டும் தொடங்கும்போதோ அச்சுப்பொறி அமைப்புகள் (பெயர்கள், நிறம், இருபக்கம், மறைத்தல், பழுது குறி) இனி இழக்கப்படாது.",
        "மேலும் பல சிறிய திருத்தங்கள்: 7 வினாடி அறிவிப்பில் Edit அழுத்தினால் உங்கள் தேர்வுகள் அப்படியே இருக்கும், பல கோப்புகள் மேலும் நம்பகமாகப் பதிவேறும், அச்சுப்பொறியின் பெயரை மாற்றிய பின்னும் “வெளியிலிருந்து அச்சிடு” பட்டியல்கள் வேலை செய்யும்.",
      ],
      ok: "சரி",
    },
  },
  "4.2.21": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "Printers can now be renamed on Printers & setup, for example “Front desk laser”. Everyone sees the new name; the printer keeps its own name behind the scenes.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "Printers & setup හි මුද්‍රණ යන්ත්‍රවලට දැන් නම් වෙනස් කළ හැක, උදා: “Front desk laser”. සැමට පෙනෙන්නේ නව නමයි; යන්ත්‍රයේ මුල් නම පසුබිමේ පවතී.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "Printers & setup-இல் அச்சுப்பொறிகளின் பெயரை இப்போது மாற்றலாம், எ.கா. “Front desk laser”. அனைவருக்கும் புதிய பெயரே தெரியும்; அச்சுப்பொறியின் அசல் பெயர் பின்னணியில் இருக்கும்.",
      ],
      ok: "சரி",
    },
  },
  "4.2.20": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "Fixes for out-of-order printers and both-sides printing (a printer's own settings are restored properly afterward).",
        "On Printers & setup, removing a computer and clearing a printer's queue now only work from the main computer.",
        "Safer handling of printer names and smaller reliability fixes.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "අක්‍රිය මුද්‍රණ යන්ත්‍ර සහ දෙපැත්තේ මුද්‍රණ දෝෂ නිවැරදි කර ඇත (මුද්‍රණයෙන් පසු යන්ත්‍රයේ මුල් සැකසුම් නිසි ලෙස යළි සැකසේ).",
        "Printers & setup හි පරිගණකයක් ඉවත් කිරීම සහ මුද්‍රණ පෝලිම හිස් කිරීම දැන් ප්‍රධාන පරිගණකයෙන් පමණක් කළ හැක.",
        "මුද්‍රණ යන්ත්‍ර නාම වඩා ආරක්ෂිතව හැසිරවීම සහ කුඩා වැඩිදියුණු කිරීම් කිහිපයක්.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "பழுதடைந்த அச்சுப்பொறி மற்றும் இருபக்க அச்சிடல் பிழைகள் சரிசெய்யப்பட்டன (அச்சிட்ட பிறகு அதன் முந்தைய அமைப்புகள் சரியாக மீட்டெடுக்கப்படும்).",
        "Printers & setup-இல் கணினியை அகற்றுவதும் அச்சு வரிசையை காலி செய்வதும் இப்போது முதன்மை கணினியில் இருந்து மட்டுமே செயல்படும்.",
        "அச்சுப்பொறி பெயர்களை பாதுகாப்பாக கையாளுதல் மற்றும் சிறிய நம்பகத்தன்மை மேம்பாடுகள்.",
      ],
      ok: "சரி",
    },
  },
  "4.2.19": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "A printer can now be marked “Out of order” on Printers & setup. It stays on the print page, greyed out, so everyone can see it isn't working, and nothing is sent to it until it's marked working again.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "Printers & setup හි මුද්‍රණ යන්ත්‍රයක් දැන් “අක්‍රියයි” ලෙස සලකුණු කළ හැක. එය මුද්‍රණ පිටුවේ අළු පැහැයෙන් පෙනේ, එබැවින් එය ක්‍රියා නොකරන බව සැමට පෙනේ. නැවත ක්‍රියාත්මක ලෙස සලකුණු කරන තුරු එයට කිසිවක් යවනු නොලැබේ.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "Printers & setup-இல் ஒரு அச்சுப்பொறியை இப்போது “பழுதடைந்தது” எனக் குறிக்கலாம். அது அச்சுப் பக்கத்தில் சாம்பல் நிறத்தில் தெரியும், எனவே அது வேலை செய்யவில்லை என்பது அனைவருக்கும் தெரியும். மீண்டும் வேலை செய்கிறது எனக் குறிக்கும் வரை அதற்கு எதுவும் அனுப்பப்படாது.",
      ],
      ok: "சரி",
    },
  },
  "4.2.18": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "Printing on both sides now works on printers like the Canon LBP6230.",
        "On printers that can't turn the paper over by themselves, choose “Both sides (you turn the paper over)”: the fronts print, PrintBridge shows how to turn the stack over, then the backs print.",
        "Each printer now shows whether it prints both sides by itself, by hand, or one side only.",
        "If PrintBridge was switched off in Windows Startup apps, it now starts anyway and explains how to switch it back on.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "Canon LBP6230 වැනි මුද්‍රණ යන්ත්‍රවල දෙපැත්තේ මුද්‍රණය දැන් නිවැරදිව ක්‍රියා කරයි.",
        "කඩදාසිය තනිවම පෙරළිය නොහැකි යන්ත්‍රවල, PrintBridge මුලින් ඉදිරිපස පිටු මුද්‍රණය කර, කඩදාසි පෙරළන ආකාරය පෙන්වා, පසුව පිටුපස පිටු මුද්‍රණය කරයි.",
        "සෑම මුද්‍රණ යන්ත්‍රයක්ම දෙපැත්තේ මුද්‍රණය තනිවමද, අතින්ද, නැතහොත් එක් පැත්තක් පමණක්ද යන්න දැන් පෙන්වයි.",
        "Windows Startup apps හි PrintBridge අක්‍රිය කර ඇත්නම්, එය දැන් ආරම්භ වී නැවත සක්‍රිය කරන ආකාරය පවසයි.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "Canon LBP6230 போன்ற அச்சுப்பொறிகளில் இருபக்க அச்சிடல் இப்போது சரியாக வேலை செய்கிறது.",
        "தாளைத் தானாகத் திருப்ப முடியாத அச்சுப்பொறிகளில், PrintBridge முதலில் முன்பக்கங்களை அச்சிட்டு, தாள்களை எப்படித் திருப்புவது என்று காட்டி, பின்னர் பின்பக்கங்களை அச்சிடும்.",
        "ஒவ்வொரு அச்சுப்பொறியும் இருபக்கமும் தானாகவா, கையாலா, அல்லது ஒரு பக்கம் மட்டுமா என்பதை இப்போது காட்டுகிறது.",
        "Windows Startup apps-இல் PrintBridge அணைக்கப்பட்டிருந்தால், அது இப்போது தானாகத் தொடங்கி, மீண்டும் இயக்குவது எப்படி என்று சொல்லும்.",
      ],
      ok: "சரி",
    },
  },
  "4.2.17": {
    en: {
      title: "What's new in PrintBridge",
      items: [
        "Keep files in your bucket and print them all together later. Press “Add to bucket” on the print screen.",
        "After you press Print, you have 7 seconds to cancel or change it, or press “Print now”.",
        "Printouts waiting more than an hour are removed automatically, so nothing old prints by surprise.",
      ],
      ok: "Got it",
    },
    si: {
      title: "PrintBridge හි අලුත් දේ",
      items: [
        "ගොනු කිහිපයක් ඔබේ “bucket” එකට දමා, පසුව සියල්ල එකවර මුද්‍රණය කළ හැක.",
        "මුද්‍රණය ඔබූ පසු, එය අවලංගු කිරීමට හෝ වෙනස් කිරීමට තත්පර 7ක් ලැබේ. වහාම මුද්‍රණය කිරීමටද හැක.",
        "පැයකට වඩා රැඳී සිටින මුද්‍රණ ස්වයංක්‍රීයව ඉවත් වේ. එබැවින් පැරණි දේ අනපේක්ෂිතව මුද්‍රණය නොවේ.",
      ],
      ok: "හරි",
    },
    ta: {
      title: "PrintBridge-இல் புதியவை",
      items: [
        "பல கோப்புகளை உங்கள் “bucket”-இல் சேர்த்து, பின்னர் அனைத்தையும் ஒன்றாக அச்சிடலாம்.",
        "அச்சிடு என்பதை அழுத்திய பின், ரத்து செய்ய அல்லது மாற்ற 7 விநாடிகள் உள்ளன. உடனே அச்சிடவும் முடியும்.",
        "ஒரு மணி நேரத்திற்கு மேல் காத்திருக்கும் அச்சுகள் தானாக நீக்கப்படும், எனவே பழையவை எதிர்பாராமல் அச்சாகாது.",
      ],
      ok: "சரி",
    },
  },
};

var WHATS_NEW_ICONS = {
  files: '<path d="M8 7V3h9l4 4v10h-4"/><path d="M3 7h9l4 4v10H3z"/><path d="m6.5 15 2 2 4-4"/>',
  change: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/>',
  printer: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  wifi: '<path d="M2 9a15 15 0 0 1 20 0"/><path d="M5.5 12.5a10 10 0 0 1 13 0"/><path d="M9 16a5 5 0 0 1 6 0"/><path d="M12 20h.01"/>',
  fixed: '<path d="m4 12 5 5L20 6"/>',
};

// Shows the notes for this version once per device. First-time visitors
// skip it (everything is new to them) but are marked as having seen it.
function showWhatsNew(version, force) {
  var SEEN = "printbridge-seen-version";
  var notes = WHATS_NEW[version];
  var seen = null, firstVisit = false;
  try { seen = localStorage.getItem(SEEN); firstVisit = !localStorage.getItem("printer-assist-name"); } catch (e) {}
  if (!force && (!notes || seen === version)) return;
  try { localStorage.setItem(SEEN, version); } catch (e) {}
  if (!notes || (firstVisit && !force)) return;

  // Sinhala, unless another language was picked on this device.
  var lang = "si";
  try { lang = localStorage.getItem("printbridge-language") || "si"; } catch (e) {}
  if (!notes[lang]) lang = "en";

  var modal = document.getElementById("whatsNewModal");
  function render() {
    var n = notes[lang];
    document.getElementById("whatsNewTitle").textContent = n.title;
    var list = document.getElementById("whatsNewList");
    list.innerHTML = "";
    n.items.forEach(function (item) {
      if (typeof item === "string") item = ["fixed", "", item]; // releases before 4.2.37
      var li = document.createElement("li"), icon = document.createElement("span"), words = document.createElement("span"), bold = document.createElement("b");
      icon.className = "whatsnew-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (WHATS_NEW_ICONS[item[0]] || WHATS_NEW_ICONS.fixed) + "</svg>";
      bold.textContent = item[1];
      if (item[1]) words.appendChild(bold);
      words.appendChild(document.createTextNode(item[2]));
      li.appendChild(icon); li.appendChild(words);
      list.appendChild(li);
    });
    document.getElementById("whatsNewModal").querySelector(".modal").setAttribute("lang", lang);
    document.getElementById("whatsNewOk").textContent = n.ok;
    Array.prototype.forEach.call(modal.querySelectorAll("[data-lang]"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-lang") === lang));
    });
  }
  Array.prototype.forEach.call(modal.querySelectorAll("[data-lang]"), function (b) {
    b.onclick = function () { lang = b.getAttribute("data-lang"); render(); };
  });
  document.getElementById("whatsNewOk").onclick = function () { modal.hidden = true; };
  render();
  modal.hidden = false;
  document.getElementById("whatsNewOk").focus();
}
