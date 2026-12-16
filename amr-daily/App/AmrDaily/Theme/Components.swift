import SwiftUI
import AmrDailyCore

// MARK: - Layout tokens

enum Metrics {
    static let margin: CGFloat = 20
    static let panelPadding: CGFloat = 18
    static let nowRadius: CGFloat = 24
    static let cardRadius: CGFloat = 20
    static let controlRadius: CGFloat = 15
    static let minTarget: CGFloat = 44
}

// MARK: - Category visuals

struct CategoryStyle {
    var symbol: String
    var fill: Color
    var tint: Color

    static func of(_ c: BlockCategory) -> CategoryStyle {
        switch c {
        case .meeting, .call: return .init(symbol: "video", fill: Palette.progressSoft, tint: Palette.primary)
        case .task, .focus: return .init(symbol: "briefcase", fill: Palette.appointment, tint: Palette.onAppointment)
        case .travel: return .init(symbol: "car", fill: Palette.appointment, tint: Palette.onAppointment)
        case .training: return .init(symbol: "dumbbell", fill: Palette.progressSoft, tint: Palette.primary)
        case .meal: return .init(symbol: "fork.knife", fill: Palette.creative, tint: Palette.onCreative)
        case .study: return .init(symbol: "book", fill: Palette.learning, tint: Palette.onLearning)
        case .personal: return .init(symbol: "person", fill: Palette.creative, tint: Palette.onCreative)
        case .siteVisit: return .init(symbol: "mappin.and.ellipse", fill: Palette.appointment, tint: Palette.onAppointment)
        case .errand: return .init(symbol: "bag", fill: Palette.creative, tint: Palette.onCreative)
        case .other: return .init(symbol: "circle.dashed", fill: Palette.surfaceMuted, tint: Palette.secondary)
        }
    }

    static func of(_ t: TrainingType) -> CategoryStyle {
        switch t {
        case .muayThai: return .init(symbol: "figure.kickboxing", fill: Palette.progressSoft, tint: Palette.primary)
        case .football: return .init(symbol: "figure.soccer", fill: Palette.progressSoft, tint: Palette.primary)
        case .cardio: return .init(symbol: "figure.run", fill: Palette.progressSoft, tint: Palette.primary)
        case .mobility: return .init(symbol: "figure.flexibility", fill: Palette.learning, tint: Palette.onLearning)
        case .rest: return .init(symbol: "bed.double", fill: Palette.surfaceMuted, tint: Palette.secondary)
        default: return .init(symbol: "dumbbell", fill: Palette.progressSoft, tint: Palette.primary)
        }
    }
}

struct IconBadge: View {
    var symbol: String
    var fill: Color
    var tint: Color
    var size: CGFloat = 44
    init(_ style: CategoryStyle, size: CGFloat = 44) { symbol = style.symbol; fill = style.fill; tint = style.tint; self.size = size }
    init(symbol: String, fill: Color, tint: Color, size: CGFloat = 44) { self.symbol = symbol; self.fill = fill; self.tint = tint; self.size = size }
    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: size * 0.42, weight: .medium))
            .foregroundStyle(tint)
            .frame(width: size, height: size)
            .background(fill, in: RoundedRectangle(cornerRadius: size * 0.3, style: .continuous))
            .accessibilityHidden(true)
    }
}

// MARK: - Containers

struct Card<Content: View>: View {
    var fill: Color = Palette.surface
    var padding: CGFloat = Metrics.panelPadding
    @ViewBuilder var content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 12) { content }
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(fill, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
    }
}

struct SectionHeader<Trailing: View>: View {
    var title: String
    var trailing: Trailing
    init(_ title: String, @ViewBuilder trailing: () -> Trailing) { self.title = title; self.trailing = trailing() }
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(LocalizedStringKey(title)).font(.title2.weight(.bold)).foregroundStyle(Palette.text)
                .accessibilityAddTraits(.isHeader)
            Spacer()
            trailing
        }
        .padding(.top, 8)
    }
}

extension SectionHeader where Trailing == EmptyView {
    init(_ title: String) { self.init(title) { EmptyView() } }
}

struct Eyebrow: View {
    var text: String
    var color: Color = Palette.primary
    var dot = false
    var body: some View {
        HStack(spacing: 6) {
            if dot { Circle().fill(Palette.mint).frame(width: 8, height: 8) }
            Text(LocalizedStringKey(text)).font(.caption.weight(.bold)).tracking(1.6).textCase(.uppercase).foregroundStyle(color)
        }
    }
}

struct ScreenTitle: View {
    var title: String
    var subtitle: String?
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(LocalizedStringKey(title)).font(.system(size: 34, weight: .bold)).foregroundStyle(Palette.text)
                .accessibilityAddTraits(.isHeader)
            if let subtitle { Text(subtitle).font(.subheadline).foregroundStyle(Palette.secondary).monospacedDigit() }
        }
    }
}

// MARK: - Buttons

struct PrimaryButtonStyle: ButtonStyle {
    var fill: Color = Palette.primary
    var foreground: Color = Palette.onPrimary
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .foregroundStyle(foreground)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(fill.opacity(configuration.isPressed ? 0.8 : 1), in: RoundedRectangle(cornerRadius: Metrics.controlRadius, style: .continuous))
            .contentShape(Rectangle())
    }
}

