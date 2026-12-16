import Foundation

/// The kinds of proposal one capture can produce.
public enum ProposalKind: String, Codable, Hashable, Sendable, CaseIterable {
    case idea, note, task, reminder, decision, waiting, expense, workout, moveTraining
    public var title: String {
        switch self {
        case .idea: return "Idea"
        case .note: return "Note"
        case .task: return "Task"
        case .reminder: return "Reminder"
        case .decision: return "Decision"
        case .waiting: return "Waiting"
        case .expense: return "Expense"
        case .workout: return "Workout"
        case .moveTraining: return "Move training"
        }
    }
}

public enum Meridiem: String, Codable, Hashable, Sendable { case am, pm }

/// A clock time found in speech. Ambiguous when no AM/PM cue exists and the hour is 1–12.
public enum TimeResolution: Codable, Hashable, Sendable {
    case exact(LocalTime)
    case ambiguous([LocalTime])

    public var exact: LocalTime? { if case .exact(let t) = self { return t }; return nil }
    public var isAmbiguous: Bool { if case .ambiguous = self { return true }; return false }
}

public struct ParsedAmount: Codable, Hashable, Sendable {
    public var money: Money
    public var label: String
    public var category: String
    public var phrase: String
}

public struct ParsedClause: Codable, Hashable, Sendable {
    public var original: String
    public var normalized: String
    public var kind: ProposalKind
    public var time: TimeResolution?
    public var timePhrase: String?
    public var date: LocalDate?
    public var datePhrase: String?
    public var amounts: [ParsedAmount]
    public var subject: String
    public var trainingType: TrainingType?
    public var mentionsTraining: Bool
}

/// Deterministic parsing of English, Egyptian Arabic and mixed speech or text. It never invents a
/// deadline, never guesses AM or PM and keeps every original phrase for display.
public struct BilingualParser: Sendable {
    public let ctx: TimeContext
    public let now: Date

    public init(context: TimeContext, now: Date) {
        self.ctx = context
        self.now = now
    }

    private var today: LocalDate { ctx.localDate(of: now) }

    // MARK: Lexicon (normalised forms: أ→ا, ة→ه, ى→ي, Arabic digits → ASCII)

    static let arabicHourWords: [String: Int] = [
        "واحده": 1, "واحد": 1, "اتنين": 2, "اثنين": 2, "اتنان": 2, "تلاته": 3, "ثلاثه": 3, "اربعه": 4, "اربع": 4,
        "خمسه": 5, "خمس": 5, "سته": 6, "ست": 6, "سبعه": 7, "سبع": 7, "تمانيه": 8, "ثمانيه": 8, "تمنيه": 8, "تمان": 8,
        "تسعه": 9, "تسع": 9, "عشره": 10, "عشر": 10, "حداشر": 11, "احداشر": 11, "احدعشر": 11, "اتناشر": 12, "اثناشر": 12, "اتنعشر": 12
    ]

    static let englishNumberWords: [String: Int] = [
        "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9,
        "ten": 10, "eleven": 11, "twelve": 12, "fifteen": 15, "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50
    ]

    static let trainingNouns = ["التمرين", "تمرين", "الجيم", "جيم", "الچيم", "gym", "workout", "training", "session",
                                "مواي تاي", "موايتاي", "muay thai", "muaythai", "الكوره", "football", "الكارديو", "cardio", "class"]
    static let moveVerbs = ["انقل", "نقل", "انقلي", "اخر", "اجل", "حرك", "خلي", "move", "shift", "push", "reschedule", "change"]
    static let reminderCues = ["فكرني", "ذكرني", "فكروني", "نبهني", "remind me", "reminder", "remember to", "don't forget", "dont forget"]
    static let ideaCues = ["فكره", "فكرتي", "idea", "what if", "concept"]
    static let waitingCues = ["مستني", "مستنيه", "منتظر", "waiting for", "waiting on", "awaiting"]
    static let decisionCues = ["قررنا", "قررت", "اتفقنا", "decided", "decision", "agreed"]
    static let taskCues = ["لازم", "محتاج", "need to", "todo", "to do", "must ", "have to", "task"]

    static let currencyPatterns: [(pattern: String, currency: String)] = [
        ("aed", "AED"), ("dirhams", "AED"), ("dirham", "AED"), ("dhs", "AED"), ("dh", "AED"), ("درهم", "AED"), ("دراهم", "AED"),
        ("د\\.ا", "AED"), ("usd", "USD"), ("dollars", "USD"), ("dollar", "USD"), ("\\$", "USD"), ("دولار", "USD"),
        ("eur", "EUR"), ("euros", "EUR"), ("euro", "EUR"), ("€", "EUR"), ("يورو", "EUR"), ("egp", "EGP"), ("جنيه", "EGP"), ("pounds", "GBP"), ("£", "GBP")
    ]

    static let transportWords = ["parking", "باركنج", "باركينج", "ركنه", "taxi", "تاكسي", "uber", "careem", "كريم", "fuel", "petrol", "بنزين", "salik", "سالك", "metro", "مترو"]
    static let foodWords = ["lunch", "غدا", "غداء", "dinner", "عشا", "عشاء", "breakfast", "فطار", "فطور", "coffee", "قهوه", "food", "اكل", "snack", "groceries", "بقاله"]

    // MARK: Clauses

    /// Splits a brain dump into clauses: sentence ends, Arabic commas, commas followed by a space,
    /// semicolons and line breaks. Decimal points and thousands separators stay inside numbers.
    public func clauses(_ text: String) -> [String] {
        var parts: [String] = []
        var current = ""
        let chars = Array(text)
        for (i, ch) in chars.enumerated() {
            let next: Character? = i + 1 < chars.count ? chars[i + 1] : nil
            let isBreak: Bool
            switch ch {
            case "\n", ";", "؛", "؟", "?", "!", "،": isBreak = true
            case ".", ",":
                isBreak = next == nil || next!.isWhitespace
            default: isBreak = false
            }
            if isBreak {
                let trimmed = current.trimmingCharacters(in: .whitespacesAndNewlines)
                if !trimmed.isEmpty { parts.append(trimmed) }
                current = ""
            } else {
                current.append(ch)
            }
        }
        let trimmed = current.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmed.isEmpty { parts.append(trimmed) }
        return parts.map(stripLeadingConjunction)
    }

    private func stripLeadingConjunction(_ s: String) -> String {
        var t = s
        for prefix in ["and ", "also ", "then ", "و "] where t.lowercased().hasPrefix(prefix) {
            t = String(t.dropFirst(prefix.count))
        }
        // Arabic "و" attached to the next word: "وفكرني" → "فكرني"
        if t.hasPrefix("و"), t.count > 3 {
            let rest = String(t.dropFirst())
            let n = TextNormalizer.normalize(rest)
            if (BilingualParser.reminderCues + BilingualParser.ideaCues + BilingualParser.moveVerbs + BilingualParser.decisionCues)
                .contains(where: { n.hasPrefix($0) }) {
                t = rest
            }
        }
        return t.trimmingCharacters(in: .whitespaces)
    }

    public func parse(_ text: String) -> [ParsedClause] {
        clauses(text).map(parseClause)
    }