struct SoftButtonStyle: ButtonStyle {
    var fill: Color = Palette.progressSoft
    var foreground: Color = Palette.primary
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .foregroundStyle(foreground)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(fill.opacity(configuration.isPressed ? 0.7 : 1), in: RoundedRectangle(cornerRadius: Metrics.controlRadius, style: .continuous))
            .contentShape(Rectangle())
    }
}

struct ChipButtonStyle: ButtonStyle {
    var selected: Bool
    var selectedFill: Color = Palette.creative
    var selectedText: Color = Palette.onCreative
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.subheadline.weight(selected ? .semibold : .regular))
            .foregroundStyle(selected ? selectedText : Palette.text)
            .padding(.horizontal, 16).frame(minHeight: 44)
            .background(selected ? selectedFill : Color.clear, in: Capsule())
            .overlay(Capsule().strokeBorder(selected ? Color.clear : Palette.separator))
            .opacity(configuration.isPressed ? 0.7 : 1)
    }
}

struct CircleIconButton: View {
    var symbol: String
    var label: String
    var fill: Color = Palette.surfaceMuted
    var tint: Color = Palette.text
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: symbol).font(.system(size: 18, weight: .semibold)).foregroundStyle(tint)
                .frame(width: 48, height: 48).background(fill, in: Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(LocalizedStringKey(label)))
    }
}

// MARK: - Rows and stats

struct StatTriplet: View {
    var items: [(value: String, label: String)]
    var body: some View {
        HStack(spacing: 0) {
            ForEach(Array(items.enumerated()), id: \.offset) { i, item in
                if i > 0 { Divider().frame(height: 36).overlay(Palette.separator) }
                VStack(spacing: 2) {
                    Text(item.value).font(.title2.weight(.bold)).monospacedDigit().foregroundStyle(Palette.text)
                    Text(LocalizedStringKey(item.label)).font(.footnote).foregroundStyle(Palette.secondary)
                }
                .frame(maxWidth: .infinity)
                .accessibilityElement(children: .combine)
            }
        }
        .padding(.vertical, 14)
        .background(Palette.surfaceMuted, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
    }
}

struct ListRow: View {
    var leading: String?
    var style: CategoryStyle
    var title: String
    var subtitle: String?
    var trailing: String?
    var chevron = true
    var body: some View {
        HStack(spacing: 14) {
            if let leading {
                Text(leading).font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(Palette.text).frame(width: 52, alignment: .leading)
            }
            IconBadge(style)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.body.weight(.semibold)).foregroundStyle(Palette.text).lineLimit(2)
                if let subtitle, !subtitle.isEmpty { Text(subtitle).font(.subheadline).foregroundStyle(Palette.secondary).lineLimit(2) }
            }
            Spacer(minLength: 4)
            if let trailing { Text(trailing).font(.subheadline.weight(.semibold)).foregroundStyle(Palette.secondary).monospacedDigit() }
            if chevron { Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Palette.secondary).accessibilityHidden(true) }
        }
        .padding(.vertical, 8)
        .frame(minHeight: Metrics.minTarget)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

struct EmptyHint: View {
    var text: String
    var body: some View {
        Text(LocalizedStringKey(text)).font(.subheadline).foregroundStyle(Palette.secondary)
            .frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 6)
    }
}

struct Pill: View {
    var text: String
    var fill: Color = Palette.progressSoft
    var tint: Color = Palette.primary
    var body: some View {
        Text(LocalizedStringKey(text)).font(.caption.weight(.semibold)).foregroundStyle(tint)
            .padding(.horizontal, 10).padding(.vertical, 5).background(fill, in: Capsule())
    }
}

struct ProgressRing: View {
    var progress: Double
    var lineWidth: CGFloat = 10
    var body: some View {
        ZStack {
            Circle().stroke(Palette.progressFill.opacity(0.6), lineWidth: lineWidth)
            Circle().trim(from: 0, to: max(0, min(1, progress)))
                .stroke(Palette.primary, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                .rotationEffect(.degrees(-90))
        }
        .accessibilityHidden(true)
    }
}

// MARK: - Formatting

enum Fmt {
    static func minutes(_ m: Int) -> String {
        if m < 60 { return "\(m) min" }
        let h = m / 60, r = m % 60
        return r == 0 ? "\(h)h" : "\(h)h \(r)m"
    }
    static func clock(_ seconds: Int) -> String {
        let s = max(0, seconds)
        return String(format: "%02d:%02d", s / 60, s % 60)
    }
    static func day(_ date: Date, ctx: TimeContext) -> String {
        let f = DateFormatter(); f.timeZone = ctx.timeZone; f.locale = Locale.current
        f.setLocalizedDateFormatFromTemplate("EEE d MMM")
        return f.string(from: date)
    }
    static func weekdayLong(_ date: Date, ctx: TimeContext) -> String {
        let f = DateFormatter(); f.timeZone = ctx.timeZone; f.locale = Locale.current
        f.setLocalizedDateFormatFromTemplate("EEEE")
        return f.string(from: date)
    }
    static func localDate(_ d: LocalDate, ctx: TimeContext) -> String { day(ctx.startOfDay(d), ctx: ctx) }
}

extension String {
    var nilIfEmpty: String? {
        let t = trimmingCharacters(in: .whitespacesAndNewlines)
        return t.isEmpty ? nil : t
    }
}