    public func parseClause(_ original: String) -> ParsedClause {
        let n = TextNormalizer.normalize(original)
        let amounts = findAmounts(in: original)
        let (date, datePhrase) = findDate(in: n)
        let (time, timePhrase) = findTime(in: n)
        let mentionsTraining = BilingualParser.trainingNouns.contains { n.contains($0) }
        let hasMoveVerb = BilingualParser.moveVerbs.contains { containsWord(n, $0) }
        let kind: ProposalKind
        if mentionsTraining && hasMoveVerb && (time != nil || date != nil) {
            kind = .moveTraining
        } else if BilingualParser.reminderCues.contains(where: { n.contains($0) }) {
            kind = .reminder
        } else if BilingualParser.ideaCues.contains(where: { containsWord(n, $0) }) {
            kind = .idea
        } else if BilingualParser.waitingCues.contains(where: { n.contains($0) }) {
            kind = .waiting
        } else if BilingualParser.decisionCues.contains(where: { n.contains($0) }) {
            kind = .decision
        } else if !amounts.isEmpty {
            kind = .expense
        } else if BilingualParser.taskCues.contains(where: { n.contains($0) }) {
            kind = .task
        } else {
            kind = .note
        }
        var trainingType: TrainingType?
        if n.contains("مواي") || n.contains("muay") { trainingType = .muayThai }
        else if n.contains("كوره") || n.contains("football") { trainingType = .football }
        else if n.contains("cardio") || n.contains("كارديو") { trainingType = .cardio }
        else if mentionsTraining { trainingType = .gym }
        let subject = makeSubject(original: original, kind: kind, timePhrase: timePhrase, datePhrase: datePhrase)
        return ParsedClause(original: original, normalized: n, kind: kind, time: time, timePhrase: timePhrase,
                            date: date, datePhrase: datePhrase, amounts: amounts, subject: subject,
                            trainingType: trainingType, mentionsTraining: mentionsTraining)
    }

    private func containsWord(_ haystack: String, _ word: String) -> Bool {
        if word.contains(" ") || TextNormalizer.containsArabic(word) { return haystack.contains(word) }
        return TextNormalizer.tokens(haystack).contains(word)
    }

    // MARK: Dates

    public func findDate(in n: String) -> (LocalDate?, String?) {
        let checks: [(String, Int)] = [
            ("بعد بكره", 2), ("day after tomorrow", 2), ("بكره", 1), ("بكرا", 1), ("غدا", 1), ("tomorrow", 1),
            ("tmrw", 1), ("النهارده", 0), ("النهاردا", 0), ("today", 0), ("tonight", 0), ("الليله دي", 0), ("اليوم", 0)
        ]
        for (word, offset) in checks where n.contains(word) {
            // "غدا" is also "lunch" (غداء folds to غدا). Treat it as a day only when not followed by an amount word.
            if word == "غدا" && (n.contains("غداء") || n.range(of: "غدا\\s*\\d", options: .regularExpression) != nil) { continue }
            return (ctx.adding(days: offset, to: today), word)
        }
        let weekdays: [(String, Int)] = [
            ("sunday", 1), ("monday", 2), ("tuesday", 3), ("wednesday", 4), ("thursday", 5), ("friday", 6), ("saturday", 7),
            ("الاحد", 1), ("الحد", 1), ("الاتنين", 2), ("الاثنين", 2), ("التلات", 3), ("الثلاثا", 3), ("الاربع", 4),
            ("الخميس", 5), ("الجمعه", 6), ("السبت", 7)
        ]
        for (word, wd) in weekdays where n.contains(word) {
            let isNext = n.contains("next \(word)") || n.contains("\(word) الجاي")
            var d = ctx.next(weekday: wd, onOrAfter: today)
            if isNext && d == today { d = ctx.adding(days: 7, to: d) }
            return (d, word)
        }
        if let m = n.range(of: "\\b(\\d{4})-(\\d{2})-(\\d{2})\\b", options: .regularExpression), let d = LocalDate(iso: String(n[m])) {
            return (d, String(n[m]))
        }
        return (nil, nil)
    }

    // MARK: Times

    public func findTime(in n: String) -> (TimeResolution?, String?) {
        let meridiem = findMeridiem(in: n)

        // 1. hh:mm
        if let r = n.range(of: "(\\d{1,2})[:.](\\d{2})(\\s*(am|pm|a\\.m\\.|p\\.m\\.))?", options: .regularExpression) {
            let phrase = String(n[r])
            let digits = phrase.components(separatedBy: CharacterSet(charactersIn: ":. apm")).filter { !$0.isEmpty }.compactMap { Int($0) }
            if digits.count >= 2, digits[0] <= 23, digits[1] <= 59 {
                let explicit24 = digits[0] >= 13 || digits[0] == 0 || phrase.hasPrefix("0")
                let localMeridiem = phrase.contains("am") || phrase.contains("a.m") ? Meridiem.am : (phrase.contains("pm") || phrase.contains("p.m") ? Meridiem.pm : meridiem.value)
                return (resolve(hour: digits[0], minute: digits[1], explicit24h: explicit24, meridiem: localMeridiem, nightRule: meridiem.night), phrase)
            }
        }
        // 2. "8pm", "8 am", "at 8"
        if let r = n.range(of: "\\b(\\d{1,2})\\s*(am|pm|a\\.m\\.|p\\.m\\.)", options: .regularExpression) {
            let phrase = String(n[r])
            let hour = Int(phrase.filter(\.isNumber)) ?? 0
            let m: Meridiem = phrase.contains("a") && !phrase.contains("p") ? .am : .pm
            if (1...12).contains(hour) { return (resolve(hour: hour, minute: 0, explicit24h: false, meridiem: m, nightRule: false), phrase) }
        }
        // 3. Arabic "الساعه N" / "لN" / number words, English "at N" / words
        var hour: Int?
        var phrase: String?
        let tokens = n.split(whereSeparator: { $0.isWhitespace }).map(String.init)
        for (i, raw) in tokens.enumerated() {
            let token = raw.trimmingCharacters(in: .punctuationCharacters)
            let prev = i > 0 ? tokens[i - 1] : ""
            if let h = arabicHour(token) {
                hour = h; phrase = (prev.hasSuffix("الساعه") ? prev + " " : "") + raw; break
            }
            if let h = Int(token), (0...23).contains(h), prev.hasSuffix("الساعه") || prev == "at" || prev == "around" || prev == "by" || prev == "لل" {
                hour = h; phrase = prev + " " + raw; break
            }
            if (prev == "at" || prev == "by" || prev == "around"), let h = BilingualParser.englishNumberWords[token], h <= 12 {
                hour = h; phrase = prev + " " + raw; break
            }
            if token.hasPrefix("ل"), let h = Int(String(token.dropFirst())), (1...23).contains(h) {
                hour = h; phrase = raw; break
            }
        }
        if n.contains("noon") || n.contains("midday") { return (.exact(LocalTime(hour: 12)), "noon") }
        if n.contains("midnight") || n.contains("نص الليل") { return (.exact(LocalTime(hour: 0)), "midnight") }
        guard let h = hour, let p = phrase else { return (nil, nil) }
        var minute = 0
        var fullPhrase = p
        if n.contains("ونص") || n.contains("و نص") || n.contains("thirty") || n.contains("half past") { minute = 30; fullPhrase += " ونص" }
        else if n.contains("وربع") || n.contains("و ربع") || n.contains("quarter past") { minute = 15; fullPhrase += " وربع" }
        else if n.contains("الا ربع") || n.contains("quarter to") {
            minute = 45
            let resolved = resolve(hour: h == 1 ? 12 : h - 1, minute: 45, explicit24h: h > 12, meridiem: meridiem.value, nightRule: meridiem.night)
            return (resolved, fullPhrase + " الا ربع")
        }
        else if n.contains("وتلت") || n.contains("وثلث") { minute = 20 }
        if let mp = meridiem.phrase { fullPhrase += " " + mp }
        return (resolve(hour: h, minute: minute, explicit24h: h > 12 || h == 0, meridiem: meridiem.value, nightRule: meridiem.night), fullPhrase)
    }

    private func arabicHour(_ token: String) -> Int? {
        var t = token
        for prefix in ["للساعه", "الساعه", "لل", "بال", "ال", "ل"] where t.hasPrefix(prefix) && BilingualParser.arabicHourWords[String(t.dropFirst(prefix.count))] != nil {
            t = String(t.dropFirst(prefix.count)); break
        }
        return BilingualParser.arabicHourWords[t]
    }

    private struct MeridiemCue { var value: Meridiem?; var night: Bool; var phrase: String? }

    private func findMeridiem(in n: String) -> MeridiemCue {
        let am = ["الصبح", "الصباح", "صباحا", "الفجر", "بدري", "in the morning", "morning", " am"]
        let pm = ["العصر", "المغرب", "الضهر", "الظهر", "بعد الضهر", "مساء", "المسا", "بالليل", "باليل", "بليل", "الليل",
                  "in the evening", "evening", "in the afternoon", "afternoon", "tonight", "at night", " pm"]
        for cue in am where n.contains(cue) { return MeridiemCue(value: .am, night: false, phrase: cue.trimmingCharacters(in: .whitespaces)) }
        for cue in pm where n.contains(cue) {
            let night = ["بالليل", "باليل", "بليل", "الليل", "at night"].contains(cue)
            return MeridiemCue(value: .pm, night: night, phrase: cue.trimmingCharacters(in: .whitespaces))
        }
        return MeridiemCue(value: nil, night: false, phrase: nil)
    }

    /// Applies an AM/PM cue. Without one, an hour of 1–12 is ambiguous and both readings are offered.
    func resolve(hour: Int, minute: Int, explicit24h: Bool, meridiem: Meridiem?, nightRule: Bool) -> TimeResolution {
        if explicit24h { return .exact(LocalTime(hour: hour % 24, minute: minute)) }
        guard let meridiem else {
            let a = LocalTime(hour: hour % 12, minute: minute)
            let b = LocalTime(hour: hour % 12 + 12, minute: minute)
            return .ambiguous([a, b])
        }
        switch meridiem {
        case .am:
            return .exact(LocalTime(hour: hour == 12 ? 0 : hour, minute: minute))
        case .pm:
            if nightRule && (1...4).contains(hour) { return .exact(LocalTime(hour: hour, minute: minute)) } // "2 at night" = 02:00
            if nightRule && hour == 12 { return .exact(LocalTime(hour: 0, minute: minute)) }
            return .exact(LocalTime(hour: hour == 12 ? 12 : hour + 12, minute: minute))
        }
    }

    // MARK: Amounts

    public func findAmounts(in original: String) -> [ParsedAmount] {
        let n = TextNormalizer.normalize(original)
        var results: [(range: Range<String.Index>, money: Money)] = []
        for (pattern, currency) in BilingualParser.currencyPatterns {
            let before = "(?:^|[^\\p{L}])\(pattern)\\s*(\\d+(?:[.,]\\d{3})*(?:\\.\\d+)?)"
            let after = "(\\d+(?:[.,]\\d{3})*(?:\\.\\d+)?)\\s*\(pattern)(?![\\p{L}])"
            for regex in [after, before] {
                guard let re = try? NSRegularExpression(pattern: regex) else { continue }
                for m in re.matches(in: n, range: NSRange(n.startIndex..., in: n)) {
                    guard let whole = Range(m.range, in: n), let numRange = Range(m.range(at: 1), in: n) else { continue }
                    if results.contains(where: { $0.range.overlaps(whole) }) { continue }
                    if let money = Money(parsing: String(n[numRange]), currency: currency) {
                        results.append((whole, money))
                    }
                }
            }
        }
        results.sort { $0.range.lowerBound < $1.range.lowerBound }
        var amounts: [ParsedAmount] = []
        var cursor = n.startIndex
        for r in results {
            let labelText = String(n[cursor..<r.range.lowerBound])
            let label = cleanLabel(labelText)
            amounts.append(ParsedAmount(money: r.money, label: label.isEmpty ? "Expense" : label,
                                        category: BilingualParser.category(for: labelText), phrase: String(n[r.range]).trimmingCharacters(in: .whitespaces)))
            cursor = r.range.upperBound
        }
        return amounts
    }

    private func cleanLabel(_ text: String) -> String {
        var words = text.split(whereSeparator: { $0.isWhitespace || $0 == "," }).map(String.init)
        let filler: Set<String> = ["and", "was", "were", "is", "cost", "costs", "for", "paid", "spent", "the", "و", "ب", "دفعت", "كان", "كانت", "ب"]
        words = words.filter { !filler.contains($0) }
        guard let first = words.first else { return "" }
        let label = ([first.prefix(1).uppercased() + first.dropFirst()] + words.dropFirst()).joined(separator: " ")
        return label
    }

    public static func category(for text: String) -> String {
        let n = TextNormalizer.normalize(text)
        if BilingualParser.transportWords.contains(where: { n.contains($0) }) { return "Transport" }
        if BilingualParser.foodWords.contains(where: { n.contains($0) }) { return "Food" }
        if n.contains("gym") || n.contains("جيم") || n.contains("class") { return "Training" }
        if n.contains("book") || n.contains("course") || n.contains("كورس") { return "Learning" }
        return "General"
    }

    // MARK: Subjects

    static let verbGlossary: [String: String] = [
        "ابعت": "Send", "ابعث": "Send", "ارسل": "Send", "اكلم": "Call", "اتصل": "Call", "اجهز": "Prepare",
        "احضر": "Prepare", "اراجع": "Review", "ادفع": "Pay", "اشتري": "Buy", "اجيب": "Get", "اكتب": "Write", "احجز": "Book"
    ]
    static let nounGlossary: [String: String] = [
        "الاستشاري": "the consultant", "استشاري": "consultant", "العميل": "the client", "المقاول": "the contractor",
        "المدير": "the manager", "الاداره": "management", "التقارير": "the reports", "العينه": "the sample", "الحاسبه": "the calculator"
    ]

    /// Builds an editable title. Arabic text stays Arabic unless every word is in the small glossary.
    func makeSubject(original: String, kind: ProposalKind, timePhrase: String?, datePhrase: String?) -> String {
        var text = TextNormalizer.westernDigits(original)
        let cues = BilingualParser.reminderCues + BilingualParser.ideaCues + BilingualParser.decisionCues + BilingualParser.waitingCues
            + ["الساعه", "الساعة", "للساعة", "للساعه"] + (kind == .moveTraining ? BilingualParser.moveVerbs : [])
        var words = text.split(whereSeparator: { $0.isWhitespace }).map(String.init)
        let phraseWords: [String] = [timePhrase, datePhrase].compactMap { $0 }.flatMap { $0.split(separator: " ").map(String.init) }
        let fillerWords: [String] = ["الصبح", "العصر", "بالليل", "المغرب", "الضهر", "at", "on", "in", "the", "morning", "evening",
                                     "tomorrow", "today", "pm", "am", "الـ", "ال", "me", "to", "that", "بكرة", "بكره"]
        var removable = Set<String>(phraseWords)
        removable.formUnion(cues)
        removable.formUnion(fillerWords)
        words = words.filter { w in
            let nw = TextNormalizer.normalize(w).trimmingCharacters(in: .punctuationCharacters)
            if removable.contains(nw) || removable.contains(w) { return false }
            if arabicHour(nw) != nil { return false }
            if Int(nw) != nil && timePhrase?.contains(nw) == true { return false }
            if cues.contains(where: { nw.hasPrefix($0) && nw.count <= $0.count + 2 }) { return false }
            return true
        }
        text = words.joined(separator: " ").trimmingCharacters(in: .whitespacesAndNewlines.union(.punctuationCharacters))
        // Glossary rendering for short Arabic work phrases ("ابعت الـ test reports" → "Send test reports").
        let tokens = text.split(separator: " ").map(String.init)
        var rendered: [String] = []
        var allKnown = true
        for t in tokens {
            let nt = TextNormalizer.normalize(t)
            if let v = BilingualParser.verbGlossary[nt] { rendered.append(v) }
            else if let v = BilingualParser.nounGlossary[nt] { rendered.append(v) }
            else if !TextNormalizer.containsArabic(t) { rendered.append(t) }
            else { allKnown = false; break }
        }
        if allKnown && !rendered.isEmpty {
            var s = rendered.joined(separator: " ")
            s = s.prefix(1).uppercased() + s.dropFirst()
            return s
        }
        return text.isEmpty ? original : text
    }
}
